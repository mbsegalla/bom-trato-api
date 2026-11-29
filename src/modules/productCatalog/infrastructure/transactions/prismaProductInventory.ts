import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { OrganizationAccessPolicy } from '../../../organizations/domain/policies/organizationAccess.policy.js';
import { readOrganizationAccess } from '../../../organizations/infrastructure/access/prismaOrganizationAccess.js';
import {
  organizationTransaction,
  type OrganizationTransactionMode,
} from '../../../organizations/infrastructure/transactions/organizationTransaction.js';
import {
  ProductInventory,
  type InventoryMovementInput,
  type InventoryParams,
  type InventorySettings,
} from '../../application/ports/productInventory.port.js';
import { CatalogProductError } from '../../domain/errors/catalogProduct.error.js';
import { applyInventoryDelta } from '../../domain/policies/inventoryBalance.policy.js';

@Injectable()
export class PrismaProductInventory extends ProductInventory {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  get(params: InventoryParams) {
    return this.execute(params, 'read', async (db) => {
      return (
        (await db.productInventory.findUnique({ where: { productId: params.productId } })) ?? {
          productId: params.productId,
          enabled: false,
          balanceInThousandths: 0,
          minimumInThousandths: 0,
        }
      );
    });
  }

  configure(params: InventoryParams, input: InventorySettings) {
    return this.execute(params, 'write', async (db, archived) => {
      if (archived) {
        throw new CatalogProductError('CATALOG_PRODUCT_ARCHIVED');
      }

      if (
        !Number.isSafeInteger(input.minimumInThousandths) ||
        input.minimumInThousandths < 0 ||
        input.minimumInThousandths > 2147483647
      ) {
        throw new CatalogProductError('INVALID_INVENTORY_QUANTITY');
      }

      const current = await db.productInventory.findUnique({ where: { productId: params.productId } });

      if (!input.enabled && current !== null && current.balanceInThousandths !== 0) {
        throw new CatalogProductError('INVENTORY_NOT_EMPTY');
      }

      return db.productInventory.upsert({
        where: { productId: params.productId },
        create: { productId: params.productId, ...input },
        update: input,
      });
    });
  }

  move(params: InventoryParams, input: InventoryMovementInput) {
    return this.execute(params, 'write', async (db, archived) => {
      const reason = input.reason.trim();

      if (reason.length < 3 || reason.length > 500) {
        throw new CatalogProductError('INVALID_INVENTORY_REASON');
      }

      const previous = await db.inventoryMovement.findUnique({
        where: { productId_requestId: { productId: params.productId, requestId: input.requestId } },
      });

      if (previous !== null) {
        if (
          previous.deltaInThousandths !== input.deltaInThousandths ||
          previous.reason !== reason ||
          previous.actorId !== params.userId
        ) {
          throw new CatalogProductError('INVENTORY_REQUEST_CONFLICT');
        }

        return previous;
      }

      const current = await db.productInventory.findUnique({ where: { productId: params.productId } });

      if (current === null || !current.enabled) {
        throw new CatalogProductError('INVENTORY_DISABLED');
      }

      if (archived && input.deltaInThousandths > 0) {
        throw new CatalogProductError('CATALOG_PRODUCT_ARCHIVED');
      }

      const balanceInThousandths = applyInventoryDelta(current.balanceInThousandths, input.deltaInThousandths);

      await db.productInventory.update({
        where: { productId: params.productId },
        data: { balanceInThousandths },
      });

      return db.inventoryMovement.create({
        data: {
          productId: params.productId,
          actorId: params.userId,
          requestId: input.requestId,
          deltaInThousandths: input.deltaInThousandths,
          reason,
          balanceInThousandths,
        },
      });
    });
  }

  list(params: InventoryParams, page: number, limit: number) {
    return this.execute(params, 'read', async (db) => {
      const rows = await db.inventoryMovement.findMany({
        where: { productId: params.productId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit + 1,
      });

      return { items: rows.slice(0, limit), page, hasMore: rows.length > limit };
    });
  }

  private execute<T>(
    params: InventoryParams,
    mode: OrganizationTransactionMode,
    operation: (db: Prisma.TransactionClient, archived: boolean) => Promise<T>,
  ): Promise<T> {
    return organizationTransaction(
      this.prisma,
      params.organizationId,
      mode,
      async (db) => {
        const access = await readOrganizationAccess(db, params);

        OrganizationAccessPolicy.assertCanOperate(access, (code) => new CatalogProductError(code));

        const product = await db.catalogProduct.findFirst({
          where: { id: params.productId, organizationId: params.organizationId },
          select: { archivedAt: true },
        });

        if (product === null) {
          throw new CatalogProductError('CATALOG_PRODUCT_NOT_FOUND');
        }

        return operation(db, product.archivedAt !== null);
      },
      {
        notFound: () => new CatalogProductError('ORGANIZATION_NOT_FOUND'),
        busy: () => new CatalogProductError('CATALOG_BUSY'),
      },
    );
  }
}
