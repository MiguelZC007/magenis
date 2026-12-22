'use client';

import {
  type AdminProductDetail,
  API_ENDPOINTS as api,
  type CatalogOptions,
  discountStatus,
  offerPrice,
} from '@magenis/api-contract';
import Autocomplete from '@mui/material/Autocomplete';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { type SubmitEvent, useEffect, useState } from 'react';
import { Feedback } from '@/components/feedback';
import { StoreIcon } from '@/components/store-icon';
import { useRouter } from '@/i18n/navigation';
import { authenticated } from '@/lib/api/session';
import { discountLabel, money } from '@/lib/money';
import { AdminLoadError } from './admin-list';
import { AdminHeading, AdminStatus } from './admin-ui';
import { type Photo, PhotoPreview, ProductGallery, useUploads } from './product-gallery';

type ProductData = { row?: AdminProductDetail; options: CatalogOptions };

export function ProductEditor({ productId }: Readonly<{ productId?: string }>) {
  const t = useTranslations();
  const router = useRouter();
  const search = useSearchParams().toString();
  const back = () => router.replace('/admin/products' + (search ? '?' + search : ''));
  const [data, setData] = useState<ProductData>();
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      authenticated<CatalogOptions>(api.catalog.options, { signal }),
      productId
        ? authenticated<AdminProductDetail>(api.catalog.products.detail, {
            params: { productId },
            signal,
          })
        : undefined,
    ])
      .then(([options, row]) => {
        if (!signal.aborted) setData({ row, options });
      })
      .catch((cause) => {
        if (!signal.aborted) setError(cause);
      });
    return () => controller.abort();
  }, [productId, revision]);
  return (
    <section className="admin-page product-editor">
      {data ? (
        <ProductForm {...data} back={back} />
      ) : (
        <>
          {error ? (
            <AdminLoadError
              error={error}
              retry={() => {
                setError(undefined);
                setRevision(revision + 1);
              }}
            />
          ) : (
            <output>{t('common.loading')}</output>
          )}
        </>
      )}
    </section>
  );
}

function useUnsavedChanges(dirty: boolean, message: string) {
  useEffect(() => {
    if (!dirty) return;
    function unload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    function traverse(event: NavigateEvent) {
      if (
        event.navigationType === 'traverse' &&
        event.destination.sameDocument &&
        event.cancelable &&
        !window.confirm(message)
      )
        event.preventDefault();
    }
    function leave(event: MouseEvent) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0)
        return;
      const link =
        event.target instanceof Element &&
        event.target.closest('a[href],.admin-navigation-foot button');
      if (link && !window.confirm(message)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.navigation?.addEventListener('navigate', traverse);
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', leave, true);
    return () => {
      window.navigation?.removeEventListener('navigate', traverse);
      window.removeEventListener('beforeunload', unload);
      document.removeEventListener('click', leave, true);
    };
  }, [dirty, message]);
}

function initialFields(row?: AdminProductDetail) {
  return {
    discountId: row?.discountId ?? '',
    name: row?.name ?? '',
    description: row?.description ?? '',
    categoryId: row?.categoryId ?? '',
    linkedIds: row?.linkedIds ?? [],
    price: row?.amount === undefined ? '' : String(row.amount / 100),
    cost: row?.cost === undefined ? '' : String(row.cost / 100),
    stock: String(row ? (row.stock ?? 0) : 1),
    active: row?.active ?? true,
    inQuotation: row?.inQuotation ?? false,
    photos: row?.image
      ? [row.image, ...(row.additionalImages ?? [])].map<Photo>((source) => ({
          id: source,
          source,
        }))
      : [],
  };
}
const maxInt = 2147483647;
function cents(value: string) {
  const parsed = Math.round(Number(value.replace(',', '.')) * 100);
  return /^\d+(?:[.,]\d{1,2})?$/.test(value) && parsed <= maxInt ? parsed : null;
}

function useProductDiscount(
  row: AdminProductDetail | undefined,
  discountId: string,
  price: number | null,
) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!discountId) return;
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, [discountId]);
  const assigned = row?.discounts.find((item) => item.id === row.discountId);
  const selectedDiscount = row?.discounts.find((item) => item.id === discountId);
  const discounted =
    selectedDiscount && price !== null ? offerPrice(price, selectedDiscount) : undefined;
  const offer =
    selectedDiscount && discountStatus(selectedDiscount, now) === 'active' ? discounted : undefined;
  const changedDiscount =
    discountId !== (row?.discountId ?? '') ? (selectedDiscount ?? assigned) : undefined;
  const discountChange = changedDiscount && {
    id: changedDiscount.id,
    revision: changedDiscount.revision,
    assign: !!selectedDiscount,
  };
  return {
    assigned,
    discounted,
    offer,
    discountChange,
    now,
    refreshTime: () => setNow(Date.now()),
  };
}

