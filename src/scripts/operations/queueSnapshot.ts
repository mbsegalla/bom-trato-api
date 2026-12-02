import type { PrismaService } from '../../infrastructure/database/prisma.service.js';

const queueNames = ['stripe', 'notifications', 'mercado-pago-sandbox', 'mercado-pago-live'] as const;
const readyAgeLimitSeconds = 300;

type QueueName = (typeof queueNames)[number];

export interface QueueRow {
  queue: string;
  pending: bigint;
  ready: bigint;
  oldestReadySeconds: bigint;
  expiredLeases: bigint;
  terminal: bigint;
}

interface QueueSummary {
  queue: QueueName;
  pending: number;
  ready: number;
  oldestReadySeconds: number;
  expiredLeases: number;
  terminal: number;
  attention: boolean;
}

function count(value: bigint): number {
  const converted = Number(value);

  if (typeof value !== 'bigint' || !Number.isSafeInteger(converted) || converted < 0) {
    throw new Error('Invalid queue metric');
  }

  return converted;
}

export function summarizeQueues(rows: readonly QueueRow[], observedAt: Date) {
  if (rows.length !== queueNames.length) {
    throw new Error('Incomplete queue snapshot');
  }

  const queues: QueueSummary[] = queueNames.map((queue) => {
    const matches = rows.filter((row) => row.queue === queue);
    const row = matches[0];

    if (matches.length !== 1 || row === undefined) {
      throw new Error('Incomplete queue snapshot');
    }

    const pending = count(row.pending);
    const ready = count(row.ready);
    const oldestReadySeconds = count(row.oldestReadySeconds);
    const expiredLeases = count(row.expiredLeases);
    const terminal = count(row.terminal);

    if (ready > pending || expiredLeases > pending || (ready === 0 && oldestReadySeconds !== 0)) {
      throw new Error('Inconsistent queue snapshot');
    }

    return {
      queue,
      pending,
      ready,
      oldestReadySeconds,
      expiredLeases,
      terminal,
      attention: oldestReadySeconds >= readyAgeLimitSeconds || expiredLeases > 0 || terminal > 0,
    };
  });

  return {
    observedAt: observedAt.toISOString(),
    readyAgeLimitSeconds,
    attention: queues.some((queue) => queue.attention),
    queues,
  };
}

/**
 * One bounded, read-only database snapshot. No payloads, customer identities,
 * credentials, provider event IDs or lease tokens are returned.
 */
export async function readQueueSnapshot(prisma: PrismaService) {
  const rows = await prisma.$transaction(
    async (db) => {
      await db.$executeRaw`SET TRANSACTION READ ONLY`;
      await db.$executeRaw`SET LOCAL statement_timeout = '3000ms'`;

      return db.$queryRaw<QueueRow[]>`
        WITH queues(queue) AS (
          VALUES ('stripe'), ('notifications'), ('mercado-pago-sandbox'), ('mercado-pago-live')
        ), records AS (
        SELECT 'stripe' AS queue,
          "failedAt" IS NOT NULL AS terminal,
          CASE
            WHEN "processedAt" IS NULL AND "failedAt" IS NULL
              AND "nextAttemptAt" <= CURRENT_TIMESTAMP
              AND ("leaseToken" IS NULL OR "leaseExpiresAt" <= CURRENT_TIMESTAMP)
            THEN CASE
              WHEN "leaseToken" IS NULL THEN "nextAttemptAt"
              ELSE GREATEST("nextAttemptAt", "leaseExpiresAt")
            END
          END AS ready_at,
          ("processedAt" IS NULL AND "failedAt" IS NULL
            AND "leaseToken" IS NOT NULL AND "leaseExpiresAt" <= CURRENT_TIMESTAMP) AS expired
        FROM "StripeWebhookEvent"
        WHERE "processedAt" IS NULL OR "failedAt" IS NOT NULL
        UNION ALL
        SELECT 'notifications' AS queue,
          "status" = 'FAILED' AS terminal,
          CASE
            WHEN "status" = 'PENDING' AND "availableAt" <= CURRENT_TIMESTAMP THEN "availableAt"
            WHEN "status" = 'PROCESSING' AND "leaseUntil" <= CURRENT_TIMESTAMP THEN "leaseUntil"
          END AS ready_at,
          ("status" = 'PROCESSING' AND "leaseUntil" <= CURRENT_TIMESTAMP) AS expired
        FROM "NotificationOutbox"
        WHERE "status" IN ('PENDING', 'PROCESSING', 'FAILED')
        UNION ALL
        SELECT 'mercado-pago-sandbox' AS queue,
          "reviewRequiredAt" IS NOT NULL AS terminal,
          CASE
            WHEN "processedAt" IS NULL AND "reviewRequiredAt" IS NULL
              AND "nextAttemptAt" <= CURRENT_TIMESTAMP
              AND ("leaseToken" IS NULL OR "leaseExpiresAt" <= CURRENT_TIMESTAMP)
            THEN CASE
              WHEN "leaseToken" IS NULL THEN "nextAttemptAt"
              ELSE GREATEST("nextAttemptAt", "leaseExpiresAt")
            END
          END AS ready_at,
          ("processedAt" IS NULL AND "reviewRequiredAt" IS NULL
            AND "leaseToken" IS NOT NULL AND "leaseExpiresAt" <= CURRENT_TIMESTAMP) AS expired
        FROM "MercadoPagoWebhookEvent"
        WHERE "processedAt" IS NULL OR "reviewRequiredAt" IS NOT NULL
        UNION ALL
        SELECT 'mercado-pago-live' AS queue,
          "reviewRequiredAt" IS NOT NULL AS terminal,
          CASE
            WHEN "processedAt" IS NULL AND "reviewRequiredAt" IS NULL
              AND "nextAttemptAt" <= CURRENT_TIMESTAMP
              AND ("leaseToken" IS NULL OR "leaseExpiresAt" <= CURRENT_TIMESTAMP)
            THEN CASE
              WHEN "leaseToken" IS NULL THEN "nextAttemptAt"
              ELSE GREATEST("nextAttemptAt", "leaseExpiresAt")
            END
          END AS ready_at,
          ("processedAt" IS NULL AND "reviewRequiredAt" IS NULL
            AND "leaseToken" IS NOT NULL AND "leaseExpiresAt" <= CURRENT_TIMESTAMP) AS expired
        FROM "MercadoPagoLiveWebhookEvent"
        WHERE "processedAt" IS NULL OR "reviewRequiredAt" IS NOT NULL
        )
        SELECT queues.queue,
          COUNT(*) FILTER (WHERE records.terminal IS FALSE) AS pending,
          COUNT(records.ready_at) AS ready,
          COALESCE(FLOOR(EXTRACT(EPOCH FROM CURRENT_TIMESTAMP - MIN(records.ready_at))), 0)::bigint
            AS "oldestReadySeconds",
          COUNT(*) FILTER (WHERE records.expired IS TRUE) AS "expiredLeases",
          COUNT(*) FILTER (WHERE records.terminal IS TRUE) AS terminal
        FROM queues
        LEFT JOIN records ON records.queue = queues.queue
        GROUP BY queues.queue
      `;
    },
    { maxWait: 1000, timeout: 5000 },
  );

  return summarizeQueues(rows, new Date());
}
