import type { AnalyticsTab, TrafficFilter } from '@magenis/api-contract';
import { Prisma } from '../../../../generated/prisma/client.js';
import type { ReportWindow } from '../../application/ports/analytics-store.js';

function matches(filter: TrafficFilter) {
  if (filter === 'all') return Prisma.sql`TRUE`;
  if (filter === 'clean') return Prisma.sql`kind IN ('external','unknown')`;
  return Prisma.sql`kind = ${filter}`;
}

function byCountry(country?: string) {
  if (!country) return Prisma.empty;
  if (country === 'abroad') return Prisma.sql`WHERE country <> 'BO'`;
  if (country === 'unknown') return Prisma.sql`WHERE country IS NULL`;
  return Prisma.sql`WHERE country = ${country}`;
}

// Classify browser-days, not individuals. Isolated views alone are not evidence of a bot.
// Look for repeated batches, separated by a similar interval, mostly on unknown devices.
export function classifiedDays(from: string, to: string, liveSince?: Date) {
  const liveDays = liveSince
    ? Prisma.sql`OR day >= (${liveSince}::timestamptz AT TIME ZONE 'America/La_Paz')::date`
    : Prisma.empty;
  const liveViews = liveSince
    ? Prisma.sql`OR "viewedAt" >= date_trunc('day', ${liveSince}::timestamptz, 'America/La_Paz')`
    : Prisma.empty;
  return Prisma.sql`
    visits AS (
      SELECT * FROM "AnalyticsVisitorDay"
      WHERE day BETWEEN ${from}::date AND ${to}::date ${liveDays}
    ), events AS (
      SELECT *, ("viewedAt" AT TIME ZONE 'America/La_Paz')::date AS day
      FROM "AnalyticsView"
      WHERE ("viewedAt" >= (${from}::date::timestamp AT TIME ZONE 'America/La_Paz')
        AND "viewedAt" < ((${to}::date + 1)::timestamp AT TIME ZONE 'America/La_Paz')) ${liveViews}
    ), singles AS (
      SELECT day, "visitorId", MIN("viewedAt") AS first_view
      FROM events GROUP BY day, "visitorId" HAVING COUNT(*) = 1
    ), isolated AS (
      SELECT day, "visitorId", device, first_view,
        EXTRACT(epoch FROM first_view - LAG(first_view) OVER (PARTITION BY day ORDER BY first_view, "visitorId")) AS gap
      FROM visits JOIN singles USING (day, "visitorId")
      WHERE traffic IN ('external','unknown') AND "lastSeen" = first_view
    ), batches AS (
      SELECT *, SUM(CASE WHEN gap IS NULL OR gap > 360 THEN 1 ELSE 0 END)
        OVER (PARTITION BY day ORDER BY first_view, "visitorId") AS batch
      FROM isolated
    ), periodic AS (
      SELECT day, batch FROM batches GROUP BY day, batch
      HAVING COUNT(*) >= 12 AND COUNT(*) FILTER (WHERE device = 'unknown') >= COUNT(*) * 0.6
        AND COUNT(*) FILTER (WHERE gap BETWEEN 45 AND 360) >= 6
        AND percentile_cont(0.9) WITHIN GROUP (ORDER BY gap) FILTER (WHERE gap BETWEEN 45 AND 360)
          - percentile_cont(0.1) WITHIN GROUP (ORDER BY gap) FILTER (WHERE gap BETWEEN 45 AND 360) <= 30
    ), flagged AS (
      SELECT day, "visitorId" FROM batches JOIN periodic USING (day, batch)
    ), classified AS (
      SELECT v.*, f."visitorId" IS NOT NULL AS pattern,
        CASE WHEN f."visitorId" IS NOT NULL THEN COALESCE(v.review,'suspicious') ELSE v.traffic END AS kind
      FROM visits v LEFT JOIN flagged f USING (day, "visitorId")
    )`;
}

export function filteredTraffic(window: ReportWindow, compare = false) {
  const { from, to, traffic, previousFrom, oldestDay, activeSince } = window;
  const start = compare && previousFrom >= oldestDay ? previousFrom : from;
  return Prisma.sql`
    ${classifiedDays(start, to, compare ? activeSince : undefined)},
    worldwide AS (SELECT *, ${matches(traffic)} AS included FROM classified),
    selected AS (SELECT * FROM worldwide ${byCountry(window.country)}),
    current_days AS (SELECT * FROM selected WHERE day BETWEEN ${from}::date AND ${to}::date),
    filtered AS (
      SELECT e.* FROM events e JOIN current_days d USING (day, "visitorId") WHERE d.included
    )`;
}

