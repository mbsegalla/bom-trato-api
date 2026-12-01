import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { ApiDataResponse } from '../../../../../infrastructure/http/decorators/apiDataResponse.decorator.js';
import { PageDto } from '../../../../../infrastructure/http/dtos/page.dto.js';
import type { AuthContext } from '../../../../auth/presentation/http/authRequest.js';
import { CurrentAuth } from '../../../../auth/presentation/http/decorators/currentAuth.decorator.js';
import { ProductInventory } from '../../../application/ports/productInventory.port.js';
import { catalogProductOperation } from '../catalogProductHttpError.js';
import {
  ConfigureProductInventoryDto,
  MoveProductInventoryDto,
  ReverseInventoryMovementDto,
} from '../dtos/requests/productInventory.dto.js';
import {
  InventoryMovementResponseDto,
  InventoryMovementsResponseDto,
  ProductInventoryResponseDto,
} from '../dtos/responses/productInventoryResponse.dto.js';

const uuid = new ParseUUIDPipe({ version: '4' });

@ApiTags('Product inventory')
@ApiBearerAuth('access-token')
@Controller('organizations/:organizationId/products/:productId/inventory')
export class ProductInventoryController {
  constructor(private readonly inventory: ProductInventory) {}

  @Get()
  @ApiOperation({ summary: 'Get product inventory' })
  @ApiDataResponse(ProductInventoryResponseDto)
  get(
    @CurrentAuth() auth: AuthContext,
    @Param('organizationId', uuid) organizationId: string,
    @Param('productId', uuid) productId: string,
  ): Promise<ProductInventoryResponseDto> {
    return catalogProductOperation(() => this.inventory.get({ organizationId, productId, userId: auth.user.id }));
  }

  @Put()
  @ApiOperation({ summary: 'Configure product inventory' })
  @ApiDataResponse(ProductInventoryResponseDto)
  configure(
    @CurrentAuth() auth: AuthContext,
    @Param('organizationId', uuid) organizationId: string,
    @Param('productId', uuid) productId: string,
    @Body() dto: ConfigureProductInventoryDto,
  ): Promise<ProductInventoryResponseDto> {
    return catalogProductOperation(() =>
      this.inventory.configure({ organizationId, productId, userId: auth.user.id }, dto),
    );
  }

  @Post('movements')
  @HttpCode(200)
  @ApiOperation({ summary: 'Record an idempotent inventory movement' })
  @ApiDataResponse(InventoryMovementResponseDto)
  move(
    @CurrentAuth() auth: AuthContext,
    @Param('organizationId', uuid) organizationId: string,
    @Param('productId', uuid) productId: string,
    @Body() dto: MoveProductInventoryDto,
  ): Promise<InventoryMovementResponseDto> {
    return catalogProductOperation(() =>
      this.inventory.move({ organizationId, productId, userId: auth.user.id }, dto),
    );
  }

  @Post('movements/:movementId/reverse')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reverse a manual inventory movement' })
  @ApiDataResponse(InventoryMovementResponseDto)
  reverse(
    @CurrentAuth() auth: AuthContext,
    @Param('organizationId', uuid) organizationId: string,
    @Param('productId', uuid) productId: string,
    @Param('movementId', uuid) movementId: string,
    @Body() dto: ReverseInventoryMovementDto,
  ): Promise<InventoryMovementResponseDto> {
    return catalogProductOperation(() =>
      this.inventory.reverse({ organizationId, productId, userId: auth.user.id }, movementId, dto),
    );
  }

  @Get('movements')
  @ApiOperation({ summary: 'List product inventory movements' })
  @ApiDataResponse(InventoryMovementsResponseDto)
  list(
    @CurrentAuth() auth: AuthContext,
    @Param('organizationId', uuid) organizationId: string,
    @Param('productId', uuid) productId: string,
    @Query() dto: PageDto,
  ): Promise<InventoryMovementsResponseDto> {
    return catalogProductOperation(() =>
      this.inventory.list({ organizationId, productId, userId: auth.user.id }, dto.page, dto.limit),
    );
  }
}
