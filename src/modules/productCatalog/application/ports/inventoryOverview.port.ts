import type { ProductUnit } from '../../../../generated/prisma/enums.js';

import type { CatalogProductActorParams } from './catalogProductUnitOfWork.port.js';

export const inventoryFilters = ['ALL', 'REPLENISH', 'UNTRACKED', 'ARCHIVED'] as const;
export type InventoryFilter = (typeof inventoryFilters)[number];

export interface InventoryOverviewParams {
  page: number;
  limit: number;
  filter: InventoryFilter;
}

export interface InventoryOverviewItem {
  productId: string;
  name: string;
  sku: string | null;
  unit: ProductUnit;
  enabled: boolean;
  archived: boolean;
  balanceInThousandths: number;
  minimumInThousandths: number;
}

export interface InventoryOverviewSummary {
  tracked: number;
  replenishment: number;
  outOfStock: number;
  untracked: number;
  archived: number;
  currentCostInCents: string;
}

export interface MaterialProfitabilitySummary {
  from: Date;
  to: Date;
  completedOrders: number;
  knownItems: number;
  unknownItems: number;
  salesInCents: string;
  costInCents: string;
  contributionInCents: string;
}

export abstract class InventoryOverview {
  abstract get(
    actor: CatalogProductActorParams,
    params: InventoryOverviewParams,
  ): Promise<{
    summary: InventoryOverviewSummary;
    profitability: MaterialProfitabilitySummary;
    items: InventoryOverviewItem[];
    page: number;
    hasMore: boolean;
  }>;
}
