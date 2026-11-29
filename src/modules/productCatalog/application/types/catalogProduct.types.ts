import type { CatalogProductActorParams } from '../ports/catalogProductUnitOfWork.port.js';

export interface CatalogProductByIdParams extends CatalogProductActorParams {
  productId: string;
}
