'use client';

import {
  type AdminRow,
  API_ENDPOINTS,
  type Discount,
  type DiscountInput,
  discountStatus,
  offerPrice,
} from '@magenis/api-contract';
import Button from '@mui/material/Button';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { TableAction } from '@/components/record-dialog';
import { authenticated } from '@/lib/api/session';
import { discountLabel } from '@/lib/money';
import { AdminLoadError } from './admin-list';
import { AdminHeading, AdminStatus, AdminTable } from './admin-ui';
import { DiscountProducts } from './discount-products';
import { formValue, PurchaseDialog } from './purchase-dialog';

const api = API_ENDPOINTS.catalog.discounts;
type Dialog =
  | { action: 'create' }
  | { action: 'edit' | 'assign' | 'remove' | 'toggle'; row: Discount };
const version = ({ id, revision }: Discount) => ({ id, revision });

// La tienda programa las promociones en hora boliviana (UTC−4).
function localTime(iso?: string | null) {
  return iso ? new Date(Date.parse(iso) - 4 * 3600000).toISOString().slice(0, 16) : '';
}
function instant(value: string) {
  return value ? new Date(value + '-04:00').toISOString() : null;
}

function DiscountEditor({
  row,
  products,
  close,
  refresh,
}: Readonly<{
  row?: Discount;
  products: AdminRow[];
  close: () => void;
  refresh: () => void;
}>) {
  const t = useTranslations();
  const [kind, setKind] = useState<DiscountInput['kind']>(row?.kind ?? 'PERCENT');
  const [amount, setAmount] = useState(row ? String(row.value / 100) : '');
  const [start, setStart] = useState(localTime(row?.startsAt));
  const [end, setEnd] = useState(localTime(row?.endsAt));
  const invalidPeriod = !!start && !!end && start >= end;
  const value = Math.round(Number(amount) * 100);
  const prices = products.map((p) => ({
    cost: p.cost,
    price: offerPrice(p.amount!, { kind, value }),
  }));
  const invalid = prices.some((p) => p.price === null);
  const below = prices.filter(
    ({ price, cost }) => price !== null && cost !== undefined && price < cost,
  ).length;
  return (
    <PurchaseDialog
      title={t(row ? 'discounts.edit' : 'discounts.create')}
      action={t('editor.save')}
      close={close}
      disabled={invalid || invalidPeriod}
      submit={async (form) => {
        const input: DiscountInput = {
          kind,
          value,
          name: formValue(form, 'name'),
          active: form.has('active'),
          startsAt: instant(start),
          endsAt: instant(end),
        };
        await authenticated(api.save, { body: { ...input, ...(row && version(row)) } });
        refresh();
      }}
    >
      <label>
        {t('discounts.name')}
        <input name="name" defaultValue={row?.name} required maxLength={100} />
      </label>
      <div className="discount-fields">
        <label>
          {t('discounts.type')}
          <select value={kind} onChange={(e) => setKind(e.target.value as DiscountInput['kind'])}>
            <option value="PERCENT">{t('discounts.percent')}</option>
            <option value="FIXED">{t('discounts.fixed')}</option>
          </select>
        </label>
        <label>
          {t('discounts.value')}
          <input
            type="number"
            step="0.01"
            min="0.01"
            max={kind === 'PERCENT' ? 99.99 : 21474836.47}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
      </div>
      {amount && invalid && (
        <p className="error" role="alert">
          {t('errors.INVALID_OFFER_PRICE')}
        </p>
      )}
      {below > 0 && <p className="error">{t('discounts.belowCount', { count: below })}</p>}
      <div className="discount-fields">
        <label>
          {t('discounts.start')}
          <input
            name="start"
            type="datetime-local"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          {t('discounts.end')}
          <input
            name="end"
            type="datetime-local"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      </div>
      {invalidPeriod && (
        <p className="error" role="alert">
          {t('discounts.invalidPeriod')}
        </p>
      )}
      <p className="muted">{t('discounts.time')}</p>
      <label>
        <input type="checkbox" name="active" defaultChecked={row?.active ?? true} />
        {t('discounts.enable')}
      </label>
    </PurchaseDialog>
  );
}

