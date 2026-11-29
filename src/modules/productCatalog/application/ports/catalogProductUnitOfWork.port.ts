import type { OrganizationAccessContext } from '../../../organizations/domain/policies/organizationAccess.policy.js';
import type { CatalogProductRepository } from '../../domain/repositories/catalogProduct.repository.js';

export interface CatalogProductActorParams {
  organizationId: string;
  userId: string;
}

export interface CatalogProductReadContext {
  readonly catalogProducts: Pick<CatalogProductRepository, 'findById' | 'list'>;
  readonly access: OrganizationAccessContext;
}

export interface CatalogProductTransaction {
  readonly catalogProducts: CatalogProductRepository;
  readonly access: OrganizationAccessContext;
}

export abstract class CatalogProductUnitOfWork {
  abstract read<T>(
    params: CatalogProductActorParams,
    operation: (context: CatalogProductReadContext) => Promise<T>,
  ): Promise<T>;
  abstract run<T>(
    params: CatalogProductActorParams,
    operation: (tx: CatalogProductTransaction) => Promise<T>,
  ): Promise<T>;
}
