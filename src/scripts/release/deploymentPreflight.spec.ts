import { describe, expect, it } from 'vitest';

import { checkDeployment } from './deploymentPreflight.js';

const backend = {
  NODE_ENV: 'production',
  FRONTEND_URL: 'https://web.example.invalid',
  DATABASE_URL: 'postgresql://fixture:fixture@localhost:5432/fixture',
  STRIPE_SECRET_KEY: 'sk_test_fixture',
  STRIPE_WEBHOOK_SECRET: 'whsec_fixture',
  AUTH_JWT_SECRET: '1'.repeat(64),
  AUTH_CSRF_SECRET: '2'.repeat(64),
  NOTIFICATION_ENCRYPTION_KEY: '3'.repeat(64),
  QUOTE_SHARE_RATE_LIMIT_SECRET: '4'.repeat(64),
  RESEND_API_KEY: 'fixture',
  MAIL_FROM_EMAIL: 'fixture@example.invalid',
  MAIL_FROM_NAME: 'Fixture',
  STORAGE_S3_ENDPOINT: 'https://storage.example.invalid',
  STORAGE_S3_ACCESS_KEY_ID: 'fixture',
  STORAGE_S3_SECRET_ACCESS_KEY: 'fixture',
  STORAGE_BUCKET: 'fixture-bucket',
  STORAGE_PRIVATE_BUCKET: 'fixture-private-bucket',
  STORAGE_PUBLIC_BASE_URL: 'https://assets.example.invalid',
  AUTH_GOOGLE_CLIENT_ID: 'fixture.apps.googleusercontent.com',
  ...Object.fromEntries(
    [
      'VERIFY_EMAIL',
      'RESET_PASSWORD',
      'PASSWORD_CHANGED',
      'ORGANIZATION_INVITATION',
      'PAYMENT_FAILED',
      'PAYMENT_ACTION_REQUIRED',
      'SUBSCRIPTION_CANCELED',
      'SUBSCRIPTION_ACTIVATED',
      'PAYMENT_CONFIRMED',
      'PLAN_CHANGE_CONFIRMED',
      'REVIEW_REQUEST',
      'QUOTE_FOLLOW_UP',
      'WORK_ORDER_REMINDER',
      'RECEIVABLE_DUE_SOON',
      'RECEIVABLE_OVERDUE',
      'TRIAL_LIFECYCLE',
    ].map((name) => ['RESEND_TEMPLATE_' + name, 'fixture-template']),
  ),
};

const apiOrigin = 'https://api.example.invalid';
const frontend = {
  NEXT_PUBLIC_SITE_URL: backend.FRONTEND_URL,
  NEXT_PUBLIC_BASE_URL_API: apiOrigin,
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_test_fixture',
  NEXT_PUBLIC_GOOGLE_CLIENT_ID: backend.AUTH_GOOGLE_CLIENT_ID,
  LEGAL_PUBLICATION_MODE: 'preview',
};
const liveBackend = { ...backend, STRIPE_SECRET_KEY: 'sk_live_fixture' };
const liveFrontend = {
  ...frontend,
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_live_fixture',
  LEGAL_PUBLICATION_MODE: 'live',
  LEGAL_ENTITY_TYPE: 'INDIVIDUAL',
  LEGAL_PROVIDER_NAME: 'Synthetic fixture',
  LEGAL_PROVIDER_DOCUMENT: '12345678901',
  LEGAL_PROVIDER_ADDRESS: 'Synthetic fixture address',
  LEGAL_SUPPORT_EMAIL: 'support@example.invalid',
  LEGAL_PRIVACY_EMAIL: 'privacy@example.invalid',
};

