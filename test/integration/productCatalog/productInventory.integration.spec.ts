import { randomUUID } from 'node:crypto';

import { expect, it } from 'vitest';

import { ProductCatalogApplicationService } from '../../../src/modules/productCatalog/application/services/productCatalogApplicationService.service.js';
import { UpdateCatalogProductUseCase } from '../../../src/modules/productCatalog/application/useCases/updateCatalogProduct.useCase.js';
import { PrismaCatalogProductUnitOfWork } from '../../../src/modules/productCatalog/infrastructure/transactions/prismaCatalogProductUnitOfWork.js';
import { PrismaProductInventory } from '../../../src/modules/productCatalog/infrastructure/transactions/prismaProductInventory.js';
import type { WorkOrderItemProps } from '../../../src/modules/workOrders/domain/types/workOrder.types.js';
import { consumeWorkOrderInventory } from '../../../src/modules/workOrders/infrastructure/transactions/consumeWorkOrderInventory.js';
import { createDisposableDatabaseFixture, databaseSuite } from '../support/disposableDatabase.fixture.js';
import { createWorkOrderFixture } from '../workOrders/support/workOrder.fixture.js';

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
    const conflictingInput = { ...input, deltaInThousandths: 3000 };

    await expect(inventory.move(params, conflictingInput)).rejects.toThrow('INVENTORY_REQUEST_CONFLICT');
    const invalidExit = { requestId: randomUUID(), deltaInThousandths: -2501, reason: 'Invalid exit' };

    await expect(inventory.move(params, invalidExit)).rejects.toThrow('INSUFFICIENT_INVENTORY');
    const disabledSettings = { enabled: false, minimumInThousandths: 0 };

    await expect(inventory.configure(params, disabledSettings)).rejects.toThrow('INVENTORY_NOT_EMPTY');

    const reversalInput = { requestId: randomUUID(), reason: 'Correct initial stock' };
    const reversal = await inventory.reverse(params, original.id, reversalInput);

    expect(reversal).toMatchObject({
      reversalOfId: original.id,
      deltaInThousandths: -2500,
      balanceInThousandths: 0,
    });
    expect(await inventory.reverse(params, original.id, reversalInput)).toEqual(reversal);
    const duplicateReversal = { ...reversalInput, requestId: randomUUID() };

    await expect(inventory.reverse(params, original.id, duplicateReversal)).rejects.toThrow('INVENTORY_ALREADY_REVERSED');

    const nestedReversal = { ...reversalInput, requestId: randomUUID() };

    await expect(inventory.reverse(params, reversal.id, nestedReversal)).rejects.toThrow('INVENTORY_REVERSAL_NOT_ALLOWED');

    const history = await inventory.list(params, 1, 10);

    expect(history.items).toHaveLength(2);
    expect(history.items.find((movement) => movement.id === original.id)).toMatchObject({
      deltaInThousandths: 2500,
      isReversed: true,
    });
    expect(await inventory.get(params)).toMatchObject({ balanceInThousandths: 0 });
  });

  it('locks the unit once stock is configured while preserving price edits', async () => {
    const actor = await db.tenant();
    const params = await product(actor);
    const inventory = new PrismaProductInventory(db.prisma);
    const update = new UpdateCatalogProductUseCase(
      new ProductCatalogApplicationService(new PrismaCatalogProductUnitOfWork(db.prisma)),
    );

    expect(await update.execute(params, { unit: 'LITER' })).toMatchObject({ unit: 'LITER' });
    await inventory.configure(params, { enabled: true, minimumInThousandths: 0 });
    await inventory.configure(params, { enabled: false, minimumInThousandths: 0 });

    await expect(update.execute(params, { unit: 'METER' })).rejects.toThrow('CATALOG_PRODUCT_UNIT_LOCKED');
    expect(await update.execute(params, { amountInCents: 1500 })).toMatchObject({
      unit: 'LITER',
      amountInCents: 1500,
    });
  });

  it('locks the unit of a quoted product even without stock control', async () => {
    const { actor, order } = await createWorkOrderFixture(db);
    const params = await product(actor);
    const update = new UpdateCatalogProductUseCase(
      new ProductCatalogApplicationService(new PrismaCatalogProductUnitOfWork(db.prisma)),
    );
    const quoted = await db.prisma.quoteItem.create({
      data: {
        quoteId: order.quoteId,
        catalogProductId: params.productId,
        unitCostInCents: 500,
        name: 'Quoted material',
        unit: 'METER',
        quantityInThousandths: 1000,
        unitAmountInCents: 1000,
        totalInCents: 1000,
        position: 0,
      },
    });
    db.cleanup(() => db.prisma.quoteItem.deleteMany({ where: { id: quoted.id } }));

    await expect(update.execute(params, { unit: 'PACKAGE' })).rejects.toThrow('CATALOG_PRODUCT_UNIT_LOCKED');
    expect(await update.execute(params, { costAmountInCents: 600 })).toMatchObject({
      unit: 'METER',
      costAmountInCents: 600,
    });
  });

  it('rejects historical unit mismatches before deducting any materials', async () => {
    const actor = await db.tenant();
    const params = await product(actor);
    const inventory = new PrismaProductInventory(db.prisma);

    await inventory.configure(params, { enabled: true, minimumInThousandths: 0 });
    await inventory.move(params, { requestId: randomUUID(), deltaInThousandths: 3000, reason: 'Initial stock' });

    const order = {
      id: randomUUID(),
      organizationId: actor.organizationId,
      items: [item(params.productId, 1000), { ...item(params.productId, 500), unit: 'PACKAGE' as const }],
    };

    const deduction = db.prisma.$transaction((tx) => consumeWorkOrderInventory(tx, actor, order));

    await expect(deduction).rejects.toThrow('WORK_ORDER_INVENTORY_UNIT_MISMATCH');
    expect(await inventory.get(params)).toMatchObject({ balanceInThousandths: 3000 });
    expect(await db.prisma.inventoryMovement.count({ where: { workOrderId: order.id } })).toBe(0);
  });

  it('serializes concurrent exits without allowing negative balances', async () => {
    const actor = await db.tenant();
    const params = await product(actor);
    const inventory = new PrismaProductInventory(db.prisma);

    await inventory.configure(params, { enabled: true, minimumInThousandths: 0 });
    await inventory.move(params, { requestId: randomUUID(), deltaInThousandths: 1000, reason: 'Initial stock' });

    const attempts = await Promise.allSettled([
      inventory.move(params, { requestId: randomUUID(), deltaInThousandths: -700, reason: 'First exit' }),
      inventory.move(params, { requestId: randomUUID(), deltaInThousandths: -700, reason: 'Second exit' }),
    ]);

    expect(attempts.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(attempts.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(await inventory.get(params)).toMatchObject({ balanceInThousandths: 300 });
    expect((await inventory.list(params, 1, 10)).items).toHaveLength(2);
  });

  it('isolates products and rejects a nonmember before changing stock', async () => {
    const actor = await db.tenant();
    const outsider = await db.tenant();
    const params = await product(actor);
    const inventory = new PrismaProductInventory(db.prisma);

    const foreignProduct = { ...outsider, productId: params.productId };

    await expect(inventory.get(foreignProduct)).rejects.toThrow('CATALOG_PRODUCT_NOT_FOUND');

    const nonmember = { ...params, userId: outsider.userId };
    const settings = { enabled: true, minimumInThousandths: 0 };

    await expect(inventory.configure(nonmember, settings)).rejects.toThrow('MEMBER_REQUIRED');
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

    const deduction = db.prisma.$transaction((tx) => consumeWorkOrderInventory(tx, actor, order));

    await expect(deduction).rejects.toThrow('WORK_ORDER_INSUFFICIENT_INVENTORY');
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

    const reversalInput = { requestId: randomUUID(), reason: 'Invalid automatic reversal' };

    await expect(inventory.reverse(first, movement.id, reversalInput)).rejects.toThrow('INVENTORY_REVERSAL_NOT_ALLOWED');
  });
});
