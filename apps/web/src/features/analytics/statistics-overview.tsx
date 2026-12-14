'use client';

import {
  type AnalyticsJourneysData,
  type AnalyticsOverviewData,
  type AnalyticsSummary,
  type AnalyticsTrafficData,
  API_ENDPOINTS,
  analyticsDevices,
  analyticsSources,
  type TrafficFilter,
  trafficKinds,
  trafficReviews,
} from '@magenis/api-contract';
import Button from '@mui/material/Button';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { authenticated } from '@/lib/api/session';

type Refresh = { reload: () => void };
type ChartProps = { summary: AnalyticsOverviewData; onDay: (day: string) => void };

function useChange(reload: () => void) {
  const [status, setStatus] = useState<'saving' | 'saved' | 'error'>();
  async function save(change: Promise<unknown>) {
    setStatus('saving');
    try {
      await change;
      setStatus('saved');
      reload();
    } catch {
      setStatus('error');
    }
  }
  return { save, status };
}

export function DeviceExclusion({ excluded, reload }: Readonly<Refresh & { excluded: boolean }>) {
  const t = useTranslations('statistics');
  const { save, status } = useChange(reload);
  return (
    <div className="statistics-device">
      {excluded && <strong>{t('excluded')}</strong>}
      <Button
        size="small"
        variant="outlined"
        disabled={status === 'saving'}
        title={t('deviceNote')}
        onClick={() =>
          save(authenticated(API_ENDPOINTS.analytics.device, { body: { excluded: !excluded } }))
        }
      >
        {excluded ? t('include') : t('exclude')}
      </Button>
      {status === 'error' && <span role="alert">{t('failedWrite')}</span>}
    </div>
  );
}

function Review({
  day,
  pattern,
  reload,
}: Readonly<Refresh & { day: string; pattern: NonNullable<AnalyticsSummary['pattern']> }>) {
  const t = useTranslations('statistics');
  const time = new Intl.DateTimeFormat(useLocale(), {
    timeZone: 'America/La_Paz',
    timeStyle: 'short',
  });
  const { save, status } = useChange(reload);
  const [decision, setDecision] = useState<string>(pattern.review);
  return (
    <section className="statistics-review">
      <h2>{t('pattern')}</h2>
      <p>
        {t('evidence', {
          count: pattern.count,
          start: time.format(new Date(pattern.start)),
          end: time.format(new Date(pattern.end)),
        })}
      </p>
      <div className="statistics-range">
        <label>
          {t('review')}
          <select value={decision} onChange={(event) => setDecision(event.target.value)}>
            {trafficReviews.map((value) => (
              <option key={value} value={value}>
                {t('decisions.' + value)}
              </option>
            ))}
          </select>
        </label>
        <Button
          size="small"
          variant="outlined"
          disabled={status === 'saving' || decision === pattern.review}
          onClick={() =>
            save(authenticated(API_ENDPOINTS.analytics.review, { body: { day, decision } }))
          }
        >
          {t('save')}
        </Button>
        {status === 'saved' && decision === pattern.review && <output>{t('saved')}</output>}
        {status === 'error' && <span role="alert">{t('failedWrite')}</span>}
      </div>
    </section>
  );
}

