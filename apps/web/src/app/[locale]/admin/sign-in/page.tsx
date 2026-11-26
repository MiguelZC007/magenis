import { AuthForm } from '@/features/auth/auth-form';
export const metadata = { robots: { index: false, follow: false } };
export default async function AccessPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ from?: string }>;
}>) {
  return <AuthForm mode="adminSignIn" from={(await searchParams).from} />;
}
