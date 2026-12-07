'use client'

import { useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import useSWR from 'swr'
import { Activity, Building2, CalendarDays, CreditCard, Search, ShieldCheck, Users, Zap } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getAdminData, updateStationStatus } from '@/lib/data'
import type { DbPayment, DbSubscription, Profile } from '@/lib/data'
import type { Booking, Station } from '@/lib/mock-data'
import { cairoDay } from '@/lib/utils'

const NetworkMap = dynamic(() => import('@/components/station-map'), { ssr: false, loading: () => <div className="map-loading">Loading network map…</div> })
type AdminStation = Station & { status: string }
type AdminData = {
  stations: AdminStation[]
  bookings: Booking[]
  bookingCount: number
  subscriptions: DbSubscription[]
  payments: DbPayment[]
  profiles: Profile[]
  plans: { id: string; name: string; price_egp: number; description: string }[]
}
const shortDate = (date: string) => new Date(date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
const currency = (value: number) => `EGP ${Math.round(value).toLocaleString('en-EG')}`

function Metric({ label, value, note, icon: Icon }: { label: string; value: string; note: string; icon: typeof Activity }) {
  return <article className="panel admin-metric"><span className="admin-metric-icon"><Icon size={17}/></span><div><small>{label}</small><strong>{value}</strong><span>{note}</span></div></article>
}

function EmptyState({ label }: { label: string }) {
  return <div className="empty-panel">{label}</div>
}

function Overview({ data }: { data: AdminData }) {
  const now = new Date()
  const recentStart = new Date(now)
  recentStart.setDate(now.getDate() - 29)
  recentStart.setHours(0, 0, 0, 0)
  const activeStations = data.stations.filter((station) => station.status === 'active').length
  const pendingStations = data.stations.filter((station) => station.status === 'pending').length
  const activeSubscriptions = data.subscriptions.filter((subscription) => subscription.status === 'active')
  const mrr = activeSubscriptions.reduce((sum, subscription) => sum + Number(subscription.monthly_price_egp), 0)
  const last30Payments = data.payments.filter((payment) => new Date(payment.created_at) >= recentStart)
  const subscriptionRevenue = last30Payments.filter((payment) => payment.kind === 'subscription').reduce((sum, payment) => sum + Number(payment.amount_egp), 0)
  const commission = last30Payments.filter((payment) => payment.kind === 'deposit' || payment.kind === 'balance').reduce((sum, payment) => sum + Number(payment.platform_fee_egp || 0), 0)
  const recentBookings = data.bookings.filter((booking) => new Date(`${booking.date}T00:00:00`) >= recentStart)
  const noShowCount = recentBookings.filter((booking) => booking.status === 'No-show – released').length
  const countedBookings = recentBookings.filter((booking) => booking.status !== 'Cancelled').length
  const noShowRate = countedBookings ? (noShowCount / countedBookings) * 100 : 0
  const drivers = data.profiles.filter((profile) => profile.role === 'driver').length
  const owners = data.profiles.filter((profile) => profile.role === 'owner').length
  const revenueDays = Array.from({ length: 30 }, (_, index) => {
    const day = new Date(recentStart)
    day.setDate(recentStart.getDate() + index)
    const key = cairoDay(day)
    const payments = data.payments.filter((payment) => cairoDay(new Date(payment.created_at)) === key)
    return {
      day: shortDate(key),
      commission: payments.filter((payment) => payment.kind === 'deposit' || payment.kind === 'balance').reduce((sum, payment) => sum + Number(payment.platform_fee_egp || 0), 0),
      subscriptions: payments.filter((payment) => payment.kind === 'subscription').reduce((sum, payment) => sum + Number(payment.amount_egp), 0),
      bookings: data.bookings.filter((booking) => booking.date === key).length,
    }
  })
  const bookingsByArea = data.stations.map((station) => ({ area: station.area, bookings: data.bookings.filter((booking) => booking.stationId === station.id).length }))
    .reduce((areas, item) => {
      const current = areas.find((area) => area.area === item.area)
      if (current) current.bookings += item.bookings
      else areas.push({ ...item })
      return areas
    }, [] as { area: string; bookings: number }[])
    .sort((a, b) => b.bookings - a.bookings).slice(0, 7)
  const revenueByStation = data.stations.map((station) => ({
    station: station.name.length > 20 ? `${station.name.slice(0, 18)}…` : station.name,
    revenue: data.payments.filter((payment) => payment.station_id === station.id && new Date(payment.created_at) >= recentStart).reduce((sum, payment) => sum + Number(payment.amount_egp), 0),
  })).sort((a, b) => b.revenue - a.revenue).slice(0, 10)

  return <>
    <div className="admin-metrics-grid">
      <Metric label="Active stations" value={String(activeStations)} note={`${pendingStations} awaiting review`} icon={Building2}/>
      <Metric label="Total chargers" value={String(data.stations.reduce((sum, station) => sum + station.chargers.length, 0))} note="Across all locations" icon={Zap}/>
      <Metric label="Active subscriptions" value={String(activeSubscriptions.length)} note={`${currency(mrr)} monthly recurring`} icon={ShieldCheck}/>
      <Metric label="Platform revenue · 30 days" value={currency(subscriptionRevenue + commission)} note={`${currency(commission)} commission + subscriptions`} icon={CreditCard}/>
      <Metric label="Bookings · 30 days" value={String(recentBookings.length)} note={`${noShowRate.toFixed(1)}% no-show rate`} icon={CalendarDays}/>
      <Metric label="Registered users" value={String(drivers + owners)} note={`${drivers} drivers · ${owners} owners`} icon={Users}/>
    </div>
    <div className="admin-charts-grid">
      <section className="panel chart-panel"><div className="chart-heading"><div><h2>Platform revenue</h2><p>Last 30 days · EGP</p></div></div><ResponsiveContainer width="100%" height={260}><AreaChart data={revenueDays}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4"/><XAxis dataKey="day" tickLine={false} axisLine={false} interval={4}/><YAxis tickLine={false} axisLine={false}/><Tooltip formatter={(value) => currency(Number(value))}/><Legend/><Area type="monotone" dataKey="commission" name="Charging commission" stackId="revenue" stroke="#078c73" fill="#078c73" fillOpacity={0.22}/><Area type="monotone" dataKey="subscriptions" name="Subscriptions" stackId="revenue" stroke="#4b79a1" fill="#4b79a1" fillOpacity={0.18}/></AreaChart></ResponsiveContainer></section>
      <section className="panel chart-panel"><div className="chart-heading"><div><h2>Bookings per day</h2><p>Last 30 days · reservations</p></div></div><ResponsiveContainer width="100%" height={260}><BarChart data={revenueDays}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4"/><XAxis dataKey="day" tickLine={false} axisLine={false} interval={4}/><YAxis allowDecimals={false} tickLine={false} axisLine={false}/><Tooltip/><Bar dataKey="bookings" name="Bookings" fill="#078c73" radius={[4, 4, 0, 0]}/></BarChart></ResponsiveContainer></section>
      <section className="panel chart-panel"><div className="chart-heading"><div><h2>Bookings by area</h2><p>All stations in the network</p></div></div><ResponsiveContainer width="100%" height={250}><BarChart data={bookingsByArea} layout="vertical" margin={{ left: 16 }}><CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="4 4"/><XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false}/><YAxis type="category" dataKey="area" width={110} tickLine={false} axisLine={false}/><Tooltip/><Bar dataKey="bookings" fill="#4b79a1" radius={[0, 4, 4, 0]}/></BarChart></ResponsiveContainer></section>
      <section className="panel chart-panel"><div className="chart-heading"><div><h2>Revenue by station</h2><p>Top 10 · last 30 days</p></div></div><ResponsiveContainer width="100%" height={250}><BarChart data={revenueByStation} layout="vertical" margin={{ left: 16 }}><CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="4 4"/><XAxis type="number" tickLine={false} axisLine={false}/><YAxis type="category" dataKey="station" width={132} tickLine={false} axisLine={false}/><Tooltip formatter={(value) => currency(Number(value))}/><Bar dataKey="revenue" fill="#078c73" radius={[0, 4, 4, 0]}/></BarChart></ResponsiveContainer></section>
    </div>
  </>
}

