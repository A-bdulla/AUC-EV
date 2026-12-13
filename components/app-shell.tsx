'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { ScreenErrorBoundary } from '@/components/screen-error-boundary'
import { usePathname, useRouter } from 'next/navigation'
import useSWR from 'swr'
import { Activity, BadgeHelp, BatteryCharging, Bell, CalendarDays, CarFront, ChevronDown, CircleHelp, Menu, Gauge, LogOut, MapPin, Settings, Users, Wallet, Zap, CreditCard, X } from 'lucide-react'
import { AuthProvider, useAuth } from '@/components/auth-provider'
import { DemoProvider, useDemo } from '@/components/demo-provider'
import { useToast } from '@/components/toaster'
const LoginPage = dynamic(() => import('@/components/pages/login-page'), { loading: ScreenLoading })
const FindChargersPage = dynamic(() => import('@/components/pages/find-chargers-page'), { loading: ScreenLoading })
const StationDetailPage = dynamic(() => import('@/components/pages/station-detail-page'), { loading: ScreenLoading })
const StationListingPage = dynamic(() => import('@/components/pages/station-listing-page'), { loading: ScreenLoading })
const BookingsPage = dynamic(() => import('@/components/pages/bookings-page'), { loading: ScreenLoading })
const VehiclesPage = dynamic(() => import('@/components/pages/vehicles-page'), { loading: ScreenLoading })
const SettingsPage = dynamic(() => import('@/components/pages/settings-page'), { loading: ScreenLoading })
const OwnerDashboardPage = dynamic(() => import('@/components/pages/owner-dashboard-page'), { loading: ScreenLoading })
const OwnerStationsPage = dynamic(() => import('@/components/pages/owner-stations-page'), { loading: ScreenLoading })
const OwnerRegisterPage = dynamic(() => import('@/components/pages/owner-register-page'), { loading: ScreenLoading })
const OwnerCustomersPage = dynamic(() => import('@/components/pages/owner-customers-page'), { loading: ScreenLoading })
const AdminPage = dynamic(() => import('@/components/pages/admin-page'), { loading: ScreenLoading })
import { getNotifications, markNotificationRead } from '@/lib/data'
import { createClient } from '@/lib/supabase/client'

function ScreenLoading() { return <div className="screen-loading" aria-label="Loading"><span/><span/><span/></div> }

const driverLinks = [
  { href: '/chargers', label: 'Find chargers', icon: MapPin },
  { href: '/bookings', label: 'My bookings', icon: CalendarDays },
  { href: '/vehicles', label: 'My vehicles', icon: CarFront },
]
const ownerLinks = [
  { href: '/owner/dashboard', label: 'Overview', icon: Gauge },
  { href: '/owner/stations', label: 'My stations', icon: BatteryCharging },
  { href: '/owner/customers', label: 'Customers & staff', icon: Users },
]
const adminLinks = [
  { href: '/admin/overview', label: 'Overview', icon: Gauge },
  { href: '/admin/stations', label: 'Stations', icon: MapPin },
  { href: '/admin/subscriptions', label: 'Subscriptions', icon: CreditCard },
  { href: '/admin/bookings', label: 'Bookings', icon: CalendarDays },
  { href: '/admin/users', label: 'Users', icon: Users },
]

