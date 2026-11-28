'use client';
import { useState } from 'react';
import Button from '@mui/material/Button';
import { useLocale, useTranslations } from 'next-intl';
import {
  API_ENDPOINTS,
  type AdminRow,
  type ProductOrigins,
  type QuoteView,
} from '@magenis/api-contract';
import { authenticated } from '@/lib/api/session';
import { Feedback } from '@/components/feedback';
import { SaleBreakdown } from '@/components/sale-breakdown';
import { Link } from '@/i18n/navigation';
import { money } from '@/lib/money';
import { Editor, editorAction } from './editor';
import {
  AdminFilters,
  AdminListStatus,
  AdminPageControls,
  useAdminPage,
  useCatalogOptions,
} from './admin-list';
import type { Section } from './sections';
import { StockAllocationDialog, loadOriginChoices, type OriginChoice } from './stock-selection';

const lists = {
  categories: API_ENDPOINTS.catalog.categories.page,
  subcategories: API_ENDPOINTS.catalog.subcategories.page,
  products: API_ENDPOINTS.catalog.products.page,
  customers: API_ENDPOINTS.customers.page,
  administrators: API_ENDPOINTS.administrators.page,
  inventory: API_ENDPOINTS.inventory.page,
  sales: API_ENDPOINTS.sales.page,
};

function dateFormatter(locale: string) {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeZone: 'America/La_Paz' });
}

