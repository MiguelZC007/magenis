'use client';

import { type AdminRow, type Discount, offerPrice } from '@magenis/api-contract';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { discountLabel, money } from '@/lib/money';
import { AdminLoadError, useCatalogOptions } from './admin-list';
import { PurchaseDialog } from './purchase-dialog';

export function DiscountProducts({
  discount,
  discounts,
  products,
  close,
  save,
}: Readonly<{
  discount: Discount;
  discounts: Discount[];
  products: AdminRow[];
  close: () => void;
  save: (ids: string[]) => Promise<void>;
}>) {
  const t = useTranslations();
  const locale = useLocale();
  const options = useCatalogOptions(true);
  const [selected, setSelected] = useState(() => new Set(discount.productIds));
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [onlySelected, setOnlySelected] = useState(false);
  const occupied = new Map<string, string>();
  for (const row of discounts) {
    if (row.id !== discount.id) for (const id of row.productIds) occupied.set(id, row.name);
  }
  const matches = products
    .filter(
      (p) =>
        (!category || p.categoryId === category) &&
        (!subcategory || p.linkedIds?.includes(subcategory)) &&
        (!onlySelected || selected.has(p.id)) &&
        p.name.toLowerCase().includes(search.trim().toLowerCase()),
    )
    .map((p) => ({ p, owner: occupied.get(p.id), price: offerPrice(p.amount!, discount) }));
  const available = matches
    .filter(({ owner, price }) => !owner && price !== null)
    .map(({ p }) => p.id);
  function toggle(ids: string[], checked: boolean) {
    const next = new Set(selected);
    for (const id of ids) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    setSelected(next);
  }
  return (
    <PurchaseDialog
      wide
      title={`${discount.name} · −${discountLabel(discount, locale)}`}
      action={t('discounts.save')}
      close={close}
      submit={() => save([...selected])}
    >
      <p>{t('discounts.exclusive')}</p>
      <div className="discount-fields">
        <label>
          {t('catalog.search')}
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>
          {t('panel.categories')}
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">{t('adminTable.all')}</option>
            {options.data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('panel.subcategories')}
          <select value={subcategory} onChange={(e) => setSubcategory(e.target.value)}>
            <option value="">{t('adminTable.all')}</option>
            {options.data.subcategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!!options.error && <AdminLoadError error={options.error} retry={options.refresh} />}
      <div className="discount-selection">
        <label>
          <input
            type="checkbox"
            disabled={!available.length}
            checked={!!available.length && available.every((id) => selected.has(id))}
            onChange={(e) => toggle(available, e.target.checked)}
          />
          {t('discounts.all', { count: available.length })}
        </label>
        <label>
          <input
            type="checkbox"
            checked={onlySelected}
            onChange={(e) => setOnlySelected(e.target.checked)}
          />
          {t('discounts.onlySelected')}
        </label>
        <output>{t('discounts.selected', { count: selected.size })}</output>
      </div>
      <div className="discount-products">
        {!matches.length && <p>{t('catalog.empty')}</p>}
        {matches.map(({ p, owner, price }) => {
          const disabled = !!owner || price === null;
          return (
            <label className="discount-product" key={p.id}>
              <input
                type="checkbox"
                aria-label={p.name}
                checked={selected.has(p.id)}
                disabled={disabled}
                onChange={(e) => toggle([p.id], e.target.checked)}
              />
              {p.image && <Image src={p.image} alt="" width={48} height={60} />}
              <span className="discount-product-name">
                {p.name}
                <small>
                  {p.detail} · {t('cart.stock', { count: p.stock ?? 0 })}
                </small>
                {owner && <small>{t('discounts.occupied', { name: owner })}</small>}
                {!owner && price === null && (
                  <small className="error">{t('discounts.invalid')}</small>
                )}
                {!disabled && price !== null && price < (p.cost ?? 0) && (
                  <small className="error">{t('discounts.below')}</small>
                )}
              </span>
              <span className="discount-price">
                {disabled ? (
                  money(p.amount!, locale)
                ) : (
                  <>
                    <del>{money(p.amount!, locale)}</del>
                    <strong>{money(price!, locale)}</strong>
                  </>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </PurchaseDialog>
  );
}
