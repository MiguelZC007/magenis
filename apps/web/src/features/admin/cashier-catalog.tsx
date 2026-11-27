'use client';

import Button from '@mui/material/Button';
import { useLocale, useTranslations } from 'next-intl';
import { API_ENDPOINTS, type AdminRow } from '@magenis/api-contract';
import { money } from '@/lib/money';
import { AdminListStatus, AdminPageControls, useAdminPage } from './admin-list';

export interface CashierProduct {
  id: string;
  name: string;
  price: number;
  stock: number;
}

export function CashierCatalog({ onAdd }: Readonly<{ onAdd: (product: CashierProduct) => void }>) {
  const t = useTranslations();
  const locale = useLocale();
  const list = useAdminPage<AdminRow>(API_ENDPOINTS.catalog.products.page, {
    initialFilters: { state: 'active', stock: 'yes' },
  });

  return (
    <div className="cashier-catalog">
      <label>
        {t('catalog.search')}
        <input
          type="search"
          maxLength={200}
          value={list.filters.q ?? ''}
          onChange={(event) => list.setFilter('q', event.target.value)}
        />
      </label>
      {!!list.filters.q?.trim() && (
        <>
          <AdminListStatus {...list} empty={t('catalog.empty')} />
          {!!list.data?.items.length && (
            <ul className="cashier-results">
              {list.data.items.map(
                ({ id, name, amount, stock }) =>
                  amount !== undefined &&
                  stock !== undefined && (
                    <li key={id}>
                      <div>
                        <strong>{name}</strong>
                        <span>
                          {money(amount, locale)} · {t('cart.stock', { count: stock })}
                        </span>
                      </div>
                      <Button
                        aria-label={t('checkout.addProduct', { name })}
                        onClick={() => onAdd({ id, name, price: amount, stock })}
                      >
                        {t('checkout.add')}
                      </Button>
                    </li>
                  ),
              )}
            </ul>
          )}
          {list.data && list.data.total > list.pageSize && <AdminPageControls {...list} />}
        </>
      )}
    </div>
  );
}
