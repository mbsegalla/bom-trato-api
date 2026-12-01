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
  type InventoryMovementInput,
  type InventoryParams,
  type InventorySettings,
  ProductInventory,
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
          previous.reversalOfId !== null ||
          previous.workOrderId !== null ||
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

  reverse(params: InventoryParams, movementId: string, input: { requestId: string; reason: string }) {
    return this.execute(params, 'write', async (db, archived) => {
      const reason = input.reason.trim();

      if (reason.length < 3 || reason.length > 500) {
        throw new CatalogProductError('INVALID_INVENTORY_REASON');
      }

      const original = await db.inventoryMovement.findFirst({
        where: { id: movementId, productId: params.productId },
      });

      if (original === null) {
        throw new CatalogProductError('INVENTORY_MOVEMENT_NOT_FOUND');
      }

      if (original.workOrderId !== null || original.reversalOfId !== null) {
        throw new CatalogProductError('INVENTORY_REVERSAL_NOT_ALLOWED');
      }

      const replay = await db.inventoryMovement.findUnique({
        where: { productId_requestId: { productId: params.productId, requestId: input.requestId } },
      });

      if (replay !== null) {
        if (replay.reversalOfId !== original.id || replay.actorId !== params.userId || replay.reason !== reason) {
          throw new CatalogProductError('INVENTORY_REQUEST_CONFLICT');
        }

        return replay;
      }

      const reversed = await db.inventoryMovement.findUnique({ where: { reversalOfId: original.id } });

      if (reversed !== null) {
        throw new CatalogProductError('INVENTORY_ALREADY_REVERSED');
      }

      const current = await db.productInventory.findUnique({ where: { productId: params.productId } });

      if (current === null || !current.enabled) {
        throw new CatalogProductError('INVENTORY_DISABLED');
      }

      const deltaInThousandths = -original.deltaInThousandths;

      if (archived && deltaInThousandths > 0) {
        throw new CatalogProductError('CATALOG_PRODUCT_ARCHIVED');
      }

      const balanceInThousandths = applyInventoryDelta(current.balanceInThousandths, deltaInThousandths);

      await db.productInventory.update({
        where: { productId: params.productId },
        data: { balanceInThousandths },
      });

      return db.inventoryMovement.create({
        data: {
          productId: params.productId,
          actorId: params.userId,
          requestId: input.requestId,
          reversalOfId: original.id,
          deltaInThousandths,
          balanceInThousandths,
          reason,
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

      const items = rows.slice(0, limit);

      const reversals = await db.inventoryMovement.findMany({
        where: { productId: params.productId, reversalOfId: { in: items.map((item) => item.id) } },
        select: { reversalOfId: true },
      });

      const reversedIds = new Set<string>();

      for (const reversal of reversals) {
        const reversalOfId: unknown = reversal.reversalOfId;

        if (typeof reversalOfId === 'string') {
          reversedIds.add(reversalOfId);
        }
      }

      return {
        items: items.map((item) => ({ ...item, isReversed: reversedIds.has(item.id) })),
        page,
        hasMore: rows.length > limit,
      };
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
