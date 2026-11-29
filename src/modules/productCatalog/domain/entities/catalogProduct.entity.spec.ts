import { describe, expect, it } from 'vitest';

import { ProductUnit } from '../../../../generated/prisma/enums.js';

import { CatalogProduct } from './catalogProduct.entity.js';

const now = new Date('2026-11-29T10:00:00Z');
const input = {
  id: 'product-id',
  organizationId: 'organization-id',
  name: '  Electrical cable  ',
  sku: ' cable-01 ',
  unit: ProductUnit.METER,
  costAmountInCents: 125,
  amountInCents: 250,
};

describe('CatalogProduct', () => {
  it('normalizes product identity and preserves separate monetary values', () => {
    const product = CatalogProduct.create(input, now);

    expect(product.snapshot()).toMatchObject({
      name: 'Electrical cable',
      sku: 'CABLE-01',
      costAmountInCents: 125,
      amountInCents: 250,
      currency: 'brl',
      archivedAt: null,
    });
    product.update({ amountInCents: 300, sku: null }, now);
    expect(product.snapshot()).toMatchObject({ costAmountInCents: 125, amountInCents: 300, sku: null });
  });

  it.each([-1, 1.5, 2147483648])('rejects invalid monetary values %s', (amount) => {
    expect(() => CatalogProduct.create({ ...input, costAmountInCents: amount }, now)).toThrow(
      'INVALID_CATALOG_PRODUCT_COST',
    );
    expect(() => CatalogProduct.create({ ...input, amountInCents: amount }, now)).toThrow(
      'INVALID_CATALOG_PRODUCT_AMOUNT',
    );
  });

  it('preserves archived products and allows explicit restoration', () => {
    const product = CatalogProduct.create(input, now);

    product.archive(now);
    expect(product.snapshot().archivedAt).toEqual(now);
    expect(() => product.update({ amountInCents: 300 }, now)).toThrow('CATALOG_PRODUCT_ARCHIVED');
    product.unarchive(now);
    product.update({ amountInCents: 300 }, now);
    expect(product.snapshot()).toMatchObject({ archivedAt: null, amountInCents: 300 });
  });

  it('rejects an empty update and an oversized normalized SKU', () => {
    const product = CatalogProduct.create(input, now);

    expect(() => product.update({}, now)).toThrow('EMPTY_CATALOG_PRODUCT_UPDATE');
    expect(() => product.update({ sku: 'x'.repeat(61) }, now)).toThrow('INVALID_CATALOG_PRODUCT_SKU');
  });
});
