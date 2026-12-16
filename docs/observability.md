# Initial operational observability

The API already includes structured logging, request correlation, generic
public health probes and the optional New Relic agent. Keep the existing
agent disabled in isolated CI. Enable it only through the intended hosting
environment and confirm the telemetry destination, access control,
retention and redaction policy before production.

## Initial alert acceptance matrix

The following conditions are proposed starting points for a controlled
staging pilot. Agree actual thresholds and alert recipients with the
operator; none of these policies has been provisioned in New Relic.

| Signal                  | Initial investigation trigger                                  | Evidence and response                                                                                                                           |
| ----------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Liveness                | Repeated failed external probes                                | Check process restarts and application startup logs.                                                                                            |
| Readiness               | Sustained failures over 2 minutes                              | Check database connectivity, pool saturation and migrations; do not restart healthy processes solely because the DB is temporarily unavailable. |
| HTTP 5xx                | Sustained increase over the agreed baseline                    | Inspect APM error rate, affected transaction and correlated request ID; distinguish expected client rejections.                                 |
| Latency                 | p95 above agreed staging target for 5 minutes                  | Inspect throughput, database time, pool saturation and external dependency latency.                                                             |
| Durable queues          | Snapshot attention or collection failure on repeated checks    | Inspect oldest eligible work, expired leases and terminal counts; determine whether the responsible worker is enabled and healthy.              |
| Stripe and Mercado Pago | New failed events or growing review-required counts            | Investigate provider delivery and local reconciliation; use existing recovery runbooks only after verifying ownership and current state.        |
| Notifications           | Growing ready age or failed outbox records                     | Verify worker configuration, provider status and controlled mailbox delivery.                                                                   |
| Backup                  | Missing successful scheduled backup or failed restore exercise | Investigate backup infrastructure and perform an authorized isolated recovery.                                                                  |

## New Relic deployment verification

Use the existing agent configuration in `newrelic.cjs`. Configure the
existing `NEW_RELIC_ENABLED`, `NEW_RELIC_APP_NAME` and license setting in
the hosting platform; keep license values out of repository files and
evidence. Use distinct service names for staging and production. Confirm
the API process is started with the configured agent loader, and verify
APM transactions, database timing and error telemetry in the selected
environment.

The existing logger includes service/environment and request correlation
fields. Use structured context and status code to investigate server
errors. Review forwarded log samples and APM attributes for personal data,
tokens, raw payloads and credential leakage before enabling forwarding
for real customer traffic. Existing redaction is a baseline, not proof
that arbitrary provider exception messages are safe. Restrict access to
telemetry and never attach raw customer logs to a release record.

The queue snapshot is a separate operator command, not an APM event or
public endpoint. To monitor it automatically, schedule the already-built
command in an authorized job, route its JSON output through the approved
telemetry pipeline, and alert on missing reports as well as attention
conditions. Use an interval long enough for the bounded query and review
database cost. Do not create a loop that restarts workers or mutates
payment records on alert.

## Staging acceptance

1. Verify health probe results and baseline APM metrics from the intended environment.
2. Confirm the queue command against the authorized staging database with synthetic records.
3. Exercise safe simulated service and worker failures in staging, check alert delivery, then verify recovery.
4. Record alert policy, threshold, owner, notification channel, evidence link and date; do not attach credentials or raw payloads.
5. Confirm production rollback and provider-specific recovery procedures before approval.

No actual New Relic policies, schedules, provider calls or production
incidents are created by this repository change.
