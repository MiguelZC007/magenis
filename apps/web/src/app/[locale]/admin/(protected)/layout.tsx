import { AdminWorkspace } from '@/features/admin/admin-workspace';
import { AdminAccess } from '@/features/admin/admin-access';

export const metadata = { robots: { index: false, follow: false } };

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <AdminAccess>
      <AdminWorkspace>{children}</AdminWorkspace>
    </AdminAccess>
  );
}
