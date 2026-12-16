import { NodeEnvironment } from '../../config/types/env.types.js';
import { validateEnvironment } from '../../config/validation/env.validation.js';

export type DeploymentEnvironment = Record<string, string | undefined>;

export type PublicationMode = 'preview' | 'live';

const legalFields = [
  'LEGAL_PROVIDER_NAME',
  'LEGAL_PROVIDER_DOCUMENT',
  'LEGAL_PROVIDER_ADDRESS',
  'LEGAL_SUPPORT_EMAIL',
  'LEGAL_PRIVACY_EMAIL',
] as const;

const secretFields = [
  'DATABASE_URL',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'AUTH_JWT_SECRET',
  'AUTH_CSRF_SECRET',
  'RESEND_API_KEY',
  'NOTIFICATION_ENCRYPTION_KEY',
  'RECEIVING_SETTINGS_ENCRYPTION_KEY',
  'QUOTE_SHARE_RATE_LIMIT_SECRET',
  'STORAGE_S3_SECRET_ACCESS_KEY',
  'MERCADO_PAGO_CLIENT_SECRET',
  'MERCADO_PAGO_ENCRYPTION_KEY',
  'MERCADO_PAGO_WEBHOOK_SECRET',
  'MERCADO_PAGO_LIVE_WEBHOOK_SECRET',
  'LEGAL_PROVIDER_DOCUMENT',
  'LEGAL_PROVIDER_ADDRESS',
] as const;

function httpsOrigin(value: string | undefined): string | null {
  if (!value) {
    return null;
  }

  try {
    const url = new URL(value);

    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

function isHttpsResource(value: string): boolean {
  const url = new URL(value);

  return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash;
}

/**
 * Checks explicit deployment snapshots without loading process.env, connecting
 * to PostgreSQL or contacting a provider. Findings contain fixed messages and
 * variable names only, never values or underlying exception details.
 */
export function checkDeployment(
  backend: DeploymentEnvironment,
  frontend: DeploymentEnvironment,
  expectedApiOrigin: string,
  mode: PublicationMode,
): string[] {
  if (mode !== 'preview' && mode !== 'live') {
    return ['Expected publication mode must be preview or live.'];
  }

  const issues: string[] = [];
  const expectedApi = httpsOrigin(expectedApiOrigin);
  const web = httpsOrigin(frontend.NEXT_PUBLIC_SITE_URL);
  const api = httpsOrigin(frontend.NEXT_PUBLIC_BASE_URL_API);

  if (!expectedApi) {

    issues.push('Expected API origin must be a credential-free HTTPS origin.');

  }
  if (!web) {
    issues.push('NEXT_PUBLIC_SITE_URL must be a credential-free HTTPS origin.');
  }
  if (!api || (expectedApi && api !== expectedApi)) {
    issues.push('NEXT_PUBLIC_BASE_URL_API must match the expected HTTPS API origin.');
  }

  if (frontend.LEGAL_PUBLICATION_MODE !== mode) {
    issues.push('LEGAL_PUBLICATION_MODE must explicitly match the expected publication mode.');
  }

  if (mode === 'live') {
    if (frontend.LEGAL_ENTITY_TYPE !== 'INDIVIDUAL' && frontend.LEGAL_ENTITY_TYPE !== 'COMPANY') {
      issues.push('LEGAL_ENTITY_TYPE must be INDIVIDUAL or COMPANY for live publication.');
    }

    for (const field of legalFields) {
      if (!frontend[field]?.trim()) {
        issues.push(`${field} is required for live publication.`);
      }
    }
  }

  for (const field of secretFields) {
    const publicField = `NEXT_PUBLIC_${field}`;

    if (publicField in frontend || publicField in backend) {
      issues.push(`${publicField} must not expose a server-side value.`);
    }
  }

  let env: ReturnType<typeof validateEnvironment>;

  try {
    env = validateEnvironment(backend);
  } catch {
    issues.push('Backend environment does not pass the existing API configuration validation.');
    return issues;
  }

  if (env.NODE_ENV !== NodeEnvironment.PRODUCTION) {
    issues.push('NODE_ENV must be production for the deployed API, including staging.');
  }

  if (frontend.NODE_ENV && frontend.NODE_ENV !== 'production') {
    issues.push('Frontend NODE_ENV must be production when explicitly configured for deployment.');
  }

  if (!web || httpsOrigin(env.FRONTEND_URL) !== web) {
    issues.push('FRONTEND_URL must match NEXT_PUBLIC_SITE_URL.');
  }

  const stripeMode = mode === 'preview' ? 'test' : 'live';
  const secretMode = /^(?:sk|rk)_(test|live)_/.exec(env.STRIPE_SECRET_KEY)?.[1];
  const publicMode = /^pk_(test|live)_[A-Za-z0-9]+$/.exec(frontend.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '')?.[1];

  if (secretMode !== stripeMode || publicMode !== stripeMode) {
    issues.push(`Stripe server and publishable keys must both use ${stripeMode} mode.`);
  }

  if (frontend.NEXT_PUBLIC_GOOGLE_CLIENT_ID !== env.AUTH_GOOGLE_CLIENT_ID) {
    issues.push('NEXT_PUBLIC_GOOGLE_CLIENT_ID must match AUTH_GOOGLE_CLIENT_ID.');
  }

  if (!env.STORAGE_PRIVATE_BUCKET) {
    issues.push('STORAGE_PRIVATE_BUCKET must be configured separately from STORAGE_BUCKET for private attachments.');
  }

  if (!isHttpsResource(env.STORAGE_S3_ENDPOINT) || !isHttpsResource(env.STORAGE_PUBLIC_BASE_URL)) {
    issues.push('Storage endpoint and public asset URL must use HTTPS without embedded credentials.');
  }

  if (mode === 'preview' && (env.MERCADO_PAGO_LIVE_MODE || env.MERCADO_PAGO_LIVE_WEBHOOK_ENABLED)) {
    issues.push('Preview deployment must not use live Mercado Pago mode or live webhook intake.');
  }

  if (env.MERCADO_PAGO_LIVE_PIX_ENABLED) {
    issues.push('Initial release requires MERCADO_PAGO_LIVE_PIX_ENABLED to remain false pending pilot acceptance.');
  }

  return issues;
}
