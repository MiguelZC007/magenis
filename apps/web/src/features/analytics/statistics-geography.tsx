import type { AnalyticsSummary } from '@magenis/api-contract';
import { useLocale, useTranslations } from 'next-intl';
import world from './world.json';

type GeographyData = AnalyticsSummary['geography'];

function usePlaceNames() {
  const t = useTranslations('statistics');
  const names = new Intl.DisplayNames(useLocale(), { type: 'region' });
  return (code: string) => {
    if (!code) return t('worldwide');
    if (code === 'abroad') return t('abroad');
    if (code === 'unknown') return t('unlocated');
    return names.of(code) ?? code;
  };
}

export function CountryFilter({
  country,
  countries,
  onChange,
}: Readonly<{
  country: string;
  countries: string[];
  onChange: (value: string) => void;
}>) {
  const t = useTranslations('statistics');
  const name = usePlaceNames();
  const options = new Set(['', 'BO', 'abroad', ...countries, country, 'unknown']);
  return (
    <label>
      {t('country')}
      <select value={country} onChange={(event) => onChange(event.target.value)}>
        {[...options].map((code) => (
          <option key={code} value={code}>
            {name(code)}
          </option>
        ))}
      </select>
    </label>
  );
}

// Simplified Natural Earth 1:50m country outlines. The list also covers small territories.
function WorldMap({ countries }: Readonly<Pick<GeographyData, 'countries'>>) {
  const name = usePlaceNames();
  const counts = new Map(countries.map(({ country, visitors }) => [country, visitors]));
  counts.delete(null);
  const peak = Math.max(1, ...counts.values());
  return (
    <svg className="statistics-world" viewBox="0 0 1440 630" aria-hidden="true">
      {Object.entries(world).map(([code, d]) => {
        const value = counts.get(code);
        return (
          <path
            key={code}
            d={d}
            fill={value ? 'var(--brand-purple)' : 'var(--brand-border)'}
            fillOpacity={value ? 0.45 + 0.55 * Math.sqrt(value / peak) : 1}
          >
            {value && <title>{`${name(code)}: ${value}`}</title>}
          </path>
        );
      })}
    </svg>
  );
}

export function Geography({ data, country }: Readonly<{ data: GeographyData; country: string }>) {
  const t = useTranslations('statistics');
  const locale = useLocale();
  const name = usePlaceNames();
  const count = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  const { total, abroad, countries, cities } = data;
  const located = countries.some((row) => row.country);
  return (
    <section className="statistics-geography" aria-labelledby="statistics-geography">
      <h2 id="statistics-geography">{t('geography')}</h2>
      {total > 0 ? (
        <div className="statistics-locations">
          <WorldMap countries={countries} />
          <div className="statistics-breakdown">
            <h3>{t('worldwide')}</h3>
            <dl className="statistics-countries">
              {located && (
                <div className="statistics-abroad">
                  <dt>{t('abroad')}</dt>
                  <dd>{count.format(abroad)}</dd>
                  <dd className="statistics-share">{percent.format(abroad / total)}</dd>
                </div>
              )}
              {countries.map((row) => (
                <div key={row.country ?? 'unknown'}>
                  <dt>{name(row.country ?? 'unknown')}</dt>
                  <dd>{count.format(row.visitors)}</dd>
                  <dd className="statistics-share">{percent.format(row.visitors / total)}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="statistics-breakdown">
            <h3>{t('locations', { place: name(country) })}</h3>
            {cities.length ? (
              <dl className="statistics-cities">
                {cities.map(({ country: code, region, city, visitors }) => (
                  <div key={JSON.stringify([code, region, city])}>
                    <dt>
                      {city ?? t('noCity')}
                      <small>{[region, name(code)].filter(Boolean).join(', ')}</small>
                    </dt>
                    <dd>{count.format(visitors)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p>{t('noLocations')}</p>
            )}
          </div>
        </div>
      ) : (
        <p className="statistics-caption">{t('noLocations')}</p>
      )}
      <p className="statistics-caption">
        {located && `${t('geographyNote')} `}
        {t('locationAccuracy')}{' '}
        <a href="https://db-ip.com/" rel="noreferrer" target="_blank">
          DB-IP
        </a>
      </p>
    </section>
  );
}
