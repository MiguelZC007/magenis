'use client';
import { type AdminRow, API_ENDPOINTS as api, type CatalogOptions } from '@magenis/api-contract';
import { useLocale, useTranslations } from 'next-intl';
import { type SubmitEvent, useEffect, useState } from 'react';
import { z } from 'zod';
import { Feedback } from '@/components/feedback';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';
import { money } from '@/lib/money';
import { AdminDialog } from './admin-ui';
import type { Section } from './sections';
import {
  chosenOrigins,
  type OriginCounts,
  OriginQuantities,
  requiresOrigin,
  useProductOrigins,
} from './stock-selection';

export function editorAction(section: Section, editing = true) {
  if (section === 'sales') return 'editor.cancelSale';
  if (section === 'inventory') return 'editor.adjust';
  return editing ? 'editor.edit' : 'editor.create';
}

const titles = {
  products: ['adminUi.createProduct', 'adminUi.editProduct'],
  categories: ['adminUi.createCategory', 'adminUi.editCategory'],
  subcategories: ['adminUi.createSubcategory', 'adminUi.editSubcategory'],
  administrators: ['adminUi.createAdministrator', 'adminUi.editAdministrator'],
  customers: ['adminUi.editCustomer', 'adminUi.editCustomer'],
  inventory: ['editor.adjust', 'editor.adjust'],
  sales: ['editor.cancelSale', 'editor.cancelSale'],
  quotations: ['editor.edit', 'editor.edit'],
} as const;

export function editorTitle(section: Section, editing: boolean) {
  return titles[section][editing ? 1 : 0];
}

function validateName(section: Section, name: string) {
  if (!['sales', 'inventory'].includes(section)) z.string().min(1).parse(name);
}

