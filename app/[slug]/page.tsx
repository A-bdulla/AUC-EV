import AppShell from '@/components/app-shell'
export default async function SectionPage({params}:{params:Promise<{slug:string}>}){await params;return <AppShell/>}
