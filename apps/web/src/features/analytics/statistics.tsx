'use client';

import {
  type AnalyticsPanel,
  type AnalyticsPeriod,
  type AnalyticsSummary,
  type AnalyticsTab,
  API_ENDPOINTS,
  analyticsPeriods,
  analyticsTabs,
  type RankedProduct,
  trafficFilters,
} from '@magenis/api-contract';
import Button from '@mui/material/Button';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { DetailFields, ViewDetails } from '@/components/record-dialog';
import {
  AdminFilters,
  AdminListStatus,
  AdminLoadError,
  AdminPageControls,
  useAdminQuery,
  useCatalogOptions,
  useRouteAdminPage,
} from '@/features/admin/admin-list';
import { AdminHeading } from '@/features/admin/admin-ui';
import { bolivianToday, formValue } from '@/features/admin/purchase-dialog';
import { Link, useRouter } from '@/i18n/navigation';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';
import { CountryFilter, Geography } from './statistics-geography';
import {
  AnalyticsOverview,
  DeviceExclusion,
  JourneyBreakdowns,
  TrafficPanel,
} from './statistics-overview';

function Journeys({
  transitions,
  journeys,
}: Readonly<Pick<AnalyticsSummary, 'transitions' | 'journeys'>>) {
  const t = useTranslations('statistics');
  const count = new Intl.NumberFormat(useLocale());
  const routes = transitions.slice(0, 6);
  return (
    <section
      className="statistics-section statistics-journeys"
      aria-labelledby="statistics-journeys"
    >
      <h2 id="statistics-journeys">{t('journeys')}</h2>
      {routes.length === 0 ? (
        <p className="statistics-muted">{t('noJourneys')}</p>
      ) : (
        <>
          <ul className="statistics-flows">
            {routes.map(({ from, to, count: total }) => (
              <li key={from + '/' + to}>
                <span>{t('pages.' + from)}</span>
                <span className="statistics-flow-arrow" aria-hidden="true">
                  <span style={{ height: 2 + (6 * total) / routes[0]!.count }} />
                  <span>›</span>
                </span>
                <span>{t('pages.' + to)}</span>
                <strong>{count.format(total)}</strong>
              </li>
            ))}
          </ul>
          <div>
            <h3>{t('commonJourneys')}</h3>
            <ol className="statistics-sequences">
              {journeys.map(({ pages, count: total }) => (
                <li key={pages.join('/')}>
                  <span>{pages.map((page) => t('pages.' + page)).join(' → ')}</span>
                  <strong>{count.format(total)}</strong>
                </li>
              ))}
            </ol>
          </div>
        </>
      )}
    </section>
  );
}

