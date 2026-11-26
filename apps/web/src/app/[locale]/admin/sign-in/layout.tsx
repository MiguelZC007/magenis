import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { LanguageSwitch } from '@/components/language-switch';
import { Link } from '@/i18n/navigation';

export default async function AdminSignInLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const t = await getTranslations('nav');
  return (
    <div className="admin-shell">
      <header className="admin-bar">
        <Link href="/admin" className="admin-brand">
          Magenis Store <span>{t('admin')}</span>
        </Link>
        <Suspense>
          <LanguageSwitch />
        </Suspense>
      </header>
      <main className="admin-main">{children}</main>
    </div>
  );
}