function Stations({ data, notify, refresh }: { data: AdminData; notify: (message: string) => void; refresh: () => Promise<unknown> }) {
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState<string | null>(null)
  const stations = data.stations.filter((station) => `${station.name} ${station.brand} ${station.area}`.toLowerCase().includes(query.toLowerCase())) as AdminStation[]
  const ownerName = (ownerId: string) => data.profiles.find((profile) => profile.id === ownerId)?.full_name || 'Station owner'
  const changeStatus = async (station: AdminStation, status: 'active' | 'suspended') => {
    setSaving(station.id)
    try {
      await updateStationStatus(station.id, status)
      await refresh()
      notify(`${station.name} ${status === 'active' ? 'approved/reactivated' : 'suspended'}.`)
    } catch {
      notify('Could not update station status. Check your admin permissions and retry.')
    } finally {
      setSaving(null)
    }
  }
  return <>
    <section className="panel admin-map-panel"><div className="section-heading"><div><h2>All network locations</h2><p>Station status is reflected by each map marker.</p></div><div className="map-status-key"><span><i className="status-active-dot"/> Active</span><span><i className="status-pending-dot"/> Pending</span><span><i className="status-suspended-dot"/> Suspended</span></div></div><div className="admin-network-map"><NetworkMap stations={stations} center={[30.0193, 31.5009]} colorByStatus/></div></section>
    <section className="panel admin-table-panel"><div className="section-heading"><div><h2>Stations</h2><p>{stations.length} locations across the network</p></div><label className="admin-search"><Search size={15}/><input aria-label="Search stations" placeholder="Search stations or areas" value={query} onChange={(event) => setQuery(event.target.value)}/></label></div><div className="table-scroll"><table><thead><tr><th>Location</th><th>Owner</th><th>Chargers</th><th>Plan</th><th>Subscription</th><th>Bookings · 30d</th><th>Revenue · 30d</th><th>Status / action</th></tr></thead><tbody>{stations.map((station) => {
      const subscription = data.subscriptions.find((item) => item.station_id === station.id)
      const plan = data.plans.find((item: any) => item.id === subscription?.plan_id)
      const since = Date.now() - 30 * 86400000
      const bookings = data.bookings.filter((booking) => booking.stationId === station.id && new Date(`${booking.date}T00:00:00`).getTime() >= since)
      const revenue = data.payments.filter((payment) => payment.station_id === station.id && new Date(payment.created_at).getTime() >= since).reduce((sum, payment) => sum + Number(payment.amount_egp), 0)
      return <tr key={station.id}><td><b>{station.name}</b><small>{station.brand} · {station.area}</small></td><td>{ownerName(station.ownerId)}</td><td>{station.chargers.length}</td><td>{plan?.name || '—'}</td><td><span className={`status-chip status-${subscription?.status || 'none'}`}>{subscription?.status || 'None'}</span></td><td>{bookings.length}</td><td>{currency(revenue)}</td><td><div className="admin-row-actions"><span className={`status-chip status-${station.status}`}>{station.status}</span>{station.status === 'pending' ? <button className="small-action-button" disabled={saving === station.id} onClick={() => changeStatus(station, 'active')}>Approve</button> : station.status === 'active' ? <button className="small-action-button danger" disabled={saving === station.id} onClick={() => changeStatus(station, 'suspended')}>Suspend</button> : <button className="small-action-button" disabled={saving === station.id} onClick={() => changeStatus(station, 'active')}>Reactivate</button>}</div></td></tr>
    })}</tbody></table>{stations.length === 0 && <EmptyState label="No stations match this search."/>}</div></section>
  </>
}

