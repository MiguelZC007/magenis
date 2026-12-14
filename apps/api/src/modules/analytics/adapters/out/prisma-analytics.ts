import { randomUUID } from 'node:crypto';
import type {
  AnalyticsPage,
  AnalyticsPanelData,
  AnalyticsSummary,
  AnalyticsTab,
  AnalyticsTrafficData,
  RankedProduct,
  TrafficReview,
} from '@magenis/api-contract';
import { Prisma } from '../../../../generated/prisma/client.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { adminPage, pageOffset } from '../../../shared/admin-pagination.js';
import type {
  Activity,
  AnalyticsStore,
  RankingQuery,
  ReportWindow,
} from '../../application/ports/analytics-store.js';
import { classifiedDays, filteredTraffic, reportQuery } from './traffic-query.js';

function rankingRows(q?: string, category?: string) {
  const term = q?.trim().replaceAll(/[!%_]/g, '!$&');
  const search = term ? Prisma.sql`AND p.name ILIKE ${'%' + term + '%'} ESCAPE '!'` : Prisma.empty;
  const classification = category ? Prisma.sql`AND p."categoryId" = ${category}` : Prisma.empty;
  return Prisma.sql`
    SELECT p.id, p.name, c.name AS category, CASE WHEN p.active THEN p.slug END AS slug,
      COUNT(DISTINCT view."visitorId")::int AS visitors, COUNT(*)::int AS views
    FROM filtered view JOIN "Product" p ON p.id = view."productId"
    JOIN "Category" c ON c.id = p."categoryId"
    WHERE view.page = 'product' ${search} ${classification}
    GROUP BY p.id, c.name
  `;
}

type JourneyRow = { pages: [AnalyticsPage, AnalyticsPage, AnalyticsPage?]; count: number };
type Overview = Pick<
  AnalyticsSummary,
  'active' | 'visitors' | 'views' | 'sessions' | 'averageSeconds' | 'days' | 'funnel' | 'pattern'
> & {
  previous: number;
  previousViews: number;
  previousSessions: number;
  paths: JourneyRow[] | null;
  devices: Partial<AnalyticsSummary['devices']> | null;
  sources: Partial<AnalyticsSummary['sources']> | null;
  traffic: Partial<AnalyticsSummary['traffic']> | null;
  pages: AnalyticsSummary['pages'] | null;
  hours: AnalyticsSummary['hours'] | null;
  geography: AnalyticsSummary['geography'];
  countries: string[];
  flaggedDays?: AnalyticsTrafficData['flaggedDays'] | null;
};

function overviewData(window: ReportWindow, row: Overview, measuredSince: string) {
  const measuredDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(
    new Date(measuredSince),
  );
  const comparable = window.previousFrom >= window.oldestDay && window.previousFrom >= measuredDay;
  return {
    active: row.active,
    visitors: row.visitors,
    views: row.views,
    sessions: row.sessions,
    averageSeconds: row.averageSeconds,
    previousVisitors: comparable ? row.previous : null,
    previousViews: comparable ? row.previousViews : null,
    previousSessions: comparable ? row.previousSessions : null,
    hours: row.hours ?? [],
    // Reviews always affect the whole day's pattern, never a geographic subset.
    pattern: window.country ? null : row.pattern,
    days: row.days.map(({ date, visitors, excluded, flagged }) => ({
      date,
      excluded,
      flagged: window.country ? 0 : flagged,
      visitors: date < measuredDay ? null : visitors,
    })),
  };
}

function trafficData(row: Overview) {
  return {
    traffic: { external: 0, unknown: 0, internal: 0, suspicious: 0, bot: 0, ...row.traffic },
    sources: {
      direct: 0,
      google: 0,
      instagram: 0,
      facebook: 0,
      whatsapp: 0,
      other: 0,
      unknown: 0,
      ...row.sources,
    },
    devices: { mobile: 0, desktop: 0, tablet: 0, unknown: 0, ...row.devices },
  };
}

function journeyData(row: Overview) {
  const paths = row.paths ?? [];
  return {
    pages: row.pages ?? [],
    funnel: row.funnel,
    transitions: paths.flatMap(({ pages: [from, to, third], count }) =>
      third ? [] : [{ from, to, count }],
    ),
    journeys: paths.slice(0, 10).map(({ pages: [from, to, third], count }) => ({
      pages: third ? [from, to, third] : [from, to],
      count,
    })),
  };
}

function reportDates({ today, oldestDay, now }: ReportWindow) {
  return { today, oldestDay, updatedAt: now.toISOString() };
}

export class PrismaAnalytics implements AnalyticsStore {
  constructor(private readonly db: Database) {}

