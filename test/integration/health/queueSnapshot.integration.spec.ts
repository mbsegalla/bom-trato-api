import { expect, it } from 'vitest';

import { readQueueSnapshot } from '../../../src/scripts/operations/queueSnapshot.js';
import { createDisposableDatabaseFixture, databaseSuite } from '../support/disposableDatabase.fixture.js';

databaseSuite('operational queue snapshot (disposable PostgreSQL)', () => {
  const db = createDisposableDatabaseFixture();

  it('executes the read-only aggregate query against the migrated database', async () => {
    const snapshot = await readQueueSnapshot(db.prisma);

    expect(snapshot.queues.map((queue) => queue.queue)).toEqual([
      'stripe',
      'notifications',
      'mercado-pago-sandbox',
      'mercado-pago-live',
    ]);

    for (const queue of snapshot.queues) {
      expect(Number.isSafeInteger(queue.pending)).toBe(true);
      expect(queue.ready).toBeLessThanOrEqual(queue.pending);
      expect(queue.expiredLeases).toBeLessThanOrEqual(queue.pending);
      expect(queue.terminal).toBeGreaterThanOrEqual(0);
      expect(Object.keys(queue).sort()).toEqual(
        ['queue', 'pending', 'ready', 'oldestReadySeconds', 'expiredLeases', 'terminal', 'attention'].sort(),
      );
    }
  });
});
