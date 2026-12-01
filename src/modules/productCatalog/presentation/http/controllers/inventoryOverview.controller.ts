import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { ApiDataResponse } from '../../../../../infrastructure/http/decorators/apiDataResponse.decorator.js';
import type { AuthContext } from '../../../../auth/presentation/http/authRequest.js';
import { CurrentAuth } from '../../../../auth/presentation/http/decorators/currentAuth.decorator.js';
import { InventoryOverview } from '../../../application/ports/inventoryOverview.port.js';
import { catalogProductOperation } from '../catalogProductHttpError.js';
import { InventoryOverviewDto } from '../dtos/requests/inventoryOverview.dto.js';
import { InventoryOverviewResponseDto } from '../dtos/responses/inventoryOverviewResponse.dto.js';

const uuid = new ParseUUIDPipe({ version: '4' });

@ApiTags('Product inventory')
@ApiBearerAuth('access-token')
@Controller('organizations/:organizationId/inventory')
export class InventoryOverviewController {
  constructor(private readonly overview: InventoryOverview) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get scoped inventory and completed-order material contribution' })
  @ApiDataResponse(InventoryOverviewResponseDto)
  get(
    @CurrentAuth() auth: AuthContext,
    @Param('organizationId', uuid) organizationId: string,
    @Query() dto: InventoryOverviewDto,
  ): Promise<InventoryOverviewResponseDto> {
    return catalogProductOperation(() => this.overview.get({ organizationId, userId: auth.user.id }, dto));
  }
}
