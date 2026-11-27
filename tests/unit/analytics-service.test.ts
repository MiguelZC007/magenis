import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnalyticsService } from '../../apps/api/src/modules/analytics/application/analytics-service.js';
import { AnalyticsRetention } from '../../apps/api/src/modules/analytics/adapters/in/analytics-retention.js';

function setup() {
  const store = {
    record: vi.fn().mockResolvedValue(undefined),
    report: vi.fn(),
    ranking: vi.fn(),
    purge: vi.fn().mockResolvedValue(undefined),
  };
  return { store, service: new AnalyticsService(store) };
}

afterEach(() => vi.useRealTimers());

describe('analytics time windows and retention', () => {
  it.each([
    ['Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) Mobile', 'tablet'],
    ['Mozilla/5.0 (Linux; Android 14) Mobile', 'mobile'],
    ['Mozilla/5.0 (X11; Linux x86_64)', 'desktop'],
    ['', 'unknown'],
  ])('classifies %s as %s using the local date at midnight', async (agent, device) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-28T03:59:59Z'));
    const { service, store } = setup();
    await service.record('browser', 'tab', agent);
    expect(store.record).toHaveBeenLastCalledWith(
      expect.objectContaining({
        visitorId: 'browser',
        tabId: 'tab',
        day: '2026-11-27',
        device,
        journeyTimeout: new Date('2026-11-28T03:29:59Z'),
      }),
    );
    vi.setSystemTime(new Date('2026-11-28T04:00:01Z'));
    await service.record('browser', 'tab', agent);
    expect(store.record).toHaveBeenLastCalledWith(expect.objectContaining({ day: '2026-11-28' }));
  });

  it('uses Bolivia calendar days for ranges and an exact active window across midnight', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-28T04:00:01Z'));
    const { service, store } = setup();
    service.summary('today');
    service.summary('7d');
    service.summary('30d');
    expect(store.report.mock.calls.map(([window]) => window.from)).toEqual([
      '2026-11-28',
      '2026-11-22',
      '2026-10-30',
    ]);
    expect(store.report).toHaveBeenLastCalledWith(
      expect.objectContaining({
        today: '2026-11-28',
        activeSince: new Date('2026-11-28T03:55:01Z'),
      }),
      true,
    );
  });

  it('purges expired records every hour and cancels future cleanup at shutdown', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-28T04:00:01Z'));
    const { service, store } = setup();
    const retention = new AnalyticsRetention(service);
    retention.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(store.purge).toHaveBeenCalledExactlyOnceWith(
      '2026-10-30',
      new Date('2026-11-28T04:30:01Z'),
    );
    retention.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(store.purge).toHaveBeenCalledTimes(1);
  });
});
