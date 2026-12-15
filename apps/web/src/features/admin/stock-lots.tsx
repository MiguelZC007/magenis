'use client';

import {
  type AdminRow,
  API_ENDPOINTS as api,
  type LotDetail,
  type LotSummary,
} from '@magenis/api-contract';
import Button from '@mui/material/Button';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { TableAction } from '@/components/record-dialog';
import { Link, useRouter } from '@/i18n/navigation';
import { authenticated } from '@/lib/api/session';
import { money } from '@/lib/money';
import {
  AdminFilters,
  AdminListStatus,
  AdminLoadError,
  AdminPageControls,
  useAdminPage,
  useRouteAdminPage,
} from './admin-list';
import { AdminHeading, AdminTable } from './admin-ui';
import { bolivianToday, formMoney, formValue, PurchaseDialog } from './purchase-dialog';

function CreateLot({ close, query }: Readonly<{ close: () => void; query: string }>) {
  const t = useTranslations();
  const router = useRouter();
  const [id] = useState(() => crypto.randomUUID());
  return (
    <PurchaseDialog
      title={t('lots.create')}
      action={t('editor.save')}
      close={close}
      submit={async (data) => {
        const lot = await authenticated<{ id: string }>(api.lots.create, {
          body: { id, purchaseDate: formValue(data, 'date'), cost: formMoney(data) },
        });
        router.push('/admin/lots/' + lot.id + query);
      }}
    >
      <label>
        {t('lots.purchaseDate')}
        <input type="date" name="date" defaultValue={bolivianToday()} required />
      </label>
      <label>
        {t('adminUi.lotCost')}
        <input type="number" name="amount" min="0" max="21474836.47" step="0.01" required />
      </label>
    </PurchaseDialog>
  );
}

function lotSearch(query?: string | null) {
  return query ? '?' + new URLSearchParams({ q: query }).toString() : '';
}

function purchaseDateFormat(locale: string) {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeZone: 'UTC' });
}

export function StockLots() {
  const t = useTranslations();
  const locale = useLocale();
  const list = useRouteAdminPage<LotSummary>(api.lots.page, ['q']);
  const date = purchaseDateFormat(locale);
  const query = lotSearch(list.filters.q);
  const [creating, setCreating] = useState(false);
  return (
    <section className="admin-page">
      <AdminHeading
        title={t('panel.lots')}
        action={
          <Button variant="contained" onClick={() => setCreating(true)}>
            {t('lots.create')}
          </Button>
        }
      />
      <AdminFilters {...list} fields={[{ name: 'q', label: t('lots.search'), type: 'search' }]} />
      <AdminListStatus {...list} />
      {!!list.data?.items.length && (
        <AdminTable
          rows={list.data.items}
          rowKey={({ id }) => id}
          title={(lot) => t('lots.number', { number: lot.number })}
          renderDetails={(lot) => <LotItems lotId={lot.id} />}
          columns={[
            {
              heading: t('lots.search'),
              renderCell: (lot) => (
                <Link href={'/admin/lots/' + lot.id + query}>
                  {t('lots.number', { number: lot.number })}
                </Link>
              ),
            },
            {
              heading: t('lots.purchaseDate'),
              renderCell: (lot) => date.format(new Date(lot.purchaseDate)),
            },
            {
              heading: t('adminUi.lotCost'),
              kind: 'number',
              renderCell: (lot) => money(lot.cost, locale),
            },
            { heading: t('lots.received'), kind: 'number', renderCell: (lot) => lot.received },
            { heading: t('lots.remaining'), kind: 'number', renderCell: (lot) => lot.remaining },
            {
              heading: t('lots.average'),
              kind: 'number',
              renderCell: (lot) =>
                lot.averageCost === null ? '—' : money(lot.averageCost, locale),
            },
          ]}
        />
      )}
      <AdminPageControls {...list} />
      {creating && <CreateLot query={query} close={() => setCreating(false)} />}
    </section>
  );
}

