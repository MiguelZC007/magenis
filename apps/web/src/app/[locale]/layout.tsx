import '@fontsource-variable/dm-sans';
import '@fontsource/instrument-serif/400.css';
import './store.css';
import './receipt.css';
import InitColorSchemeScript from '@mui/material/InitColorSchemeScript';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { routing } from '@/i18n/routing';
import { modeStorageKey, schemeAttribute } from '@/theme/brand-colors';
import { StoreTheme } from '@/theme/store-theme';
export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_ORIGIN ?? 'http://localhost:3000'),
  applicationName: 'Magenis Store',
  openGraph: {
    siteName: 'Magenis Store',
    type: 'website',
    images: [{ url: '/opengraph-image.jpg', width: 1200, height: 630, alt: 'Magenis Store' }],
  },
  twitter: { card: 'summary_large_image', images: ['/opengraph-image.jpg'] },
};
export default async function Layout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <InitColorSchemeScript
          attribute={schemeAttribute}
          modeStorageKey={modeStorageKey}
          defaultMode="system"
        />
        <NextIntlClientProvider>
          <AppRouterCacheProvider>
            <StoreTheme>{children}</StoreTheme>
          </AppRouterCacheProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
