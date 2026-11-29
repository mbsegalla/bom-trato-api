import { randomUUID } from 'node:crypto';

import type { CatalogProductDetails } from '../../domain/entities/catalogProduct.entity.js';
import { CatalogProduct } from '../../domain/entities/catalogProduct.entity.js';
import type { CatalogProductActorParams } from '../ports/catalogProductUnitOfWork.port.js';
import type { ProductCatalogApplicationService } from '../services/productCatalogApplicationService.service.js';

export class CreateCatalogProductUseCase {
  constructor(private readonly processor: ProductCatalogApplicationService) {}

  execute(params: CatalogProductActorParams, details: CatalogProductDetails) {
    const { organizationId } = params;

    return this.processor.run(params, async (tx) => {
      const catalogProduct = CatalogProduct.create(
        {
          ...details,
          id: randomUUID(),
          organizationId,
        },
        new Date(),
      );

      await tx.catalogProducts.create(catalogProduct);

      return catalogProduct.snapshot();
    });
  }
}
