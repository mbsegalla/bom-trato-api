import { ApiProperty } from '@nestjs/swagger';

import { ProductUnit } from '../../../../../../generated/prisma/enums.js';

export class CatalogProductResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  organizationId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({ enum: ProductUnit })
  unit!: ProductUnit;

  @ApiProperty({ type: Number, example: 35000 })
  amountInCents!: number;

  @ApiProperty({ type: String, nullable: true })
  sku!: string | null;

  @ApiProperty({ type: Number })
  costAmountInCents!: number;

  @ApiProperty({ example: 'brl' })
  currency!: string;

  @ApiProperty({ type: Date, nullable: true })
  archivedAt!: Date | null;

  @ApiProperty({ type: Date })
  createdAt!: Date;

  @ApiProperty({ type: Date })
  updatedAt!: Date;
}

export class CatalogProductsResponseDto {
  @ApiProperty({ type: [CatalogProductResponseDto] })
  items!: CatalogProductResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  hasMore!: boolean;
}
