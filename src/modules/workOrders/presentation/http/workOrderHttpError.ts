import { HttpStatus } from '@nestjs/common';

import { httpOperation } from '../../../../infrastructure/http/errors/httpOperation.js';
import type { WorkOrderErrorCode } from '../../domain/errors/workOrder.error.js';
import { WorkOrderError } from '../../domain/errors/workOrder.error.js';

const statuses = {
  ORGANIZATION_NOT_FOUND: HttpStatus.NOT_FOUND,
  MEMBER_REQUIRED: HttpStatus.FORBIDDEN,
  VERIFIED_USER_REQUIRED: HttpStatus.FORBIDDEN,
  SUBSCRIPTION_REQUIRED: HttpStatus.FORBIDDEN,
  BILLING_RECONCILIATION_REQUIRED: HttpStatus.SERVICE_UNAVAILABLE,
  QUOTE_NOT_FOUND: HttpStatus.NOT_FOUND,
  QUOTE_NOT_APPROVED: HttpStatus.CONFLICT,
  WORK_ORDER_NOT_FOUND: HttpStatus.NOT_FOUND,
  WORK_ORDER_VERSION_CONFLICT: HttpStatus.CONFLICT,
  WORK_ORDER_NOT_EDITABLE: HttpStatus.CONFLICT,
  INVALID_WORK_ORDER_TRANSITION: HttpStatus.CONFLICT,
  INVALID_WORK_ORDER_INPUT: HttpStatus.BAD_REQUEST,
  INVALID_WORK_ORDER_SCHEDULE: HttpStatus.BAD_REQUEST,
  ASSIGNEE_REQUIRED: HttpStatus.CONFLICT,
  ASSIGNEE_NOT_AVAILABLE: HttpStatus.CONFLICT,
  SERVICE_ADDRESS_REQUIRED: HttpStatus.CONFLICT,
  CANCELLATION_REASON_REQUIRED: HttpStatus.BAD_REQUEST,
  WORK_ORDER_INSUFFICIENT_INVENTORY: HttpStatus.CONFLICT,
  WORK_ORDER_INVENTORY_UNIT_MISMATCH: HttpStatus.CONFLICT,
  WORK_ORDERS_BUSY: HttpStatus.SERVICE_UNAVAILABLE,
  INVALID_SCHEDULE_PERIOD: HttpStatus.BAD_REQUEST,
  WORK_ORDER_SCHEDULE_CONFLICT: HttpStatus.CONFLICT,
  WORK_ORDER_NOT_COMPLETED: HttpStatus.CONFLICT,
  INVALID_WORK_ORDER_RECURRENCE: HttpStatus.BAD_REQUEST,
  WORK_ORDER_RECURRENCE_VERSION_CONFLICT: HttpStatus.CONFLICT,
  WORK_ORDER_RECURRENCE_CUSTOMER_ARCHIVED: HttpStatus.CONFLICT,
  CUSTOMER_CONTACT_REQUIRED: HttpStatus.CONFLICT,
  REVIEW_PUBLIC_PROFILE_REQUIRED: HttpStatus.CONFLICT,
  REVIEW_ALREADY_SUBMITTED: HttpStatus.CONFLICT,
  REVIEW_RECIPIENT_NOT_ALLOWED: HttpStatus.CONFLICT,
} satisfies Record<WorkOrderErrorCode, HttpStatus>;

export function workOrderOperation<T>(operation: () => Promise<T>): Promise<T> {
  return httpOperation(
    operation,
    (error): error is WorkOrderError => error instanceof WorkOrderError,
    (error) => ({
      status: statuses[error.code],
      code: error.code,
      message: error.code.toLowerCase().replaceAll('_', ' '),
    }),
  );
}
