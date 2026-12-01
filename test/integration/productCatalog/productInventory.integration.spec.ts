import { randomUUID } from 'node:crypto';

import { expect, it } from 'vitest';

import { PrismaProductInventory } from '../../../src/modules/productCatalog/infrastructure/transactions/prismaProductInventory.js';
import type { WorkOrderItemProps } from '../../../src/modules/workOrders/domain/types/workOrder.types.js';
import { consumeWorkOrderInventory } from '../../../src/modules/workOrders/infrastructure/transactions/consumeWorkOrderInventory.js';
import { createDisposableDatabaseFixture, databaseSuite } from '../support/disposableDatabase.fixture.js';

databaseSuite('product inventory (disposable PostgreSQL)', () => {
  const db = createDisposableDatabaseFixture();

  async function product(actor: { organizationId: string; userId: string }) {
    const row = await db.prisma.catalogProduct.create({
      data: {
        organizationId: actor.organizationId,
        name: 'Fixture material',
        unit: 'METER',
        amountInCents: 1000,
        costAmountInCents: 500,
      },
    });

    db.cleanup(() => db.prisma.catalogProduct.deleteMany({ where: { id: row.id } }));
    db.cleanup(() => db.prisma.productInventory.deleteMany({ where: { productId: row.id } }));
    db.cleanup(() => db.prisma.inventoryMovement.deleteMany({ where: { productId: row.id } }));

    return { ...actor, productId: row.id };
  }

  function item(productId: string, quantityInThousandths: number): WorkOrderItemProps {
    return {
      id: randomUUID(),
      sourceQuoteItemId: randomUUID(),
      catalogProductId: productId,
      unitCostInCents: 500,
      name: 'Fixture material',
      description: null,
      unit: 'METER',
      quantityInThousandths,
      unitAmountInCents: 1000,
      totalInCents: quantityInThousandths,
      position: 0,
    };
  }

  it('persists stock movements, retries and linked reversals without changing historical rows', async () => {
    const actor = await db.tenant();
    const params = await product(actor);
    const inventory = new PrismaProductInventory(db.prisma);

    expect(await inventory.get(params)).toMatchObject({ enabled: false, balanceInThousandths: 0 });

    await inventory.configure(params, { enabled: true, minimumInThousandths: 1000 });

    const input = { requestId: randomUUID(), deltaInThousandths: 2500, reason: 'Initial stock' };
    const original = await inventory.move(params, input);

    expect(await inventory.move(params, input)).toEqual(original);
    await expect(inventory.move(params, { ...input, deltaInThousandths: 3000 })).rejects.toThrow(
      'INVENTORY_REQUEST_CONFLICT',
    );
    await expect(
      inventory.move(params, { requestId: randomUUID(), deltaInThousandths: -2501, reason: 'Invalid exit' }),
    ).rejects.toThrow('INSUFFICIENT_INVENTORY');
    await expect(inventory.configure(params, { enabled: false, minimumInThousandths: 0 })).rejects.toThrow(
      'INVENTORY_NOT_EMPTY',
    );

    const reversalInput = { requestId: randomUUID(), reason: 'Correct initial stock' };
    const reversal = await inventory.reverse(params, original.id, reversalInput);

    expect(reversal).toMatchObject({
      reversalOfId: original.id,
      deltaInThousandths: -2500,
      balanceInThousandths: 0,
    });
    expect(await inventory.reverse(params, original.id, reversalInput)).toEqual(reversal);
    await expect(inventory.reverse(params, original.id, { ...reversalInput, requestId: randomUUID() })).rejects.toThrow(
      'INVENTORY_ALREADY_REVERSED',
    );
    await expect(inventory.reverse(params, reversal.id, { ...reversalInput, requestId: randomUUID() })).rejects.toThrow(
      'INVENTORY_REVERSAL_NOT_ALLOWED',
    );

    const history = await inventory.list(params, 1, 10);

    expect(history.items).toHaveLength(2);
    expect(history.items.find((movement) => movement.id === original.id)).toMatchObject({
      deltaInThousandths: 2500,
      isReversed: true,
    });
    expect(await inventory.get(params)).toMatchObject({ balanceInThousandths: 0 });
  });

  it('isolates products and rejects a nonmember before changing stock', async () => {
    const actor = await db.tenant();
    const outsider = await db.tenant();
    const params = await product(actor);
    const inventory = new PrismaProductInventory(db.prisma);

    await expect(inventory.get({ ...outsider, productId: params.productId })).rejects.toThrow(
      'CATALOG_PRODUCT_NOT_FOUND',
    );
    await expect(
      inventory.configure({ ...params, userId: outsider.userId }, { enabled: true, minimumInThousandths: 0 }),
    ).rejects.toThrow('MEMBER_REQUIRED');
    expect(await inventory.get(params)).toMatchObject({ enabled: false, balanceInThousandths: 0 });
  });

  it('rolls back all material deductions on insufficient stock and consumes repeated products only once', async () => {
    const actor = await db.tenant();
    const first = await product(actor);
    const second = await product(actor);
    const inventory = new PrismaProductInventory(db.prisma);

    for (const params of [first, second]) {
      await inventory.configure(params, { enabled: true, minimumInThousandths: 0 });
      await inventory.move(params, { requestId: randomUUID(), deltaInThousandths: 3000, reason: 'Initial stock' });
    }

    const order = {
      id: randomUUID(),
      organizationId: actor.organizationId,
      items: [item(first.productId, 1000), item(first.productId, 500), item(second.productId, 4000)],
    };

    await expect(
      db.prisma.$transaction((tx) => consumeWorkOrderInventory(tx, actor, order)),
    ).rejects.toThrow('WORK_ORDER_INSUFFICIENT_INVENTORY');
    expect(await inventory.get(first)).toMatchObject({ balanceInThousandths: 3000 });
    expect(await inventory.get(second)).toMatchObject({ balanceInThousandths: 3000 });
    expect(await db.prisma.inventoryMovement.count({ where: { workOrderId: order.id } })).toBe(0);

    order.items[2] = item(second.productId, 1000);

    await db.prisma.$transaction((tx) => consumeWorkOrderInventory(tx, actor, order));
    await db.prisma.$transaction((tx) => consumeWorkOrderInventory(tx, actor, order));

    expect(await inventory.get(first)).toMatchObject({ balanceInThousandths: 1500 });
    expect(await inventory.get(second)).toMatchObject({ balanceInThousandths: 2000 });
    expect(await db.prisma.inventoryMovement.count({ where: { workOrderId: order.id } })).toBe(2);

    const movement = await db.prisma.inventoryMovement.findFirstOrThrow({
      where: { productId: first.productId, workOrderId: order.id },
    });

    await expect(
      inventory.reverse(first, movement.id, { requestId: randomUUID(), reason: 'Invalid automatic reversal' }),
    ).rejects.toThrow('INVENTORY_REVERSAL_NOT_ALLOWED');
  });
});
