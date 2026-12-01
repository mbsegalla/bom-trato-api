import { ApiProperty } from '@nestjs/swagger';

import { ProductUnit } from '../../../../../../generated/prisma/enums.js';

export class InventoryOverviewItemDto {
  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  sku!: string | null;

  @ApiProperty({ enum: ProductUnit })
  unit!: ProductUnit;

  @ApiProperty()
  enabled!: boolean;

  @ApiProperty()
  archived!: boolean;

  @ApiProperty()
  balanceInThousandths!: number;

  @ApiProperty()
  minimumInThousandths!: number;
}

export class InventoryOverviewSummaryDto {
  @ApiProperty()
  tracked!: number;

  @ApiProperty()
  replenishment!: number;

  @ApiProperty()
  outOfStock!: number;

  @ApiProperty()
  untracked!: number;

  @ApiProperty()
  archived!: number;

  @ApiProperty({ description: 'Current catalog cost valuation in integer cents, encoded as a string' })
  currentCostInCents!: string;
}

export class MaterialProfitabilitySummaryDto {
  @ApiProperty({ type: Date })
  from!: Date;

  @ApiProperty({ type: Date })
  to!: Date;

  @ApiProperty()
  completedOrders!: number;

  @ApiProperty()
  knownItems!: number;

  @ApiProperty()
  unknownItems!: number;

  @ApiProperty()
  salesInCents!: string;

  @ApiProperty()
  costInCents!: string;

  @ApiProperty()
  contributionInCents!: string;
}

export class InventoryOverviewResponseDto {
  @ApiProperty({ type: InventoryOverviewSummaryDto })
  summary!: InventoryOverviewSummaryDto;

  @ApiProperty({ type: MaterialProfitabilitySummaryDto })
  profitability!: MaterialProfitabilitySummaryDto;

  @ApiProperty({ type: [InventoryOverviewItemDto] })
  items!: InventoryOverviewItemDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  hasMore!: boolean;
}
