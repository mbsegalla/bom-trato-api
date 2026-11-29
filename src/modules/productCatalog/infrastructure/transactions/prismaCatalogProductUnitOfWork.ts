import { Injectable } from '@nestjs/common';

import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { readOrganizationAccess } from '../../../organizations/infrastructure/access/prismaOrganizationAccess.js';
import {
  organizationTransaction,
  OrganizationTransactionMode,
} from '../../../organizations/infrastructure/transactions/organizationTransaction.js';
import type {
  CatalogProductActorParams,
  CatalogProductReadContext,
  CatalogProductTransaction,
} from '../../application/ports/catalogProductUnitOfWork.port.js';
import { CatalogProductUnitOfWork } from '../../application/ports/catalogProductUnitOfWork.port.js';
import { CatalogProductError } from '../../domain/errors/catalogProduct.error.js';
import { PrismaCatalogProductRepository } from '../repositories/prismaCatalogProduct.repository.js';

@Injectable()
export class PrismaCatalogProductUnitOfWork extends CatalogProductUnitOfWork {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  read<T>(
    params: CatalogProductActorParams,
    operation: (context: CatalogProductReadContext) => Promise<T>,
  ): Promise<T> {
    return this.execute('read', params, operation);
  }

  run<T>(params: CatalogProductActorParams, operation: (tx: CatalogProductTransaction) => Promise<T>): Promise<T> {
    return this.execute('write', params, operation);
  }

  private execute<T>(
    mode: OrganizationTransactionMode,
    params: CatalogProductActorParams,
    operation: (tx: CatalogProductTransaction) => Promise<T>,
  ): Promise<T> {
    return organizationTransaction(
      this.prisma,
      params.organizationId,
      mode,
      async (db) => operation(await this.createContext(db, params)),
      {
        notFound: () => new CatalogProductError('ORGANIZATION_NOT_FOUND'),
        busy: () => new CatalogProductError('CATALOG_BUSY'),
      },
    );
  }

  private async createContext(
    db: Prisma.TransactionClient,
    params: CatalogProductActorParams,
  ): Promise<CatalogProductTransaction> {
    return {
      catalogProducts: new PrismaCatalogProductRepository(db, params.organizationId),
      access: await readOrganizationAccess(db, params),
    };
  }
}
