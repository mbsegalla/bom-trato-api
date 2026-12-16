import 'reflect-metadata';

import { readFileSync } from 'node:fs';

import { parse } from 'dotenv';

import { PrismaService } from '../../infrastructure/database/prisma.service.js';

import { readQueueSnapshot } from './queueSnapshot.js';

async function main(): Promise<void> {
  const [path] = process.argv.slice(2);

  if (!path || process.argv.length !== 3) {
    console.error('Usage: pnpm ops:queues <resolved API env file>');
    process.exitCode = 2;
    return;
  }

  let prisma: PrismaService | undefined;

  try {
    const { DATABASE_URL: databaseUrl } = parse(readFileSync(path));

    if (!databaseUrl || !['postgres:', 'postgresql:'].includes(new URL(databaseUrl).protocol)) {
      throw new Error('Invalid database configuration');
    }

    prisma = new PrismaService({ url: databaseUrl });
    const snapshot = await readQueueSnapshot(prisma);

    process.stdout.write(`${JSON.stringify({ event: 'queue_snapshot', ...snapshot })}\n`);
    process.exitCode = snapshot.attention ? 1 : 0;
  } catch {
    // Never log the environment file path, connection URL, SQL or driver errors.
    console.error('Queue snapshot unavailable; investigate configuration or database readiness.');
    process.exitCode = 2;
  } finally {
    try {
      await prisma?.$disconnect();
    } catch {
      console.error('Could not close the queue snapshot database connection.');
      process.exitCode = 2;
    }
  }
}

void main();