function Shell() {
  const path = usePathname()
  const router = useRouter()
  const { user, ready, logout } = useAuth()
  const workspace = useDemo()
  const toaster = useToast()
  const notify = toaster.notify
  const [showNotifications, setShowNotifications] = useState(false)
  const [profileMenu, setProfileMenu] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  useEffect(() => { setNavOpen(false); setProfileMenu(false); setShowNotifications(false) }, [path])
  const { data: notifications = [], mutate: refreshNotifications } = useSWR(
    user ? `notifications:${user.id}` : null,
    getNotifications,
    { revalidateOnFocus: true },
  )

  useEffect(() => {
    if (!ready) return
    if (!user && path !== '/login') router.replace('/login')
    else if (user && path === '/') router.replace(user.role === 'admin' ? '/admin/overview' : user.role === 'owner' ? '/owner/dashboard' : '/chargers')
  }, [ready, user, path, router])

  useEffect(() => {
    if (!user) return
    const client = createClient()
    const channel = client.channel(`notifications-${user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` }, (payload: { new: { type?: string; message?: string } }) => {
        const notification = payload.new
        void refreshNotifications()
        void workspace.refresh()
        if (notification.message) {
          const type = notification.type?.toLowerCase() || ''
          const message = notification.message
          const lower = message.toLowerCase()
          if (type.includes('promot')) toaster.success('A waitlisted slot is yours', { description: message, duration: 7000 })
          else if (type.includes('no_show') || lower.includes('no-show')) toaster.warning('Reservation released', { description: message, duration: 7000 })
          else if (type.includes('cancel') || lower.includes('cancelled')) toaster.warning('Booking cancelled', { description: message, duration: 7000 })
          else if (type.includes('station')) toaster.info('Station update', { description: message, duration: 7000 })
          else toaster.info(lower.includes('completed') ? 'Session completed' : 'New booking activity', { description: message, duration: 7000 })
        }
      })
      .subscribe()
    return () => { void client.removeChannel(channel) }
  }, [user?.id, refreshNotifications, workspace.refresh])

  if (path === '/login') return <LoginPage/>
  if (!ready || !user) return <div className="app-loading" aria-live="polite"><span className="loading-mark"><Zap size={17}/></span><span>Loading your AUC EV workspace…</span></div>

  const owner = user.role === 'owner'
  const admin = user.role === 'admin'
  const links = admin ? adminLinks : owner ? ownerLinks : driverLinks
  const firstName = user.name.split(' ')[0]
  let content: React.ReactNode = null
  if (admin) {
    const section = path.split('/')[2] || 'overview'
    content = <AdminPage section={section} notify={notify}/>
  } else if (path === '/chargers') content = <FindChargersPage/>
  else if (path.startsWith('/stations/')) content = owner ? <StationListingPage/> : <StationDetailPage notify={notify}/>
  else if (path === '/bookings') content = <BookingsPage notify={notify}/>
  else if (path === '/vehicles') content = <VehiclesPage notify={notify}/>
  else if (path === '/settings') content = <SettingsPage notify={notify}/>
  else if (path === '/owner/dashboard') content = <OwnerDashboardPage notify={notify}/>
  else if (path === '/owner/stations') content = <OwnerStationsPage notify={notify}/>
  else if (path === '/owner/register') content = <OwnerRegisterPage notify={notify}/>
  else if (path === '/owner/customers') content = <OwnerCustomersPage notify={notify}/>
  else content = owner ? <OwnerDashboardPage notify={notify}/> : <FindChargersPage/>

  const title = admin ? 'Platform admin' : owner ? 'Station owner' : 'EV driver'
  const homePath = admin ? '/admin/overview' : owner ? '/owner/dashboard' : '/chargers'
  const unread = notifications.filter((notification) => !notification.read).length

  const initials = user.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()
  const isActive = (href: string) => path === href || (href === '/admin/overview' && path === '/admin') || (href === '/chargers' && path.startsWith('/stations/') && !owner) || (href === '/owner/stations' && path.startsWith('/stations/') && owner)
  const navItems = owner ? [...links, { href: '/owner/register', label: 'Register a station', icon: Wallet }] : links
  async function signOut() { await logout().catch(() => undefined); window.location.assign('/login') }

  return <div className="app">
    <div className={`rail-backdrop ${navOpen ? 'open' : ''}`} onClick={() => setNavOpen(false)} aria-hidden="true"/>
    <aside className={`rail ${navOpen ? 'open' : ''}`} aria-label="Workspace">
      <Link href={homePath} className="rail-brand" aria-label="AUC EV home">
        <span className="rail-logo" aria-hidden="true"><Zap size={18} strokeWidth={2.4}/></span>
        <span className="rail-wordmark">AUC EV<small>{admin ? 'Network control' : owner ? 'Partner console' : 'Charging in Cairo'}</small></span>
      </Link>
      <nav className="rail-nav" aria-label="Main navigation">
        {navItems.map((item) => <Link key={item.href} href={item.href} className={`rail-link ${isActive(item.href) ? 'active' : ''}`} aria-current={isActive(item.href) ? 'page' : undefined}>
          <item.icon size={18}/><span>{item.label}</span>
        </Link>)}
      </nav>
      <div className="rail-foot">
        <Link href="/settings" className={`rail-link ${path === '/settings' ? 'active' : ''}`}><Settings size={18}/><span>Settings</span></Link>
        <div className="rail-user">
          <span className="rail-avatar">{initials}</span>
          <span className="rail-user-copy"><b>{user.name}</b><small>{title}</small></span>
          <button className="rail-signout" onClick={() => void signOut()} aria-label="Sign out" title="Sign out"><LogOut size={16}/></button>
        </div>
      </div>
    </aside>
    <div className="stage">
      <header className="topbar">
        <button className="icon-button topbar-menu" aria-label="Open menu" aria-expanded={navOpen} onClick={() => setNavOpen(true)}><Menu size={19}/></button>
        <span className="topbar-greeting">{admin ? 'AUC EV network control' : `Hi ${firstName}`}</span>
        <div className="topbar-actions">
          <span className="live-pill"><span className="live-dot"/> Live</span>
          <div className="notification-wrap">
            <button className="icon-button notification-button" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={showNotifications} onClick={() => { setShowNotifications(!showNotifications); setProfileMenu(false) }}><Bell size={18}/>{unread > 0 && <span className="notification-count">{unread > 9 ? '9+' : unread}</span>}</button>
            {showNotifications && <div className="notification-popover" role="dialog" aria-label="Notifications">
              <div className="notification-popover-head"><div><b>Notifications</b><small>{unread ? `${unread} unread` : 'All caught up'}</small></div><button className="icon-button" aria-label="Close notifications" onClick={() => setShowNotifications(false)}><X size={15}/></button></div>
              <div className="notification-items">{notifications.length ? notifications.slice(0, 12).map((item) => <button key={item.id} className={`notification-item ${item.read ? '' : 'unread'}`} onClick={async () => { try { await markNotificationRead(item.id); await refreshNotifications() } catch { notify('Could not mark the notification as read.') } }}><span className="notification-item-icon"><Activity size={14}/></span><span><b>{item.message}</b><small>{new Date(item.created_at).toLocaleString('en-EG', { dateStyle: 'medium', timeStyle: 'short' })}</small></span>{!item.read && <i/>}</button>) : <div className="notification-empty">Nothing new. Booking updates appear here.</div>}</div>
            </div>}
          </div>
          <button className="topbar-avatar" onClick={() => router.push('/settings')} aria-label="Account settings">{initials}</button>
        </div>
      </header>
      <main className="page-content" key={path}>{workspace.error && <div className="data-error" role="alert">Some data didn&apos;t load. It retries automatically when your connection is back.</div>}<ScreenErrorBoundary resetKey={path}>{content}</ScreenErrorBoundary></main>
    </div>
  </div>
}

export default function AppShell() {
  return <AuthProvider><DemoProvider><Shell/></DemoProvider></AuthProvider>
}