function Subscriptions({ data }: { data: AdminData }) {
  const [filter, setFilter] = useState('all')
  const plans = data.plans as { id: string; name: string }[]
  const rows = data.subscriptions.filter((subscription) => filter === 'all' || subscription.status === filter)
  const active = data.subscriptions.filter((subscription) => subscription.status === 'active')
  const mrr = active.reduce((sum, subscription) => sum + Number(subscription.monthly_price_egp), 0)
  return <>
    <div className="admin-summary-cards"><Metric label="Active MRR" value={currency(mrr)} note="Current contracted monthly value" icon={CreditCard}/><Metric label="Active plans" value={String(active.length)} note="Recurring subscriptions" icon={ShieldCheck}/><Metric label="Past due" value={String(data.subscriptions.filter((item) => item.status === 'past_due').length)} note="Require follow-up" icon={Activity}/></div>
    <section className="panel admin-table-panel"><div className="section-heading"><div><h2>Network subscriptions</h2><p>{rows.length} subscription records</p></div><label className="filter-select-label">Filter status<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="past_due">Past due</option><option value="cancelled">Cancelled</option></select></label></div><div className="table-scroll"><table><thead><tr><th>Station</th><th>Plan</th><th>Status</th><th>Monthly price</th><th>Started</th><th>Renews</th></tr></thead><tbody>{rows.map((subscription) => <tr key={subscription.id}><td>{data.stations.find((station) => station.id === subscription.station_id)?.name || subscription.station_id}</td><td>{plans.find((plan) => plan.id === subscription.plan_id)?.name || subscription.plan_id}</td><td><span className={`status-chip status-${subscription.status}`}>{subscription.status.replace('_', ' ')}</span></td><td>{currency(Number(subscription.monthly_price_egp))}</td><td>{shortDate(subscription.started_at)}</td><td>{shortDate(subscription.renews_at)}</td></tr>)}</tbody></table>{rows.length === 0 && <EmptyState label="No subscriptions match this filter."/>}</div></section>
  </>
}

