import { describe, expect, it } from 'vitest';

import type { QueueRow } from './queueSnapshot.js';
import { summarizeQueues } from './queueSnapshot.js';

const now = new Date('2026-12-02T00:00:00.000Z');

function rows(): QueueRow[] {
  return ['stripe', 'notifications', 'mercado-pago-sandbox', 'mercado-pago-live'].map((queue) => ({
    queue,
    pending: 0n,
    ready: 0n,
    oldestReadySeconds: 0n,
    expiredLeases: 0n,
    terminal: 0n,
  }));
}

describe('operational queue snapshot', () => {
  it('reports all queues without identifiers and handles scheduled work without raising an alert', () => {
    const data = rows();
    data[0] = { ...data[0]!, pending: 2n };
    data[1] = { ...data[1]!, pending: 1n, ready: 1n, oldestReadySeconds: 299n };

    const snapshot = summarizeQueues(data, now);

    expect(snapshot.attention).toBe(false);
    expect(snapshot.observedAt).toBe(now.toISOString());
    expect(snapshot.queues.map((queue) => queue.queue)).toEqual(rows().map((queue) => queue.queue));
    expect(JSON.stringify(snapshot)).not.toContain('leaseToken');
  });

  it('flags aged eligible work, expired leases and terminal failures or reviews independently', () => {
    const data = rows();
    data[0] = { ...data[0]!, pending: 1n, ready: 1n, oldestReadySeconds: 300n };
    data[1] = { ...data[1]!, pending: 1n, expiredLeases: 1n };
    data[2] = { ...data[2]!, terminal: 1n };

    const snapshot = summarizeQueues(data, now);

    expect(snapshot.attention).toBe(true);
    expect(snapshot.queues.map((queue) => queue.attention)).toEqual([true, true, true, false]);
  });

  it('rejects incomplete or internally inconsistent metrics instead of returning a healthy result', () => {
    const data = rows();
    expect(() => summarizeQueues(data.slice(1), now)).toThrow('Incomplete queue snapshot');
    expect(() => summarizeQueues([data[0]!, ...data.slice(0, 3)], now)).toThrow('Incomplete queue snapshot');
    expect(() => summarizeQueues([{ ...data[0]!, ready: 1n }, ...data.slice(1)], now)).toThrow(
      'Inconsistent queue snapshot',
    );
    expect(() => summarizeQueues([{ ...data[0]!, pending: -1n }, ...data.slice(1)], now)).toThrow(
      'Invalid queue metric',
    );
    expect(() => summarizeQueues([{ ...data[0]!, pending: 9007199254740992n }, ...data.slice(1)], now)).toThrow(
      'Invalid queue metric',
    );
  });
});
