'use client';
import { useTranslations } from 'next-intl';
import { ApiError } from '@/lib/api/request';
export function Feedback({ error }: Readonly<{ error: unknown }>) {
  const t = useTranslations('errors');
  const code = error instanceof ApiError ? error.code : 'INTERNAL_ERROR';
  return (
    <p role="alert" className="error">
      {t(t.has(code) ? code : 'INTERNAL_ERROR')}
    </p>
  );
}
