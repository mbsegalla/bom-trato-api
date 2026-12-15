import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';

import { QuoteStatus } from '../../../../../../generated/prisma/enums.js';
import type { QuoteRevisionSnapshot } from '../../../../domain/types/quote.types.js';

import { QuoteItemResponseDto, QuoteResponseDto } from './quoteResponse.dto.js';

class QuoteRevisionItemDto extends PickType(QuoteItemResponseDto, [
  'name',
  'description',
  'unit',
  'quantityInThousandths',
  'unitAmountInCents',
  'totalInCents',
] as const) {}

class QuoteRevisionSnapshotDto extends PickType(QuoteResponseDto, [
  'version',
  'title',
  'notes',
  'currency',
  'subtotalInCents',
  'discountInCents',
  'totalInCents',
  'paymentCondition',
  'downPaymentPercentage',
  'sentAt',
  'validUntil',
] as const) {
  @ApiProperty({ type: Date })
  requestedAt!: Date;

  @ApiProperty()
  message!: string;

  @ApiProperty({ type: [QuoteRevisionItemDto] })
  items!: QuoteRevisionItemDto[];
}

export class QuoteStatusHistoryResponseDto {
  @ApiPropertyOptional({ type: QuoteRevisionSnapshotDto, nullable: true })
  previousProposal?: QuoteRevisionSnapshot | null;

  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  quoteId!: string;

  @ApiProperty({ enum: QuoteStatus, nullable: true })
  fromStatus!: QuoteStatus | null;

  @ApiProperty({ enum: QuoteStatus })
  toStatus!: QuoteStatus;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  actorId!: string | null;

  @ApiProperty()
  version!: number;

  @ApiProperty({ type: Date })
  createdAt!: Date;
}
