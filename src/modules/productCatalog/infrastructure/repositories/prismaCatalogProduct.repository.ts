import type { Prisma } from '../../../../generated/prisma/client.js';
import type { CatalogProduct } from '../../domain/entities/catalogProduct.entity.js';
import { CatalogProductError } from '../../domain/errors/catalogProduct.error.js';
import { CatalogProductRepository } from '../../domain/repositories/catalogProduct.repository.js';
import type { CatalogProductPageParams } from '../../domain/types/catalogProduct.types.js';

export class PrismaCatalogProductRepository extends CatalogProductRepository {
  constructor(
    private readonly db: Prisma.TransactionClient,
    private readonly organizationId: string,
  ) {
    super();
  }

  async create(catalogProduct: CatalogProduct): Promise<void> {
    const state = this.scopedState(catalogProduct);

    await this.assertSkuAvailable(state.sku, state.id);

    await this.db.catalogProduct.create({
      data: state,
    });
  }

  findById(id: string) {
    return this.db.catalogProduct.findFirst({
      where: {
        id,
        organizationId: this.organizationId,
      },
    });
  }

  async list(params: CatalogProductPageParams) {
    const { page, limit, search, status } = params;

    const where: Prisma.CatalogProductWhereInput = {
      organizationId: this.organizationId,
    };

    if (status === 'ACTIVE') {
      where.archivedAt = null;
    } else if (status === 'ARCHIVED') {
      where.archivedAt = { not: null };
    }

    if (search) {
      const sanitizedSearch = search.trim().replace(/[\\%_]/g, '\\$&');

      where.OR = [
        { sku: { contains: sanitizedSearch, mode: 'insensitive' } },
        {
          name: {
            contains: sanitizedSearch,
            mode: 'insensitive',
          },
        },
        {
          description: {
            contains: sanitizedSearch,
            mode: 'insensitive',
          },
        },
      ];
    }

    const rows = await this.db.catalogProduct.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit + 1,
    });

    return {
      items: rows.slice(0, limit),
      page,
      hasMore: rows.length > limit,
    };
  }

  async save(catalogProduct: CatalogProduct): Promise<void> {
    const state = this.scopedState(catalogProduct);

    await this.assertSkuAvailable(state.sku, state.id);

    const lockedUnit = await this.db.catalogProduct.findFirst({
      where: {
        id: state.id,
        organizationId: this.organizationId,
        unit: { not: state.unit },
        OR: [{ inventory: { isNot: null } }, { quoteItems: { some: {} } }],
      },
      select: { id: true },
    });

    if (lockedUnit !== null) {
      throw new CatalogProductError('CATALOG_PRODUCT_UNIT_LOCKED');
    }

    const result = await this.db.catalogProduct.updateMany({
      where: {
        id: state.id,
        organizationId: this.organizationId,
      },
      data: {
        name: state.name,
        description: state.description,
        unit: state.unit,
        amountInCents: state.amountInCents,
        sku: state.sku,
        costAmountInCents: state.costAmountInCents,
        archivedAt: state.archivedAt,
        updatedAt: state.updatedAt,
      },
    });

    if (result.count !== 1) {
      throw new CatalogProductError('CATALOG_PRODUCT_NOT_FOUND');
    }
  }

  private async assertSkuAvailable(sku: string | null, id: string): Promise<void> {
    if (sku === null) {
      return;
    }

    const existing = await this.db.catalogProduct.findFirst({
      where: { organizationId: this.organizationId, sku, id: { not: id } },
      select: { id: true },
    });

    if (existing !== null) {
      throw new CatalogProductError('CATALOG_PRODUCT_SKU_EXISTS');
    }
  }

  private scopedState(catalogProduct: CatalogProduct) {
    const state = catalogProduct.snapshot();

    if (state.organizationId !== this.organizationId) {
      throw new CatalogProductError('CATALOG_PRODUCT_NOT_FOUND');
    }

    return state;
  }
}
