import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { LanguageSwitch } from '@/components/language-switch';
import { StoreFooter } from '@/components/store-footer';

export default async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('nav');
  return (
    <>
      <header className="masthead">
        <Link href="/" className="wordmark">
          Magenis Store
        </Link>
        <nav className="main-nav">
          <Link href="/products">{t('products')}</Link>
          <Link href="/my-orders">{t('orders')}</Link>
          <Link href="/cart">{t('cart')}</Link>
        </nav>
        <Suspense>
          <LanguageSwitch />
        </Suspense>
      </header>
      <main className="store-main">{children}</main>
      <StoreFooter />
    </>
  );
}