export function AdminQuotations() {
  const t = useTranslations();
  const locale = useLocale();
  const date = dateFormatter(locale);
  const list = useAdminPage<QuoteView>(API_ENDPOINTS.quotations.page);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const statuses = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];
  const [selection, setSelection] = useState<{ id: string; choices: OriginChoice[] }>();
  async function decide(
    quotationId: string,
    action: 'approve' | 'reject',
    lines?: ProductOrigins[],
  ) {
    setSelection(undefined);
    setBusy(true);
    setError(undefined);
    try {
      await authenticated(API_ENDPOINTS.quotations[action], {
        params: { quotationId },
        body: lines ? { lines } : undefined,
      });
      list.refresh();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }
  async function prepare(row: QuoteView) {
    setBusy(true);
    setError(undefined);
    try {
      const choices = await loadOriginChoices(
        row.lines.flatMap(({ productId, name, quantity }) =>
          productId ? [{ productId, name, quantity }] : [],
        ),
      );
      if (choices.length) setSelection({ id: row.id, choices });
      else await decide(row.id, 'approve');
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <h1>{t('panel.quotations')}</h1>
      {selection && (
        <StockAllocationDialog
          choices={selection.choices}
          busy={busy}
          cancel={() => setSelection(undefined)}
          submit={(lines) => decide(selection.id, 'approve', lines)}
        />
      )}
      <AdminFilters
        {...list}
        fields={[
          { name: 'q', label: t('adminTable.customer'), type: 'search' },
          {
            name: 'status',
            label: t('panel.status'),
            options: statuses.map((value) => ({ value, label: t('states.' + value) })),
          },
          { name: 'from', label: t('adminTable.from'), type: 'date' },
          { name: 'to', label: t('adminTable.to'), type: 'date' },
        ]}
      />
      {!!error && <Feedback error={error} />}
      <AdminListStatus {...list} />
      {!!list.data?.items.length && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('adminTable.customer')}</th>
                <th scope="col">{t('panel.details')}</th>
                <th scope="col">{t('adminTable.date')}</th>
                <th scope="col">{t('panel.status')}</th>
                <th scope="col">{t('adminTable.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((row) => (
                <tr key={row.id}>
                  <td>{row.customerName}</td>
                  <td>
                    {row.lines.map((line) => line.quantity + ' × ' + line.name).join(', ')} ·{' '}
                    {money(row.total, locale)}
                  </td>
                  <td>{row.createdAt && date.format(new Date(row.createdAt))}</td>
                  <td>{t('states.' + row.status)}</td>
                  <td>
                    {row.status === 'PENDING' && (
                      <div className="actions">
                        <Button variant="contained" disabled={busy} onClick={() => prepare(row)}>
                          {t('panel.approve')}
                        </Button>
                        <Button disabled={busy} onClick={() => decide(row.id, 'reject')}>
                          {t('panel.reject')}
                        </Button>
                      </div>
                    )}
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

export function Panel({ section }: Readonly<{ section: Section }>) {
  return section === 'quotations' ? (
    <AdminQuotations />
  ) : (
    <Records key={section} section={section} />
  );
}

function Records({ section }: Readonly<{ section: Exclude<Section, 'quotations'> }>) {
  const t = useTranslations();
  const locale = useLocale();
  const date = dateFormatter(locale);
  const isSales = section === 'sales';
  const list = useAdminPage<AdminRow>(lists[section]);
  const catalog = useCatalogOptions(['products', 'inventory', 'subcategories'].includes(section));
  const [editor, setEditor] = useState<{ row: AdminRow | null } | null>(null);
  const states = [
    { value: 'active', label: t('states.ACTIVE') },
    { value: 'inactive', label: t('states.INACTIVE') },
  ];
  const category = {
    name: 'category',
    label: t('adminTable.category'),
    options: catalog.data.categories.map(({ id, name }) => ({ value: id, label: name })),
  };
  const state = { name: 'state', label: t('panel.status'), options: states };
  const fields = {
    categories: [
      state,
      {
        name: 'hasSubcategories',
        label: t('adminTable.associations'),
        options: [
          { value: 'yes', label: t('adminTable.withSubcategories') },
          { value: 'no', label: t('adminTable.withoutSubcategories') },
        ],
      },
    ],
    subcategories: [
      state,
      category,
      {
        name: 'general',
        label: t('adminTable.scope'),
        options: [
          { value: 'yes', label: t('adminTable.general') },
          { value: 'no', label: t('adminTable.linked') },
        ],
      },
    ],
    products: [
      { ...state, label: t('adminTable.publication') },
      category,
      {
        name: 'subcategory',
        label: t('adminTable.subcategory'),
        options: catalog.data.subcategories.map(({ id, name }) => ({ value: id, label: name })),
      },
      {
        name: 'availability',
        label: t('adminTable.availability'),
        options: [
          { value: 'available', label: t('states.AVAILABLE') },
          { value: 'quotation', label: t('states.IN_QUOTATION') },
          { value: 'sold', label: t('states.SOLD') },
        ],
      },
    ],
    inventory: [
      category,
      {
        name: 'stock',
        label: t('adminTable.stock'),
        options: [
          { value: 'yes', label: t('adminTable.inStock') },
          { value: 'no', label: t('adminTable.outOfStock') },
        ],
      },
    ],
    administrators: [state],
    customers: [state],
    sales: [
      {
        name: 'status',
        label: t('panel.status'),
        options: ['APPROVED', 'CANCELLED'].map((value) => ({ value, label: t('states.' + value) })),
      },
      { name: 'from', label: t('adminTable.from'), type: 'date' as const },
      { name: 'to', label: t('adminTable.to'), type: 'date' as const },
    ],
  };
  const searchLabels = {
    sales: t('adminTable.customer'),
    customers: t('adminTable.customerSearch'),
    administrators: t('adminTable.administratorSearch'),
  };
  const label = searchLabels[section as keyof typeof searchLabels] ?? t('editor.filter');
  return (
    <section className="panel">
      <h1>{t('panel.' + section)}</h1>
      <div className="admin-list-toolbar">
        <AdminFilters
          {...list}
          fields={[{ name: 'q', label, type: 'search' }, ...fields[section]]}
        />
        {['products', 'categories', 'subcategories', 'administrators'].includes(section) && (
          <Button variant="contained" onClick={() => setEditor({ row: null })}>
            {t('editor.create')}
          </Button>
        )}
        {isSales && (
          <Button component={Link} href="/admin/checkout" variant="contained">
            {t('checkout.newSale')}
          </Button>
        )}
      </div>
      {!!catalog.error && <Feedback error={catalog.error} />}
      <AdminListStatus {...list} />
      {!!list.data?.items.length && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">{t(isSales ? 'adminTable.customer' : 'panel.record')}</th>
                {isSales && (
                  <th scope="col" className="sales-total">
                    {t('checkout.total')}
                  </th>
                )}
                <th scope="col">{t('panel.details')}</th>
                {isSales && <th scope="col">{t('adminTable.date')}</th>}
                <th scope="col">{t('panel.status')}</th>
                <th scope="col">{t('adminTable.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((row) => {
                const amount = row.amount === undefined ? undefined : money(row.amount, locale);
                return (
                  <tr key={row.id}>
                    <td>{row.name}</td>
                    {isSales && <td className="money sales-total">{amount}</td>}
                    <td>
                      {row.detail} {!isSales && amount}{' '}
                      {row.stock !== undefined && t('cart.stock', { count: row.stock })}
                      {row.manualSale && <SaleBreakdown sale={row.manualSale} />}
                    </td>
                    {isSales && <td>{row.createdAt && date.format(new Date(row.createdAt))}</td>}
                    <td>
                      {row.state &&
                        t(
                          row.manualSale && row.state === 'APPROVED'
                            ? 'checkout.completed'
                            : 'states.' + row.state,
                        )}
                    </td>
                    <td>
                      {row.state !== 'CANCELLED' && (
                        <Button onClick={() => setEditor({ row })}>
                          {t(editorAction(section))}
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <AdminPageControls {...list} />
      {editor && (
        <Editor
          section={section}
          row={editor.row}
          close={() => setEditor(null)}
          saved={() => {
            setEditor(null);
            list.refresh();
            catalog.refresh();
          }}
        />
      )}
    </section>
  );
}