export function ProductForm({ row, options, back }: Readonly<ProductData & { back: () => void }>) {
  const t = useTranslations();
  const f = useTranslations('productForm');
  const [initial] = useState(() => initialFields(row));
  const [fields, setFields] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<unknown>();
  const { uploads, uploadPhotos } = useUploads();
  const { name, description, categoryId, linkedIds, photos, active } = fields;
  const dirty = JSON.stringify(fields) !== JSON.stringify(initial);
  useUnsavedChanges(dirty, f('discard'));
  function cancel() {
    if (!busy && (!dirty || window.confirm(f('discard')))) back();
  }
  function update(values: Partial<typeof fields>) {
    if (busy) return;
    setError(undefined);
    setFields({ ...fields, ...values });
  }
  const stock = Number(fields.stock);
  const price = cents(fields.price);
  const cost = cents(fields.cost);
  const locale = useLocale();
  const { assigned, discounted, offer, discountChange, now, refreshTime } = useProductDiscount(
    row,
    fields.discountId,
    price,
  );
  const inQuotation = stock > 0 && fields.inQuotation;
  const category = options.categories.find((item) => item.id === categoryId);
  const applicable = (item: CatalogOptions['subcategories'][number], id: string) =>
    item.active && (!item.categoryIds.length || item.categoryIds.includes(id));
  const selected = options.subcategories.filter((item) => linkedIds.includes(item.id));
  const choices = options.subcategories.filter(
    (item) => applicable(item, categoryId) || linkedIds.includes(item.id),
  );
  const publishing = active && (!row?.active || stock > 0);
  const errors = {
    name: !name.trim() && f('required'),
    category: !category
      ? f('required')
      : publishing && !category.active && t('errors.INVALID_CLASSIFICATION'),
    subcategories:
      publishing &&
      selected.some((item) => !applicable(item, categoryId)) &&
      t('errors.INVALID_CLASSIFICATION'),
    price: price === null && f('invalidMoney'),
    discount: discounted === null && t('errors.INVALID_OFFER_PRICE'),
    cost: cost === null && f('invalidMoney'),
    stock: (!/^\d+$/.test(fields.stock) || stock > maxInt) && f('invalidStock'),
    photos: !photos.length,
  };
  const invalid = (key: keyof typeof errors) => submitted && !!errors[key];
  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) {
      const form = event.currentTarget;
      requestAnimationFrame(() =>
        form
          .querySelector<HTMLElement>(
            '[aria-invalid="true"],.product-gallery:has(.error) [role="button"]',
          )
          ?.focus(),
      );
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const images = await uploadPhotos(photos);
      await authenticated(api.catalog.products.save, {
        body: {
          id: row?.id,
          name: name.trim(),
          description: description.trim(),
          categoryId,
          subcategoryIds: linkedIds,
          price,
          cost,
          inQuotation,
          active,
          ...images,
          ...(discountChange && { discountChange }),
          ...(!row && { initialStock: stock }),
        },
      });
      back();
    } catch (cause) {
      setError(cause);
      setBusy(false);
    }
  }
  function numeric(key: 'price' | 'cost' | 'stock', label: string) {
    return (
      <label>
        {label}
        <input
          name={key}
          inputMode={key === 'stock' ? 'numeric' : 'decimal'}
          value={fields[key]}
          required
          aria-invalid={invalid(key)}
          onChange={(event) => update({ [key]: event.target.value })}
        />
        {invalid(key) && <span className="error">{errors[key]}</span>}
      </label>
    );
  }
  return (
    <>
      <AdminHeading title={t(row ? 'adminUi.editProduct' : 'adminUi.createProduct')} />
      <form noValidate onSubmit={save} aria-busy={busy}>
        <fieldset disabled={busy} className="product-fields">
          <section className="product-data">
            <h2>{f('general')}</h2>
            <label>
              {t('auth.name')}
              <input
                name="name"
                autoComplete="off"
                maxLength={120}
                required
                value={name}
                aria-invalid={invalid('name')}
                onChange={(event) => update({ name: event.target.value })}
              />
              {invalid('name') && <span className="error">{errors.name}</span>}
            </label>
            <div className="product-pair">
              <label>
                {t('adminTable.category')}
                <select
                  name="category"
                  required
                  value={categoryId}
                  aria-invalid={invalid('category')}
                  onChange={(event) => {
                    const id = event.target.value;
                    update({
                      categoryId: id,
                      linkedIds: selected
                        .filter((item) => applicable(item, id))
                        .map((item) => item.id),
                    });
                  }}
                >
                  <option value="">{t('editor.choose')}</option>
                  {options.categories
                    .filter((item) => item.active || item.id === row?.categoryId)
                    .map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.name}
                      </option>
                    ))}
                </select>
                {invalid('category') && <span className="error">{errors.category}</span>}
              </label>
              <div className="product-subcategories">
                <label htmlFor="product-subcategories">{t('panel.subcategories')}</label>
                <Autocomplete
                  id="product-subcategories"
                  multiple
                  filterSelectedOptions
                  size="small"
                  disableCloseOnSelect
                  disabled={!categoryId || busy}
                  value={selected}
                  options={choices}
                  getOptionLabel={(item) => item.name}
                  getOptionDisabled={(item) => !applicable(item, categoryId)}
                  onChange={(_, items) => update({ linkedIds: items.map((item) => item.id) })}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      error={invalid('subcategories')}
                      helperText={invalid('subcategories') && errors.subcategories}
                      placeholder={selected.length ? '' : f('search')}
                    />
                  )}
                />
              </div>
            </div>
            <label>
              {t('editor.description')}
              <textarea
                name="description"
                rows={3}
                maxLength={4000}
                value={description}
                onChange={(event) => update({ description: event.target.value })}
              />
            </label>
          </section>
          <ProductGallery
            photos={photos}
            uploads={uploads}
            missing={invalid('photos')}
            change={(next) => update({ photos: next })}
          />
          <section className="product-data">
            <h2>{t('adminUi.pricing')}</h2>
            <div className="product-pair">
              {numeric('price', t('editor.price'))}
              {numeric('cost', t('editor.cost'))}
            </div>
            {row && (
              <div className="product-discount">
                <label>
                  {t('checkout.discount')}
                  <select
                    name="discount"
                    value={fields.discountId}
                    disabled={!row.discounts.length}
                    aria-describedby="discount-info"
                    aria-invalid={!!errors.discount}
                    onChange={(event) => {
                      refreshTime();
                      update({ discountId: event.target.value });
                    }}
                  >
                    <option value="">{f('noDiscount')}</option>
                    {(assigned ? [assigned] : row.discounts).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · −{discountLabel(item, locale)} ·{' '}
                        {t('discounts.' + discountStatus(item, now))}
                      </option>
                    ))}
                  </select>
                </label>
                <div id="discount-info" aria-live="polite">
                  {!row.discounts.length && <p className="product-hint">{f('emptyDiscounts')}</p>}
                  {assigned && <p className="product-hint">{f('removeDiscount')}</p>}
                  {errors.discount && <p className="error">{errors.discount}</p>}
                  {discounted != null && (
                    <p className="product-offer">
                      <span>
                        {f('offerPrice')} <strong>{money(discounted, locale)}</strong>
                      </span>
                      {cost !== null && discounted < cost && (
                        <span className="error">{t('discounts.below')}</span>
                      )}
                    </p>
                  )}
                </div>
              </div>
            )}
            <div className="product-pair">
              {row ? (
                <p>{t('cart.stock', { count: stock })}</p>
              ) : (
                numeric('stock', f('initialStock'))
              )}
              <label className="quotation-toggle">
                <input
                  type="checkbox"
                  disabled={!stock}
                  checked={inQuotation}
                  onChange={(event) => update({ inQuotation: event.target.checked })}
                />
                {t('states.IN_QUOTATION')}
              </label>
            </div>
          </section>
        </fieldset>
        <aside className="product-summary">
          <ProductPreview
            name={name}
            photo={photos[0]}
            price={price}
            offer={offer}
            sold={stock === 0}
            quotation={inQuotation}
          />
          <fieldset className="publication-choice" disabled={busy}>
            <legend>{t('adminTable.publication')}</legend>
            {[true, false].map((value) => (
              <label key={String(value)}>
                <input
                  type="radio"
                  name="publication"
                  checked={active === value}
                  onChange={() => update({ active: value })}
                />
                {f(value ? 'published' : 'hidden')}
              </label>
            ))}
          </fieldset>
        </aside>
        <div className="product-save">
          {!!error && <Feedback error={error} />}
          <Button type="button" disabled={busy} onClick={cancel}>
            {t('editor.close')}
          </Button>
          <Button type="submit" variant="contained" disabled={busy}>
            {busy ? f('saving') : f('save')}
          </Button>
        </div>
      </form>
    </>
  );
}

