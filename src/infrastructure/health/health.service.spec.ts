import { afterEach, describe, expect, it, vi } from 'vitest';

import type { PrismaService } from '../database/prisma.service.js';

import { HealthService } from './health.service.js';

describe('health service', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shares one database probe across concurrent requests and caches the result briefly', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));

    const transaction = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const service = new HealthService({ $transaction: transaction } as unknown as PrismaService);

    expect(await Promise.all([service.ready(), service.ready(), service.ready()])).toEqual([true, true, true]);
    expect(await service.ready()).toBe(true);
    expect(transaction).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(2001);

    expect(await service.ready()).toBe(true);
    expect(transaction).toHaveBeenCalledTimes(2);
  });

  it('fails closed and checks again after a brief database outage', async () => {
    vi.useFakeTimers();
    const transaction = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('Private database diagnostic'))
      .mockResolvedValue(undefined);
    const service = new HealthService({ $transaction: transaction } as unknown as PrismaService);

    expect(await service.ready()).toBe(false);
    expect(await service.ready()).toBe(false);
    expect(transaction).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(2001);

    expect(await service.ready()).toBe(true);
    expect(transaction).toHaveBeenCalledTimes(2);
  });
});
