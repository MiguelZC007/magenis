'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { parseCatalogSort, type CatalogSort } from '@magenis/api-contract';
import { catalogHref } from './catalog-href';

type FilterOption = { name: string; slug: string };

export function CategoryFilters({
  options,
  selected,
  search,
  sort,
}: Readonly<{
  options: FilterOption[];
  selected: string;
  search: string;
  sort: CatalogSort;
}>) {
  const t = useTranslations('catalog');
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function apply(category: string, order: CatalogSort) {
    close();
    startTransition(() => router.push(catalogHref(category, search, order)));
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
        {(selected || sort !== 'name') &&
          ' (' + (Number(Boolean(selected)) + Number(sort !== 'name')) + ')'}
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
      </div>
    </>
  );
}
