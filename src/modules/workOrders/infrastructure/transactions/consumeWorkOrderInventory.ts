import { randomUUID } from 'node:crypto';

import type { Prisma } from '../../../../generated/prisma/client.js';
import type { WorkOrderActorParams } from '../../application/ports/workOrderUnitOfWork.port.js';
import { WorkOrderError } from '../../domain/errors/workOrder.error.js';
import type { WorkOrderProps } from '../../domain/types/workOrder.types.js';

export async function consumeWorkOrderInventory(
  db: Prisma.TransactionClient,
  params: WorkOrderActorParams,
  order: Pick<WorkOrderProps, 'id' | 'organizationId' | 'items'>,
): Promise<void> {
  if (order.organizationId !== params.organizationId) {
    throw new WorkOrderError('WORK_ORDER_NOT_FOUND');
  }

  const quantities = new Map<string, { quantity: number; units: Set<string> }>();

  for (const item of order.items) {
    if (item.catalogProductId === null || item.catalogProductId === undefined) {
      continue;
    }

    const material = quantities.get(item.catalogProductId) ?? { quantity: 0, units: new Set<string>() };

    material.quantity += item.quantityInThousandths;
    material.units.add(item.unit);
    quantities.set(item.catalogProductId, material);
  }

  for (const [productId, { quantity, units }] of quantities) {
    const inventory = await db.productInventory.findFirst({
      where: { productId, enabled: true, product: { organizationId: params.organizationId } },
      include: { product: { select: { unit: true } } },
    });

    if (inventory === null) {
      continue;
    }

    if (units.size !== 1 || !units.has(inventory.product.unit)) {
      throw new WorkOrderError('WORK_ORDER_INVENTORY_UNIT_MISMATCH');
    }

    const previous = await db.inventoryMovement.findFirst({
      where: { productId, workOrderId: order.id },
    });

    if (previous !== null) {
      if (previous.deltaInThousandths !== -quantity) {
        throw new WorkOrderError('WORK_ORDER_INSUFFICIENT_INVENTORY');
      }

      continue;
    }

    if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > inventory.balanceInThousandths) {
      throw new WorkOrderError('WORK_ORDER_INSUFFICIENT_INVENTORY');
    }

    const balanceInThousandths = inventory.balanceInThousandths - quantity;

    await db.productInventory.update({
      where: { productId },
      data: { balanceInThousandths },
    });

    await db.inventoryMovement.create({
      data: {
        productId,
        workOrderId: order.id,
        actorId: params.userId,
        requestId: randomUUID(),
        deltaInThousandths: -quantity,
        balanceInThousandths,
        reason: 'Consumo de materiais na conclusao da ordem de servico',
      },
    });
  }
}
