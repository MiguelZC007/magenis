import type { AnalyticsDevice, AnalyticsPeriod } from '@magenis/api-contract';
import type { AnalyticsStore, PageView, RankingQuery } from './ports/analytics-store.js';

const minute = 60_000;
const dayMs = 24 * 60 * minute;
const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' });
const days = { today: 1, '7d': 7, '30d': 30 };

function daysBefore(day: string, count: number) {
  return new Date(Date.parse(day) - count * dayMs).toISOString().slice(0, 10);
}

function deviceType(agent: string): AnalyticsDevice {
  if (/ipad|tablet|kindle|silk|android(?!.*mobile)/i.test(agent)) return 'tablet';
  if (/mobile|iphone|ipod|android/i.test(agent)) return 'mobile';
  if (/windows nt|macintosh|linux|cros/i.test(agent)) return 'desktop';
  return 'unknown';
}

export class AnalyticsService {
  constructor(private readonly store: AnalyticsStore) {}

  record(visitorId: string, tabId: string, agent: string, view?: PageView) {
    const now = new Date();
    return this.store.record({
      visitorId,
      tabId,
      view,
      now,
      day: localDate.format(now),
      device: deviceType(agent),
      journeyTimeout: new Date(now.getTime() - 30 * minute),
    });
  }

  private window(period: AnalyticsPeriod) {
    const now = new Date();
    const today = localDate.format(now);
    return {
      from: daysBefore(today, days[period] - 1),
      today,
      now,
      activeSince: new Date(now.getTime() - 5 * minute),
    };
  }

  summary(period: AnalyticsPeriod, includeProducts = true) {
    return this.store.report(this.window(period), includeProducts);
  }

  ranking(period: AnalyticsPeriod, query: RankingQuery) {
    return this.store.ranking(this.window(period), query);
  }

  purge() {
    const now = new Date();
    return this.store.purge(
      daysBefore(localDate.format(now), days['30d'] - 1),
      new Date(now.getTime() - 30 * minute),
    );
  }
}
