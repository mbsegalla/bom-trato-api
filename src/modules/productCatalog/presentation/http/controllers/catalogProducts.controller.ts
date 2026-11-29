import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { ApiDataResponse } from '../../../../../infrastructure/http/decorators/apiDataResponse.decorator.js';
import type { AuthContext } from '../../../../auth/presentation/http/authRequest.js';
import { CurrentAuth } from '../../../../auth/presentation/http/decorators/currentAuth.decorator.js';
import { ArchiveCatalogProductUseCase } from '../../../application/useCases/archiveCatalogProduct.useCase.js';
import { CreateCatalogProductUseCase } from '../../../application/useCases/createCatalogProduct.useCase.js';
import { GetCatalogProductUseCase } from '../../../application/useCases/getCatalogProduct.useCase.js';
import { ListCatalogProductsUseCase } from '../../../application/useCases/listCatalogProducts.useCase.js';
import { RestoreCatalogProductUseCase } from '../../../application/useCases/restoreCatalogProduct.useCase.js';
import { UpdateCatalogProductUseCase } from '../../../application/useCases/updateCatalogProduct.useCase.js';
import { catalogProductOperation } from '../catalogProductHttpError.js';
import {
  CatalogProductPageDto,
  CreateCatalogProductDto,
  UpdateCatalogProductDto,
} from '../dtos/requests/catalogProduct.dto.js';
import { CatalogProductResponseDto, CatalogProductsResponseDto } from '../dtos/responses/catalogProductResponse.dto.js';

const uuid = new ParseUUIDPipe({ version: '4' });

@ApiTags('Product catalog')
@ApiBearerAuth('access-token')
@Controller('organizations/:organizationId/products')
export class CatalogProductsController {
  constructor(
    private readonly createCatalogProductUseCase: CreateCatalogProductUseCase,
    private readonly listCatalogProductsUseCase: ListCatalogProductsUseCase,
    private readonly getCatalogProductUseCase: GetCatalogProductUseCase,
    private readonly updateCatalogProductUseCase: UpdateCatalogProductUseCase,
    private readonly archiveCatalogProductUseCase: ArchiveCatalogProductUseCase,
    private readonly restoreCatalogProductUseCase: RestoreCatalogProductUseCase,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a catalog product' })
  @ApiDataResponse(CatalogProductResponseDto, { status: 201 })
  create(
    @CurrentAuth() auth: AuthContext,
    @Param('organizationId', uuid) organizationId: string,
    @Body() dto: CreateCatalogProductDto,
  ): Promise<CatalogProductResponseDto> {
    return catalogProductOperation(() =>
      this.createCatalogProductUseCase.execute({ organizationId, userId: auth.user.id }, dto),
    );
  }

  @Get()
  @ApiOperation({ summary: 'List organization catalog products' })
  @ApiDataResponse(CatalogProductsResponseDto)
  list(
    @CurrentAuth() auth: AuthContext,
    @Param('organizationId', uuid) organizationId: string,
    @Query() dto: CatalogProductPageDto,
  ): Promise<CatalogProductsResponseDto> {
    return catalogProductOperation(() =>
      this.listCatalogProductsUseCase.execute({ organizationId, userId: auth.user.id }, dto),
    );
  }

  @Get(':productId')
  @ApiOperation({ summary: 'Get a catalog product' })
  @ApiDataResponse(CatalogProductResponseDto)
  find(
    @CurrentAuth() auth: AuthContext,
    @Param('organizationId', uuid) organizationId: string,
    @Param('productId', uuid) productId: string,
  ): Promise<CatalogProductResponseDto> {
    return catalogProductOperation(() =>
      this.getCatalogProductUseCase.execute({
        organizationId,
        userId: auth.user.id,
        productId,
      }),
    );
  }

  @Patch(':productId')
  @ApiOperation({ summary: 'Update an active catalog product' })
  @ApiDataResponse(CatalogProductResponseDto)
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('organizationId', uuid) organizationId: string,
    @Param('productId', uuid) productId: string,
    @Body() dto: UpdateCatalogProductDto,
  ): Promise<CatalogProductResponseDto> {
    return catalogProductOperation(() =>
      this.updateCatalogProductUseCase.execute(
        {
          organizationId,
          userId: auth.user.id,
          productId,
        },
        dto,
      ),
    );
  }

  @Post(':productId/archive')
  @HttpCode(200)
  @ApiOperation({ summary: 'Archive a catalog product' })
  @ApiDataResponse(CatalogProductResponseDto)
  archive(
    @CurrentAuth() auth: AuthContext,
    @Param('organizationId', uuid) organizationId: string,
    @Param('productId', uuid) productId: string,
  ): Promise<CatalogProductResponseDto> {
    return catalogProductOperation(() =>
      this.archiveCatalogProductUseCase.execute({
        organizationId,
        userId: auth.user.id,
        productId,
      }),
    );
  }

  @Post(':productId/restore')
  @HttpCode(200)
  @ApiOperation({ summary: 'Restore an archived catalog product' })
  @ApiDataResponse(CatalogProductResponseDto)
  restore(
    @CurrentAuth() auth: AuthContext,
    @Param('organizationId', uuid) organizationId: string,
    @Param('productId', uuid) productId: string,
  ): Promise<CatalogProductResponseDto> {
    return catalogProductOperation(() =>
      this.restoreCatalogProductUseCase.execute({
        organizationId,
        userId: auth.user.id,
        productId,
      }),
    );
  }
}
