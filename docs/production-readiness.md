# Production readiness

## Health checks

The public HTTP endpoints contain only a generic status and use the standard API response envelope.

| Endpoint              | Purpose                                  | Success | Failure                |
| --------------------- | ---------------------------------------- | ------- | ---------------------- |
| GET /api/health/live  | HTTP process liveness; no database query | 200     | Unreachable or non-200 |
| GET /api/health/ready | Database connectivity/readiness          | 200     | 503 SERVICE_NOT_READY  |

Readiness runs a bounded PostgreSQL probe (transaction acquisition 1 second, transaction timeout 2 seconds, SQL statement timeout 1 second). Concurrent callers share an in-flight check; successful and unsuccessful results are reused for 2 seconds. Both HTTP responses use Cache-Control: no-store. Keep external probe request timeouts longer than the expected acquisition and execution budget; verify them against the actual hosting platform.

Configure liveness to detect a failed process, not to restart a healthy process merely because PostgreSQL is temporarily unavailable. Configure readiness to remove instances from traffic during database outages. These probes do not assert migration consistency, provider connectivity, background worker health, email delivery or business-level availability.

## HTTP security baseline

API responses under `/api` default to `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer` before authentication, CORS and request handling. An intentional route-specific cache policy can override the default. Express framework identification is disabled. This protects public token endpoints, rejected requests and private responses without changing authentication or CORS. It is not a replacement for authorization, secure cookies or a reviewed content security policy.

Verify these headers on successful, unauthorized, forbidden and not-found requests through the actual reverse proxy/CDN. Configure HTTPS redirects and HSTS at the trusted ingress after verifying TLS and all affected subdomains; no blanket HSTS preload or provider-specific cross-origin restrictions are enabled here.

## Release checklist

Passing functional CI is necessary but does not authorize production traffic. Record the candidate frontend and backend SHA, deployment environment, evidence link, owner and decision for each gate.

- Confirm API and frontend builds, migration validation and integrated desktop/mobile tests for the exact release candidate.
- Verify secret injection, HTTPS, trusted proxy addresses, CORS, cookies, OAuth redirect origins and production-only settings without logging credential values.
- Run the migration on a restored isolated copy before the target deployment. Review backwards compatibility, maintenance needs and rollback feasibility. Do not automatically roll back database migrations.
- Restore a recent backup into a separate disposable database. Validate key record counts, tenant isolation and a critical read/write flow. Record recovery time and recoverable timestamp against the agreed RTO/RPO.
- Establish alerts for sustained readiness failures, unexpected 5xx, latency, database saturation, billing/notification backlog, webhook failures and worker retries. Verify alert delivery and recovery in staging.
- Run representative sustained load against isolated staging with providers disabled or sandboxed. Record error rate, p50/p95/p99 latency, connection utilization and worker backlog. Define acceptable thresholds before the test; do not claim capacity from unit tests.
- Verify subscription lifecycle, OAuth and actual authorized test email delivery. Follow the Mercado Pago production pilot runbook before enabling any live Pix feature.
- Confirm accessibility, mobile flows, data retention, privacy terms, tenant access and incident handling with the release owner.

## Deployment configuration preflight

Before deploying the initial release, run the local configuration checker from
the API repository with explicit, resolved environment snapshots:

```bash
pnpm release:preflight /secure/api.env /secure/web.env https://api-staging.example.invalid preview
```

The snapshots must contain the actual effective values for the intended build
and runtime, not templates or unresolved variable references. Keep both files
outside version control with restricted filesystem permissions. Do not attach
them to pull requests, logs or chat. The command uses the existing backend
configuration validator, parses the supplied files without merging the current
shell environment, and never starts Nest, connects to a database or calls a
provider. It reports fixed findings and variable names only.

Preview is the default: the deployed API must use production runtime settings
with HTTPS, explicitly preview legal publication, Stripe test keys on both
sides and no live Mercado Pago mode. For an approved initial commercial
release, pass `live` to expect explicit live legal publication and live Stripe
keys. The command does not activate anything. Both modes verify the expected
API origin, matching frontend origin and Google client ID, separate private
storage bucket, HTTPS storage URLs and absence of known server-only variables
under a public prefix. Live Pix remains disallowed by this initial-release
check, even if the separate bounded pilot configuration is valid.

