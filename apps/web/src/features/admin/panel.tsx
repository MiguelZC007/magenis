'use client';
import {
  type AdminRow,
  API_ENDPOINTS,
  type ProductOrigins,
  type QuoteView,
} from '@magenis/api-contract';
import Button from '@mui/material/Button';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Feedback } from '@/components/feedback';
import { Receipt } from '@/components/receipt';
import { TableAction } from '@/components/record-dialog';
import { Link, useRouter } from '@/i18n/navigation';
import { authenticated } from '@/lib/api/session';
import { money } from '@/lib/money';
import {
  AdminFilters,
  AdminListStatus,
  AdminLoadError,
  AdminPageControls,
  useCatalogOptions,
  useRouteAdminPage,
} from './admin-list';
import { AdminDialog, AdminHeading, AdminStatus, AdminTable } from './admin-ui';
import { Editor, editorAction, editorTitle } from './editor';
import { ProductPhotos, usePublication } from './product-list';
import { ProductDetails } from './record-details';
import type { Section } from './sections';
import { loadOriginChoices, type OriginChoice, StockAllocationDialog } from './stock-selection';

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
  const list = useRouteAdminPage<QuoteView>(API_ENDPOINTS.quotations.page, [
    'q',
    'status',
    'from',
    'to',
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [rejecting, setRejecting] = useState<QuoteView>();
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
      if (action === 'reject') setRejecting(undefined);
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
    <section className="admin-page">
      <AdminHeading title={t('panel.quotations')} />
      {rejecting && (
        <AdminDialog
          title={t('panel.reject')}
          action={t('panel.reject')}
          close={() => {
            setRejecting(undefined);
            setError(undefined);
          }}
          submit={(event) => {
            event.preventDefault();
            void decide(rejecting.id, 'reject');
          }}
          destructive
          busy={busy}
        >
          <strong>
            {rejecting.customerName} · {money(rejecting.total, locale)}
          </strong>
          <p>{t('adminUi.rejectEffect')}</p>
          {!!error && <Feedback error={error} />}
        </AdminDialog>
      )}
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
      {!!error && !rejecting && <Feedback error={error} />}
      <AdminListStatus {...list} />
      {!!list.data?.items.length && (
        <AdminTable
          rows={list.data.items}
          rowKey={({ id }) => id}
          title={(row) => `${t('orders.quote')} · ${row.customerName}`}
          receipt
          renderDetails={(row) => (
            <Receipt
              order={row}
              date={date}
              status={
                <AdminStatus tone={statusTone(row.status)}>{t('states.' + row.status)}</AdminStatus>
              }
            />
          )}
          renderActions={(row) =>
            row.status === 'PENDING' && (
              <>
                <TableAction
                  icon="approve"
                  label={t('panel.approve')}
                  disabled={busy}
                  onClick={() => prepare(row)}
                />
                <TableAction
                  icon="reject"
                  label={t('panel.reject')}
                  disabled={busy}
                  onClick={() => {
                    setError(undefined);
                    setRejecting(row);
                  }}
                />
              </>
            )
          }
          columns={[
            { heading: t('adminTable.customer'), renderCell: (row) => row.customerName },
            {
              heading: t('checkout.total'),
              kind: 'number',
              renderCell: (row) => money(row.total, locale),
            },
            {
              heading: t('adminTable.date'),
              renderCell: (row) => row.createdAt && date.format(new Date(row.createdAt)),
            },
            {
              heading: t('panel.status'),
              kind: 'status',
              renderCell: (row) => (
                <AdminStatus tone={statusTone(row.status)}>{t('states.' + row.status)}</AdminStatus>
              ),
            },
            {
              heading: t('adminUi.items'),
              kind: 'detail',
              renderCell: (row) =>
                row.lines.map(({ quantity, name }) => quantity + ' × ' + name).join(', '),
            },
          ]}
        />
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

const recordFilters = {
  categories: ['q', 'state', 'hasSubcategories'],
  subcategories: ['q', 'state', 'category', 'general'],
  products: ['q', 'state', 'category', 'subcategory', 'availability'],
  inventory: ['q', 'category', 'stock'],
  administrators: ['q', 'state'],
  customers: ['q', 'state'],
  sales: ['q', 'status', 'from', 'to'],
} as const;

function actionIcon(section: Section) {
  if (section === 'sales') return 'void';
  return section === 'inventory' ? 'adjust' : 'edit';
}

function statusTone(state: string) {
  if (['REJECTED', 'CANCELLED'].includes(state)) return 'negative';
  if (['PENDING', 'IN_QUOTATION'].includes(state)) return 'attention';
  if (['AVAILABLE', 'ACTIVE', 'APPROVED'].includes(state)) return 'positive';
}

function Records({ section }: Readonly<{ section: Exclude<Section, 'quotations'> }>) {
  const t = useTranslations();
  const locale = useLocale();
  const date = dateFormatter(locale);
  const isSales = section === 'sales';
  const list = useRouteAdminPage<AdminRow>(lists[section], recordFilters[section]);
  const publication = usePublication(list.refresh);
  const router = useRouter();
  const search = useSearchParams().toString();
  const suffix = search ? `?${search}` : '';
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
      {
        ...state,
        label: t('adminTable.publication'),
        options: [
          { value: 'active', label: t('productForm.published') },
          { value: 'inactive', label: t('productForm.hidden') },
        ],
      },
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
  const create = ['categories', 'subcategories', 'administrators'].includes(section);
  const names = {
    categories: t('adminUi.category'),
    subcategories: t('adminUi.subcategory'),
    products: t('adminUi.product'),
    inventory: t('adminUi.product'),
    customers: t('adminTable.customer'),
    administrators: t('adminUi.administrator'),
    sales: t('adminTable.customer'),
  };
  const detail = {
    categories: t('panel.subcategories'),
    subcategories: t('panel.categories'),
    products: t('adminTable.category'),
    inventory: t('adminTable.category'),
    customers: t('adminUi.phone'),
    administrators: t('auth.email'),
    sales: t('adminUi.items'),
  };
  const amount = (row: AdminRow) => {
    if (row.amount === undefined) return '—';
    if (row.offerPrice !== undefined)
      return (
        <span className="money">
          <del>{money(row.amount, locale)}</del>
          {money(row.offerPrice, locale)}
        </span>
      );
    return money(row.amount, locale);
  };
  const status = (row: AdminRow) =>
    row.state ? (
      <AdminStatus tone={statusTone(row.state)}>
        {t(
          row.manualSale && row.state === 'APPROVED' ? 'checkout.completed' : 'states.' + row.state,
        )}
      </AdminStatus>
    ) : null;

  function createAction() {
    if (isSales || section === 'products') {
      const href = isSales ? '/admin/checkout' : `/admin/products/new${suffix}`;
      return (
        <Button component={Link} href={href} variant="contained">
          {t(isSales ? 'checkout.newSale' : 'adminUi.createProduct')}
        </Button>
      );
    }
    if (!create) return null;
    return (
      <Button variant="contained" onClick={() => setEditor({ row: null })}>
        {t(editorTitle(section, false))}
      </Button>
    );
  }

  return (
    <section className="admin-page" data-section={section}>
      <AdminHeading title={t('panel.' + section)} action={createAction()} />
      <AdminFilters {...list} fields={[{ name: 'q', label, type: 'search' }, ...fields[section]]} />
      {section === 'products' && publication.feedback}
      {!!catalog.error && <AdminLoadError error={catalog.error} retry={catalog.refresh} />}
      <AdminListStatus {...list} />
      {!!list.data?.items.length && (
        <AdminTable
          rows={list.data.items}
          rowKey={({ id }) => id}
          title={(row) => `${isSales ? t('orders.sale') : names[section]} · ${row.name}`}
          preview={
            section === 'products'
              ? {
                  heading: t('adminUi.photos'),
                  render: (row, open) => <ProductPhotos row={row} open={open} />,
                }
              : undefined
          }
          receipt={isSales}
          renderDetails={(row) => {
            if (isSales) return <Receipt order={row} date={date} status={status(row)} />;
            if (section === 'products' || section === 'inventory') {
              return (
                <ProductDetails
                  row={row}
                  subcategories={catalog.data.subcategories}
                  inventory={section === 'inventory'}
                />
              );
            }
          }}
          renderActions={(row) =>
            row.state !== 'CANCELLED' && (
              <>
                <TableAction
                  icon={actionIcon(section)}
                  label={t(editorAction(section))}
                  onClick={() =>
                    section === 'products'
                      ? router.push(`/admin/products/${row.id}/edit${suffix}`)
                      : setEditor({ row })
                  }
                />
                {section === 'products' && publication.action(row)}
              </>
            )
          }
          columns={[
            { heading: names[section], renderCell: (row) => row.name },
            ...(isSales
              ? [
                  { heading: t('checkout.total'), kind: 'number' as const, renderCell: amount },
                  {
                    heading: t('adminTable.date'),
                    renderCell: (row: AdminRow) =>
                      row.createdAt && date.format(new Date(row.createdAt)),
                  },
                ]
              : []),
            ...(section === 'inventory'
              ? [
                  {
                    heading: t('adminTable.stock'),
                    kind: 'number' as const,
                    renderCell: (row: AdminRow) => row.stock ?? '—',
                  },
                ]
              : []),
            {
              heading: detail[section],
              kind: 'detail',
              renderCell: (row) =>
                row.detail || (section === 'subcategories' ? t('adminTable.general') : '—'),
            },
            ...(section === 'products'
              ? [
                  { heading: t('productForm.price'), kind: 'number' as const, renderCell: amount },
                  {
                    heading: t('panel.stock'),
                    kind: 'number' as const,
                    renderCell: (row: AdminRow) => row.stock ?? '—',
                  },
                  {
                    heading: t('adminTable.publication'),
                    kind: 'status' as const,
                    renderCell: (row: AdminRow) => (
                      <AdminStatus tone={row.active ? 'positive' : undefined}>
                        {t(row.active ? 'productForm.published' : 'productForm.hidden')}
                      </AdminStatus>
                    ),
                  },
                ]
              : []),
            {
              heading: t(
                section === 'products' || section === 'inventory'
                  ? 'adminTable.availability'
                  : 'panel.status',
              ),
              kind: 'status',
              renderCell: status,
            },
          ]}
        />
      )}
      <AdminPageControls {...list} />
      {editor && section !== 'products' && (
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