  async record({
    visitorId,
    tabId,
    device,
    now,
    day,
    journeyTimeout,
    view,
    traffic,
    location,
  }: Activity) {
    await this.db.$transaction(async (tx) => {
      const [tab] = await tx.$queryRaw<{ journeyId: string }[]>`
        INSERT INTO "AnalyticsTab" ("visitorId", "tabId", "journeyId", "lastSeen")
        VALUES (${visitorId}::uuid, ${tabId}::uuid, ${randomUUID()}::uuid, ${now})
        ON CONFLICT ("visitorId", "tabId") DO UPDATE SET
          "journeyId" = CASE WHEN "AnalyticsTab"."lastSeen" <= ${journeyTimeout}
            THEN EXCLUDED."journeyId" ELSE "AnalyticsTab"."journeyId" END,
          "lastSeen" = GREATEST("AnalyticsTab"."lastSeen", EXCLUDED."lastSeen")
        RETURNING "journeyId"
      `;
      await tx.$executeRaw`
        INSERT INTO "AnalyticsVisitorDay" AS d ("day", "visitorId", "device", "lastSeen", traffic, source, country, region, city)
        VALUES (${day}::date, ${visitorId}::uuid, ${device}, ${now}, ${traffic}, ${view?.source ?? (view ? 'direct' : 'unknown')},
          ${location?.country ?? null}, ${location?.region ?? null}, ${location?.city ?? null})
        ON CONFLICT ("day", "visitorId") DO UPDATE SET
          "device" = EXCLUDED."device", "lastSeen" = GREATEST(d."lastSeen", EXCLUDED."lastSeen"),
          source = CASE WHEN d.source='unknown' THEN EXCLUDED.source ELSE d.source END,
          country = COALESCE(d.country, EXCLUDED.country),
          region = CASE WHEN d.country IS NULL THEN EXCLUDED.region ELSE d.region END,
          city = CASE WHEN d.country IS NULL THEN EXCLUDED.city ELSE d.city END,
          traffic = CASE
            WHEN 'internal' IN (d.traffic, EXCLUDED.traffic) THEN 'internal'
            WHEN 'bot' IN (d.traffic, EXCLUDED.traffic) THEN 'bot'
            WHEN 'suspicious' IN (d.traffic, EXCLUDED.traffic) THEN 'suspicious'
            ELSE EXCLUDED.traffic END
      `;
      if (!view) return;
      if (
        view.productId &&
        !(await tx.product.findFirst({
          where: { id: view.productId, active: true },
          select: { id: true },
        }))
      )
        return;
      await tx.analyticsView.createMany({
        skipDuplicates: true,
        data: {
          id: view.id,
          visitorId,
          journeyId: tab!.journeyId,
          page: view.page,
          productId: view.productId,
          reload: view.reload,
          viewedAt: now,
        },
      });
    });
  }

  async review(day: string, decision: TrafficReview) {
    return this.db.$executeRaw`
      WITH ${classifiedDays(day, day)}
      UPDATE "AnalyticsVisitorDay" d SET review = ${decision === 'auto' ? null : decision}
      FROM classified c WHERE d.day=c.day AND d."visitorId"=c."visitorId" AND c.pattern
    `;
  }

  async ranking(window: ReportWindow, query: RankingQuery) {
    const [result] = await this.db.$queryRaw<[{ total: number; items: RankedProduct[] | null }]>`
      WITH ${filteredTraffic(window)}, ranked AS (${rankingRows(query.q, query.category)}),
      portion AS (
        SELECT * FROM ranked ORDER BY visitors DESC, views DESC, name, id
        LIMIT ${query.pageSize} OFFSET ${pageOffset(query)}
      )
      SELECT (SELECT COUNT(*)::int FROM ranked) AS total, (SELECT json_agg(portion) FROM portion) AS items
    `;
    return adminPage(query, result.total, result.items ?? []);
  }

  private async readOverview(window: ReportWindow, tab?: 'overview') {
    const [settings, [row]] = await this.db.$transaction(
      [
        this.db.analyticsSettings.findUniqueOrThrow({ where: { id: 1 } }),
        this.db.$queryRaw<[Overview]>(reportQuery(window, tab)),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { row, measuredSince: settings.startedAt.toISOString() };
  }

  async panel(window: ReportWindow, tab: AnalyticsTab): Promise<AnalyticsPanelData> {
    const dates = reportDates(window);
    if (tab === 'overview') {
      const { row, measuredSince } = await this.readOverview(window, tab);
      return {
        tab,
        ...dates,
        countries: row.countries,
        ...overviewData(window, row, measuredSince),
      };
    }
    const [row] = await this.db.$queryRaw<[Overview]>(reportQuery(window, tab));
    const common = { ...dates, countries: row.countries };
    switch (tab) {
      case 'traffic':
        return {
          tab,
          ...common,
          ...trafficData(row),
          visitors: row.visitors,
          pattern: window.country ? null : row.pattern,
          from: window.from,
          flaggedDays: row.flaggedDays ?? [],
        };
      case 'locations':
        return { tab, ...common, geography: row.geography };
      case 'journeys':
        return { tab, ...common, views: row.views, ...journeyData(row) };
      case 'products':
        return { tab, ...common };
    }
  }

  async report(
    window: ReportWindow,
    includeProducts = true,
  ): Promise<Omit<AnalyticsSummary, 'excludedDevice'>> {
    const { row, measuredSince } = await this.readOverview(window);
    return {
      ...reportDates(window),
      ...overviewData(window, row, measuredSince),
      ...trafficData(row),
      ...journeyData(row),
      geography: row.geography,
      measuredSince,
      products: includeProducts
        ? (await this.ranking(window, { page: 1, pageSize: 10 })).items
        : [],
    };
  }

  async purge(oldestDay: string, staleTab: Date) {
    await this.db.$transaction([
      this.db.analyticsView.deleteMany({
        where: { viewedAt: { lt: new Date(oldestDay + 'T00:00:00-04:00') } },
      }),
      this.db.analyticsVisitorDay.deleteMany({ where: { day: { lt: new Date(oldestDay) } } }),
      this.db.analyticsTab.deleteMany({ where: { lastSeen: { lte: staleTab } } }),
    ]);
  }
}
