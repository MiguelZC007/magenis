import { redirect } from 'next/navigation';
import { localizedPath } from '@/i18n/routing';
export default async function Admin({ params }: { params: Promise<{ locale: string }> }) {
  redirect(localizedPath((await params).locale, '/admin/products'));
}
