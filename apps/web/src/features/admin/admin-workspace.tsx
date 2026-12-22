'use client';

import Tooltip from '@mui/material/Tooltip';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Feedback } from '@/components/feedback';
import { HeaderPreferences } from '@/components/header-preferences';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { signOut } from '@/lib/api/session';
import { NavigationIcon } from './navigation-icon';
import { type AdminDestination, adminGroups } from './sections';

function AdminBreadcrumbs() {
  const t = useTranslations();
  const path = usePathname();
  const query = useSearchParams().toString();
  const [, , section, detail] = path.split('/');
  if (!section) return null;
  const label = t('panel.' + section);
  let current = label;
  if (section === 'products' && detail) {
    current = t(detail === 'new' ? 'adminUi.createProduct' : 'adminUi.editProduct');
  } else if (section === 'lots' && detail) {
    current = t('adminUi.lotDetails');
  }
  return (
    <nav className="admin-breadcrumbs" aria-label={t('adminUi.breadcrumbs')}>
      <ol>
        <li>
          <Link href="/admin">{t('adminUi.home')}</Link>
        </li>
        {detail && (
          <li>
            <Link href={'/admin/' + section + (query ? '?' + query : '')}>{label}</Link>
          </li>
        )}
        <li aria-current="page">{current}</li>
      </ol>
    </nav>
  );
}

export function AdminWorkspace({ children }: Readonly<{ children: React.ReactNode }>) {
  const t = useTranslations();
  const pathname = usePathname();
  const router = useRouter();
  const mobile = useMediaQuery('(max-width:720px)', { noSsr: true });
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const open = mobile ? mobileOpen : desktopOpen;
  const overlay = mobile && mobileOpen;
  const toggleLabel = t(open ? 'nav.closeMenu' : 'nav.openMenu');
  function closeOverlay() {
    setMobileOpen(false);
    toggle.current?.focus();
  }
  useEffect(() => {
    if (!overlay) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        toggle.current?.focus();
      }
    }
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [overlay]);
  function sectionLink(section: AdminDestination) {
    const label = t(section === 'home' ? 'adminUi.home' : 'panel.' + section);
    const href = section === 'home' ? '/admin' : '/admin/' + section;
    const current = pathname === href || (section !== 'home' && pathname.startsWith(href + '/'));
    return (
      <Tooltip key={section} title={open ? '' : label} placement="right" disableInteractive>
        <Link
          href={href}
          aria-label={label}
          aria-current={current ? 'page' : undefined}
          onClick={() => setMobileOpen(false)}
        >
          <NavigationIcon name={section} />
          {open && <span>{label}</span>}
        </Link>
      </Tooltip>
    );
  }
  return (
    <div className="admin-workspace" data-expanded={open}>
      <aside className="admin-navigation" aria-label={t('nav.admin')}>
        <div className="admin-navigation-head">
          {open && (
            <Link href="/admin" onClick={() => setMobileOpen(false)}>
              Magenis Store
            </Link>
          )}
          <button
            ref={toggle}
            className="admin-toggle"
            type="button"
            aria-label={toggleLabel}
            title={toggleLabel}
            aria-expanded={open}
            aria-controls="admin-sections"
            onClick={() => (mobile ? setMobileOpen(!open) : setDesktopOpen(!open))}
          >
            <NavigationIcon name={open ? 'collapse' : 'expand'} />
          </button>
        </div>
        <nav id="admin-sections" aria-label={t('nav.admin')}>
          {sectionLink('home')}
          {adminGroups.map(({ name, sections }) => (
            <div className="admin-navigation-group" key={name}>
              {open && <p>{t('adminUi.' + name)}</p>}
              {sections.map(sectionLink)}
            </div>
          ))}
        </nav>
        <div className="admin-navigation-foot">
          <Tooltip title={open ? '' : t('nav.signOut')} placement="right" disableInteractive>
            <button
              type="button"
              aria-label={t('nav.signOut')}
              onClick={async () => {
                try {
                  await signOut();
                  router.replace('/admin/sign-in');
                } catch (cause) {
                  setError(cause);
                  setMobileOpen(false);
                }
              }}
            >
              <NavigationIcon name="signOut" />
              {open && <span>{t('nav.signOut')}</span>}
            </button>
          </Tooltip>
        </div>
      </aside>
      {overlay && (
        <button
          className="admin-backdrop"
          type="button"
          tabIndex={-1}
          aria-label={toggleLabel}
          onClick={closeOverlay}
        />
      )}
      <div className="admin-workarea" inert={overlay}>
        <header className="admin-workbar">
          <Link href="/admin" aria-label={'Magenis Store ' + t('nav.admin')}>
            {t('nav.admin')}
          </Link>
          <HeaderPreferences />
        </header>
        <main className="admin-main">
          <Suspense>
            <AdminBreadcrumbs />
          </Suspense>
          {!!error && <Feedback error={error} />}
          {children}
        </main>
      </div>
    </div>
  );
}
