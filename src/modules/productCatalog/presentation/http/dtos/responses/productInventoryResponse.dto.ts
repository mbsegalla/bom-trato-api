import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ProductInventoryResponseDto {
  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty()
  enabled!: boolean;

  @ApiProperty()
  balanceInThousandths!: number;

  @ApiProperty()
  minimumInThousandths!: number;
}

export class InventoryMovementResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty({ format: 'uuid' })
  actorId!: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  workOrderId!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  reversalOfId!: string | null;

  @ApiPropertyOptional()
  isReversed?: boolean;

  @ApiProperty({ format: 'uuid' })
  requestId!: string;

  @ApiProperty()
  deltaInThousandths!: number;

  @ApiProperty()
  balanceInThousandths!: number;

  @ApiProperty()
  reason!: string;

  @ApiProperty({ type: Date })
  createdAt!: Date;
}

export class InventoryMovementsResponseDto {
  @ApiProperty({ type: [InventoryMovementResponseDto] })
  items!: InventoryMovementResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  hasMore!: boolean;
}