function Bookings({ data }: { data: AdminData }) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const rows = data.bookings.filter((booking) => {
    const stationName = data.stations.find((station) => station.id === booking.stationId)?.name || ''
    const driverName = data.profiles.find((profile) => profile.id === booking.userId)?.full_name || ''
    return `${booking.bookingRef} ${stationName} ${driverName} ${booking.status} ${booking.date}`.toLowerCase().includes(query.toLowerCase())
  })
  const pageSize = 50
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const currentPage = Math.min(page, pageCount - 1)
  const visibleRows = rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize)
  return <section className="panel admin-table-panel"><div className="section-heading"><div><h2>Network bookings</h2><p>{rows.length.toLocaleString()} matching · {data.bookingCount.toLocaleString()} total bookings</p></div><label className="admin-search"><Search size={15}/><input aria-label="Search bookings" placeholder="Search station, driver, reference" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }}/></label></div><div className="table-scroll"><table><thead><tr><th>Reference</th><th>Date / slot</th><th>Station</th><th>Driver</th><th>Status</th><th>Total</th></tr></thead><tbody>{visibleRows.map((booking) => <tr key={booking.id}><td><b>{booking.bookingRef}</b></td><td>{booking.date} · {booking.slot}</td><td>{data.stations.find((station) => station.id === booking.stationId)?.name || booking.stationId}</td><td>{data.profiles.find((profile) => profile.id === booking.userId)?.full_name || booking.userId.slice(0, 8)}</td><td><span className={`status-chip status-${booking.status.toLowerCase().replaceAll(' ', '-').replace('–', '')}`}>{booking.status}</span></td><td>{currency(booking.total)}</td></tr>)}</tbody></table>{rows.length === 0 && <EmptyState label="No bookings match this search."/>}<div className="section-heading"><small>Page {currentPage + 1} of {pageCount} · showing {visibleRows.length} of {rows.length.toLocaleString()} matching bookings</small><div className="admin-row-actions"><button className="quiet-button" disabled={currentPage === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</button><button className="quiet-button" disabled={currentPage >= pageCount - 1} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}>Next</button></div></div></div></section>
}

function UsersTable({ data }: { data: AdminData }) {
  const [filter, setFilter] = useState('all')
  const profiles = data.profiles.filter((profile) => filter === 'all' || profile.role === filter)
  return <section className="panel admin-table-panel"><div className="section-heading"><div><h2>Platform users</h2><p>{profiles.length} profiles</p></div><label className="filter-select-label">Filter role<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All roles</option><option value="driver">Drivers</option><option value="owner">Owners</option><option value="admin">Admins</option><option value="staff">Staff</option></select></label></div><div className="table-scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Joined</th></tr></thead><tbody>{profiles.map((profile) => <tr key={profile.id}><td><b>{profile.full_name}</b></td><td>{profile.email}</td><td>{profile.phone || '—'}</td><td><span className={`status-chip status-${profile.role}`}>{profile.role}</span></td><td>{profile.created_at ? shortDate(profile.created_at) : '—'}</td></tr>)}</tbody></table>{profiles.length === 0 && <EmptyState label="No profiles match this filter."/>}</div></section>
}

const sectionTitles: Record<string, { title: string; subtitle: string }> = {
  overview: { title: 'Platform overview', subtitle: 'Network-wide performance, revenue, and activity.' },
  stations: { title: 'Stations', subtitle: 'Review and manage every location on the AUC EV network.' },
  subscriptions: { title: 'Subscriptions', subtitle: 'Listing plans, recurring revenue, and subscription status.' },
  bookings: { title: 'Bookings', subtitle: 'Search every booking across the network.' },
  users: { title: 'Users', subtitle: 'Driver, owner, admin, and staff accounts.' },
}

export default function AdminPage({ section, notify }: { section: string; notify: (message: string) => void }) {
  const { data, error, isLoading, mutate } = useSWR<AdminData>('admin-network-data', getAdminData, { refreshInterval: 30000, revalidateOnFocus: true })
  const currentSection = sectionTitles[section] ? section : 'overview'
  const page = sectionTitles[currentSection]
  const refresh = () => mutate()
  const content = useMemo(() => {
    if (!data) return null
    if (currentSection === 'stations') return <Stations data={data} notify={notify} refresh={refresh}/>
    if (currentSection === 'subscriptions') return <Subscriptions data={data}/>
    if (currentSection === 'bookings') return <Bookings data={data}/>
    if (currentSection === 'users') return <UsersTable data={data}/>
    return <Overview data={data}/>
  }, [data, currentSection, notify, refresh])

  return <>
    <div className="page-heading-row"><div><div className="eyebrow"><span className="live-dot"/> AUC EV · PLATFORM ADMIN</div><h1>{page.title}</h1><p className="page-subtitle">{page.subtitle}</p></div><span className="period-chip"><ShieldCheck size={14}/> Platform-wide</span></div>
    {isLoading && <div className="admin-skeleton-grid" aria-label="Loading analytics"><div/><div/><div/><div/><div/><div/></div>}
    {error && <div className="data-error" role="alert">Could not load the platform data. Check the Supabase session and admin row-level security policies.</div>}
    {data && content}
  </>
}
