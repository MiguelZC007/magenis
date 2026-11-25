'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Link, usePathname } from '@/i18n/navigation';
export function LanguageSwitch() {
  const locale = useLocale(),
    t = useTranslations('nav'),
    pathname = usePathname(),
    params = useSearchParams();
  const query = params.toString();
  const href = pathname + (query ? '?' + query : '');
  return (
    <nav className="languages" aria-label={t('language')}>
      {(['es', 'en'] as const).map((lang) => (
        <Link
          key={lang}
          href={href}
          locale={lang}
          hrefLang={lang}
          lang={lang}
          aria-label={lang === 'en' ? 'English' : 'Español'}
          aria-current={lang === locale ? 'true' : undefined}
        >
          {lang.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
}
