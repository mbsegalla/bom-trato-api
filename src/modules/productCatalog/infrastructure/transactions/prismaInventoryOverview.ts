import { Injectable } from '@nestjs/common';

import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { OrganizationAccessPolicy } from '../../../organizations/domain/policies/organizationAccess.policy.js';
import { readOrganizationAccess } from '../../../organizations/infrastructure/access/prismaOrganizationAccess.js';
import { organizationTransaction } from '../../../organizations/infrastructure/transactions/organizationTransaction.js';
import type { CatalogProductActorParams } from '../../application/ports/catalogProductUnitOfWork.port.js';
import {
  InventoryOverview,
  type InventoryOverviewItem,
  type InventoryOverviewParams,
  type InventoryOverviewSummary,
  type MaterialProfitabilitySummary,
} from '../../application/ports/inventoryOverview.port.js';
import { CatalogProductError } from '../../domain/errors/catalogProduct.error.js';

@Injectable()
export class PrismaInventoryOverview extends InventoryOverview {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  get(actor: CatalogProductActorParams, params: InventoryOverviewParams) {
    return organizationTransaction(
      this.prisma,
      actor.organizationId,
      'read',
      async (db) => {
        OrganizationAccessPolicy.assertCanOperate(
          await readOrganizationAccess(db, actor),
          (code) => new CatalogProductError(code),
        );

        const { page, limit, filter } = params;
        const scope = Prisma.sql`
          FROM "CatalogProduct" p
          LEFT JOIN "ProductInventory" i ON i."productId" = p."id"
          WHERE p."organizationId" = ${actor.organizationId}::uuid
        `;
        const active = Prisma.sql`p."archivedAt" IS NULL`;
        const tracked = Prisma.sql`COALESCE(i."enabled", false)`;
        const low = Prisma.sql`i."balanceInThousandths" <= i."minimumInThousandths"`;
        const filters = {
          ALL: Prisma.sql`AND (${active} OR ${tracked})`,
          REPLENISH: Prisma.sql`AND ${active} AND ${tracked} AND ${low}`,
          UNTRACKED: Prisma.sql`AND ${active} AND NOT ${tracked}`,
          ARCHIVED: Prisma.sql`AND NOT (${active}) AND ${tracked}`,
        };

        const [summary] = await db.$queryRaw<InventoryOverviewSummary[]>`
          SELECT
            COUNT(*) FILTER (WHERE ${active} AND ${tracked})::int AS "tracked",
            COUNT(*) FILTER (WHERE ${active} AND ${tracked} AND ${low})::int AS "replenishment",
            COUNT(*) FILTER (WHERE ${active} AND ${tracked} AND i."balanceInThousandths" = 0)::int AS "outOfStock",
            COUNT(*) FILTER (WHERE ${active} AND NOT ${tracked})::int AS "untracked",
            COUNT(*) FILTER (WHERE NOT ${active} AND ${tracked})::int AS "archived",
            COALESCE(SUM(ROUND(i."balanceInThousandths"::numeric * p."costAmountInCents" / 1000))
              FILTER (WHERE ${tracked}), 0)::text AS "currentCostInCents"
          ${scope}
        `;

        const rows = await db.$queryRaw<InventoryOverviewItem[]>`
          SELECT p."id" AS "productId", p."name", p."sku", p."unit"::text AS "unit",
            ${tracked} AS "enabled", NOT (${active}) AS "archived",
            COALESCE(i."balanceInThousandths", 0) AS "balanceInThousandths",
            COALESCE(i."minimumInThousandths", 0) AS "minimumInThousandths"
          ${scope} ${filters[filter]}
          ORDER BY p."name", p."id"
          LIMIT ${limit + 1} OFFSET ${(page - 1) * limit}
        `;

        const to = new Date();
        const from = new Date(to.getTime() - 30 * 86_400_000);
        const [profitability] = await db.$queryRaw<Omit<MaterialProfitabilitySummary, 'from' | 'to'>[]>`
          SELECT
            COUNT(DISTINCT w."id")::int AS "completedOrders",
            COUNT(*) FILTER (WHERE i."unitCostInCents" IS NOT NULL)::int AS "knownItems",
            COUNT(*) FILTER (WHERE i."id" IS NOT NULL AND i."unitCostInCents" IS NULL)::int AS "unknownItems",
            COALESCE(SUM(i."totalInCents") FILTER (WHERE i."unitCostInCents" IS NOT NULL), 0)::text AS "salesInCents",
            COALESCE(SUM(ROUND(i."quantityInThousandths"::numeric * i."unitCostInCents" / 1000)), 0)::text AS "costInCents",
            (COALESCE(SUM(i."totalInCents") FILTER (WHERE i."unitCostInCents" IS NOT NULL), 0)
              - COALESCE(SUM(ROUND(i."quantityInThousandths"::numeric * i."unitCostInCents" / 1000)), 0))::text
              AS "contributionInCents"
          FROM "WorkOrder" w
          LEFT JOIN "WorkOrderItem" i ON i."workOrderId" = w."id"
          WHERE w."organizationId" = ${actor.organizationId}::uuid
            AND w."status" = 'COMPLETED'
            AND w."completedAt" >= ${from} AND w."completedAt" < ${to}
        `;

        return {
          summary: summary!,
          profitability: { ...profitability!, from, to },
          items: rows.slice(0, limit),
          page,
          hasMore: rows.length > limit,
        };
      },
      {
        notFound: () => new CatalogProductError('ORGANIZATION_NOT_FOUND'),
        busy: () => new CatalogProductError('CATALOG_BUSY'),
      },
    );
  }
}
