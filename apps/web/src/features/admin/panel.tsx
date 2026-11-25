'use client';
import { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import { useLocale, useTranslations } from 'next-intl';
import { API_ENDPOINTS, type AdminRow } from '@magenis/api-contract';
import { authenticated, signOut } from '@/lib/api/session';
import { ApiError } from '@/lib/api/request';
import { Feedback } from '@/components/feedback';
import { money } from '@/lib/money';
import { Link, useRouter } from '@/i18n/navigation';
import { QuotationList } from '../orders/quotation-list';

import { panelSections, type Section } from './sections';
import { Editor } from './editor';
const lists = {
  categories: API_ENDPOINTS.catalog.categories.manage,
  subcategories: API_ENDPOINTS.catalog.subcategories.manage,
  products: API_ENDPOINTS.catalog.products.manage,
  customers: API_ENDPOINTS.customers.list,
  administrators: API_ENDPOINTS.administrators.list,
  inventory: API_ENDPOINTS.inventory.list,
  sales: API_ENDPOINTS.sales.list,
} as const;
export function Panel({ section }: { section: Section }) {
  const t = useTranslations(),
    locale = useLocale(),
    router = useRouter();
  const [editor, setEditor] = useState<{ row: AdminRow | null } | null>(null),
    [revision, setRevision] = useState(0),
    [filter, setFilter] = useState('');
  const [open, setOpen] = useState(false),
    [rows, setRows] = useState<AdminRow[] | null>(null),
    [error, setError] = useState<unknown>(null);
  useEffect(() => {
    setOpen(window.matchMedia('(min-width:721px)').matches);
  }, []);
  useEffect(() => {
    let active = true;
    setRows(null);
    setError(null);
    if (section !== 'quotations')
      authenticated<AdminRow[]>(lists[section])
        .then((list) => {
          if (active) setRows(list);
        })
        .catch((e) => {
          if (active) setError(e);
        });
    return () => {
      active = false;
    };
  }, [section, revision]);
  return (
    <div className="panel">
      <div>
        <Button
          aria-expanded={open}
          aria-label={t(open ? 'nav.closeMenu' : 'nav.openMenu')}
          onClick={() => setOpen(!open)}
        >
          ☰
        </Button>
        {open && (
          <aside className="sidebar" aria-label={t('nav.admin')}>
            <Button aria-label={t('nav.closeMenu')} onClick={() => setOpen(false)}>
              ×
            </Button>
            {panelSections.map((s) => (
              <Link
                key={s}
                aria-current={section === s ? 'page' : undefined}
                href={'/admin/' + s}
                onClick={() => {
                  if (window.innerWidth <= 720) setOpen(false);
                }}
              >
                {t('panel.' + s)}
              </Link>
            ))}
            <Button
              onClick={async () => {
                await signOut();
                router.push('/admin/sign-in');
              }}
            >
              {t('nav.signOut')}
            </Button>
          </aside>
        )}
      </div>
      {section === 'quotations' ? (
        <QuotationList admin />
      ) : (
        <section>
          <h1>{t('panel.' + section)}</h1>
          {error instanceof ApiError && error.status === 401 ? (
            <Link href="/admin/sign-in" className="chip">
              {t('auth.adminSignIn')}
            </Link>
          ) : (
            !!error && <Feedback error={error} />
          )}
          {!rows && !error && <p>{t('common.loading')}</p>}
          {rows?.length === 0 && <p>{t('panel.empty')}</p>}
          {rows && (
            <div className="toolbar">
              <label>
                {t('editor.filter')}{' '}
                <input value={filter} onChange={(e) => setFilter(e.target.value)} />
              </label>
              {['products', 'categories', 'subcategories', 'administrators'].includes(section) && (
                <Button variant="contained" onClick={() => setEditor({ row: null })}>
                  {t('editor.create')}
                </Button>
              )}
            </div>
          )}
          {editor && (
            <Editor
              section={section}
              row={editor.row}
              close={() => setEditor(null)}
              saved={() => {
                setEditor(null);
                setRevision((v) => v + 1);
              }}
            />
          )}
          {!!rows?.length && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t('panel.record')}</th>
                    <th>{t('panel.details')}</th>
                    <th>{t('panel.status')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows
                    .filter((row) =>
                      row.name.toLocaleLowerCase().includes(filter.toLocaleLowerCase()),
                    )
                    .map((row) => (
                      <tr key={row.id}>
                        <td>{row.name}</td>
                        <td>
                          {row.detail} {row.amount !== undefined && money(row.amount, locale)}{' '}
                          {row.stock !== undefined && t('cart.stock', { count: row.stock })}
                        </td>
                        <td>{row.state && t('states.' + row.state)}</td>
                        <td>
                          {row.state !== 'CANCELLED' && (
                            <Button onClick={() => setEditor({ row })}>
                              {t(
                                section === 'sales'
                                  ? 'editor.cancelSale'
                                  : section === 'inventory'
                                    ? 'editor.adjust'
                                    : 'editor.edit',
                              )}
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
