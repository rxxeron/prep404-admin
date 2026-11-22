import { notFound } from 'next/navigation';
import AdminDashboardPage from '../page';
import { adminTabForSection } from '../../lib/role-access';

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
