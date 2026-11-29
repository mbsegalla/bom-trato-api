import { randomBytes } from 'node:crypto';

import type { Request, Response } from 'express';
import { expect, it, vi } from 'vitest';

import { PostgresAuthRateLimit } from '../../../src/modules/auth/infrastructure/rateLimits/postgresAuthRateLimit.js';
import { hmacSha256 } from '../../../src/shared/security/hmac.js';
import { createDisposableDatabaseFixture, databaseSuite } from '../support/disposableDatabase.fixture.js';

databaseSuite('authentication rate limits (disposable PostgreSQL)', () => {
  const db = createDisposableDatabaseFixture();

  function fixture(identities: string[]) {
    const secret = randomBytes(32).toString('hex');
    const keys = identities.map((identity) => hmacSha256(secret, identity, 'hex'));
    db.cleanup(() => db.prisma.authRateLimit.deleteMany({ where: { key: { in: keys } } }));

    return {
      keys,
      limiters: [new PostgresAuthRateLimit(db.prisma, secret), new PostgresAuthRateLimit(db.prisma, secret)],
    };
  }

  function response(): Response {
    return { setHeader: vi.fn() } as unknown as Response;
  }

  function request(ip: string, email: string): Request {
    return { ip, body: { email }, socket: {} } as unknown as Request;
  }

  async function expectBurst(operations: Promise<void>[], allowed: number): Promise<void> {
    const results = await Promise.allSettled(operations);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(allowed);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(operations.length - allowed);

    for (const result of results) {
      if (result.status === 'rejected') {
        expect(result.reason).toMatchObject({ status: 429 });
      }
    }
  }

  it('enforces the same account quota across IPs and limiter instances', async () => {
    const email = 'owner@example.invalid';
    const ips = ['192.0.2.10', '192.0.2.11'];
    const f = fixture([...ips.flatMap((ip) => ['ip:' + ip, 'route:login:' + ip]), 'email:login:' + email]);

    await expectBurst(
      Array.from({ length: 16 }, (_, index) => {
        const instance = index % 2;

        return f.limiters[instance].check(request(ips[instance], email), response(), 'login');
      }),
      10,
    );

    expect((await db.prisma.authRateLimit.findUniqueOrThrow({ where: { key: f.keys[4] } })).count).toBe(16);
  }, 30000);

  it('accepts exactly 30 session requests across concurrent limiter instances', async () => {
    const f = fixture(['session:sessions:session-a', 'session:sessions:session-b']);

    await expectBurst(
      Array.from({ length: 40 }, (_, index) => f.limiters[index % 2].checkSession('session-a', response(), 'sessions')),
      30,
    );
    await f.limiters[0].checkSession('session-b', response(), 'sessions');

    await db.prisma.authRateLimit.update({
      where: { key: f.keys[0] },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await f.limiters[1].checkSession('session-a', response(), 'sessions');

    expect((await db.prisma.authRateLimit.findUniqueOrThrow({ where: { key: f.keys[0] } })).count).toBe(1);
  }, 30000);

  it('allows one email delivery during a concurrent cooldown burst', async () => {
    const ip = '192.0.2.12';
    const email = 'owner@example.invalid';
    const f = fixture([
      'ip:' + ip,
      'route:forgot-password:' + ip,
      'email-cooldown:forgot-password:' + email,
      'email:forgot-password:' + email,
    ]);

    await expectBurst(
      Array.from({ length: 8 }, (_, index) =>
        f.limiters[index % 2].check(request(ip, email), response(), 'forgot-password'),
      ),
      1,
    );
    expect((await db.prisma.authRateLimit.findUniqueOrThrow({ where: { key: f.keys[3] } })).count).toBe(1);
  }, 30000);

  it('shares failed credential counts and releases an expired lockout', async () => {
    const ip = '192.0.2.13';
    const email = 'owner@example.invalid';
    const f = fixture(['login-failure:' + ip + ':' + email]);
    const req = request(ip, email);

    await expectBurst(
      Array.from({ length: 8 }, (_, index) => f.limiters[index % 2].recordLoginFailure(req, email, response())),
      5,
    );

    const setHeader = vi.fn();
    const blocked = { setHeader } as unknown as Response;
    await expect(f.limiters[0].checkLoginFailures(req, email, blocked)).rejects.toMatchObject({ status: 429 });
    expect(setHeader).toHaveBeenCalledWith('Retry-After', expect.stringMatching(/^\d+$/));

    await db.prisma.authRateLimit.update({
      where: { key: f.keys[0] },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await f.limiters[1].checkLoginFailures(req, email, response());
    await f.limiters[0].recordLoginFailure(req, email, response());
    expect((await db.prisma.authRateLimit.findUniqueOrThrow({ where: { key: f.keys[0] } })).count).toBe(1);
  }, 30000);
});