function Products({
  period,
  updatedAt,
  scopeFilters,
}: Readonly<{ period: AnalyticsPeriod; updatedAt: string; scopeFilters: Record<string, string> }>) {
  const list = useRouteAdminPage<RankedProduct>(
    API_ENDPOINTS.analytics.ranking,
    ['q', 'category'],
    { period, updatedAt, scopeFilters },
  );
  const catalog = useCatalogOptions(true);
  const t = useTranslations('statistics');
  const table = useTranslations('adminTable');
  const count = new Intl.NumberFormat(useLocale());
  return (
    <section className="statistics-section" aria-labelledby="statistics-products">
      <h2 id="statistics-products">{t('products')}</h2>
      <AdminFilters
        {...list}
        fields={[
          { name: 'q', label: t('product'), type: 'search' },
          {
            name: 'category',
            label: t('category'),
            options: catalog.data.categories.map(({ id, name }) => ({ value: id, label: name })),
          },
        ]}
      />
      {!!catalog.error && <AdminLoadError error={catalog.error} retry={catalog.refresh} />}
      <AdminListStatus {...list} empty={list.hasFilters ? undefined : t('noProducts')} />
      {!!list.data?.items.length && (
        <div className="statistics-table-wrap">
          {/* biome-ignore lint/a11y/noRedundantRoles: Keep the table role when the mobile layout changes its display. */}
          <table className="statistics-table" role="table" aria-labelledby="statistics-products">
            <thead>
              <tr>
                <th scope="col">{t('product')}</th>
                <th scope="col">{t('visitors')}</th>
                <th scope="col">{t('views')}</th>
                <th scope="col">{table('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((product) => (
                <tr key={product.id}>
                  <th scope="row">
                    {product.slug ? (
                      <Link href={'/products/' + product.slug}>{product.name}</Link>
                    ) : (
                      product.name
                    )}
                    <span>{product.category}</span>
                  </th>
                  <td>
                    <span className="statistics-cell-label" aria-hidden="true">
                      {t('visitors')}
                    </span>
                    {count.format(product.visitors)}
                  </td>
                  <td>
                    <span className="statistics-cell-label" aria-hidden="true">
                      {t('views')}
                    </span>
                    {count.format(product.views)}
                  </td>
                  <td>
                    <ViewDetails title={product.name}>
                      <DetailFields
                        fields={[
                          [t('category'), product.category],
                          [
                            t('period'),
                            period === 'custom'
                              ? `${scopeFilters.from} – ${scopeFilters.to}`
                              : t('periods.' + period),
                          ],
                          [t('visitors'), count.format(product.visitors)],
                          [t('views'), count.format(product.views)],
                        ]}
                      />
                    </ViewDetails>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AdminPageControls {...list} />
    </section>
  );
}

export function Statistics() {
  const t = useTranslations('statistics');
  const locale = useLocale();
  const router = useRouter();
  const table = useTranslations('adminTable');
  const route = useAdminQuery(['period', 'from', 'to', 'traffic', 'day', 'country', 'tab']);
  const { filters } = route;
  const tab = analyticsTabs.find((value) => value === filters.tab) ?? 'overview';
  const country =
    filters.country && /^(?:[A-Z]{2}|abroad|unknown)$/.test(filters.country) ? filters.country : '';
  const selected = analyticsPeriods.find((option) => option === filters.period) ?? 'today';
  const traffic = trafficFilters.find((option) => option === filters.traffic) ?? 'clean';
  const period = filters.day ? 'custom' : selected;
  const from = filters.day || filters.from || bolivianToday();
  const to = filters.day || filters.to || bolivianToday();
  const scopeFilters: Record<string, string> = {};
  if (period === 'custom') Object.assign(scopeFilters, { from, to });
  if (traffic !== 'clean') scopeFilters.traffic = traffic;
  if (country) scopeFilters.country = country;
  const key = JSON.stringify({ period, tab, ...scopeFilters });
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ key: string; summary: AnalyticsPanel }>();
  const [failed, setFailed] = useState<string>();
  const summary = result?.key === key ? result.summary : undefined;
  const reload = () => setRefresh((value) => value + 1);
  const onDay = (day: string) => route.apply({ ...filters, day });
  const changePeriod = (option: AnalyticsPeriod) =>
    route.apply({
      period: option === 'today' ? '' : option,
      traffic: filters.traffic ?? '',
      country,
      tab: tab === 'overview' ? '' : tab,
      ...(option === 'custom' && { from, to }),
    });
  const time = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/La_Paz',
  });

  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    async function update() {
      if (loading || document.visibilityState !== 'visible') return;
      loading = true;
      try {
        const data = await authenticated<AnalyticsPanel>(API_ENDPOINTS.analytics.summary, {
          query: JSON.parse(key),
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setResult({ key, summary: data });
          setFailed(undefined);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          router.replace('/admin/sign-in');
        } else {
          setFailed(key);
        }
      } finally {
        loading = false;
      }
    }
    void update();
    const timer = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [key, refresh, router]);

  return (
    <div className="admin-page statistics">
      <AdminHeading
        title={t('title')}
        action={
          result && <DeviceExclusion excluded={result.summary.excludedDevice} reload={reload} />
        }
      />
      <div className="statistics-toolbar">
        <fieldset className="statistics-periods">
          <legend>{t('period')}</legend>
          {analyticsPeriods.map((option) => (
            <Button
              key={option}
              size="small"
              variant={selected === option ? 'contained' : 'text'}
              disableElevation
              aria-pressed={selected === option}
              onClick={() => changePeriod(option)}
            >
              {t('periods.' + option)}
            </Button>
          ))}
        </fieldset>
        <label>
          {t('traffic')}
          <select
            value={traffic}
            onChange={(event) =>
              route.apply({
                ...filters,
                traffic: event.target.value === 'clean' ? '' : event.target.value,
              })
            }
          >
            {trafficFilters.map((option) => (
              <option key={option} value={option}>
                {t('kinds.' + option)}
              </option>
            ))}
          </select>
        </label>
        <CountryFilter
          country={country}
          countries={result?.summary.countries ?? []}
          onChange={(value) => route.apply({ ...filters, country: value })}
        />
        {result && (
          <span className="statistics-muted">
            {t('updated', { time: time.format(new Date(result.summary.updatedAt)) })}
          </span>
        )}
      </div>
      {filters.day ? (
        <div className="statistics-day">
          <Button onClick={() => route.apply({ ...filters, day: '' })}>← {t('back')}</Button>
          <strong>
            {Number.isNaN(Date.parse(from))
              ? from
              : new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
                  new Date(from),
                )}
          </strong>
        </div>
      ) : (
        selected === 'custom' && (
          <form
            key={from + to}
            className="statistics-range"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              route.apply({
                ...filters,
                from: formValue(form, 'from'),
                to: formValue(form, 'to'),
              });
            }}
          >
            <label>
              {table('from')}
              <input
                type="date"
                name="from"
                min={result?.summary.oldestDay}
                max={result?.summary.today}
                defaultValue={from}
                required
              />
            </label>
            <label>
              {table('to')}
              <input
                type="date"
                name="to"
                min={result?.summary.oldestDay}
                max={result?.summary.today}
                defaultValue={to}
                required
              />
            </label>
            <Button type="submit" variant="outlined">
              {t('apply')}
            </Button>
          </form>
        )
      )}
      <Tabs
        className="statistics-tabs"
        value={tab}
        aria-label={t('title')}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
        onChange={(_, next: AnalyticsTab) =>
          route.apply({ ...filters, tab: next === 'overview' ? '' : next })
        }
      >
        {analyticsTabs.map((value) => (
          <Tab
            key={value}
            id={`tab-${value}`}
            aria-controls="statistics-panel"
            value={value}
            label={t(`tabs.${value}`)}
          />
        ))}
      </Tabs>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to reach panels that only contain charts. */}
      <div role="tabpanel" id="statistics-panel" aria-labelledby={`tab-${tab}`} tabIndex={0}>
        {failed === key && (
          <div className="statistics-error">
            <span role="alert">
              {period === 'custom' &&
              (from > to || to > bolivianToday() || (result && from < result.summary.oldestDay))
                ? t('dateError')
                : t('error')}
            </span>
            <Button
              size="small"
              onClick={() => {
                setFailed(undefined);
                reload();
              }}
            >
              {t('retry')}
            </Button>
          </div>
        )}
        {!summary && failed !== key && <output>{t('loading')}</output>}
        {summary?.tab === 'overview' && (
          <AnalyticsOverview
            key={key}
            summary={summary}
            traffic={traffic}
            onDay={onDay}
            reload={reload}
          />
        )}
        {summary?.tab === 'traffic' && (
          <TrafficPanel
            key={key}
            summary={summary}
            traffic={traffic}
            onDay={onDay}
            reload={reload}
          />
        )}
        {summary?.tab === 'locations' && <Geography data={summary.geography} country={country} />}
        {summary?.tab === 'products' && (
          <Products period={period} updatedAt={summary.updatedAt} scopeFilters={scopeFilters} />
        )}
        {summary?.tab === 'journeys' && (
          <>
            <JourneyBreakdowns summary={summary} />
            <Journeys transitions={summary.transitions} journeys={summary.journeys} />
          </>
        )}
      </div>
    </div>
  );
}
