import { Controller, Get, Header, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { PublicRoute } from '../../modules/auth/presentation/http/decorators/publicRoute.decorator.js';
import { ApiException } from '../http/exceptions/api.exception.js';

import { HealthService } from './health.service.js';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('live')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Check HTTP process liveness' })
  live() {
    return { status: 'ok' as const };
  }

  @Get('ready')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Check database readiness' })
  async ready() {
    if (!(await this.health.ready())) {
      throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, 'SERVICE_NOT_READY', 'Service is not ready.');
    }

    return { status: 'ok' as const };
  }
}
