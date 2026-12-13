import { notFound } from 'next/navigation';
import AdminDashboardPage from '../page';
import { ADMIN_TAB_IDS, adminPathForTab, adminTabForSection } from '../../lib/role-access';

export const dynamicParams = false;

export function generateStaticParams() {
  return ADMIN_TAB_IDS
    .filter((tab) => tab !== 'overview')
    .map((tab) => ({ section: adminPathForTab(tab).slice(1) }));
}

export default async function AdminSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const initialTab = adminTabForSection(section);
  if (!initialTab) notFound();

  return <AdminDashboardPage initialTab={initialTab} />;
}
