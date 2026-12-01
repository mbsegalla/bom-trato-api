import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

import { PageDto } from '../../../../../../infrastructure/http/dtos/page.dto.js';
import { type InventoryFilter, inventoryFilters } from '../../../../application/ports/inventoryOverview.port.js';

export class InventoryOverviewDto extends PageDto {
  @ApiPropertyOptional({ enum: [...inventoryFilters], default: 'ALL' })
  @IsIn([...inventoryFilters])
  filter: InventoryFilter = 'ALL';
}
