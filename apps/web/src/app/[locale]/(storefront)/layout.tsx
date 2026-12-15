import './shopping.css';
import { Suspense } from 'react';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { LanguageSwitch } from '@/components/language-switch';
import { StoreIcon } from '@/components/store-icon';
import { StoreFooter } from '@/components/store-footer';

export default async function StorefrontLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const t = await getTranslations('nav');
  return (
    <>
      <header className="masthead">
        <Link href="/" className="wordmark">
          <Image
            className="brand-logo"
            src="/brand/logo-circle.webp"
            alt=""
            width={44}
            height={44}
          />
          <span>Magenis Store</span>
        </Link>
        <nav className="main-nav">
          <Link href="/products" aria-label={t('products')} title={t('products')}>
            <StoreIcon name="products" />
            <span>{t('products')}</span>
          </Link>
          <Link href="/my-orders" aria-label={t('orders')} title={t('orders')}>
            <StoreIcon name="orders" />
            <span>{t('orders')}</span>
          </Link>
          <Link href="/cart" aria-label={t('cart')} title={t('cart')}>
            <StoreIcon name="cart" />
            <span>{t('cart')}</span>
          </Link>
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
