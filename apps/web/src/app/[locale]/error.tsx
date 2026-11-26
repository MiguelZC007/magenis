'use client';
import { useTranslations } from 'next-intl';
import Button from '@mui/material/Button';
export default function ErrorPage({ reset }: Readonly<{ reset: () => void }>) {
  const t = useTranslations();
  return (
    <section role="alert">
      <p>{t('errors.INTERNAL_ERROR')}</p>
      <Button onClick={reset}>{t('common.retry')}</Button>
    </section>
  );
}
