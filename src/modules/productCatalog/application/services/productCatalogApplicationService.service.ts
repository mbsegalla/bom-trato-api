import { OrganizationAccessPolicy } from '../../../organizations/domain/policies/organizationAccess.policy.js';
import { CatalogProduct } from '../../domain/entities/catalogProduct.entity.js';
import { CatalogProductError } from '../../domain/errors/catalogProduct.error.js';
import type {
  CatalogProductActorParams,
  CatalogProductReadContext,
  CatalogProductTransaction,
  CatalogProductUnitOfWork,
} from '../ports/catalogProductUnitOfWork.port.js';

export class ProductCatalogApplicationService {
  constructor(private readonly unitOfWork: CatalogProductUnitOfWork) {}

  read<T>(
    params: CatalogProductActorParams,
    operation: (context: CatalogProductReadContext) => Promise<T>,
  ): Promise<T> {
    return this.unitOfWork.read(params, (context) => {
      OrganizationAccessPolicy.assertCanOperate(context.access, (code) => new CatalogProductError(code));

      return operation(context);
    });
  }

  run<T>(params: CatalogProductActorParams, operation: (tx: CatalogProductTransaction) => Promise<T>): Promise<T> {
    return this.unitOfWork.run(params, (tx) => {
      OrganizationAccessPolicy.assertCanOperate(tx.access, (code) => new CatalogProductError(code));

      return operation(tx);
    });
  }

  async load(context: CatalogProductReadContext, id: string): Promise<CatalogProduct> {
    const state = await context.catalogProducts.findById(id);

    if (state === null) {
      throw new CatalogProductError('CATALOG_PRODUCT_NOT_FOUND');
    }

    return CatalogProduct.restore(state);
  }
}
