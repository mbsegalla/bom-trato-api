import type { Page, PageParams } from '../../../../shared/types/page.types.js';

export const catalogProductStatuses = ['ACTIVE', 'ARCHIVED', 'ALL'] as const;

export interface CatalogProductPageParams extends PageParams {
  search?: string;
  status: (typeof catalogProductStatuses)[number];
}

export type CatalogProductPage<T> = Page<T>;
