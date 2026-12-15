'use client';

import {
  type AdminRow,
  API_ENDPOINTS,
  type ProfitReport,
  type QuoteView,
} from '@magenis/api-contract';
import Button from '@mui/material/Button';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { authenticated } from '@/lib/api/session';
import { money } from '@/lib/money';
import { AdminLoadError, useAdminPage } from './admin-list';
import { AdminHeading } from './admin-ui';
import { NavigationIcon } from './navigation-icon';
import { bolivianToday } from './purchase-dialog';

function WorkLink({
  label,
  href,
  total,
  error,
  refresh,
}: Readonly<{
  label: string;
  href: string;
  total?: number;
  error: unknown;
  refresh: () => void;
}>) {
  const t = useTranslations('common');
  return (
    <div className="admin-home-task">
      <Link href={href}>
        <span>{label}</span>
        {total !== undefined && <strong>{total}</strong>}
      </Link>
      {error ? (
        <AdminLoadError error={error} retry={refresh} />
      ) : (
        total === undefined && <output>{t('loading')}</output>
      )}
    </div>
  );
}

export function AdminHome() {
  const t = useTranslations();
  const locale = useLocale();
  const [today] = useState(bolivianToday);
  const [revision, setRevision] = useState(0);
  const [profit, setProfit] = useState<{ sales?: number; error?: unknown }>({});
  const sales = useAdminPage<AdminRow>(API_ENDPOINTS.sales.page, {
    initialFilters: { status: 'APPROVED', from: today, to: today },
  });
  const quotes = useAdminPage<QuoteView>(API_ENDPOINTS.quotations.page, {
    initialFilters: { status: 'PENDING' },
  });
  const inventory = useAdminPage<AdminRow>(API_ENDPOINTS.inventory.page, {
    initialFilters: { stock: 'no' },
  });
  const dateQuery = new URLSearchParams({ from: today, to: today }).toString();
  const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: 'America/La_Paz' });

  useEffect(() => {
    const controller = new AbortController();
    authenticated<ProfitReport>(API_ENDPOINTS.reports.profit, {
      query: { from: today, to: today },
      signal: controller.signal,
    }).then(
      ({ sales }) => {
        if (!controller.signal.aborted) setProfit({ sales });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setProfit({ error });
      },
    );
    return () => controller.abort();
  }, [today, revision]);

  return (
    <div className="admin-page admin-home">
      <AdminHeading
        title={t('adminUi.home')}
        action={
          <Button
            component={Link}
            href="/admin/checkout"
            variant="contained"
            startIcon={<NavigationIcon name="checkout" />}
          >
            {t('checkout.newSale')}
          </Button>
        }
      />
      <section aria-labelledby="home-sales">
        <div className="admin-section-heading">
          <h2 id="home-sales">{t('adminUi.today')}</h2>
          <Link href={'/admin/reports?' + dateQuery}>{t('adminUi.todayReports')}</Link>
        </div>
        <div className="admin-home-summary">
          <div>
            <h3>{t('reports.sales')}</h3>
            {profit.sales !== undefined && <strong>{money(profit.sales, locale)}</strong>}
            {profit.error ? (
              <AdminLoadError
                error={profit.error}
                retry={() => {
                  setProfit({});
                  setRevision((value) => value + 1);
                }}
              />
            ) : (
              profit.sales === undefined && <output>{t('common.loading')}</output>
            )}
          </div>
          <div>
            <h3>{t('adminUi.completedSales')}</h3>
            {sales.data && <strong>{sales.data.total}</strong>}
            {sales.error ? (
              <AdminLoadError error={sales.error} retry={sales.refresh} />
            ) : (
              !sales.data && <output>{t('common.loading')}</output>
            )}
          </div>
        </div>
        {sales.data && (
          <div className="admin-home-recent">
            <div className="admin-section-heading">
              <h3>{t('adminUi.recentSales')}</h3>
              <Link href={'/admin/sales?status=APPROVED&' + dateQuery}>
                {t('checkout.viewSales')}
              </Link>
            </div>
            {sales.data.items.length === 0 ? (
              <p>{t('adminUi.noSales')}</p>
            ) : (
              <ul>
                {sales.data.items.slice(0, 3).map(({ id, name, amount, createdAt }) => (
                  <li key={id}>
                    <span>{name}</span>
                    {createdAt && (
                      <time dateTime={createdAt}>{time.format(new Date(createdAt))}</time>
                    )}
                    {amount !== undefined && <strong>{money(amount, locale)}</strong>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
      <section aria-labelledby="home-work">
        <h2 id="home-work">{t('adminUi.work')}</h2>
        <div className="admin-home-tasks">
          <WorkLink
            label={t('adminUi.pendingQuotes')}
            href="/admin/quotations?status=PENDING"
            total={quotes.data?.total}
            error={quotes.error}
            refresh={quotes.refresh}
          />
          <WorkLink
            label={t('adminUi.stockouts')}
            href="/admin/inventory?stock=no"
            total={inventory.data?.total}
            error={inventory.error}
            refresh={inventory.refresh}
          />
        </div>
      </section>
    </div>
  );
}
