import type {
  AnalyticsDevice,
  AnalyticsPeriod,
  AnalyticsTab,
  TrafficKind,
  TrafficReview,
} from '@magenis/api-contract';
import { BusinessError } from '../../shared/business-error.js';
import type {
  AnalyticsStore,
  PageView,
  RankingQuery,
  TrafficQuery,
  VisitorLocation,
} from './ports/analytics-store.js';

const minute = 60_000;
const dayMs = 24 * 60 * minute;
const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' });
const days = { today: 1, '7d': 7, '30d': 30 };

function daysBefore(day: string, count: number) {
  return new Date(Date.parse(day) - count * dayMs).toISOString().slice(0, 10);
}

function oldestDay(today: string) {
  // Rolling calendar year, including today. Feb 29 follows Feb 28 in a non-leap year.
  const prior = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  return daysBefore(prior, today.endsWith('02-29') ? 0 : -1);
}

function classify(agent: string, internal: boolean): TrafficKind {
  if (internal) return 'internal';
  if (
    /bot\b|crawler|spider|facebookexternalhit|bingpreview|google-inspectiontool|googleother|slurp|mediapartners-google/i.test(
      agent,
    )
  )
    return 'bot';
  if (/headlesschrome|lighthouse|playwright|puppeteer|selenium/i.test(agent)) return 'suspicious';
  return agent ? 'external' : 'unknown';
}

function deviceType(agent: string): AnalyticsDevice {
  if (/ipad|tablet|kindle|silk|android(?!.*mobile)/i.test(agent)) return 'tablet';
  if (/mobile|iphone|ipod|android/i.test(agent)) return 'mobile';
  if (/windows nt|macintosh|linux|cros/i.test(agent)) return 'desktop';
  return 'unknown';
}

export class AnalyticsService {
  constructor(private readonly store: AnalyticsStore) {}

  record(
    visitorId: string,
    tabId: string,
    agent: string,
    view?: PageView,
    internal = false,
    location?: VisitorLocation,
  ) {
    const now = new Date();
    return this.store.record({
      visitorId,
      tabId,
      view,
      now,
      day: localDate.format(now),
      device: deviceType(agent),
      location,
      traffic: classify(agent, internal),
      journeyTimeout: new Date(now.getTime() - 30 * minute),
    });
  }

  private window(period: AnalyticsPeriod, query: TrafficQuery = {}) {
    const now = new Date();
    const today = localDate.format(now);
    const oldest = oldestDay(today);
    const from = period === 'custom' ? query.from : daysBefore(today, days[period] - 1);
    const to = period === 'custom' ? query.to : today;
    if (!from || !to || from < oldest || from > to || to > today) {
      throw new BusinessError('INVALID_INPUT', 400);
    }
    return {
      from,
      to,
      oldestDay: oldest,
      previousFrom: daysBefore(from, (Date.parse(to) - Date.parse(from)) / dayMs + 1),
      traffic: query.traffic ?? 'clean',
      country: query.country,
      today,
      now,
      activeSince: new Date(now.getTime() - 5 * minute),
    };
  }

  summary(period: AnalyticsPeriod, includeProducts = true, query: TrafficQuery = {}) {
    return this.store.report(this.window(period, query), includeProducts);
  }

  panel(period: AnalyticsPeriod, tab: AnalyticsTab, query: TrafficQuery) {
    return this.store.panel(this.window(period, query), tab);
  }

  ranking(period: AnalyticsPeriod, query: RankingQuery) {
    return this.store.ranking(this.window(period, query), query);
  }

  async review(day: string, decision: TrafficReview) {
    this.window('custom', { from: day, to: day });
    return { updated: await this.store.review(day, decision) };
  }

  purge() {
    const now = new Date();
    return this.store.purge(
      oldestDay(localDate.format(now)),
      new Date(now.getTime() - 30 * minute),
    );
  }
}