export function reportQuery(window: ReportWindow, tab?: AnalyticsTab) {
  const { from, to, now, activeSince, previousFrom } = window;
  const overview = !tab || tab === 'overview';
  const traffic = !tab || tab === 'traffic';
  // PostgreSQL only evaluates the SELECT CTEs referenced by the current projection.
  const common = Prisma.sql`
    WITH ${filteredTraffic(window, overview)},
    origins AS (
      SELECT "visitorId", country FROM worldwide
      WHERE included AND day BETWEEN ${from}::date AND ${to}::date
    ), country_counts AS (
      SELECT country, COUNT(DISTINCT "visitorId") AS visitors FROM origins GROUP BY country
    ), browsers AS (
      SELECT DISTINCT ON ("visitorId") device, source, country, region, city FROM current_days
      WHERE included ORDER BY "visitorId", day DESC
    ), top_cities AS (
      SELECT country, region, city, COUNT(*) AS visitors FROM browsers
      WHERE country IS NOT NULL
      GROUP BY country, region, city ORDER BY visitors DESC, country, region, city LIMIT 10
    ), previous_events AS (
      SELECT e.page, e."journeyId" FROM events e JOIN selected d USING (day, "visitorId")
      WHERE d.included AND d.day >= ${previousFrom}::date AND d.day < ${from}::date
    ), daily AS (
      SELECT calendar.day::date::text AS date,
        COUNT("visitorId") FILTER (WHERE included) AS visitors,
        COUNT("visitorId") FILTER (WHERE NOT included) AS excluded,
        COUNT("visitorId") FILTER (WHERE pattern) AS flagged
      FROM generate_series(${from}::date::timestamp, ${to}::date::timestamp, interval '1 day') AS calendar(day)
      LEFT JOIN current_days d ON d.day = calendar.day::date
      GROUP BY calendar.day
    ), sessions AS (
      SELECT "journeyId", EXTRACT(epoch FROM MAX("viewedAt") - MIN("viewedAt")) AS seconds
      FROM filtered GROUP BY "journeyId"
    ), entries AS (
      SELECT "journeyId", MIN("viewedAt") AS at FROM filtered
      WHERE page IN ('catalog','category') GROUP BY "journeyId"
    ), products AS (
      SELECT "journeyId", MIN("viewedAt") AS at FROM filtered JOIN entries USING ("journeyId")
      WHERE page = 'product' AND "viewedAt" >= entries.at GROUP BY "journeyId"
    ), carts AS (
      SELECT "journeyId", MIN("viewedAt") AS at FROM filtered JOIN products USING ("journeyId")
      WHERE page = 'cart' AND "viewedAt" >= products.at GROUP BY "journeyId"
    ), numbered AS (
      SELECT *, ROW_NUMBER() OVER (PARTITION BY "journeyId" ORDER BY "viewedAt", id) AS position
      FROM filtered
    ), steps AS (
      SELECT page, LEAD(page) OVER w AS next, LEAD(page, 2) OVER w AS third
      FROM numbered WHERE NOT reload OR position = 1
      WINDOW w AS (PARTITION BY "journeyId" ORDER BY position)
    ), paths AS (
      SELECT ARRAY[page, next] AS pages FROM steps WHERE next IS NOT NULL
      UNION ALL
      SELECT ARRAY[page, next, third] AS pages FROM steps WHERE third IS NOT NULL
    )
  `;
  const fields: Prisma.Sql[] = [];
  if (tab)
    fields.push(Prisma.sql`
    ARRAY(SELECT DISTINCT country FROM origins WHERE country IS NOT NULL ORDER BY country) AS countries`);
  if (overview || traffic)
    fields.push(Prisma.sql`
      (SELECT COUNT(*)::int FROM browsers) AS visitors,
      (SELECT json_build_object('count', COUNT(*), 'start', MIN("lastSeen"), 'end', MAX("lastSeen"),
          'review', COALESCE(MAX(review),'auto'))
        FROM current_days WHERE pattern AND ${from}::date = ${to}::date HAVING COUNT(*) > 0) AS pattern`);
  if (overview)
    fields.push(Prisma.sql`
      (SELECT COUNT(DISTINCT "visitorId")::int FROM selected
        WHERE included AND "lastSeen" BETWEEN ${activeSince} AND ${now}) AS active,
      (SELECT COUNT(DISTINCT "visitorId")::int FROM selected
        WHERE included AND day >= ${previousFrom}::date AND day < ${from}::date) AS previous,
      (SELECT COUNT(*)::int FROM previous_events WHERE page <> 'quotation') AS "previousViews",
      (SELECT COUNT(DISTINCT "journeyId")::int FROM previous_events) AS "previousSessions",
      (SELECT COUNT(*)::int FROM sessions) AS sessions,
      (SELECT ROUND(AVG(seconds))::int FROM sessions WHERE seconds > 0) AS "averageSeconds",
      (SELECT json_agg(daily ORDER BY date) FROM daily) AS days,
      (SELECT json_agg(s ORDER BY s.hour) FROM (
        SELECT EXTRACT(hour FROM "viewedAt" AT TIME ZONE 'America/La_Paz') AS hour,
          COUNT(DISTINCT "visitorId") FILTER (WHERE included) AS visitors,
          COUNT(DISTINCT "visitorId") FILTER (WHERE NOT included) AS excluded,
          COUNT(*) FILTER (WHERE included) AS views
        FROM events JOIN current_days USING (day, "visitorId")
        WHERE ${from}::date = ${to}::date AND page <> 'quotation' GROUP BY 1
      ) s) AS hours`);
  if (!tab || tab === 'locations')
    fields.push(Prisma.sql`
      json_build_object(
        'total', (SELECT COUNT(DISTINCT "visitorId") FROM origins),
        'abroad', (SELECT COUNT(DISTINCT "visitorId") FROM origins WHERE country <> 'BO'),
        'countries', COALESCE((SELECT json_agg(c ORDER BY visitors DESC, country) FROM country_counts c), '[]'::json),
        'cities', COALESCE((SELECT json_agg(c ORDER BY visitors DESC, country, region, city) FROM top_cities c), '[]'::json)
      ) AS geography`);
  if (tab === 'traffic' && !window.country && from !== to)
    fields.push(Prisma.sql`
      (SELECT json_agg(s ORDER BY date) FROM (
        SELECT day::text AS date, COUNT(*) AS flagged FROM current_days WHERE pattern GROUP BY day
      ) s) AS "flaggedDays"`);
  if (traffic)
    fields.push(Prisma.sql`
      (SELECT json_object_agg(device,n) FROM (SELECT device,COUNT(*) n FROM browsers GROUP BY device) s) AS devices,
      (SELECT json_object_agg(source,n) FROM (SELECT source,COUNT(*) n FROM browsers GROUP BY source) s) AS sources,
      (SELECT json_object_agg(kind,n) FROM (
        SELECT kind,COUNT(DISTINCT "visitorId") n FROM current_days GROUP BY kind
      ) s) AS traffic`);
  if (overview || tab === 'journeys')
    fields.push(Prisma.sql`
      (SELECT COUNT(*)::int FROM filtered WHERE page <> 'quotation') AS views`);
  if (!tab || tab === 'journeys')
    fields.push(Prisma.sql`
      (SELECT json_agg(s ORDER BY views DESC, page) FROM (
        SELECT page,COUNT(*) AS views FROM filtered WHERE page <> 'quotation' GROUP BY page
      ) s) AS pages,
      json_build_object('catalog',(SELECT COUNT(*) FROM entries),
        'product',(SELECT COUNT(*) FROM products), 'cart',(SELECT COUNT(*) FROM carts),
        'quotation',(SELECT COUNT(DISTINCT "journeyId") FROM filtered JOIN carts USING ("journeyId")
          WHERE page='quotation' AND "viewedAt" >= carts.at)) AS funnel,
      (SELECT json_agg(s ORDER BY count DESC, cardinality(pages) DESC, pages)
        FROM (SELECT pages,COUNT(*) AS count FROM paths GROUP BY pages) s) AS paths`);
  return Prisma.sql`${common} SELECT ${Prisma.join(fields)}`;
}
