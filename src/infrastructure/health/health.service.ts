import { Injectable } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service.js';

const CACHE_DURATION_MS = 2000;

@Injectable()
export class HealthService {
  private pending: Promise<boolean> | null = null;
  private cached: { ready: boolean; expiresAt: number } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  ready(): Promise<boolean> {
    if (this.cached !== null && this.cached.expiresAt > Date.now()) {
      return Promise.resolve(this.cached.ready);
    }

    if (this.pending !== null) {
      return this.pending;
    }

    const check = this.checkDatabase().then((ready) => {
      this.cached = { ready, expiresAt: Date.now() + CACHE_DURATION_MS };
      this.pending = null;

      return ready;
    });

    this.pending = check;

    return check;
  }

  private async checkDatabase(): Promise<boolean> {
    try {
      await this.prisma.$transaction(
        async (db) => {
          await db.$executeRaw`SET LOCAL statement_timeout = '1000ms'`;
          await db.$queryRaw`SELECT 1`;
        },
        { maxWait: 1000, timeout: 2000 },
      );

      return true;
    } catch {
      // Never expose driver errors, SQL, credentials or infrastructure topology.
      return false;
    }
  }
}
