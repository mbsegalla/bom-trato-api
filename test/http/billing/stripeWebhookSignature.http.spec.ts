import 'reflect-metadata';

import type { Server } from 'node:http';

import type { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import Stripe from 'stripe';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { GlobalExceptionFilter } from '../../../src/infrastructure/http/filters/globalException.filter.js';
import { ResponseInterceptor } from '../../../src/infrastructure/http/interceptors/response.interceptor.js';
import { BillingGateway } from '../../../src/modules/billing/application/ports/billingGateway.port.js';
import { BillingWebhookRepository } from '../../../src/modules/billing/application/ports/billingWebhookRepository.port.js';
import { StripeBillingGateway } from '../../../src/modules/billing/infrastructure/stripe/stripeBilling.gateway.js';
import { StripeWebhookController } from '../../../src/modules/billing/presentation/http/controllers/stripeWebhook.controller.js';

const secret = 'whsec_fixture_only';
const stripe = new Stripe('sk_test_fixture', { maxNetworkRetries: 0 });
const route = '/api/billing/webhooks/stripe';
const event = {
  id: 'evt_fixture_signed',
  object: 'event',
  type: 'invoice.paid',
  livemode: false,
  data: { object: { id: 'in_fixture', customer: 'cus_fixture' } },
};

function sign(payload: string, timestamp = Math.floor(Date.now() / 1000), signingSecret = secret) {
  return stripe.webhooks.generateTestHeaderString({ payload, secret: signingSecret, timestamp });
}

describe('Stripe raw-body signature and environment boundaries', () => {
  let app: INestApplication<Server>;
  let server: Server;
  const enqueue = vi.fn<BillingWebhookRepository['enqueue']>();

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [StripeWebhookController],
      providers: [
        { provide: BillingGateway, useValue: new StripeBillingGateway(stripe, secret, false) },
        { provide: BillingWebhookRepository, useValue: { enqueue } },
      ],
    }).compile();

    app = module.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor(app.get(Reflector)));
    await app.init();
    server = app.getHttpServer();
  });

  beforeEach(() => {
    enqueue.mockReset().mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('verifies the exact raw HTTP payload using the real Stripe SDK without network calls', async () => {
    const payload = JSON.stringify(event, null, 2);

    await request(server)
      .post(route)
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', sign(payload))
      .send(payload)
      .expect(200);

    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledWith({
      id: event.id,
      type: event.type,
      stripeCustomerId: 'cus_fixture',
      stripeObjectId: 'in_fixture',
    });
  });

  it('rejects missing, mismatched, expired or tampered signatures without persistence', async () => {
    const payload = JSON.stringify(event);
    const timestamp = Math.floor(Date.now() / 1000);

    await request(server).post(route).set('Content-Type', 'application/json').send(payload).expect(400);

    for (const signature of [
      sign(payload, timestamp, 'whsec_unrelated_fixture'),
      sign(payload, timestamp - 600),
      sign(payload + ' '),
    ]) {
      await request(server)
        .post(route)
        .set('Content-Type', 'application/json')
        .set('Stripe-Signature', signature)
        .send(payload)
        .expect(400);
    }

    expect(enqueue).not.toHaveBeenCalled();
  });

  it('rejects a validly signed live event in test mode', async () => {
    const payload = JSON.stringify({ ...event, livemode: true });

    await request(server)
      .post(route)
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', sign(payload))
      .send(payload)
      .expect(400);

    expect(enqueue).not.toHaveBeenCalled();
  });
});
