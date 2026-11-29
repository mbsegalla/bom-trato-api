import { CatalogProductError } from '../errors/catalogProduct.error.js';

export function applyInventoryDelta(balance: number, delta: number): number {
  if (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 2147483647) {
    throw new CatalogProductError('INVALID_INVENTORY_QUANTITY');
  }

  const next = balance + delta;

  if (next < 0) {
    throw new CatalogProductError('INSUFFICIENT_INVENTORY');
  }

  if (!Number.isSafeInteger(next) || next > 2147483647) {
    throw new CatalogProductError('INVALID_INVENTORY_QUANTITY');
  }

  return next;
}
