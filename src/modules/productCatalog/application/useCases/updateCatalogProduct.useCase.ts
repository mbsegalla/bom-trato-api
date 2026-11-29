import type { CatalogProductDetails } from '../../domain/entities/catalogProduct.entity.js';
import type { ProductCatalogApplicationService } from '../services/productCatalogApplicationService.service.js';
import type { CatalogProductByIdParams } from '../types/catalogProduct.types.js';

export class UpdateCatalogProductUseCase {
  constructor(private readonly processor: ProductCatalogApplicationService) {}

  execute(params: CatalogProductByIdParams, details: Partial<CatalogProductDetails>) {
    return this.processor.run(params, async (tx) => {
      const catalogProduct = await this.processor.load(tx, params.productId);

      catalogProduct.update(details, new Date());

      await tx.catalogProducts.save(catalogProduct);

      return catalogProduct.snapshot();
    });
  }
}
