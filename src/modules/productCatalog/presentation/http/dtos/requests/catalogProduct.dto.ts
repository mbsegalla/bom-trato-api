import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min, ValidateIf } from 'class-validator';

import { ProductUnit } from '../../../../../../generated/prisma/enums.js';
import { PageDto } from '../../../../../../infrastructure/http/dtos/page.dto.js';
import { catalogProductStatuses } from '../../../../domain/types/catalogProduct.types.js';

class CatalogProductDescriptionDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 2000,
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value))
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 60 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(60)
  sku?: string | null;
}

export class CreateCatalogProductDto extends CatalogProductDescriptionDto {
  @ApiProperty({
    minLength: 2,
    maxLength: 100,
    example: 'Cabo elétrico',
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 100)
  name!: string;

  @ApiPropertyOptional({
    enum: ProductUnit,
    default: ProductUnit.UNIT,
  })
  @IsEnum(ProductUnit)
  unit: ProductUnit = ProductUnit.UNIT;

  @ApiProperty({
    type: Number,
    minimum: 0,
    maximum: 2147483647,
    example: 35000,
  })
  @IsInt()
  @Min(0)
  @Max(2147483647)
  amountInCents!: number;

  @ApiProperty({ type: Number, minimum: 0, maximum: 2147483647 })
  @IsInt()
  @Min(0)
  @Max(2147483647)
  costAmountInCents!: number;
}

export class UpdateCatalogProductDto extends CatalogProductDescriptionDto {
  @ApiPropertyOptional({
    minLength: 2,
    maxLength: 100,
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsString()
  @Length(2, 100)
  name?: string;

  @ApiPropertyOptional({ enum: ProductUnit })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsEnum(ProductUnit)
  unit?: ProductUnit;

  @ApiPropertyOptional({
    type: Number,
    minimum: 0,
    maximum: 2147483647,
  })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  amountInCents?: number;

  @ApiPropertyOptional({ type: Number, minimum: 0, maximum: 2147483647 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  costAmountInCents?: number;
}

export class CatalogProductPageDto extends PageDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsString()
  @Length(1, 100)
  search?: string;

  @ApiPropertyOptional({
    enum: catalogProductStatuses,
    default: 'ACTIVE',
  })
  @IsIn(catalogProductStatuses)
  status: (typeof catalogProductStatuses)[number] = 'ACTIVE';
}
