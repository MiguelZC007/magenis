'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import useMediaQuery from '@mui/material/useMediaQuery';
import Tooltip from '@mui/material/Tooltip';
import { useTranslations } from 'next-intl';
import { LanguageSwitch } from '@/components/language-switch';
import { Feedback } from '@/components/feedback';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { signOut } from '@/lib/api/session';
import { NavigationIcon } from './navigation-icon';
import { adminSections } from './sections';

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
          {adminSections.map((section) => {
            const label = t('panel.' + section);
            const href = '/admin/' + section;
            const current =
              pathname === href ||
              pathname.startsWith(href + '/') ||
              (pathname === '/admin' && section === 'products');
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
          })}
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
          <Suspense>
            <LanguageSwitch />
          </Suspense>
        </header>
        <main className="admin-main">
          {!!error && <Feedback error={error} />}
          {children}
        </main>
      </div>
    </div>
  );
}
