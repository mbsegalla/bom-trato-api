import { describe, expect, it, vi } from 'vitest';

import { asymmetric } from '../../../../../test/support/asymmetricMatchers.js';
import type { OrganizationAccessContext } from '../../../organizations/domain/policies/organizationAccess.policy.js';
import type { ReceivableRepository } from '../../../receivables/domain/repositories/receivable.repository.js';
import type { WorkOrderRepository } from '../../../workOrders/domain/repositories/workOrder.repository.js';
import { Quote } from '../../domain/entities/quote.entity.js';
import { QuoteItem } from '../../domain/entities/quoteItem.entity.js';
import type { QuoteRepository } from '../../domain/repositories/quote.repository.js';
import type { QuoteTransaction, QuoteUnitOfWork } from '../ports/quoteUnitOfWork.port.js';
import { QuoteApplicationService } from '../services/quoteApplicationService.service.js';

import { AddQuoteItemUseCase } from './addQuoteItem.useCase.js';
import { ApproveQuoteUseCase } from './approveQuote.useCase.js';
import { CancelQuoteUseCase } from './cancelQuote.useCase.js';
import { CreateQuoteUseCase } from './createQuote.useCase.js';
import { DeclineQuoteUseCase } from './declineQuote.useCase.js';
import { ReplaceQuoteItemUseCase } from './replaceQuoteItem.useCase.js';
import { ReviseQuoteUseCase } from './reviseQuote.useCase.js';
import { SendQuoteUseCase } from './sendQuote.useCase.js';
import { UpdateQuoteUseCase } from './updateQuote.useCase.js';

const actor = { organizationId: 'org', userId: 'owner' };
const params = { ...actor, quoteId: 'quote', version: 1 };
const customer = {
  id: 'customer',
  name: 'Fixture customer',
  email: 'customer@example.invalid',
  phone: null,
  archivedAt: null,
};
const access: OrganizationAccessContext = {
  isMember: true,
  verified: true,
  hasPlatformAccess: true,
  source: 'TRIAL',
  billingNeedsReconciliation: false,
};
const now = new Date('2026-01-01T00:00:00Z');
function quote() {
  const value = Quote.create(
    {
      id: params.quoteId,
      ...actor,
      customer,
      details: {
        title: 'Fixture service',
        paymentCondition: 'DOWN_PAYMENT_AND_BALANCE',
        downPaymentPercentage: 25,
      },
    },
    now,
  );
  value.addItem(
    QuoteItem.create('item', {
      name: 'Fixture service',
      unit: 'SERVICE',
      quantity: '1',
      unitAmountInCents: 10001,
    }),
  );

  return value;
}
function fixture(state = quote(), permissions = access) {
  const quotes = {
    findById: vi.fn<QuoteRepository['findById']>().mockResolvedValue(state.snapshot()),
    create: vi.fn<QuoteRepository['create']>().mockResolvedValue(undefined),
    save: vi.fn<QuoteRepository['save']>().mockResolvedValue(undefined),
  };
  const workOrders = {
    findByQuoteId: vi.fn<WorkOrderRepository['findByQuoteId']>().mockResolvedValue(null),
    create: vi.fn<WorkOrderRepository['create']>().mockResolvedValue(undefined),
  };
  const receivables = {
    findByWorkOrderIdAndKind: vi.fn<ReceivableRepository['findByWorkOrderIdAndKind']>().mockResolvedValue(null),
    create: vi.fn<ReceivableRepository['create']>().mockResolvedValue(undefined),
  };
  const findCustomer = vi.fn<QuoteTransaction['findCustomer']>().mockResolvedValue(customer);
  const findCatalogService = vi.fn<QuoteTransaction['findCatalogService']>().mockResolvedValue({
    id: 'catalog',
    name: 'Catalog service',
    description: null,
    unit: 'SERVICE',
    amountInCents: 3000,
    currency: 'brl',
    archivedAt: null,
  });
  const findCatalogProduct = vi.fn<QuoteTransaction['findCatalogProduct']>().mockResolvedValue({
    id: 'product',
    name: 'Electrical cable',
    description: null,
    unit: 'METER',
    costAmountInCents: 125,
    amountInCents: 250,
    currency: 'brl',
    archivedAt: null,
  });
  const shares = {
    findLatestChangeRequest: vi.fn<QuoteTransaction['shares']['findLatestChangeRequest']>().mockResolvedValue(null),
    revokeForQuote: vi.fn<QuoteTransaction['shares']['revokeForQuote']>().mockResolvedValue(undefined),
  };
  const tx = {
    access: permissions,
    shares,
    quotes,
    workOrders,
    receivables,
    findCustomer,
    findCatalogService,
    findCatalogProduct,
    findSingleAssignableMember: vi.fn().mockResolvedValue('worker'),
    findCustomerDefaultServiceAddress: vi.fn().mockResolvedValue('Rua de teste'),
  } as unknown as QuoteTransaction;
  const run = vi.fn(async (_actor: typeof actor, operation: (context: QuoteTransaction) => Promise<unknown>) =>
    operation(tx),
  );

  return {
    shares,
    quotes,
    workOrders,
    receivables,
    findCustomer,
    findCatalogService,
    findCatalogProduct,
    run,
    service: new QuoteApplicationService({ run } as unknown as QuoteUnitOfWork),
  };
}

