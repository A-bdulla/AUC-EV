import AppShell from '@/components/app-shell'
export default async function OwnerPage({params}:{params:Promise<{section:string}>}){await params;return <AppShell/>}