function formText(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

export function Editor({
  section,
  row,
  close,
  saved,
}: Readonly<{
  section: Exclude<Section, 'products'>;
  row: AdminRow | null;
  close: () => void;
  saved: () => void;
}>) {
  const t = useTranslations(),
    locale = useLocale();
  const [options, setOptions] = useState<CatalogOptions | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(null);
  const [requestId] = useState(() => crypto.randomUUID());
  const [adjustment, setAdjustment] = useState('');
  const [direction, setDirection] = useState('add');
  const [originCounts, setOriginCounts] = useState<OriginCounts>({});
  const [destination, setDestination] = useState('');
  const availability = useProductOrigins(section === 'inventory' ? row?.id : undefined);
  const units = Number(adjustment);
  const quantity = direction === 'remove' ? -units : units;
  const split =
    quantity < 0 && availability.sources && requiresOrigin(availability.sources, -quantity);
  const withdrawn = split
    ? chosenOrigins(availability.sources!, originCounts, -quantity)
    : undefined;
  const inventoryPending =
    section === 'inventory' &&
    (!Number.isInteger(units) || units < 1 || !availability.sources || (split && !withdrawn));
  const needsOptions = section === 'subcategories';
  const optionsPending = needsOptions && options === null;
  useEffect(() => {
    if (needsOptions)
      authenticated<CatalogOptions>(api.catalog.options).then(setOptions).catch(setError);
  }, [needsOptions]);
  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (optionsPending || inventoryPending) return;
    const data = new FormData(event.currentTarget);
    setError(null);
    setBusy(true);
    const text = (key: string) => formText(data, key);
    const name = text('name'),
      id = row?.id,
      active = data.has('active');
    try {
      validateName(section, name);
      switch (section) {
        case 'categories':
          await authenticated(api.catalog.categories.save, { body: { id, name, active } });
          break;
        case 'subcategories':
          await authenticated(api.catalog.subcategories.save, {
            body: { id, name, active, categoryIds: data.getAll('categories') },
          });
          break;
        case 'customers':
          await authenticated(api.customers.rename, {
            params: { customerId: row!.id },
            body: { name },
          });
          break;
        case 'administrators': {
          const password = text('password');
          await authenticated(api.administrators.save, {
            body: {
              id,
              name,
              email: z.email().parse(text('email')),
              enabled: active,
              ...(password ? { password } : {}),
            },
          });
          break;
        }
        case 'inventory':
          await authenticated(api.inventory.adjust, {
            params: { productId: row!.id },
            body: {
              requestId,
              reason: text('reason'),
              quantity,
              origins: quantity > 0 && destination ? [{ lotId: destination, quantity }] : withdrawn,
            },
          });
          break;
        case 'sales':
          await authenticated(api.sales.cancel, { params: { saleId: row!.id } });
          break;
      }
      saved();
    } catch (e) {
      setError(e instanceof z.ZodError ? new ApiError('INVALID_INPUT', 400) : e);
      if (section === 'inventory' && e instanceof ApiError && e.code === 'STOCK_ORIGINS_CHANGED')
        availability.reload();
    } finally {
      setBusy(false);
    }
  }
  const field = (
    key: string,
    label: string,
    value?: string | number,
    type = 'text',
    required = true,
  ) => (
    <label>
      {t(label)}
      <input
        name={key}
        type={type}
        defaultValue={value}
        required={required}
        step={type === 'number' ? 'any' : undefined}
      />
    </label>
  );
  return (
    <AdminDialog
      title={t(editorTitle(section, row !== null))}
      action={t(section === 'sales' ? 'editor.cancelSale' : 'editor.save')}
      close={close}
      submit={save}
      busy={busy}
      disabled={optionsPending || inventoryPending}
      destructive={section === 'sales'}
    >
      {!['sales', 'inventory'].includes(section) && field('name', 'auth.name', row?.name)}
      {section === 'subcategories' && options && (
        <label>
          {t('editor.associated')}
          <select name="categories" multiple defaultValue={row?.linkedIds ?? []}>
            {options.categories
              .filter((c) => c.active || row?.linkedIds?.includes(c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </label>
      )}
      {section === 'administrators' && (
        <>
          {field('email', 'auth.email', row?.detail, 'email')}
          {field('password', 'auth.password', '', 'password', !row)}
        </>
      )}
      {['categories', 'subcategories', 'administrators'].includes(section) && (
        <label>
          <input type="checkbox" name="active" defaultChecked={row?.active ?? true} />
          {t('states.ACTIVE')}
        </label>
      )}
      {section === 'inventory' && (
        <>
          <strong>{row?.name}</strong>
          <label>
            {t('adminUi.adjustmentType')}
            <select
              value={direction}
              onChange={(event) => {
                setDirection(event.target.value);
                setOriginCounts({});
                setDestination('');
              }}
            >
              <option value="add">{t('adminUi.addUnits')}</option>
              <option value="remove">{t('adminUi.removeUnits')}</option>
            </select>
          </label>
          <label>
            {t('adminUi.unitCount')}
            <input
              type="number"
              min={1}
              step={1}
              name="quantity"
              required
              value={adjustment}
              onChange={(event) => {
                setAdjustment(event.target.value);
                setOriginCounts({});
              }}
            />
          </label>
          {quantity > 0 && availability.sources?.some(({ lotId }) => lotId !== null) && (
            <label>
              {t('lots.destination')}
              <select value={destination} onChange={(event) => setDestination(event.target.value)}>
                <option value="">{t('lots.unassigned')}</option>
                {availability.sources.flatMap(({ lotId, lotNumber }) =>
                  lotId === null ? (
                    []
                  ) : (
                    <option value={lotId} key={lotId}>
                      {t('lots.number', { number: lotNumber! })}
                    </option>
                  ),
                )}
              </select>
            </label>
          )}
          {split && (
            <OriginQuantities
              name={row!.name}
              quantity={-quantity}
              sources={availability.sources!}
              counts={originCounts}
              onChange={setOriginCounts}
            />
          )}
          {!!availability.error && <Feedback error={availability.error} />}
          {field('reason', 'editor.reason')}
        </>
      )}
      {section === 'sales' && row && (
        <>
          <strong>
            {row.name} {row.amount !== undefined && '· ' + money(row.amount, locale)}
          </strong>
          <p>{t('editor.returnStock')}</p>
        </>
      )}
      {optionsPending && !error && <output>{t('common.loading')}</output>}
      {!!error && <Feedback error={error} />}
    </AdminDialog>
  );
}
