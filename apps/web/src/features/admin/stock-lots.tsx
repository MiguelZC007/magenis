'use client';

import { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import { useLocale, useTranslations } from 'next-intl';
import {
  API_ENDPOINTS as api,
  type AdminRow,
  type LotDetail,
  type LotSummary,
} from '@magenis/api-contract';
import { Feedback } from '@/components/feedback';
import { Link, useRouter } from '@/i18n/navigation';
import { authenticated } from '@/lib/api/session';
import { money } from '@/lib/money';
import { AdminFilters, AdminListStatus, AdminPageControls, useAdminPage } from './admin-list';
import { PurchaseDialog, bolivianToday, formMoney, formValue } from './purchase-dialog';

function CreateLot({ close }: Readonly<{ close: () => void }>) {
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
        router.push('/admin/lots/' + lot.id);
      }}
    >
      <label>
        {t('lots.purchaseDate')}
        <input type="date" name="date" defaultValue={bolivianToday()} required />
      </label>
      <label>
        {t('lots.purchaseCost')}
        <input type="number" name="amount" min="0" max="21474836.47" step="0.01" required />
      </label>
    </PurchaseDialog>
  );
}

export function StockLots() {
  const t = useTranslations();
  const locale = useLocale();
  const list = useAdminPage<LotSummary>(api.lots.page);
  const [creating, setCreating] = useState(false);
  return (
    <section className="panel">
      <div className="admin-list-toolbar purchase-toolbar">
        <h1>{t('panel.lots')}</h1>
        <Button variant="contained" onClick={() => setCreating(true)}>
          {t('lots.create')}
        </Button>
      </div>
      <AdminFilters {...list} fields={[{ name: 'q', label: t('lots.search'), type: 'search' }]} />
      <AdminListStatus {...list} />
      {!!list.data?.items.length && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('lots.search')}</th>
                <th scope="col">{t('lots.purchaseDate')}</th>
                <th scope="col">{t('lots.purchaseCost')}</th>
                <th scope="col">{t('lots.received')}</th>
                <th scope="col">{t('lots.remaining')}</th>
                <th scope="col">{t('lots.average')}</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((lot) => (
                <tr key={lot.id}>
                  <th scope="row">
                    <Link href={'/admin/lots/' + lot.id}>
                      {t('lots.number', { number: lot.number })}
                    </Link>
                  </th>
                  <td>{lot.purchaseDate}</td>
                  <td>{money(lot.cost, locale)}</td>
                  <td>{lot.received}</td>
                  <td>{lot.remaining}</td>
                  <td>{lot.averageCost === null ? '—' : money(lot.averageCost, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AdminPageControls {...list} />
      {creating && <CreateLot close={() => setCreating(false)} />}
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
    <PurchaseDialog title={action} action={action} submit={save} close={close}>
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

export function StockLotDetails({ lotId }: Readonly<{ lotId: string }>) {
  const t = useTranslations();
  const locale = useLocale();
  const [lot, setLot] = useState<LotDetail>();
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState<{ line: LotDetail['lines'][number] | null }>();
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

  return (
    <section className="panel">
      <Link href="/admin/lots">{t('panel.lots')}</Link>
      {!lot && !error && <output>{t('common.loading')}</output>}
      {!!error && <Feedback error={error} />}
      {lot && (
        <>
          <div className="admin-list-toolbar purchase-toolbar">
            <h1>{t('lots.number', { number: lot.number })}</h1>
            <Button variant="contained" onClick={() => setDialog({ line: null })}>
              {t('lots.link')}
            </Button>
          </div>
          <dl className="purchase-summary">
            <div>
              <dt>{t('lots.purchaseDate')}</dt>
              <dd>{lot.purchaseDate}</dd>
            </div>
            <div>
              <dt>{t('lots.purchaseCost')}</dt>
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
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t('panel.products')}</th>
                    <th scope="col">{t('lots.received')}</th>
                    <th scope="col">{t('lots.remaining')}</th>
                    <th scope="col">{t('adminTable.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {lot.lines.map((line) => (
                    <tr key={line.productId}>
                      <th scope="row">{line.name}</th>
                      <td>{line.received}</td>
                      <td>{line.remaining}</td>
                      <td>
                        {line.linked ? (
                          <Button onClick={() => setDialog({ line })}>{t('lots.unlink')}</Button>
                        ) : (
                          t('lots.unlinked')
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {dialog && (
        <ChangeLotProduct
          lotId={lotId}
          line={dialog.line}
          close={() => setDialog(undefined)}
          refresh={() => setRevision((previous) => previous + 1)}
        />
      )}
    </section>
  );
}