function ChangeLotProduct({
  lotId,
  line,
  close,
  refresh,
}: Readonly<{
  lotId: string;
  line: LotDetail['lines'][number] | null;
  close: () => void;
  refresh: () => void;
}>) {
  const t = useTranslations();
  const [requestId] = useState(() => crypto.randomUUID());
  const products = useAdminPage<AdminRow>(api.catalog.products.page);

  async function save(data: FormData) {
    if (line) {
      await authenticated(api.lots.unlink, {
        params: { lotId, productId: line.productId },
        body: { requestId },
      });
    } else {
      await authenticated(api.lots.link, {
        params: { lotId },
        body: {
          requestId,
          productId: formValue(data, 'product'),
          quantity: Number(formValue(data, 'quantity')),
        },
      });
    }
    refresh();
  }

  const action = t(line ? 'lots.unlink' : 'lots.link');
  return (
    <PurchaseDialog title={action} action={action} submit={save} close={close} destructive={!!line}>
      {line ? (
        <p>{t('lots.confirmUnlink', { name: line.name, quantity: line.remaining })}</p>
      ) : (
        <>
          <AdminFilters
            {...products}
            fields={[{ name: 'q', label: t('lots.findProduct'), type: 'search' }]}
          />
          <AdminListStatus {...products} />
          <label>
            {t('panel.products')}
            <select name="product" required>
              <option value="">{t('lots.selectProduct')}</option>
              {products.data?.items.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {products.data && products.data.total > 10 && <AdminPageControls {...products} />}
          <label>
            {t('lots.received')}
            <input type="number" min="1" max="2147483647" step="1" name="quantity" required />
          </label>
        </>
      )}
    </PurchaseDialog>
  );
}

function useLot(lotId: string) {
  const [lot, setLot] = useState<LotDetail>();
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    authenticated<LotDetail>(api.lots.detail, { params: { lotId }, signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setLot(data);
          setError(undefined);
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause);
      });
    return () => controller.abort();
  }, [lotId, revision]);
  function refresh() {
    setError(undefined);
    setRevision((value) => value + 1);
  }
  return { lot, error, refresh };
}

function LotItems({ lotId }: Readonly<{ lotId: string }>) {
  const t = useTranslations();
  const { lot, error, refresh } = useLot(lotId);
  if (error) return <AdminLoadError error={error} retry={refresh} />;
  if (!lot) return <output>{t('common.loading')}</output>;
  if (!lot.lines.length) return <p>{t('panel.empty')}</p>;
  return (
    <ul className="record-items" aria-label={t('panel.products')}>
      {lot.lines.map((line) => (
        <li key={line.productId}>
          <div>
            <strong>{line.name}</strong>
            <div>
              {t('lots.received')}: {line.received} · {t('lots.remaining')}: {line.remaining}
            </div>
          </div>
          {!line.linked && <span>{t('lots.unlinked')}</span>}
        </li>
      ))}
    </ul>
  );
}

export function StockLotDetails({ lotId }: Readonly<{ lotId: string }>) {
  const t = useTranslations();
  const locale = useLocale();
  const query = lotSearch(useSearchParams().get('q'));
  const { lot, error, refresh } = useLot(lotId);
  const [dialog, setDialog] = useState<{ line: LotDetail['lines'][number] | null }>();

  return (
    <section className="admin-page">
      <AdminHeading
        title={lot ? t('lots.number', { number: lot.number }) : t('panel.lots')}
        back={<Link href={'/admin/lots' + query}>{t('adminUi.backToLots')}</Link>}
        action={
          lot && (
            <Button variant="contained" onClick={() => setDialog({ line: null })}>
              {t('lots.link')}
            </Button>
          )
        }
      />
      {!lot && !error && <output>{t('common.loading')}</output>}
      {!!error && <AdminLoadError error={error} retry={refresh} />}
      {lot && (
        <>
          <dl className="purchase-summary">
            <div>
              <dt>{t('lots.purchaseDate')}</dt>
              <dd>{purchaseDateFormat(locale).format(new Date(lot.purchaseDate))}</dd>
            </div>
            <div>
              <dt>{t('adminUi.lotCost')}</dt>
              <dd>{money(lot.cost, locale)}</dd>
            </div>
            <div>
              <dt>{t('lots.received')}</dt>
              <dd>{lot.received}</dd>
            </div>
            <div>
              <dt>{t('lots.remaining')}</dt>
              <dd>{lot.remaining}</dd>
            </div>
            <div>
              <dt>{t('lots.average')}</dt>
              <dd>{lot.averageCost === null ? '—' : money(lot.averageCost, locale)}</dd>
            </div>
          </dl>
          {lot.lines.length === 0 ? (
            <p>{t('lots.empty')}</p>
          ) : (
            <AdminTable
              rows={lot.lines}
              rowKey={({ productId }) => productId}
              title={(line) => `${t('lots.number', { number: lot.number })} · ${line.name}`}
              renderActions={(line) =>
                line.linked && (
                  <TableAction
                    icon="unlink"
                    label={t('lots.unlink')}
                    onClick={() => setDialog({ line })}
                  />
                )
              }
              columns={[
                { heading: t('adminUi.product'), renderCell: (line) => line.name },
                {
                  heading: t('lots.received'),
                  kind: 'number',
                  renderCell: (line) => line.received,
                },
                {
                  heading: t('lots.remaining'),
                  kind: 'number',
                  renderCell: (line) => line.remaining,
                },
                {
                  heading: t('panel.status'),
                  kind: 'status',
                  renderCell: (line) => t(line.linked ? 'adminUi.linked' : 'lots.unlinked'),
                },
              ]}
            />
          )}
        </>
      )}
      {dialog && (
        <ChangeLotProduct
          lotId={lotId}
          line={dialog.line}
          close={() => setDialog(undefined)}
          refresh={refresh}
        />
      )}
    </section>
  );
}
