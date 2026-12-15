import type { QuoteStatus } from '../../../../generated/prisma/enums.js';
import type { Page, PageParams } from '../../../../shared/types/page.types.js';
import type { QuoteProps } from '../entities/quote.entity.js';

export interface QuotePageParams extends PageParams {
  status?: QuoteStatus;
  customerId?: string;
}

export type QuotePage<T> = Page<T>;

export type QuoteRevisionSnapshot = Pick<
  QuoteProps,
  | 'version'
  | 'title'
  | 'notes'
  | 'currency'
  | 'subtotalInCents'
  | 'discountInCents'
  | 'totalInCents'
  | 'paymentCondition'
  | 'downPaymentPercentage'
> & {
  sentAt: string | null;
  validUntil: string | null;
  requestedAt: string;
  message: string;
  items: Pick<
    QuoteProps['items'][number],
    'name' | 'description' | 'unit' | 'quantityInThousandths' | 'unitAmountInCents' | 'totalInCents'
  >[];
};

export interface QuoteStatusHistoryProps {
  previousProposal?: QuoteRevisionSnapshot | null;
  id: string;
  quoteId: string;
  fromStatus: QuoteStatus | null;
  toStatus: QuoteStatus;
  actorId: string | null;
  version: number;
  createdAt: Date;
}

export type QuoteSummary = { changeRequested?: boolean } & Pick<
  QuoteProps,
  | 'id'
  | 'organizationId'
  | 'customerId'
  | 'customerName'
  | 'title'
  | 'status'
  | 'currency'
  | 'totalInCents'
  | 'version'
  | 'validUntil'
  | 'createdAt'
  | 'updatedAt'
>;