function previewStatus(sold: boolean, quotation: boolean) {
  if (sold) return { tone: 'negative', label: 'states.SOLD' } as const;
  if (quotation) return { tone: 'attention', label: 'states.IN_QUOTATION' } as const;
  return { tone: 'positive', label: 'states.AVAILABLE' } as const;
}

function ProductPreview({
  name,
  photo,
  price,
  offer,
  sold,
  quotation,
}: Readonly<{
  name: string;
  photo?: Photo;
  price: number | null;
  offer?: number | null;
  sold: boolean;
  quotation: boolean;
}>) {
  const t = useTranslations();
  const locale = useLocale();
  const status = previewStatus(sold, quotation);
  return (
    <section className="product-live">
      <h2>{t('productForm.preview')}</h2>
      <div className="product-live-cover">
        {photo ? (
          <PhotoPreview key={photo.id} source={photo.source} alt="" />
        ) : (
          <>
            <StoreIcon name="photo" />
            {t('editor.image')}
          </>
        )}
      </div>
      <h3>{name.trim() || t('productForm.placeholder')}</h3>
      <div className="product-live-price">
        <span className="money">
          {price === null ? (
            '—'
          ) : (
            <>
              {offer != null && <del>{money(price, locale)}</del>}
              {money(offer ?? price, locale)}
            </>
          )}
        </span>
        <AdminStatus tone={status.tone}>{t(status.label)}</AdminStatus>
      </div>
    </section>
  );
}
