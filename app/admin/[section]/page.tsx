import AppShell from '@/components/app-shell'

export default async function AdminSectionPage({ params }: { params: Promise<{ section: string }> }) {
  await params
  return <AppShell />
}