function FlaggedDays({
  days,
  onDay,
}: Readonly<{
  days: AnalyticsTrafficData['flaggedDays'];
  onDay: ChartProps['onDay'];
}>) {
  const t = useTranslations('statistics');
  const date = new Intl.DateTimeFormat(useLocale(), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  return days
    .filter((d) => d.flagged > 0)
    .map((d) => (
      <Button key={d.date} size="small" variant="outlined" onClick={() => onDay(d.date)}>
        {t('investigate', { date: date.format(new Date(d.date)), count: d.flagged })}
      </Button>
    ));
}

function Trend({ summary, onDay }: Readonly<ChartProps>) {
  const t = useTranslations('statistics');
  const date = new Intl.DateTimeFormat(useLocale(), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const { days, hours } = summary;
  const hourly = days.length === 1;
  const values = hourly
    ? Array.from({ length: 24 }, (_, hour) => {
        const entry = hours.find((item) => item.hour === hour);
        return {
          label: `${String(hour).padStart(2, '0')}:00`,
          visitors: days[0]?.visitors === null ? null : (entry?.visitors ?? 0),
          excluded: entry?.excluded ?? 0,
          day: '',
          views: entry?.views ?? 0,
        };
      })
    : days.map(({ date: day, visitors, excluded }) => ({
        label: date.format(new Date(day)),
        visitors,
        excluded,
        day,
        views: null,
      }));
  const max = Math.max(1, ...values.map((v) => (v.visitors ?? 0) + v.excluded));
  const [hover, setHover] = useState<string>();
  const outside = values.some((v) => v.excluded > 0);
  function totals({ visitors, excluded, views }: (typeof values)[number]) {
    if (visitors === null) return '—';
    const parts = [`${t('visitors')}: ${visitors}`];
    if (outside) parts.push(`${t('hidden')}: ${excluded}`);
    if (views !== null) parts.push(`${t('pageViews')}: ${views}`);
    return parts.join(' · ');
  }
  return (
    <section aria-labelledby="statistics-trend" className="statistics-trend-panel">
      <h2 id="statistics-trend">{hourly ? t('hourly') : t('daily')}</h2>
      <div className="statistics-legend">
        <span>{t('visitors')}</span>
        {outside && <span>{t('hidden')}</span>}
      </div>
      <div className="statistics-plot">
        <div className="statistics-axis" aria-hidden="true">
          <span>{max}</span>
          <span>0</span>
        </div>
        <div className="statistics-scroll">
          <div style={{ minWidth: values.length > 31 ? values.length * 10 : undefined }}>
            <div className="statistics-bars">
              {values.map(({ label, visitors, excluded, day }) => {
                const description =
                  visitors === null
                    ? `${label} · ${t('beforeTracking')}`
                    : `${label} · ${t('visitors')}: ${visitors} · ${t('hidden')}: ${excluded}`;
                const bars = (
                  <>
                    <span
                      className="statistics-outside"
                      style={{ height: `${(100 * excluded) / max}%` }}
                    />
                    <span
                      className="statistics-inside"
                      style={{ height: `${(100 * (visitors ?? 0)) / max}%` }}
                    />
                  </>
                );
                const props = {
                  className: 'statistics-column',
                  'aria-label': description,
                  onMouseEnter: () => setHover(description),
                  onMouseLeave: () => setHover(undefined),
                };
                return day ? (
                  <button
                    key={day}
                    type="button"
                    {...props}
                    disabled={visitors === null}
                    onFocus={() => setHover(description)}
                    onBlur={() => setHover(undefined)}
                    onClick={() => onDay(day)}
                  >
                    {bars}
                  </button>
                ) : (
                  <div key={label} role="img" {...props}>
                    {bars}
                  </div>
                );
              })}
            </div>
            <div className="statistics-dates" aria-hidden="true">
              <span>{values[0]?.label}</span>
              {values.length > 2 && <span>{values[Math.floor(values.length / 2)]?.label}</span>}
              <span>{values.at(-1)?.label}</span>
            </div>
          </div>
        </div>
      </div>
      <p className="statistics-caption">{hover ?? (hourly ? t('allNote') : t('details'))}</p>
      {values.some((v) => v.visitors === null) && (
        <p className="statistics-muted">{t('beforeTracking')}</p>
      )}
      {days.length > 1 && <FlaggedDays days={days} onDay={onDay} />}
      <details className="statistics-details">
        <summary>{hourly ? t('hourValues') : t('dailyValues')}</summary>
        <dl className="statistics-values">
          {values.map((value) => (
            <div key={value.label}>
              <dt>
                {value.day && value.visitors !== null ? (
                  <button type="button" onClick={() => onDay(value.day)}>
                    {value.label}
                  </button>
                ) : (
                  value.label
                )}
              </dt>
              <dd>{totals(value)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}

type BreakdownRow = [label: string, count: number, outside?: boolean];
function Breakdown({
  title,
  rows,
  total,
  note,
}: Readonly<{ title: string; rows: BreakdownRow[]; total?: number; note?: string }>) {
  const locale = useLocale();
  const t = useTranslations('statistics');
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
  const scale = Math.max(1, total ?? Math.max(...rows.map(([, value]) => value)));
  return (
    <section className="statistics-breakdown" aria-label={title}>
      <h2>{title}</h2>
      {rows.length === 0 && <p>{t('unavailable')}</p>}
      <dl>
        {rows.map(([label, value, outside]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value.toLocaleString(locale)}</dd>
            {total !== undefined && (
              <dd className="statistics-share">{percent.format(value / scale)}</dd>
            )}
            <dd className="statistics-meter" aria-hidden="true">
              <span
                className={outside ? 'statistics-outside' : undefined}
                style={{ width: `${(100 * value) / scale}%` }}
              />
            </dd>
          </div>
        ))}
      </dl>
      {note && <p>{note}</p>}
    </section>
  );
}

export function AnalyticsOverview({
  summary,
  traffic,
  onDay,
  reload,
}: Readonly<ChartProps & Refresh & { traffic: TrafficFilter }>) {
  const t = useTranslations('statistics');
  const locale = useLocale();
  const count = new Intl.NumberFormat(locale);
  const change = new Intl.NumberFormat(locale, {
    style: 'percent',
    signDisplay: 'exceptZero',
    maximumFractionDigits: 1,
  });
  const { visitors, previousVisitors, active, sessions, views, averageSeconds, pattern } = summary;
  const metrics = [
    [t('visitors'), visitors, previousVisitors, null],
    [t('active'), active, null, t('activeWindow')],
    [t('pageViews'), views, summary.previousViews, null],
    [
      t('sessions'),
      sessions,
      summary.previousSessions,
      averageSeconds === null
        ? null
        : `${t('duration')}: ${Math.floor(averageSeconds / 60)}:${String(averageSeconds % 60).padStart(2, '0')}`,
    ],
  ] as const;
  return (
    <>
      <p className="statistics-caption">{traffic === 'clean' ? t('cleanNote') : t('allNote')}</p>
      <dl className="statistics-overview">
        {metrics.map(([label, value, previous, hint]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {count.format(value)}
              {previous !== null && previous > 0 && (
                <small>{change.format((value - previous) / previous)}</small>
              )}
            </dd>
            {previous !== null && (
              <dd className="statistics-caption">{t('previous', { count: previous })}</dd>
            )}
            {hint && (
              <dd
                className="statistics-caption"
                title={label === t('sessions') ? t('durationNote') : undefined}
              >
                {hint}
              </dd>
            )}
          </div>
        ))}
      </dl>
      {pattern && <Review day={summary.days[0]!.date} pattern={pattern} reload={reload} />}
      <Trend summary={summary} onDay={onDay} />
    </>
  );
}

export function TrafficPanel({
  summary,
  traffic,
  onDay,
  reload,
}: Readonly<
  Refresh & {
    summary: AnalyticsTrafficData;
    traffic: TrafficFilter;
    onDay: ChartProps['onDay'];
  }
>) {
  const t = useTranslations('statistics');
  const { visitors, pattern } = summary;
  const channels = analyticsSources
    .filter((source) => summary.sources[source] > 0)
    .sort((a, b) => summary.sources[b] - summary.sources[a]);
  return (
    <>
      {pattern && <Review day={summary.from} pattern={pattern} reload={reload} />}
      <FlaggedDays days={summary.flaggedDays} onDay={onDay} />
      <div className="statistics-breakdowns">
        <Breakdown
          title={t('quality')}
          rows={trafficKinds.map((kind) => [
            t('kinds.' + kind),
            summary.traffic[kind],
            traffic === 'clean'
              ? kind !== 'unknown' && kind !== 'external'
              : traffic !== 'all' && kind !== traffic,
          ])}
          note={
            summary.traffic.suspicious || summary.traffic.bot
              ? `${t('qualityNote')} ${t('signals')}`
              : t('qualityNote')
          }
        />
        <Breakdown
          title={t('device')}
          rows={analyticsDevices.map((device) => [t('devices.' + device), summary.devices[device]])}
          total={visitors}
        />
        <Breakdown
          title={t('channel')}
          rows={channels.map((source) => [t('sources.' + source), summary.sources[source]])}
          total={visitors}
        />
      </div>
      <p className="statistics-caption">{t('deviceNote')}</p>
    </>
  );
}

export function JourneyBreakdowns({ summary }: Readonly<{ summary: AnalyticsJourneysData }>) {
  const t = useTranslations('statistics');
  const { views, funnel } = summary;
  return (
    <div className="statistics-breakdowns statistics-journey-breakdowns">
      <Breakdown
        title={t('byPage')}
        rows={summary.pages.map(({ page, views }) => [t('pages.' + page), views])}
        total={views}
      />
      <Breakdown
        title={t('funnel')}
        rows={(['catalog', 'product', 'cart', 'quotation'] as const).map((page) => [
          t('pages.' + page),
          funnel[page],
        ])}
        total={funnel.catalog}
        note={t('funnelNote')}
      />
    </div>
  );
}
