import { HttpStatus } from '@nestjs/common';

import { httpOperation } from '../../../../infrastructure/http/errors/httpOperation.js';
import type { CatalogProductErrorCode } from '../../domain/errors/catalogProduct.error.js';
import { CatalogProductError } from '../../domain/errors/catalogProduct.error.js';

const statuses = {
  ORGANIZATION_NOT_FOUND: HttpStatus.NOT_FOUND,
  MEMBER_REQUIRED: HttpStatus.FORBIDDEN,
  VERIFIED_USER_REQUIRED: HttpStatus.FORBIDDEN,
  SUBSCRIPTION_REQUIRED: HttpStatus.FORBIDDEN,
  BILLING_RECONCILIATION_REQUIRED: HttpStatus.SERVICE_UNAVAILABLE,
  CATALOG_PRODUCT_NOT_FOUND: HttpStatus.NOT_FOUND,
  CATALOG_PRODUCT_ARCHIVED: HttpStatus.CONFLICT,
  INVALID_CATALOG_PRODUCT_NAME: HttpStatus.BAD_REQUEST,
  INVALID_CATALOG_PRODUCT_DESCRIPTION: HttpStatus.BAD_REQUEST,
  CATALOG_PRODUCT_UNIT_LOCKED: HttpStatus.CONFLICT,
  INVALID_CATALOG_PRODUCT_UNIT: HttpStatus.BAD_REQUEST,
  INVALID_CATALOG_PRODUCT_AMOUNT: HttpStatus.BAD_REQUEST,
  INVALID_CATALOG_PRODUCT_COST: HttpStatus.BAD_REQUEST,
  INVALID_CATALOG_PRODUCT_SKU: HttpStatus.BAD_REQUEST,
  CATALOG_PRODUCT_SKU_EXISTS: HttpStatus.CONFLICT,
  EMPTY_CATALOG_PRODUCT_UPDATE: HttpStatus.BAD_REQUEST,
  INVALID_INVENTORY_QUANTITY: HttpStatus.BAD_REQUEST,
  INVALID_INVENTORY_REASON: HttpStatus.BAD_REQUEST,
  INVENTORY_DISABLED: HttpStatus.CONFLICT,
  INVENTORY_NOT_EMPTY: HttpStatus.CONFLICT,
  INSUFFICIENT_INVENTORY: HttpStatus.CONFLICT,
  INVENTORY_REQUEST_CONFLICT: HttpStatus.CONFLICT,
  INVENTORY_MOVEMENT_NOT_FOUND: HttpStatus.NOT_FOUND,
  INVENTORY_ALREADY_REVERSED: HttpStatus.CONFLICT,
  INVENTORY_REVERSAL_NOT_ALLOWED: HttpStatus.CONFLICT,
  CATALOG_BUSY: HttpStatus.SERVICE_UNAVAILABLE,
} satisfies Record<CatalogProductErrorCode, HttpStatus>;

export function catalogProductOperation<T>(operation: () => Promise<T>): Promise<T> {
  return httpOperation(
    operation,
    (error): error is CatalogProductError => error instanceof CatalogProductError,
    (error) => ({
      status: statuses[error.code],
      code: error.code,
      message: error.code.toLowerCase().replaceAll('_', ' '),
    }),
  );
}
