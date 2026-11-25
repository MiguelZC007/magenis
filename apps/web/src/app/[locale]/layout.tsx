import '@fontsource-variable/dm-sans';
import '@fontsource/instrument-serif/400.css';
import './store.css';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { LanguageSwitch } from '@/components/language-switch';
import { StoreTheme } from '@/theme/store-theme';
export const metadata = {
  metadataBase: new URL(process.env.SITE_ORIGIN ?? 'http://localhost:3000'),
};
export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations('nav');
  const socialLinks = [
    { name: 'Facebook', url: process.env.FACEBOOK_URL || 'https://www.facebook.com/' },
    { name: 'WhatsApp', url: process.env.WHATSAPP_URL || 'https://www.whatsapp.com/' },
    { name: 'TikTok', url: process.env.TIKTOK_URL || 'https://www.tiktok.com/' },
  ];
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider>
          <AppRouterCacheProvider>
            <StoreTheme>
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
              <main>{children}</main>
              <footer>
                <span>Magenis Store · Cochabamba</span>
                <nav className="social-links" aria-label={t('socialMedia')}>
                  {socialLinks.map(({ name, url }) => (
                    <a key={name} href={url}>
                      {name}
                    </a>
                  ))}
                </nav>
                <Link href="/admin/products">{t('admin')}</Link>
              </footer>
            </StoreTheme>
          </AppRouterCacheProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