export function Discounts() {
  const t = useTranslations();
  const locale = useLocale();
  const [dialog, setDialog] = useState<Dialog>();
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<{ rows: Discount[]; products: AdminRow[] }>();
  const [error, setError] = useState<unknown>();
  const [now, setNow] = useState(Date.now);
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/La_Paz',
  });
  const refresh = () => {
    setData(undefined);
    setRevision((n) => n + 1);
  };
  const close = () => setDialog(undefined);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      authenticated<Discount[]>(api.list, { signal }),
      authenticated<AdminRow[]>(API_ENDPOINTS.catalog.products.manage, { signal }),
    ])
      .then(([rows, products]) => {
        if (!signal.aborted) {
          setData({ rows, products });
          setError(undefined);
          setNow(Date.now());
        }
      })
      .catch((cause) => {
        if (!signal.aborted) setError(cause);
      });
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [revision]);
  const products = new Map(data?.products.map((p) => [p.id, p]));
  const assigned = (row: Discount) => row.productIds.flatMap((id) => products.get(id) ?? []);
  const row = dialog && 'row' in dialog ? dialog.row : undefined;
  return (
    <section className="admin-page">
      <AdminHeading
        title={t('panel.discounts')}
        action={
          <Button
            variant="contained"
            disabled={!data}
            onClick={() => setDialog({ action: 'create' })}
          >
            {t('discounts.create')}
          </Button>
        }
      />
      {!!error && <AdminLoadError error={error} retry={refresh} />}
      {!data && !error && <output>{t('common.loading')}</output>}
      {data &&
        (!data.rows.length ? (
          <p>{t('discounts.empty')}</p>
        ) : (
          <AdminTable
            rows={data.rows}
            rowKey={(r) => r.id}
            title={(r) => r.name}
            columns={[
              { heading: t('discounts.name'), renderCell: (r) => r.name },
              {
                heading: t('checkout.discount'),
                renderCell: (r) => <span className="offer-tag">−{discountLabel(r, locale)}</span>,
              },
              {
                heading: t('panel.products'),
                kind: 'number',
                renderCell: (r) => r.productIds.length,
              },
              {
                heading: t('discounts.period'),
                kind: 'detail',
                renderCell: (r) =>
                  !r.startsAt && !r.endsAt
                    ? t('discounts.noDates')
                    : [
                        r.startsAt && date.format(new Date(r.startsAt)),
                        r.endsAt && date.format(new Date(r.endsAt)),
                      ]
                        .map((v) => v || '—')
                        .join(' / '),
              },
              {
                heading: t('panel.status'),
                kind: 'status',
                renderCell: (r) => {
                  const status = discountStatus(r, now);
                  return (
                    <AdminStatus
                      tone={
                        status === 'active'
                          ? 'positive'
                          : status === 'scheduled'
                            ? 'attention'
                            : undefined
                      }
                    >
                      {t('discounts.' + status)}
                    </AdminStatus>
                  );
                },
              },
            ]}
            details={(r) => (
              <ul>
                {assigned(r).map((p) => (
                  <li key={p.id}>{p.name}</li>
                ))}
              </ul>
            )}
            actions={(r) => (
              <>
                <TableAction
                  icon="assign"
                  label={t('discounts.assign')}
                  onClick={() => setDialog({ action: 'assign', row: r })}
                />
                <TableAction
                  icon="edit"
                  label={t('discounts.edit')}
                  onClick={() => setDialog({ action: 'edit', row: r })}
                />
                <TableAction
                  icon={r.active ? 'pause' : 'resume'}
                  label={t(r.active ? 'discounts.pause' : 'discounts.resume')}
                  onClick={() => setDialog({ action: 'toggle', row: r })}
                />
                <TableAction
                  icon="remove"
                  label={t('discounts.remove')}
                  onClick={() => setDialog({ action: 'remove', row: r })}
                />
              </>
            )}
          />
        ))}
      {(dialog?.action === 'edit' || dialog?.action === 'create') && (
        <DiscountEditor
          row={row}
          products={row ? assigned(row) : []}
          close={close}
          refresh={refresh}
        />
      )}
      {dialog?.action === 'assign' && data && (
        <DiscountProducts
          discount={dialog.row}
          discounts={data.rows}
          products={data.products}
          close={close}
          save={async (productIds) => {
            await authenticated(api.assign, { body: { ...version(dialog.row), productIds } });
            refresh();
          }}
        />
      )}
      {row && (dialog?.action === 'toggle' || dialog?.action === 'remove') && (
        <PurchaseDialog
          title={row.name}
          action={t(
            dialog.action === 'remove'
              ? 'discounts.remove'
              : row.active
                ? 'discounts.pause'
                : 'discounts.resume',
          )}
          close={close}
          destructive={dialog.action === 'remove'}
          submit={async () => {
            if (dialog.action === 'remove') await authenticated(api.remove, { body: version(row) });
            else {
              const { name, kind, value, active, startsAt, endsAt } = row;
              await authenticated(api.save, {
                body: { ...version(row), name, kind, value, active: !active, startsAt, endsAt },
              });
            }
            refresh();
          }}
        >
          <p>
            {t(dialog.action === 'remove' ? 'discounts.release' : 'discounts.keep', {
              count: row.productIds.length,
            })}
          </p>
        </PurchaseDialog>
      )}
    </section>
  );
}
