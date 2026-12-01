import 'reflect-metadata';

import type { Server } from 'node:http';

import type { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { HealthController } from '../../../src/infrastructure/health/health.controller.js';
import { HealthService } from '../../../src/infrastructure/health/health.service.js';
import { GlobalExceptionFilter } from '../../../src/infrastructure/http/filters/globalException.filter.js';
import { ResponseInterceptor } from '../../../src/infrastructure/http/interceptors/response.interceptor.js';

describe('health HTTP contract', () => {
  let app: INestApplication<Server>;
  let server: Server;
  const ready = vi.fn<HealthService['ready']>();

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: HealthService, useValue: { ready } }],
    }).compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor(app.get(Reflector)));

    await app.init();
    server = app.getHttpServer();
  });

  beforeEach(() => {
    ready.mockReset().mockResolvedValue(true);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('reports liveness without contacting the database', async () => {
    ready.mockResolvedValue(false);
    const response = await request(server).get('/api/health/live').expect('Cache-Control', 'no-store').expect(200);

    expect(response.body).toEqual({ statusCode: 200, success: true, data: { status: 'ok' } });
    expect(ready).not.toHaveBeenCalled();
  });

  it('reports database readiness using the standard response envelope', async () => {
    const response = await request(server).get('/api/health/ready').expect('Cache-Control', 'no-store').expect(200);

    expect(response.body).toEqual({ statusCode: 200, success: true, data: { status: 'ok' } });
    expect(ready).toHaveBeenCalledTimes(1);
  });

  it('returns a generic 503 without leaking infrastructure details', async () => {
    ready.mockResolvedValue(false);
    const response = await request(server).get('/api/health/ready').expect('Cache-Control', 'no-store').expect(503);

    expect(response.body).toEqual({
      statusCode: 503,
      success: false,
      error: { code: 'SERVICE_NOT_READY', message: 'Service is not ready.', details: [] },
    });
  });
});
