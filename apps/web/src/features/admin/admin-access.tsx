'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { API_ENDPOINTS, type Principal } from '@magenis/api-contract';
import { Feedback } from '@/components/feedback';
import { useRouter } from '@/i18n/navigation';
import { authenticated } from '@/lib/api/session';
import { ApiError } from '@/lib/api/request';

export function AdminAccess({ children }: Readonly<{ children: React.ReactNode }>) {
  const router = useRouter();
  const t = useTranslations('common');
  const [allowed, setAllowed] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    authenticated<Principal>(API_ENDPOINTS.auth.me)
      .then((user) => {
        if (!active) return;
        if (user.role === 'ADMIN') setAllowed(true);
        else router.replace('/admin/sign-in');
      })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
          router.replace('/admin/sign-in');
        } else {
          setError(cause);
        }
      });
    return () => {
      active = false;
    };
  }, [router]);

  if (error) return <Feedback error={error} />;
  if (!allowed) return <output>{t('loading')}</output>;
  return children;
}
