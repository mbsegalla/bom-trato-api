import { expect, it } from 'vitest';

import { HealthService } from '../../../src/infrastructure/health/health.service.js';
import { createDisposableDatabaseFixture, databaseSuite } from '../support/disposableDatabase.fixture.js';

databaseSuite('database readiness (disposable PostgreSQL)', () => {
  const db = createDisposableDatabaseFixture();

  it('executes the actual readiness probe against PostgreSQL', async () => {
    expect(await new HealthService(db.prisma).ready()).toBe(true);
  });
});
