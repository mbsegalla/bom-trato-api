import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';

import { PaymentCondition, QuoteStatus, ServiceUnit } from '../../../../../../generated/prisma/enums.js';

export class QuoteItemResponseDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
  })
  id!: string;

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
  })
  catalogServiceId!: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  catalogProductId?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  unitCostInCents?: number | null;

  @ApiProperty({
    type: String,
  })
  name!: string;

  @ApiProperty({
    type: String,
    nullable: true,
  })
  description!: string | null;

  @ApiProperty({
    enum: ServiceUnit,
  })
  unit!: ServiceUnit;

  @ApiProperty({
    type: Number,
  })
  quantityInThousandths!: number;

  @ApiProperty({
    type: Number,
  })
  unitAmountInCents!: number;

  @ApiProperty({
    type: Number,
  })
  totalInCents!: number;

  @ApiProperty({
    type: Number,
  })
  position!: number;
}

export class QuoteResponseDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
  })
  id!: string;

  @ApiProperty({
    type: String,
    format: 'uuid',
  })
  organizationId!: string;

  @ApiProperty({
    type: String,
    format: 'uuid',
  })
  customerId!: string;

  @ApiProperty({
    type: String,
  })
  customerName!: string;

  @ApiProperty({
    type: String,
    nullable: true,
  })
  customerEmail!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
  })
  customerPhone!: string | null;

  @ApiProperty({
    type: String,
  })
  title!: string;

  @ApiProperty({
    type: String,
    nullable: true,
  })
  notes!: string | null;

  @ApiProperty({
    enum: QuoteStatus,
  })
  status!: QuoteStatus;

  @ApiProperty({
    type: String,
  })
  currency!: string;

  @ApiProperty({
    type: Number,
  })
  discountInCents!: number;

  @ApiProperty({
    type: Number,
  })
  subtotalInCents!: number;

  @ApiProperty({
    type: Number,
  })
  totalInCents!: number;

  @ApiProperty({
    enum: PaymentCondition,
  })
  paymentCondition!: PaymentCondition;

  @ApiProperty({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: 99,
  })
  downPaymentPercentage!: number | null;

  @ApiProperty({
    type: Number,
  })
  version!: number;

  @ApiProperty({
    type: Date,
    nullable: true,
  })
  validUntil!: Date | null;

  @ApiProperty({
    type: Date,
    nullable: true,
  })
  sentAt!: Date | null;

  @ApiProperty({
    type: Date,
    nullable: true,
  })
  decidedAt!: Date | null;

  @ApiProperty({
    type: Date,
    nullable: true,
  })
  canceledAt!: Date | null;

  @ApiProperty({
    type: String,
    format: 'uuid',
  })
  createdById!: string;

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
  })
  updatedById!: string | null;

  @ApiProperty({
    type: Date,
  })
  createdAt!: Date;

  @ApiProperty({
    type: Date,
  })
  updatedAt!: Date;

  @ApiProperty({
    type: [QuoteItemResponseDto],
  })
  items!: QuoteItemResponseDto[];
}

export class QuoteChangeRequestResponseDto {
  @ApiProperty({
    type: Number,
  })
  quoteVersion!: number;

  @ApiProperty({
    type: String,
  })
  message!: string;

  @ApiProperty({
    type: Date,
  })
  requestedAt!: Date;
}

export class QuoteDetailsResponseDto extends QuoteResponseDto {
  @ApiProperty({
    type: QuoteChangeRequestResponseDto,
    nullable: true,
  })
  changeRequest!: QuoteChangeRequestResponseDto | null;
}

export class QuoteSummaryResponseDto extends PickType(QuoteResponseDto, [
  'id',
  'organizationId',
  'customerId',
  'customerName',
  'title',
  'status',
  'currency',
  'totalInCents',
  'version',
  'validUntil',
  'createdAt',
  'updatedAt',
] as const) {
  @ApiPropertyOptional()
  changeRequested?: boolean;
}

export class QuotesResponseDto {
  @ApiProperty({
    type: [QuoteSummaryResponseDto],
  })
  items!: QuoteSummaryResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  hasMore!: boolean;
}
