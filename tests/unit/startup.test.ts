import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../apps/api/src/modules/auth/adapters/out/passwords', () => ({
  passwords: { hash: async () => 'fixture-hash' },
}));
const runtime = vi.hoisted(() => {
  const database = {
    category: { upsert: vi.fn(async ({ create }) => ({ id: create.name, ...create })) },
    product: { upsert: vi.fn() },
    account: { upsert: vi.fn() },
    $disconnect: vi.fn(),
  };
  return { listen: vi.fn(), database };
});
vi.mock('../../apps/api/src/bootstrap', () => ({
  createApp: async () => ({ listen: runtime.listen, enableShutdownHooks: vi.fn() }),
}));
vi.mock('../../apps/api/src/infrastructure/database/client', () => ({
  connectDatabase: () => runtime.database,
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
describe('API entrypoints', () => {
  it('starts the application with default and configured ports', async () => {
    await import('../../apps/api/src/main');
    expect(runtime.listen).toHaveBeenCalledWith(4310, '0.0.0.0');
    vi.resetModules();
    vi.stubEnv('API_PORT', '54321');
    await import('../../apps/api/src/main');
    expect(runtime.listen).toHaveBeenLastCalledWith(54321, '0.0.0.0');
  });
  it('seeds samples idempotently and creates an admin only with explicit credentials', async () => {
    await import('../../apps/api/src/seed');
    expect(runtime.database.category.upsert).toHaveBeenCalledTimes(2);
    expect(runtime.database.product.upsert).toHaveBeenCalledTimes(3);
    expect(runtime.database.account.upsert).not.toHaveBeenCalled();
    expect(runtime.database.$disconnect).toHaveBeenCalled();
    vi.resetModules();
    vi.stubEnv('SEED_ADMIN_EMAIL', ' A@Example.test ');
    vi.stubEnv('SEED_ADMIN_PASSWORD', 'fixture-password');
    await import('../../apps/api/src/seed');
    expect(runtime.database.account.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: 'a@example.test' } }),
    );
    vi.resetModules();
    runtime.database.product.upsert.mockRejectedValueOnce(new Error('db-write'));
    await expect(import('../../apps/api/src/seed')).rejects.toThrow('db-write');
    expect(runtime.database.$disconnect).toHaveBeenCalledTimes(3);
  });
});
