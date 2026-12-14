'use client';

import { type CatalogSort, parseCatalogSort } from '@magenis/api-contract';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, useTransition } from 'react';
import { useRouter } from '@/i18n/navigation';
import { catalogHref } from './catalog-href';

type FilterOption = { name: string; slug: string };

export function CategoryFilters({
  options,
  selected,
  search,
  sort,
  offers = false,
}: Readonly<{
  options: FilterOption[];
  selected: string;
  search: string;
  sort: CatalogSort;
  offers?: boolean;
}>) {
  const t = useTranslations('catalog');
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const count = Number(Boolean(selected)) + Number(sort !== 'name') + Number(offers);
  function apply(category: string, order: CatalogSort, onlyOffers = offers) {
    close();
    startTransition(() => router.push(catalogHref(category, search, order, 1, onlyOffers)));
  }
  function close() {
    if (open) {
      setOpen(false);
      if (toggle.current?.offsetWidth) toggle.current.focus();
    }
  }
  function onKeyDown(event: React.KeyboardEvent<HTMLSelectElement>) {
    if (event.key === 'Escape') close();
  }
  return (
    <>
      <button
        className="catalog-filter-toggle"
        type="button"
        ref={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        {t('filters')}
        {count > 0 && ` (${count})`}
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="m3 6 5 5 5-5" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      <div id={panelId} className="catalog-selects" data-open={open}>
        <label>
          {t('filter')}
          <select
            onKeyDown={onKeyDown}
            value={selected}
            disabled={pending}
            onChange={(event) => apply(event.target.value, sort)}
          >
            <option value="">{t('all')}</option>
            {options.map(({ name, slug }) => (
              <option key={slug} value={slug}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('sortBy')}
          <select
            onKeyDown={onKeyDown}
            value={sort}
            disabled={pending}
            onChange={(event) => apply(selected, parseCatalogSort(event.target.value))}
          >
            <option value="name">{t('sortName')}</option>
            <option value="price-asc">{t('priceAscending')}</option>
            <option value="price-desc">{t('priceDescending')}</option>
          </select>
        </label>
        <label className="offers-filter">
          <input
            type="checkbox"
            checked={offers}
            disabled={pending}
            onChange={(e) => apply(selected, sort, e.target.checked)}
          />
          {t('offers')}
        </label>
      </div>
    </>
  );
}
