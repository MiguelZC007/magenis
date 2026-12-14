import { getTranslations } from 'next-intl/server';
import { AdminHeading } from '@/features/admin/admin-ui';
import { Link } from '@/i18n/navigation';

export default async function AdminNotFound() {
  const t = await getTranslations('adminUi');
  return (
    <section className="admin-page">
      <AdminHeading title={t('unknownSection')} />
      <Link href="/admin">{t('backToAdmin')}</Link>
    </section>
  );
}
