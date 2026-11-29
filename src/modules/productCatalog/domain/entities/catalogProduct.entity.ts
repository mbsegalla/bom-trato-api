import { ProductUnit } from '../../../../generated/prisma/enums.js';
import { CatalogProductError } from '../errors/catalogProduct.error.js';

export interface CatalogProductProps {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  unit: ProductUnit;
  amountInCents: number;
  sku: string | null;
  costAmountInCents: number;
  currency: string;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CatalogProductDetails {
  name: string;
  description?: string | null;
  unit: ProductUnit;
  amountInCents: number;
  sku?: string | null;
  costAmountInCents: number;
}

export class CatalogProduct {
  private constructor(private props: CatalogProductProps) {}

  static create(params: CatalogProductDetails & { id: string; organizationId: string }, now: Date): CatalogProduct {
    return new CatalogProduct({
      id: params.id,
      organizationId: params.organizationId,
      ...CatalogProduct.normalize(params),
      currency: 'brl',
      archivedAt: null,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    });
  }

  static restore(props: CatalogProductProps): CatalogProduct {
    return new CatalogProduct(structuredClone(props));
  }

  update(details: Partial<CatalogProductDetails>, now: Date): void {
    if (this.props.archivedAt !== null) {
      throw new CatalogProductError('CATALOG_PRODUCT_ARCHIVED');
    }

    const values = [
      details.name,
      details.description,
      details.unit,
      details.amountInCents,
      details.sku,
      details.costAmountInCents,
    ];

    if (values.every((value) => value === undefined)) {
      throw new CatalogProductError('EMPTY_CATALOG_PRODUCT_UPDATE');
    }

    const normalized = CatalogProduct.normalize({
      name: details.name === undefined ? this.props.name : details.name,
      description: details.description === undefined ? this.props.description : details.description,
      unit: details.unit === undefined ? this.props.unit : details.unit,
      amountInCents: details.amountInCents === undefined ? this.props.amountInCents : details.amountInCents,
      sku: details.sku === undefined ? this.props.sku : details.sku,
      costAmountInCents:
        details.costAmountInCents === undefined ? this.props.costAmountInCents : details.costAmountInCents,
    });

    this.props = {
      ...this.props,
      ...normalized,
      updatedAt: new Date(now),
    };
  }

  archive(now: Date): void {
    if (this.props.archivedAt !== null) {
      return;
    }

    this.props.archivedAt = new Date(now);
    this.props.updatedAt = new Date(now);
  }

  unarchive(now: Date): void {
    if (this.props.archivedAt === null) {
      return;
    }

    this.props.archivedAt = null;
    this.props.updatedAt = new Date(now);
  }

  snapshot(): CatalogProductProps {
    return structuredClone(this.props);
  }

  private static normalize(details: CatalogProductDetails) {
    if (typeof details.name !== 'string' || details.name.trim().length < 2 || details.name.trim().length > 100) {
      throw new CatalogProductError('INVALID_CATALOG_PRODUCT_NAME');
    }

    if (
      details.description !== undefined &&
      details.description !== null &&
      (typeof details.description !== 'string' || details.description.trim().length > 2000)
    ) {
      throw new CatalogProductError('INVALID_CATALOG_PRODUCT_DESCRIPTION');
    }

    if (!Object.values(ProductUnit).includes(details.unit)) {
      throw new CatalogProductError('INVALID_CATALOG_PRODUCT_UNIT');
    }

    if (
      !Number.isSafeInteger(details.amountInCents) ||
      details.amountInCents < 0 ||
      details.amountInCents > 2147483647
    ) {
      throw new CatalogProductError('INVALID_CATALOG_PRODUCT_AMOUNT');
    }

    if (
      !Number.isSafeInteger(details.costAmountInCents) ||
      details.costAmountInCents < 0 ||
      details.costAmountInCents > 2147483647
    ) {
      throw new CatalogProductError('INVALID_CATALOG_PRODUCT_COST');
    }

    if (
      details.sku !== undefined &&
      details.sku !== null &&
      (typeof details.sku !== 'string' || details.sku.trim().toUpperCase().length > 60)
    ) {
      throw new CatalogProductError('INVALID_CATALOG_PRODUCT_SKU');
    }

    return {
      name: details.name.trim(),
      description: details.description?.trim() || null,
      unit: details.unit,
      amountInCents: details.amountInCents,
      sku: details.sku?.trim().toUpperCase() || null,
      costAmountInCents: details.costAmountInCents,
    };
  }
}
