import type { CatalogProduct, CatalogProductProps } from '../entities/catalogProduct.entity.js';
import type { CatalogProductPage, CatalogProductPageParams } from '../types/catalogProduct.types.js';

export abstract class CatalogProductRepository {
  abstract create(catalogProduct: CatalogProduct): Promise<void>;
  abstract findById(id: string): Promise<CatalogProductProps | null>;
  abstract list(params: CatalogProductPageParams): Promise<CatalogProductPage<CatalogProductProps>>;
  abstract save(catalogProduct: CatalogProduct): Promise<void>;
}
