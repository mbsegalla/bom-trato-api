import type { CatalogProductPageParams } from '../../domain/types/catalogProduct.types.js';
import type { CatalogProductActorParams } from '../ports/catalogProductUnitOfWork.port.js';
import type { ProductCatalogApplicationService } from '../services/productCatalogApplicationService.service.js';

export class ListCatalogProductsUseCase {
  constructor(private readonly processor: ProductCatalogApplicationService) {}

  execute(params: CatalogProductActorParams, page: CatalogProductPageParams) {
    return this.processor.read(params, (context) => context.catalogProducts.list(page));
  }
}