A passing check does not validate credential ownership, account identity,
legal document contents, full frontend build configuration, actual storage
permissions, reverse proxy behavior or external service connectivity. Complete
the frontend build, the authorized HTTPS smoke check, provider acceptance and
owner approval independently. The runtime validation policy is unchanged.

## Operational queue monitoring

Run an aggregate queue snapshot against the explicitly authorized database:

```bash
pnpm ops:queues /secure/api.env
```

For repeated checks, build once and invoke
`node dist/scripts/operations/checkQueues.js /secure/api.env` from a secured
operator job. Use an effective environment snapshot outside version control;
the command reads only its database connection setting. Prefer a read-only
monitoring database role with access to the four inbox/outbox tables. The
transaction is read-only with a bounded statement and transaction timeout.
No application workers are started, no external provider is contacted, and
no jobs are retried, released or mutated.

Each JSON report includes counts for Stripe webhooks, notification outbox and
both Mercado Pago webhook inboxes. `pending` includes scheduled and leased
nonterminal work; `ready` follows eligibility and lease expiry conditions
rather than treating scheduled future retries as overdue. Mercado Pago
counts cover all persisted client IDs, not just the configured active
client. `terminal` counts retained failed notifications, failed Stripe
events or Mercado Pago review-required events. Historical terminal records
may keep the attention flag active; review the trend and do not purge data
or retry events just to clear the flag. Skipped notifications are excluded.

Exit codes: 0 = no attention condition in the snapshot; 1 = ready work has
waited at least 300 seconds, a lease has expired, or terminal work exists;
2 = snapshot could not be obtained. The 300-second limit is a provisional
triage threshold, not an agreed production SLO. A clean snapshot cannot
establish that a worker is running, that all recurring jobs are healthy,
or that a provider delivered its messages.

See [observability and incident triage](observability.md) for the initial
monitoring and alert acceptance plan.

## External provider acceptance

Separate automated application evidence from provider evidence. Complete these checks in a dedicated HTTPS staging environment with authorized provider test accounts and synthetic customers before enabling real transactions.

| Provider       | Acceptance evidence                                                                                                                                                                                                                                                                                                                       | Activation restriction                                                                                         |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Stripe         | Confirm API key mode, matching frontend publishable key, webhook endpoint and signing secret for the same mode. Verify configured BRL recurring products/prices, successful checkout, failed/required-action payment, renewal, cancellation, plan change and payment-method update. Reconcile local records against the Stripe dashboard. | Do not copy test Stripe IDs into a live catalog; review worker state and retry backlog before switching modes. |
| Google OAuth   | Confirm exact frontend origin and authorized client ID. Verify sign-in, account linking, session restoration and rejection of an unrelated identity using approved test accounts.                                                                                                                                                         | Keep the authorized origin list minimal; do not use production user credentials in tests.                      |
| Resend         | Verify sender domain and each configured template, then exercise verification, password reset and billing messages using controlled recipient mailboxes. Review delivery outcomes.                                                                                                                                                        | Never send a test campaign to actual customers.                                                                |
| Object storage | Verify separate public/private buckets, service credentials, scoped object access, upload/download and deletion for synthetic work-order photos.                                                                                                                                                                                          | No public access to private work-order originals.                                                              |
| Mercado Pago   | Complete the existing sandbox and production pilot runbooks and compare provider events and local ledger outcomes.                                                                                                                                                                                                                        | Live Pix remains disabled unless the explicit bounded pilot gate has been satisfied.                           |

Stripe webhook mode is derived from the configured server key (test or live). Even a correctly signed event from the opposite mode is rejected before persistence. This prevents mixing environments when an endpoint or signing secret is misconfigured; it does not establish that the signing secret belongs to the intended account. Verify mode/account binding in the provider dashboard.

Record candidate SHAs, provider mode, test case, expected and actual outcome, evidence reference, reviewer and acceptance date. Do not attach secret values, access tokens, customer details or raw provider payloads. An unavailable provider or missing evidence remains an open release gate.

## Release procedure

1. Review the release evidence and confirm backups, restoration, rollback and provider settings.
2. Apply the reviewed migrations once, using the deployment migration job; then deploy the matching API and frontend revisions.
3. Observe readiness and liveness, perform non-destructive smoke checks, and verify telemetry.
4. Start with a controlled pilot and monitor defined release thresholds.
5. If a critical gate fails, stop new traffic and use the reviewed rollback or forward-fix plan. Reconcile any recorded payment events rather than blindly replaying them.

No production deployment, external charge, secret change or enablement of live payment features is performed by this document.
