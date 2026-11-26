import { notFound } from 'next/navigation';
import { Panel } from '@/features/admin/panel';
import { panelSections, type Section } from '@/features/admin/sections';
const sections = new Set<string>(panelSections);
export const metadata = { robots: { index: false, follow: false } };
export default async function AdminPage({
  params,
}: Readonly<{ params: Promise<{ section: string }> }>) {
  const { section } = await params;
  if (!sections.has(section)) notFound();
  return <Panel key={section} section={section as Section} />;
}
