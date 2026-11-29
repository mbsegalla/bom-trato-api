import type { ProductCatalogApplicationService } from '../services/productCatalogApplicationService.service.js';
import type { CatalogProductByIdParams } from '../types/catalogProduct.types.js';

export class GetCatalogProductUseCase {
  constructor(private readonly processor: ProductCatalogApplicationService) {}

  execute(params: CatalogProductByIdParams) {
    const { productId } = params;

    return this.processor.read(params, async (context) => {
      const service = await this.processor.load(context, productId);

      return service.snapshot();
    });
  }
}
