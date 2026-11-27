import { TrackStorePage } from '@/features/analytics/track-store-page';
import { AuthForm } from '@/features/auth/auth-form';
export const metadata = { robots: { index: false, follow: false } };
export default async function AccessPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ from?: string }>;
}>) {
  return (
    <>
      <TrackStorePage page="signUp" />
      <AuthForm mode="signUp" from={(await searchParams).from} />
    </>
  );
}
