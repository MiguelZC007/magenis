'use client';

import {
  type AnalyticsPeriod,
  type AnalyticsSummary,
  API_ENDPOINTS,
  analyticsDevices,
  analyticsPeriods,
  type RankedProduct,
} from '@magenis/api-contract';
import Button from '@mui/material/Button';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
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
import { DetailFields, ViewDetails } from '@/features/admin/table-actions';
import { Link, useRouter } from '@/i18n/navigation';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';

function Trend({ days }: Readonly<Pick<AnalyticsSummary, 'days'>>) {
  const locale = useLocale();
  const t = useTranslations('statistics');
  const max = Math.max(1, ...days.map(({ visitors }) => visitors ?? 0));
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const count = new Intl.NumberFormat(locale);
  return (
    <section className="statistics-section" aria-labelledby="statistics-trend">
      <h2 id="statistics-trend">{t('daily')}</h2>
      <ol className="statistics-trend">
        {days.map(({ date: day, visitors }) => {
          const label = date.format(new Date(day));
          const value = visitors === null ? t('beforeTracking') : count.format(visitors);
          return (
            <li key={day} title={label + ' · ' + value} aria-label={label + ' · ' + value}>
              <span className="statistics-bar-space" aria-hidden="true">
                <span
                  className="statistics-bar"
                  data-unmeasured={visitors === null}
                  style={{ height: Math.max(2, ((visitors ?? 0) / max) * 100) + '%' }}
                />
              </span>
            </li>
          );
        })}
      </ol>
      <div className="statistics-dates" aria-hidden="true">
        <span>{date.format(new Date(days[0]!.date))}</span>
        {days.length > 1 && <span>{date.format(new Date(days.at(-1)!.date))}</span>}
      </div>
      {days.some(({ visitors }) => visitors === null) && (
        <p className="statistics-muted">{t('beforeTracking')}</p>
      )}
      {days.length > 1 && (
        <details className="statistics-details">
          <summary>{t('dailyValues')}</summary>
          <dl className="statistics-values">
            {days.map(({ date: day, visitors }) => (
              <div key={day}>
                <dt>{date.format(new Date(day))}</dt>
                <dd>{visitors === null ? '—' : count.format(visitors)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </section>
  );
}

function Journeys({
  transitions,
  journeys,
}: Readonly<Pick<AnalyticsSummary, 'transitions' | 'journeys'>>) {
  const t = useTranslations('statistics');
  const count = new Intl.NumberFormat(useLocale());
  const routes = transitions.slice(0, 6);
  return (
    <section className="statistics-section" aria-labelledby="statistics-journeys">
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
          <h3>{t('commonJourneys')}</h3>
          <ol className="statistics-sequences">
            {journeys.map(({ pages, count: total }) => (
              <li key={pages.join('/')}>
                <span>{pages.map((page) => t('pages.' + page)).join(' → ')}</span>
                <strong>{count.format(total)}</strong>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function Products({ period, updatedAt }: Readonly<{ period: AnalyticsPeriod; updatedAt: string }>) {
  const list = useRouteAdminPage<RankedProduct>(
    API_ENDPOINTS.analytics.ranking,
    ['q', 'category'],
    { period, updatedAt },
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
                          [t('period'), t('periods.' + period)],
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
  const periodQuery = useAdminQuery(['period']);
  const period =
    analyticsPeriods.find((option) => option === periodQuery.filters.period) ?? 'today';
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ period: AnalyticsPeriod; summary: AnalyticsSummary }>();
  const [failed, setFailed] = useState<AnalyticsPeriod>();
  const summary = result?.period === period ? result.summary : undefined;
  const count = new Intl.NumberFormat(locale);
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
        const data = await authenticated<AnalyticsSummary>(API_ENDPOINTS.analytics.summary, {
          query: { period, includeProducts: 'no' },
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setResult({ period, summary: data });
          setFailed(undefined);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          router.replace('/admin/sign-in');
        } else {
          setFailed(period);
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
  }, [period, refresh, router]);

  return (
    <div className="admin-page statistics">
      <AdminHeading title={t('title')} />
      <fieldset className="statistics-periods">
        <legend>{t('period')}</legend>
        {analyticsPeriods.map((option) => (
          <Button
            key={option}
            size="small"
            variant={period === option ? 'contained' : 'text'}
            disableElevation
            aria-pressed={period === option}
            onClick={() => periodQuery.apply({ period: option === 'today' ? '' : option })}
          >
            {t('periods.' + option)}
          </Button>
        ))}
      </fieldset>
      {failed === period && (
        <div className="statistics-error">
          <span role="alert">{t('error')}</span>
          <Button
            size="small"
            onClick={() => {
              setFailed(undefined);
              setRefresh((value) => value + 1);
            }}
          >
            {t('retry')}
          </Button>
        </div>
      )}
      {!summary && failed !== period && <output>{t('loading')}</output>}
      {summary && (
        <>
          <dl className="statistics-overview">
            <div>
              <dt>{t('visitors')}</dt>
              <dd>{count.format(summary.visitors)}</dd>
            </div>
            <div>
              <dt>{t('active')}</dt>
              <dd>{count.format(summary.active)}</dd>
              <dd className="statistics-muted">{t('activeWindow')}</dd>
            </div>
          </dl>
          <p className="statistics-updated statistics-muted">
            {t('updated', { time: time.format(new Date(summary.updatedAt)) })}
          </p>
          <div className="statistics-columns" data-single={period === 'today' || undefined}>
            {period !== 'today' && <Trend days={summary.days} />}
            <section className="statistics-section" aria-labelledby="statistics-devices">
              <h2 id="statistics-devices">{t('device')}</h2>
              <dl className="statistics-values">
                {analyticsDevices.map((device) => (
                  <div key={device}>
                    <dt>{t('devices.' + device)}</dt>
                    <dd>{count.format(summary.devices[device])}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
          <div className="statistics-columns statistics-detail-columns">
            <Journeys transitions={summary.transitions} journeys={summary.journeys} />
            <Products period={period} updatedAt={summary.updatedAt} />
          </div>
        </>
      )}
    </div>
  );
}