describe('deployment configuration preflight', () => {
  it('accepts compatible staging and initial live publication snapshots', () => {
    expect(checkDeployment(backend, frontend, apiOrigin, 'preview')).toEqual([]);
    expect(checkDeployment(liveBackend, liveFrontend, apiOrigin, 'live')).toEqual([]);
  });

  it('rejects mismatched or unsafe origins and OAuth clients', () => {
    const issues = checkDeployment(
      backend,
      {
        ...frontend,
        NEXT_PUBLIC_SITE_URL: 'https://another.example.invalid',
        NEXT_PUBLIC_BASE_URL_API: apiOrigin + '/api',
        NEXT_PUBLIC_GOOGLE_CLIENT_ID: 'other.apps.googleusercontent.com',
      },
      apiOrigin,
      'preview',
    );

    expect(issues).toEqual(
      expect.arrayContaining([
        'NEXT_PUBLIC_BASE_URL_API must match the expected HTTPS API origin.',
        'FRONTEND_URL must match NEXT_PUBLIC_SITE_URL.',
        'NEXT_PUBLIC_GOOGLE_CLIENT_ID must match AUTH_GOOGLE_CLIENT_ID.',
      ]),
    );
    expect(checkDeployment(backend, frontend, 'http://api.example.invalid', 'preview')).not.toEqual([]);
  });

  it('fails when Stripe mode and the intended legal publication mode disagree', () => {
    expect(checkDeployment(liveBackend, frontend, apiOrigin, 'preview')).toContain(
      'Stripe server and publishable keys must both use test mode.',
    );
    expect(checkDeployment(backend, liveFrontend, apiOrigin, 'live')).toContain(
      'Stripe server and publishable keys must both use live mode.',
    );
    expect(checkDeployment(backend, { ...frontend, LEGAL_PUBLICATION_MODE: undefined }, apiOrigin, 'preview')).toContain(
      'LEGAL_PUBLICATION_MODE must explicitly match the expected publication mode.',
    );
    expect(checkDeployment(liveBackend, { ...liveFrontend, LEGAL_PROVIDER_DOCUMENT: undefined }, apiOrigin, 'live')).toContain(
      'LEGAL_PROVIDER_DOCUMENT is required for live publication.',
    );
  });

  it('requires a private bucket and keeps preview separate from live Mercado Pago', () => {
    expect(checkDeployment({ ...backend, STORAGE_PRIVATE_BUCKET: undefined }, frontend, apiOrigin, 'preview')).toContain(
      'STORAGE_PRIVATE_BUCKET must be configured separately from STORAGE_BUCKET for private attachments.',
    );
    expect(checkDeployment({ ...backend, MERCADO_PAGO_LIVE_MODE: 'true' }, frontend, apiOrigin, 'preview')).toContain(
      'Preview deployment must not use live Mercado Pago mode or live webhook intake.',
    );
  });

  it('rejects even an attested live Pix pilot during initial release', () => {
    const approvedPilot = {
      ...liveBackend,
      MERCADO_PAGO_ENABLED: 'true',
      MERCADO_PAGO_LIVE_MODE: 'true',
      MERCADO_PAGO_LIVE_WEBHOOK_ENABLED: 'true',
      MERCADO_PAGO_LIVE_WEBHOOK_WORKER_ENABLED: 'true',
      MERCADO_PAGO_LIVE_WEBHOOK_SECRET: 'fixture-live-signing-secret',
      MERCADO_PAGO_CLIENT_ID: '123456789',
      MERCADO_PAGO_CLIENT_SECRET: 'fixture-client-secret',
      MERCADO_PAGO_ENCRYPTION_KEY: '5'.repeat(64),
      MERCADO_PAGO_LIVE_HOMOLOGATION_APPROVED: 'true',
      MERCADO_PAGO_LIVE_PILOT_ORGANIZATION_ID: '4586a4c1-924c-4a48-9949-a837e7540c2c',
      MERCADO_PAGO_LIVE_PILOT_ACCOUNT_ID: '123456',
      MERCADO_PAGO_LIVE_PILOT_MAX_AMOUNT_IN_CENTS: '10000',
      MERCADO_PAGO_LIVE_PIX_ENABLED: 'true',
    };

    expect(checkDeployment(approvedPilot, liveFrontend, apiOrigin, 'live')).toContain(
      'Initial release requires MERCADO_PAGO_LIVE_PIX_ENABLED to remain false pending pilot acceptance.',
    );
  });

  it('redacts invalid values and rejects known private values in public variables', () => {
    const secret = 'synthetic-confidential-marker';
    const issues = checkDeployment(
      { ...backend, AUTH_JWT_SECRET: secret },
      { ...frontend, NEXT_PUBLIC_STRIPE_SECRET_KEY: secret, NEXT_PUBLIC_SITE_URL: `https://${secret}@example.invalid` },
      apiOrigin,
      'preview',
    );

    expect(issues).toContain('Backend environment does not pass the existing API configuration validation.');
    expect(issues).toContain('NEXT_PUBLIC_STRIPE_SECRET_KEY must not expose a server-side value.');
    expect(JSON.stringify(issues)).not.toContain(secret);
  });
});
