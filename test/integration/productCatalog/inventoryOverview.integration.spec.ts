import { randomUUID } from 'node:crypto';

import { expect, it } from 'vitest';

import { PrismaInventoryOverview } from '../../../src/modules/productCatalog/infrastructure/transactions/prismaInventoryOverview.js';
import { PrismaProductInventory } from '../../../src/modules/productCatalog/infrastructure/transactions/prismaProductInventory.js';
import { createDisposableDatabaseFixture, databaseSuite } from '../support/disposableDatabase.fixture.js';
import { createWorkOrderFixture } from '../workOrders/support/workOrder.fixture.js';

databaseSuite('inventory overview (disposable PostgreSQL)', () => {
  const db = createDisposableDatabaseFixture();

  async function product(actor: { organizationId: string; userId: string }, name: string) {
    const row = await db.prisma.catalogProduct.create({
      data: {
        organizationId: actor.organizationId,
        name,
        unit: 'METER',
        amountInCents: 250,
        costAmountInCents: 125,
      },
    });
    db.cleanup(() => db.prisma.catalogProduct.deleteMany({ where: { id: row.id } }));
    db.cleanup(() => db.prisma.productInventory.deleteMany({ where: { productId: row.id } }));
    db.cleanup(() => db.prisma.inventoryMovement.deleteMany({ where: { productId: row.id } }));

    return { ...actor, productId: row.id };
  }

  it('returns global counts independently of pagination and uses historical costs for completed orders', async () => {
    const { actor, order } = await createWorkOrderFixture(db);
    const other = await createWorkOrderFixture(db);
    const a = await product(actor, 'A material');
    const b = await product(actor, 'B material');
    const c = await product(actor, 'C material');
    const archived = await product(actor, 'D archived');
    const foreign = await product(other.actor, 'Foreign material');
    const inventory = new PrismaProductInventory(db.prisma);
    const overview = new PrismaInventoryOverview(db.prisma);

    for (const params of [a, b, archived, foreign]) {
      await inventory.configure(params, { enabled: true, minimumInThousandths: 3000 });
    }

    await inventory.move(a, { requestId: randomUUID(), deltaInThousandths: 2500, reason: 'Initial stock' });
    await inventory.move(archived, { requestId: randomUUID(), deltaInThousandths: 1000, reason: 'Initial stock' });
    await inventory.move(foreign, { requestId: randomUUID(), deltaInThousandths: 9000, reason: 'Foreign stock' });
    await db.prisma.catalogProduct.update({ where: { id: archived.productId }, data: { archivedAt: new Date() } });

    const material = {
      sourceQuoteItemId: randomUUID(),
      name: 'Historical material',
      unit: 'METER' as const,
      quantityInThousandths: 2500,
      unitAmountInCents: 250,
      totalInCents: 625,
      position: 0,
      catalogProductId: a.productId,
      unitCostInCents: 125,
    };

    await db.prisma.workOrderItem.createMany({
      data: [
        { ...material, workOrderId: order.id },
        {
          ...material,
          workOrderId: order.id,
          sourceQuoteItemId: randomUUID(),
          name: 'Service without cost',
          catalogProductId: null,
          unitCostInCents: null,
          position: 1,
        },
        { ...material, workOrderId: other.order.id, catalogProductId: foreign.productId },
      ],
    });

    const all = await overview.get(actor, { page: 1, limit: 1, filter: 'ALL' });

    expect(all.summary).toEqual({
      tracked: 2,
      replenishment: 2,
      outOfStock: 1,
      untracked: 1,
      archived: 1,
      currentCostInCents: '438',
    });
    expect(all.items.map((item) => item.productId)).toEqual([a.productId]);
    expect(all.hasMore).toBe(true);
    expect(all.profitability).toMatchObject({
      completedOrders: 1,
      knownItems: 1,
      unknownItems: 1,
      salesInCents: '625',
      costInCents: '313',
      contributionInCents: '312',
    });

    const replenishment = await overview.get(actor, { page: 1, limit: 10, filter: 'REPLENISH' });

    expect(replenishment.items.map((item) => item.productId)).toEqual([a.productId, b.productId]);

    const untracked = await overview.get(actor, { page: 1, limit: 10, filter: 'UNTRACKED' });

    expect(untracked.items.map((item) => item.productId)).toEqual([c.productId]);

    const archivedStock = await overview.get(actor, { page: 1, limit: 10, filter: 'ARCHIVED' });

    expect(archivedStock.items.map((item) => item.productId)).toEqual([archived.productId]);

    await db.prisma.workOrder.update({
      where: { id: order.id },
      data: { completedAt: new Date(Date.now() - 31 * 86_400_000) },
    });

    expect((await overview.get(actor, { page: 1, limit: 10, filter: 'ALL' })).profitability).toMatchObject({
      completedOrders: 0,
      knownItems: 0,
      unknownItems: 0,
      contributionInCents: '0',
    });
    await expect(
      overview.get({ ...actor, userId: other.actor.userId }, { page: 1, limit: 10, filter: 'ALL' }),
    ).rejects.toThrow('MEMBER_REQUIRED');
  });
});
