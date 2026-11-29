import type { ProductCatalogApplicationService } from '../services/productCatalogApplicationService.service.js';
import type { CatalogProductByIdParams } from '../types/catalogProduct.types.js';

export class RestoreCatalogProductUseCase {
  constructor(private readonly processor: ProductCatalogApplicationService) {}

  execute(params: CatalogProductByIdParams) {
    const { productId } = params;

    return this.processor.run(params, async (tx) => {
      const catalogProduct = await this.processor.load(tx, productId);

      catalogProduct.unarchive(new Date());

      await tx.catalogProducts.save(catalogProduct);

      return catalogProduct.snapshot();
    });
  }
}
