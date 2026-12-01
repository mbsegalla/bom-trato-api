import type { CatalogProductActorParams } from './catalogProductUnitOfWork.port.js';

export interface InventoryParams extends CatalogProductActorParams {
  productId: string;
}

export interface InventorySettings {
  enabled: boolean;
  minimumInThousandths: number;
}

export interface InventoryMovementInput {
  requestId: string;
  deltaInThousandths: number;
  reason: string;
}

export interface InventoryState extends InventorySettings {
  productId: string;
  balanceInThousandths: number;
}

export interface InventoryMovementRecord extends InventoryMovementInput {
  id: string;
  productId: string;
  actorId: string;
  balanceInThousandths: number;
  createdAt: Date;
  workOrderId: string | null;
  reversalOfId: string | null;
  isReversed?: boolean;
}

export abstract class ProductInventory {
  abstract get(params: InventoryParams): Promise<InventoryState>;
  abstract configure(params: InventoryParams, input: InventorySettings): Promise<InventoryState>;
  abstract move(params: InventoryParams, input: InventoryMovementInput): Promise<InventoryMovementRecord>;
  abstract reverse(
    params: InventoryParams,
    movementId: string,
    input: { requestId: string; reason: string },
  ): Promise<InventoryMovementRecord>;
  abstract list(
    params: InventoryParams,
    page: number,
    limit: number,
  ): Promise<{ items: InventoryMovementRecord[]; page: number; hasMore: boolean }>;
}