describe('quote lifecycle use cases', () => {
  it('reopens only the requested version and invalidates old links without executing the sale', async () => {
    const value = quote();
    value.markSent(now);
    const f = fixture(value);
    const request = { quoteVersion: 1, requestedAt: now, message: 'Remove installation' };
    f.shares.findLatestChangeRequest.mockResolvedValue(request);

    await expect(new ApproveQuoteUseCase(f.service).execute(params)).rejects.toThrow('INVALID_QUOTE_TRANSITION');
    await expect(new DeclineQuoteUseCase(f.service).execute(params)).rejects.toThrow('INVALID_QUOTE_TRANSITION');
    const result = await new ReviseQuoteUseCase(f.service).execute(params);

    expect(result).toMatchObject({
      id: params.quoteId,
      version: 2,
      status: 'DRAFT',
      sentAt: null,
      changeRequest: request,
    });
    expect(f.quotes.save).toHaveBeenCalledTimes(1);
    const [saved, expectedVersion, previous] = f.quotes.save.mock.calls[0];
    expect(saved.snapshot()).toMatchObject({ status: 'DRAFT', version: 2 });
    expect(expectedVersion).toBe(1);
    expect(previous).toMatchObject({ version: 1, totalInCents: 10001, message: request.message });
    expect(f.shares.revokeForQuote).toHaveBeenCalledExactlyOnceWith(params.quoteId, result.updatedAt);
    expect(f.quotes.create).not.toHaveBeenCalled();
    expect(f.workOrders.create).not.toHaveBeenCalled();
    expect(f.receivables.create).not.toHaveBeenCalled();
  });

  it('does not revise an unrequested, stale or archived proposal or write on an unauthorized request', async () => {
    const value = quote();
    value.markSent(now);
    const f = fixture(value);
    const revise = new ReviseQuoteUseCase(f.service);
    await expect(revise.execute(params)).rejects.toThrow('INVALID_QUOTE_TRANSITION');
    await expect(revise.execute({ ...params, version: 2 })).rejects.toThrow('QUOTE_VERSION_CONFLICT');
    f.shares.findLatestChangeRequest.mockResolvedValue({ quoteVersion: 1, requestedAt: now, message: 'Change title' });
    f.findCustomer.mockResolvedValueOnce({ ...customer, archivedAt: now });
    await expect(revise.execute(params)).rejects.toThrow('CUSTOMER_ARCHIVED');
    expect(f.quotes.save).not.toHaveBeenCalled();
    expect(f.shares.revokeForQuote).not.toHaveBeenCalled();

    const denied = fixture(value, { ...access, isMember: false });
    await expect(new ReviseQuoteUseCase(denied.service).execute(params)).rejects.toThrow('MEMBER_REQUIRED');
    expect(denied.quotes.findById).not.toHaveBeenCalled();
  });

  it('creates a draft with the scoped customer and rejects an unavailable or archived customer', async () => {
    const f = fixture();
    const useCase = new CreateQuoteUseCase(f.service);

    const result = await useCase.execute(actor, { title: 'New quote', customerId: 'customer' });

    expect(result).toMatchObject({
      organizationId: actor.organizationId,
      customerId: customer.id,
      status: 'DRAFT',
      version: 1,
      totalInCents: 0,
    });
    expect(f.findCustomer).toHaveBeenCalledWith('customer');

    f.findCustomer.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...customer, archivedAt: now });

    await expect(
      useCase.execute(actor, {
        title: 'New quote',
        customerId: 'other',
      }),
    ).rejects.toThrow('CUSTOMER_NOT_FOUND');
    await expect(
      useCase.execute(actor, {
        title: 'New quote',
        customerId: 'customer',
      }),
    ).rejects.toThrow('CUSTOMER_ARCHIVED');
    expect(f.quotes.create).toHaveBeenCalledTimes(1);
  });

  it('copies the catalog price rather than accepting a caller-supplied price, with integer totals', async () => {
    const f = fixture();

    const result = await new AddQuoteItemUseCase(f.service).execute(params, {
      catalogServiceId: 'catalog',
      quantity: '1.5',
    });

    expect(result).toMatchObject({ totalInCents: 14501, version: 2 });
    expect(result.items[1]).toMatchObject({
      name: 'Catalog service',
      unitAmountInCents: 3000,
      totalInCents: 4500,
    });
    expect(f.quotes.save).toHaveBeenCalledWith(asymmetric.any(Quote), 1);
  });

  it('captures product sale and cost snapshots with fractional quantities', async () => {
    const f = fixture();
    const add = new AddQuoteItemUseCase(f.service);
    const result = await add.execute(params, { catalogProductId: 'product', quantity: '2.500' });

    expect(result.items[1]).toMatchObject({
      catalogServiceId: null,
      catalogProductId: 'product',
      unit: 'METER',
      unitCostInCents: 125,
      unitAmountInCents: 250,
      totalInCents: 625,
    });
    expect(result.totalInCents).toBe(10626);
    expect(f.findCatalogProduct).toHaveBeenCalledWith('product');
    expect(f.quotes.save).toHaveBeenCalledTimes(1);
  });

  it('preserves catalog product snapshots when editing quantities and copies them to work orders', async () => {
    const value = quote();
    value.addItem(
      QuoteItem.create(
        'product-item',
        { name: 'Historical cable', unit: 'METER', quantity: '1', unitAmountInCents: 500 },
        null,
        { id: 'product', costAmountInCents: 300 },
      ),
    );
    const f = fixture(value);
    const updated = await new ReplaceQuoteItemUseCase(f.service).execute(
      { ...params, itemId: 'product-item' },
      { catalogProductId: 'product', quantity: '2.5' },
    );

    expect(updated.items[1]).toMatchObject({
      catalogProductId: 'product',
      unitCostInCents: 300,
      unitAmountInCents: 500,
      totalInCents: 1250,
    });
    expect(f.findCatalogProduct).not.toHaveBeenCalled();

    const sent = Quote.restore(updated);
    sent.markSent(now);
    const approval = fixture(sent);
    await new ApproveQuoteUseCase(approval.service).execute({ ...params, version: updated.version });

    expect(approval.workOrders.create.mock.calls[0][0].snapshot().items[1]).toMatchObject({
      catalogProductId: 'product',
      unitCostInCents: 300,
      unitAmountInCents: 500,
      totalInCents: 1250,
    });
  });

  it('preserves service prices when changing quantities', async () => {
    const value = quote();
    value.addItem(
      QuoteItem.create(
        'service-item',
        { name: 'Historical service', unit: 'SERVICE', quantity: '1', unitAmountInCents: 2000 },
        'catalog',
      ),
    );
    const f = fixture(value);
    const updated = await new ReplaceQuoteItemUseCase(f.service).execute(
      { ...params, itemId: 'service-item' },
      { catalogServiceId: 'catalog', quantity: '2' },
    );

    expect(updated.items[1]).toMatchObject({ unitAmountInCents: 2000, totalInCents: 4000 });
    expect(f.findCatalogService).not.toHaveBeenCalled();
  });

  it('rejects missing and archived products and multiple item sources', async () => {
    const f = fixture();
    const add = new AddQuoteItemUseCase(f.service);
    const input = { catalogProductId: 'product', quantity: '1' };

    f.findCatalogProduct.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 'product',
      name: 'Archived product',
      description: null,
      unit: 'UNIT',
      costAmountInCents: 100,
      amountInCents: 200,
      currency: 'brl',
      archivedAt: now,
    });
    await expect(add.execute(params, input)).rejects.toThrow('CATALOG_PRODUCT_NOT_FOUND');
    await expect(add.execute(params, input)).rejects.toThrow('CATALOG_PRODUCT_ARCHIVED');
    await expect(add.execute(params, { ...input, catalogServiceId: 'catalog' })).rejects.toThrow('INVALID_QUOTE_ITEM');
    expect(f.quotes.save).not.toHaveBeenCalled();
  });

  it('rejects ambiguous item sources, missing catalog services and stale updates without saving', async () => {
    const f = fixture();
    const add = new AddQuoteItemUseCase(f.service);

    await expect(
      add.execute(params, {
        quantity: '1',
        catalogServiceId: 'catalog',
        custom: {
          name: 'Custom service',
          unit: 'SERVICE',
          unitAmountInCents: 1,
        },
      }),
    ).rejects.toThrow('INVALID_QUOTE_ITEM');

    f.findCatalogService.mockResolvedValueOnce(null);

    await expect(
      add.execute(params, {
        quantity: '1',
        catalogServiceId: 'missing',
      }),
    ).rejects.toThrow('CATALOG_SERVICE_NOT_FOUND');
    await expect(
      new UpdateQuoteUseCase(f.service).execute({ ...params, version: 2 }, { title: 'New title' }),
    ).rejects.toThrow('QUOTE_VERSION_CONFLICT');
    expect(f.quotes.save).not.toHaveBeenCalled();
  });

  it('rechecks the customer before sending and updates the version only after a valid transition', async () => {
    const f = fixture();
    const useCase = new SendQuoteUseCase(f.service);
    f.findCustomer.mockResolvedValueOnce({ ...customer, archivedAt: now });

    await expect(useCase.execute(params)).rejects.toThrow('CUSTOMER_ARCHIVED');
    expect(f.quotes.save).not.toHaveBeenCalled();
    expect(await useCase.execute(params)).toMatchObject({ status: 'SENT', version: 2, sentAt: asymmetric.any(Date) });
  });

  it('creates the work order and rounded down payment before persisting approval', async () => {
    const value = quote();
    value.markSent(now);
    const f = fixture(value);

    const result = await new ApproveQuoteUseCase(f.service).execute(params);

    expect(result).toMatchObject({ status: 'APPROVED', version: 2 });

    const order = f.workOrders.create.mock.calls[0][0].snapshot();

    expect(order).toMatchObject({
      quoteId: 'quote',
      organizationId: 'org',
      assignedToId: 'worker',
      serviceAddress: 'Rua de teste',
      totalInCents: 10001,
    });

    const payment = f.receivables.create.mock.calls[0][0].snapshot();

    expect(payment).toMatchObject({
      workOrderId: order.id,
      kind: 'DOWN_PAYMENT',
      amountInCents: 2500,
      receivedInCents: 0,
    });
    expect(f.workOrders.create.mock.invocationCallOrder[0]).toBeLessThan(
      f.receivables.create.mock.invocationCallOrder[0],
    );
    expect(f.receivables.create.mock.invocationCallOrder[0]).toBeLessThan(f.quotes.save.mock.invocationCallOrder[0]);
  });

  it('does not persist approval if financial creation fails', async () => {
    const value = quote();
    value.markSent(now);
    const f = fixture(value);
    f.receivables.create.mockRejectedValueOnce(new Error('ledger unavailable'));

    await expect(new ApproveQuoteUseCase(f.service).execute(params)).rejects.toThrow('ledger unavailable');
    expect(f.quotes.save).not.toHaveBeenCalled();
  });

  it('keeps declined or canceled quotes from creating orders or financial entries', async () => {
    const value = quote();
    value.markSent(now);
    const f = fixture(value);

    expect(await new DeclineQuoteUseCase(f.service).execute(params)).toMatchObject({ status: 'DECLINED', version: 2 });
    expect(await new CancelQuoteUseCase(f.service).execute(params)).toMatchObject({ status: 'CANCELED', version: 2 });
    expect(f.workOrders.create).not.toHaveBeenCalled();
    expect(f.receivables.create).not.toHaveBeenCalled();
  });

  it('rejects a nonmember before loading any tenant data', async () => {
    const f = fixture(quote(), { ...access, isMember: false });

    await expect(new ApproveQuoteUseCase(f.service).execute(params)).rejects.toThrow('MEMBER_REQUIRED');
    expect(f.quotes.findById).not.toHaveBeenCalled();
    expect(f.workOrders.create).not.toHaveBeenCalled();
  });
});
