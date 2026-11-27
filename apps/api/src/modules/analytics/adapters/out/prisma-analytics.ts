import { randomUUID } from 'node:crypto';
import type {
  AnalyticsDevice,
  AnalyticsPage,
  AnalyticsSummary,
  RankedProduct,
} from '@magenis/api-contract';
import type { Database } from '../../../../infrastructure/database/client.js';
import type {
  Activity,
  AnalyticsStore,
  ReportWindow,
  RankingQuery,
} from '../../application/ports/analytics-store.js';

import { Prisma } from '../../../../generated/prisma/client.js';
import { adminPage, pageOffset } from '../../../shared/admin-pagination.js';

function rankingRows(from: Date, to: Date, q?: string, category?: string) {
  const term = q?.trim().replaceAll(/[!%_]/g, '!$&');
  const search = term ? Prisma.sql`AND p.name ILIKE ${'%' + term + '%'} ESCAPE '!'` : Prisma.empty;
  const classification = category ? Prisma.sql`AND p."categoryId" = ${category}` : Prisma.empty;
  return Prisma.sql`
    SELECT p.id, p.name, c.name AS category, CASE WHEN p.active THEN p.slug END AS slug,
      COUNT(DISTINCT view."visitorId")::int AS visitors, COUNT(*)::int AS views
    FROM "AnalyticsView" view JOIN "Product" p ON p.id = view."productId"
    JOIN "Category" c ON c.id = p."categoryId"
    WHERE view."viewedAt" BETWEEN ${from} AND ${to} ${search} ${classification}
    GROUP BY p.id, c.name
  `;
}

type JourneyRow = { pages: [AnalyticsPage, AnalyticsPage, AnalyticsPage?]; count: number };

export class PrismaAnalytics implements AnalyticsStore {
  constructor(private readonly db: Database) {}

  async record({ visitorId, tabId, device, now, day, journeyTimeout, view }: Activity) {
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
        INSERT INTO "AnalyticsVisitorDay" ("day", "visitorId", "device", "lastSeen")
        VALUES (${day}::date, ${visitorId}::uuid, ${device}, ${now})
        ON CONFLICT ("day", "visitorId") DO UPDATE SET
          "device" = EXCLUDED."device", "lastSeen" = EXCLUDED."lastSeen"
        WHERE "AnalyticsVisitorDay"."lastSeen" <= EXCLUDED."lastSeen"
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

  async ranking({ from, now }: Pick<ReportWindow, 'from' | 'now'>, query: RankingQuery) {
    const rows = rankingRows(new Date(from + 'T00:00:00-04:00'), now, query.q, query.category);
    const [counts, items] = await this.db.$transaction(
      [
        this.db.$queryRaw<[{ total: number }]>`SELECT COUNT(*)::int AS total FROM (${rows}) ranked`,
        this.db.$queryRaw<RankedProduct[]>`
        SELECT * FROM (${rows}) ranked ORDER BY visitors DESC, views DESC, name, id
        LIMIT ${query.pageSize} OFFSET ${pageOffset(query)}
      `,
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return adminPage(query, counts[0].total, items);
  }

  async report(
    { from, today, now, activeSince }: ReportWindow,
    includeProducts = true,
  ): Promise<AnalyticsSummary> {
    const start = new Date(from + 'T00:00:00-04:00');
    const [settings, active, daily, devices, paths] = await this.db.$transaction(
      [
        this.db.analyticsSettings.findUniqueOrThrow({ where: { id: 1 } }),
        this.db.$queryRaw<[{ count: number }]>`
        SELECT COUNT(DISTINCT "visitorId")::int AS count FROM "AnalyticsVisitorDay"
        WHERE "lastSeen" BETWEEN ${activeSince} AND ${now}
      `,
        this.db.$queryRaw<{ date: string; visitors: number }[]>`
        SELECT days.day::date::text AS date, COUNT(visits."visitorId")::int AS visitors
        FROM generate_series(${from}::date::timestamp, ${today}::date::timestamp, interval '1 day') AS days(day)
        LEFT JOIN "AnalyticsVisitorDay" visits ON visits.day = days.day::date
        GROUP BY days.day ORDER BY days.day
      `,
        this.db.$queryRaw<{ device: AnalyticsDevice; count: number }[]>`
        SELECT device, COUNT(*)::int AS count FROM (
          SELECT DISTINCT ON ("visitorId") device FROM "AnalyticsVisitorDay"
          WHERE day BETWEEN ${from}::date AND ${today}::date
          ORDER BY "visitorId", day DESC
        ) latest GROUP BY device
      `,
        this.db.$queryRaw<JourneyRow[]>`
        WITH numbered AS (
          SELECT *, ROW_NUMBER() OVER (PARTITION BY "journeyId" ORDER BY "viewedAt", id) AS position
          FROM "AnalyticsView" WHERE "viewedAt" BETWEEN ${start} AND ${now}
        ), steps AS (
          SELECT page, LEAD(page) OVER w AS next, LEAD(page, 2) OVER w AS third
          FROM numbered WHERE NOT reload OR position = 1
          WINDOW w AS (PARTITION BY "journeyId" ORDER BY position)
        ), paths AS (
          SELECT ARRAY[page, next] AS pages FROM steps WHERE next IS NOT NULL
          UNION ALL
          SELECT ARRAY[page, next, third] AS pages FROM steps WHERE third IS NOT NULL
        )
        SELECT pages, COUNT(*)::int AS count FROM paths GROUP BY pages
        ORDER BY count DESC, cardinality(pages) DESC, pages
      `,
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    const measuredSince = settings.startedAt.toISOString();
    const measuredDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(
      settings.startedAt,
    );
    return {
      active: active[0].count,
      visitors: devices.reduce((total, row) => total + row.count, 0),
      measuredSince,
      updatedAt: now.toISOString(),
      days: daily.map(({ date, visitors }) => ({
        date,
        visitors: date < measuredDay ? null : visitors,
      })),
      devices: {
        mobile: 0,
        desktop: 0,
        tablet: 0,
        unknown: 0,
        ...Object.fromEntries(devices.map(({ device, count }) => [device, count])),
      },
      products: includeProducts
        ? (await this.ranking({ from, now }, { page: 1, pageSize: 10 })).items
        : [],
      transitions: paths.flatMap(({ pages: [from, to, third], count }) =>
        third ? [] : [{ from, to, count }],
      ),
      journeys: paths.slice(0, 10).map(({ pages: [from, to, third], count }) => ({
        pages: third ? [from, to, third] : [from, to],
        count,
      })),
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
