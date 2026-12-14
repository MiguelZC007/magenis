'use client';

import { type AdminRow, API_ENDPOINTS } from '@magenis/api-contract';
import { useLocale, useTranslations } from 'next-intl';
import { money } from '@/lib/money';
import { CashierSearch } from './cashier-search';

export interface CashierProduct {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  stock: number;
}

function productOption({
  id,
  name,
  amount,
  offerPrice,
  stock,
}: AdminRow): CashierProduct | undefined {
  if (amount === undefined || stock === undefined) return;
  return {
    id,
    name,
    price: offerPrice ?? amount,
    stock,
    ...(offerPrice !== undefined && { originalPrice: amount }),
  };
}

export function CashierCatalog({
  onAdd,
  disabled,
}: Readonly<{ onAdd: (product: CashierProduct) => void; disabled: boolean }>) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <CashierSearch
      endpoint={API_ENDPOINTS.catalog.products.page}
      initialFilters={{ state: 'active', stock: 'yes' }}
      label={t('catalog.search')}
      empty={t('catalog.empty')}
      disabled={disabled}
      onSelect={onAdd}
      toOption={productOption}
      render={({ name, price, originalPrice, stock }) => (
        <>
          <div>
            <strong>{name}</strong>
            <small>{t('cart.stock', { count: stock })}</small>
          </div>
          <strong>
            {originalPrice !== undefined && <del>{money(originalPrice, locale)}</del>}
            {money(price, locale)}
          </strong>
        </>
      )}
    />
  );
}
