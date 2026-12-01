'use client';
import { type AdminRow, API_ENDPOINTS as api, type CatalogOptions } from '@magenis/api-contract';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import { useLocale, useTranslations } from 'next-intl';
import { type SubmitEvent, useEffect, useState } from 'react';
import { z } from 'zod';
import { Feedback } from '@/components/feedback';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';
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

function validateName(section: Section, name: string) {
  if (!['sales', 'inventory'].includes(section)) z.string().min(1).parse(name);
}

function formText(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

async function upload(file: File) {
  const payload = new FormData();
  payload.append('image', file);
  const result = await authenticated<{ image: string }>(api.catalog.media.upload, {
    body: payload,
  });
  return result.image;
}

async function productImages(data: FormData, row: AdminRow | null) {
  const cover = data.get('image');
  const image = cover instanceof File && cover.size ? await upload(cover) : row?.image;
  if (!image) throw new ApiError('INVALID_IMAGE', 400);
  const removed = new Set(data.getAll('removedImages'));
  const kept = (row?.additionalImages ?? []).filter((path) => !removed.has(path));
  const files = data
    .getAll('galleryFiles')
    .filter((file): file is File => file instanceof File && file.size > 0);
  const uploaded = await Promise.all(files.map(upload));
  return { image, additionalImages: [...kept, ...uploaded] };
}

export function Editor({
  section,
  row,
  close,
  saved,
}: Readonly<{
  section: Section;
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
  const [originCounts, setOriginCounts] = useState<OriginCounts>({});
  const [destination, setDestination] = useState('');
  const availability = useProductOrigins(section === 'inventory' ? row?.id : undefined);
  const quantity = Number(adjustment);
  const split =
    quantity < 0 && availability.sources && requiresOrigin(availability.sources, -quantity);
  const withdrawn = split
    ? chosenOrigins(availability.sources!, originCounts, -quantity)
    : undefined;
  const inventoryPending =
    section === 'inventory' && (!availability.sources || (split && !withdrawn));
  const needsOptions = section === 'products' || section === 'subcategories';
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
    const num = (key: string) => z.number().parse(Number(text(key)));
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
        case 'products': {
          const { image, additionalImages } = await productImages(data, row);
          const body = {
            id,
            name,
            active,
            image,
            additionalImages,
            categoryId: text('category'),
            subcategoryIds: data.getAll('subcategories'),
            description: text('description'),
            price: Math.round(num('price') * 100),
            cost: Math.round(num('cost') * 100),
            inQuotation: data.has('inQuotation'),
            ...(!row ? { initialStock: num('stock') } : {}),
          };
          await authenticated(api.catalog.products.save, { body });
          break;
        }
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
  const action = editorAction(section, row !== null);
  return (
    <Dialog
      open
      onClose={busy ? undefined : close}
      aria-labelledby="edit-heading"
      maxWidth="sm"
      fullWidth
    >
      <DialogTitle id="edit-heading">
        {t(action)} · {t('panel.' + section)}
      </DialogTitle>
      <DialogContent>
        <form className="editor" onSubmit={save}>
          {!['sales', 'inventory'].includes(section) && field('name', 'auth.name', row?.name)}
          {section === 'products' && options && (
            <>
              <label>
                {t('panel.categories')}
                <select name="category" required defaultValue={row?.categoryId ?? ''}>
                  <option value="">{t('editor.choose')}</option>
                  {options.categories
                    .filter((c) => c.active || c.id === row?.categoryId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                {t('panel.subcategories')}
                <select name="subcategories" multiple defaultValue={row?.linkedIds ?? []}>
                  {options.subcategories
                    .filter((s) => s.active || row?.linkedIds?.includes(s.id))
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </label>
              {field('description', 'editor.description', row?.description, 'text', false)}
              {field('price', 'editor.price', (row?.amount ?? 0) / 100, 'number')}
              {field('cost', 'editor.cost', (row?.cost ?? 0) / 100, 'number')}
              {!row && field('stock', 'panel.stock', 1, 'number')}
              <label>
                {t('editor.image')}
                <input
                  type="file"
                  name="image"
                  accept="image/jpeg,image/png,image/webp"
                  required={!row?.image}
                  lang={locale}
                />
              </label>
              <label>
                {t('editor.galleryFiles')}
                <input
                  type="file"
                  name="galleryFiles"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  lang={locale}
                />
              </label>
              {row?.additionalImages?.map((path, index) => (
                <label key={path}>
                  <input type="checkbox" name="removedImages" value={path} />
                  {t('editor.removeGalleryPhoto', { number: index + 2 })}
                </label>
              ))}
              <label>
                <input type="checkbox" name="inQuotation" defaultChecked={row?.inQuotation} />
                {t('states.IN_QUOTATION')}
              </label>
            </>
          )}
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
          {['products', 'categories', 'subcategories', 'administrators'].includes(section) && (
            <label>
              <input type="checkbox" name="active" defaultChecked={row?.active ?? true} />
              {t('states.ACTIVE')}
            </label>
          )}
          {section === 'inventory' && (
            <>
              <strong>{row?.name}</strong>
              <label>
                {t('editor.adjustment')}
                <input
                  type="number"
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
                  <select
                    value={destination}
                    onChange={(event) => setDestination(event.target.value)}
                  >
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
          {section === 'sales' && <p>{t('editor.returnStock')}</p>}
          {optionsPending && !error && <output>{t('common.loading')}</output>}
          {!!error && <Feedback error={error} />}
          <div className="actions">
            <Button onClick={close} disabled={busy}>
              {t('editor.close')}
            </Button>
            <Button
              variant="contained"
              type="submit"
              disabled={busy || optionsPending || inventoryPending}
            >
              {t(section === 'sales' ? 'editor.cancelSale' : 'editor.save')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
