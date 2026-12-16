import { expect, it, vi } from 'vitest';

import { PrismaDashboardRepository } from '../../../src/modules/dashboard/infrastructure/repositories/prismaDashboard.repository.js';
import type { PrismaNotificationOutbox } from '../../../src/modules/notifications/infrastructure/repositories/prismaNotificationOutbox.repository.js';
import { PublicQuoteApplicationService } from '../../../src/modules/quotes/application/services/publicQuoteApplicationService.service.js';
import { QuoteApplicationService } from '../../../src/modules/quotes/application/services/quoteApplicationService.service.js';
import { CreateQuoteShareUseCase } from '../../../src/modules/quotes/application/useCases/createQuoteShare.useCase.js';
import { ReviseQuoteUseCase } from '../../../src/modules/quotes/application/useCases/reviseQuote.useCase.js';
import { SendQuoteUseCase } from '../../../src/modules/quotes/application/useCases/sendQuote.useCase.js';
import { UpdateQuoteUseCase } from '../../../src/modules/quotes/application/useCases/updateQuote.useCase.js';
import { PrismaQuoteRepository } from '../../../src/modules/quotes/infrastructure/repositories/prismaQuote.repository.js';
import { PrismaQuoteShareRepository } from '../../../src/modules/quotes/infrastructure/repositories/prismaQuoteShare.repository.js';
import { NodeQuoteShareSecurity } from '../../../src/modules/quotes/infrastructure/security/nodeQuoteShareSecurity.js';
import { PrismaPublicQuoteUnitOfWork } from '../../../src/modules/quotes/infrastructure/transactions/prismaPublicQuoteUnitOfWork.js';
import { PrismaQuoteUnitOfWork } from '../../../src/modules/quotes/infrastructure/transactions/prismaQuoteUnitOfWork.js';
import { createDisposableDatabaseFixture, databaseSuite } from '../support/disposableDatabase.fixture.js';

databaseSuite('requested quote revisions (disposable PostgreSQL)', () => {
  const db = createDisposableDatabaseFixture();

  async function fixture() {
    const actor = await db.tenant();
    const { organizationId, userId } = actor;
    const now = new Date();
    const customer = await db.prisma.customer.create({ data: { organizationId, name: 'Fixture customer' } });
    db.cleanup(() => db.prisma.customer.deleteMany({ where: { id: customer.id } }));

    const quote = await db.prisma.quote.create({
      data: {
        organizationId,
        customerId: customer.id,
        customerName: customer.name,
        createdById: userId,
        title: 'Fixture installation',
        status: 'SENT',
        version: 3,
        sentAt: now,
        subtotalInCents: 250000,
        totalInCents: 250000,
        quoteItems: {
          create: {
            name: 'Installation',
            unit: 'SERVICE',
            quantityInThousandths: 1000,
            unitAmountInCents: 250000,
            totalInCents: 250000,
            position: 0,
          },
        },
      },
    });
    const quoteId = quote.id;
    db.cleanup(() => db.prisma.quote.deleteMany({ where: { id: quoteId } }));
    db.cleanup(() => db.prisma.quoteShare.deleteMany({ where: { quoteId } }));
    db.cleanup(() => db.prisma.inAppNotification.deleteMany({ where: { organizationId } }));

    const params = { ...actor, quoteId, version: quote.version };
    const outbox = { using: () => ({ enqueue: vi.fn() }) } as unknown as PrismaNotificationOutbox;
    const processor = new QuoteApplicationService(new PrismaQuoteUnitOfWork(db.prisma, outbox));
    const security = new NodeQuoteShareSecurity();
    const portal = new PublicQuoteApplicationService(new PrismaPublicQuoteUnitOfWork(db.prisma), security);
    const share = new CreateQuoteShareUseCase(processor, security);
    const expiry = new Date(now.getTime() + 3600000).toISOString();
    const original = await share.execute(params, expiry);
    await portal.requestChange(original.token, quote.version, 'Please adjust the price');

    return {
      processor,
      params,
      portal,
      share,
      expiry,
      original,
      revise: new ReviseQuoteUseCase(processor),
      quotes: new PrismaQuoteRepository(db.prisma, organizationId),
      dashboard: new PrismaDashboardRepository(db.prisma, organizationId),
    };
  }

  it('serializes concurrent revisions and only exposes the edited proposal through a fresh link', async () => {
    const f = await fixture();
    const { params } = f;
    const other = await db.tenant();
    const now = new Date();
    const period = { from: new Date(now.getTime() - 10000), to: now };
    const page = { page: 1, limit: 10 };

    await expect(f.revise.execute({ ...params, ...other })).rejects.toThrow('QUOTE_NOT_FOUND');
    expect((await f.quotes.list(page)).items[0].changeRequested).toBe(true);
    expect((await f.dashboard.summary(period, now)).quotes.awaitingApproval).toBe(0);

    const results = await Promise.allSettled([f.revise.execute(params), f.revise.execute(params)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')?.reason).toMatchObject({ code: 'QUOTE_VERSION_CONFLICT' });
    await expect(f.portal.read(f.original.token)).rejects.toThrow('QUOTE_SHARE_NOT_FOUND');

    const edited = await new UpdateQuoteUseCase(f.processor).execute(
      { ...params, version: 4 },
      { discountInCents: 50000 },
    );
    const sent = await new SendQuoteUseCase(f.processor).execute({ ...params, version: edited.version });
    const link = await f.share.execute({ ...params, version: sent.version }, f.expiry);

    expect((await f.portal.read(link.token)).quote).toMatchObject({ version: 6, totalInCents: 200000 });
    await expect(f.portal.decide(f.original.token, 3, 'APPROVED')).rejects.toThrow('QUOTE_SHARE_NOT_FOUND');
    expect((await f.dashboard.summary(period, now)).quotes.awaitingApproval).toBe(1);
    expect((await f.quotes.list(page)).items[0].changeRequested).toBe(false);
    expect(await f.quotes.listStatusHistory(params.quoteId)).toMatchObject([
      {
        fromStatus: 'SENT',
        toStatus: 'DRAFT',
        version: 4,
        previousProposal: { version: 3, totalInCents: 250000, message: 'Please adjust the price' },
      },
      { fromStatus: 'DRAFT', toStatus: 'SENT', version: 6 },
    ]);
    await f.portal.requestChange(link.token, 6, 'Please revise again');
    expect(await f.revise.execute({ ...params, version: 6 })).toMatchObject({ status: 'DRAFT', version: 7 });
    expect(await f.quotes.listStatusHistory(params.quoteId)).toHaveLength(3);
  }, 30000);

  it('rolls back the draft and snapshot when link revocation fails', async () => {
    const f = await fixture();
    const revoke = vi
      .spyOn(PrismaQuoteShareRepository.prototype, 'revokeForQuote')
      .mockRejectedValueOnce(new Error('Revocation failed'));

    try {
      await expect(f.revise.execute(f.params)).rejects.toThrow('Revocation failed');
    } finally {
      revoke.mockRestore();
    }

    expect((await f.portal.read(f.original.token)).quote).toMatchObject({ status: 'SENT', version: 3 });
    expect(await f.quotes.listStatusHistory(f.params.quoteId)).toEqual([]);
  });
});
