'use client'

import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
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
const initials = (name: string) => name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

/* shared recharts styling, in design tokens */
const axisTick = { fill: 'var(--text-3)', fontSize: 12 }
const tooltipStyle = { borderRadius: 12, border: '1px solid var(--line)', boxShadow: 'var(--float)', fontSize: 13, padding: '8px 12px' }
const tooltipLabelStyle = { color: 'var(--ink)', fontWeight: 650, marginBottom: 4 }
const legendStyle = { fontSize: 13, paddingTop: 8 }

function Metric({ label, value, note, icon: Icon, tone, children }: { label: string; value: string; note: string; icon: typeof Activity; tone?: 'hero' | 'plain'; children?: ReactNode }) {
  return <article className={`${tone === 'plain' ? '' : 'panel '}admin-metric${tone ? ` admin-metric-${tone}` : ''}`}>
    <div className="admin-metric-head"><small>{label}</small><span className="admin-metric-icon"><Icon size={16}/></span></div>
    <strong>{value}</strong>
    <span className="admin-metric-note">{note}</span>
    {children}
  </article>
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
  const platformRevenue = subscriptionRevenue + commission
  const commissionShare = platformRevenue ? (commission / platformRevenue) * 100 : 0
  const recentBookings = data.bookings.filter((booking) => new Date(`${booking.date}T00:00:00`) >= recentStart)
  const noShowCount = recentBookings.filter((booking) => booking.status === 'No-show – released').length
  const countedBookings = recentBookings.filter((booking) => booking.status !== 'Cancelled').length
  const noShowRate = countedBookings ? (noShowCount / countedBookings) * 100 : 0
  const drivers = data.profiles.filter((profile) => profile.role === 'driver').length
  const owners = data.profiles.filter((profile) => profile.role === 'owner').length
  const pastDueSubs = data.subscriptions.filter((subscription) => subscription.status === 'past_due').length
  const cancelledSubs = data.subscriptions.filter((subscription) => subscription.status === 'cancelled').length
  const subscribedStationIds = new Set(data.subscriptions.map((subscription) => subscription.station_id))
  const noSubStations = data.stations.filter((station) => !subscribedStationIds.has(station.id)).length
  const subscriptionCoverage = data.stations.length ? Math.min(100, (activeSubscriptions.length / data.stations.length) * 100) : 0
  // group once by Cairo day (same result as filtering per day, without 30x re-parsing every payment)
  const paymentsByDay = new Map<string, DbPayment[]>()
  data.payments.forEach((payment) => {
    const key = cairoDay(new Date(payment.created_at))
    paymentsByDay.set(key, [...(paymentsByDay.get(key) || []), payment])
  })
  const bookingsByDay = new Map<string, Booking[]>()
  data.bookings.forEach((booking) => bookingsByDay.set(booking.date, [...(bookingsByDay.get(booking.date) || []), booking]))
  const revenueDays = Array.from({ length: 30 }, (_, index) => {
    const day = new Date(recentStart)
    day.setDate(recentStart.getDate() + index)
    const key = cairoDay(day)
    const payments = paymentsByDay.get(key) || []
    const dayBookings = bookingsByDay.get(key) || []
    const noShows = dayBookings.filter((booking) => booking.status === 'No-show – released').length
    return {
      day: shortDate(key),
      commission: payments.filter((payment) => payment.kind === 'deposit' || payment.kind === 'balance').reduce((sum, payment) => sum + Number(payment.platform_fee_egp || 0), 0),
      subscriptions: payments.filter((payment) => payment.kind === 'subscription').reduce((sum, payment) => sum + Number(payment.amount_egp), 0),
      bookings: dayBookings.length,
      noShows,
      served: dayBookings.length - noShows,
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
  const stationRevenue = data.stations.map((station) => ({
    id: station.id,
    station: station.name,
    area: station.area,
    revenue: data.payments.filter((payment) => payment.station_id === station.id && new Date(payment.created_at) >= recentStart).reduce((sum, payment) => sum + Number(payment.amount_egp), 0),
  })).sort((a, b) => b.revenue - a.revenue)
  const revenueByStation = stationRevenue.slice(0, 10)
  const stationRevenueTotal = stationRevenue.reduce((sum, item) => sum + item.revenue, 0)
  const topStationRevenue = revenueByStation[0]?.revenue || 0

  return <>
    <div className="admin-kpis">
      <Metric tone="hero" label="Platform revenue, last 30 days" value={currency(platformRevenue)} note="Charging commission plus listing subscriptions" icon={CreditCard}>
        <div className="admin-revenue-split">
          <div className="admin-split-bar" role="img" aria-label={`${commissionShare.toFixed(0)}% commission, ${(100 - commissionShare).toFixed(0)}% subscriptions`}>
            <i className="split-commission" style={{ width: `${commissionShare}%` }}/>
            <i className="split-subscriptions" style={{ width: `${100 - commissionShare}%` }}/>
          </div>
          <dl>
            <div><dt><i className="split-commission"/>Charging commission</dt><dd>{currency(commission)}</dd></div>
            <div><dt><i className="split-subscriptions"/>Subscriptions</dt><dd>{currency(subscriptionRevenue)}</dd></div>
          </dl>
        </div>
      </Metric>
      <Metric label="Bookings, last 30 days" value={recentBookings.length.toLocaleString()} note={`${noShowRate.toFixed(1)}% no-show rate`} icon={CalendarDays}/>
      <Metric label="Active subscriptions" value={String(activeSubscriptions.length)} note={`of ${data.stations.length} stations · ${currency(mrr)} monthly${pastDueSubs || cancelledSubs || noSubStations ? ` · ${[pastDueSubs && `${pastDueSubs} past due`, cancelledSubs && `${cancelledSubs} cancelled`, noSubStations && `${noSubStations} none`].filter(Boolean).join(', ')}` : ''}`} icon={ShieldCheck}>
        <div className="admin-meter" role="img" aria-label={`${subscriptionCoverage.toFixed(0)}% of stations subscribed`}><i style={{ width: `${subscriptionCoverage}%` }}/></div>
      </Metric>
      <div className="panel admin-kpi-strip">
        <Metric tone="plain" label="Active stations" value={String(activeStations)} note={`${pendingStations} awaiting review`} icon={Building2}/>
        <Metric tone="plain" label="Total chargers" value={String(data.stations.reduce((sum, station) => sum + station.chargers.length, 0))} note="Across all locations" icon={Zap}/>
        <Metric tone="plain" label="Registered users" value={String(drivers + owners)} note={`${drivers} drivers, ${owners} owners`} icon={Users}/>
      </div>
    </div>
    <div className="admin-charts-grid">
      <section className="panel chart-panel admin-chart-wide">
        <div className="chart-heading"><div><h2>Platform revenue</h2><p>Daily, last 30 days, in EGP</p></div></div>
        <div className="admin-chart-body admin-chart-fill"><ResponsiveContainer width="100%" height="100%" minHeight={270}><AreaChart data={revenueDays} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id="adminFillJade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--jade)" stopOpacity={0.32}/><stop offset="100%" stopColor="var(--jade)" stopOpacity={0.04}/></linearGradient>
            <linearGradient id="adminFillSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--sky)" stopOpacity={0.26}/><stop offset="100%" stopColor="var(--sky)" stopOpacity={0.04}/></linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--line-2)"/>
          <XAxis dataKey="day" tickLine={false} axisLine={false} interval={4} tick={axisTick} dy={6}/>
          <YAxis tickLine={false} axisLine={false} tick={axisTick} width={56}/>
          <Tooltip formatter={(value) => currency(Number(value))} contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} cursor={{ stroke: 'var(--line)', strokeWidth: 1 }}/>
          <Legend iconType="circle" iconSize={8} wrapperStyle={legendStyle}/>
          <Area type="monotone" dataKey="commission" name="Charging commission" stackId="revenue" stroke="var(--jade)" strokeWidth={2} fill="url(#adminFillJade)"/>
          <Area type="monotone" dataKey="subscriptions" name="Subscriptions" stackId="revenue" stroke="var(--sky)" strokeWidth={2} fill="url(#adminFillSky)"/>
        </AreaChart></ResponsiveContainer></div>
      </section>
      <section className="panel chart-panel admin-share-panel">
        <div className="chart-heading"><div><h2>Revenue by station</h2><p>Top 10 by payments, last 30 days</p></div></div>
        {revenueByStation.length === 0 ? <EmptyState label="No station revenue yet."/> : <ol className="admin-share-list">
          {revenueByStation.map((item) => <li key={item.id}>
            <div className="admin-share-row"><span title={`${item.station}, ${item.area}`}>{item.station}</span><small>{stationRevenueTotal ? ((item.revenue / stationRevenueTotal) * 100).toFixed(1) : '0.0'}%</small><b>{currency(item.revenue)}</b></div>
            <div className="admin-meter"><i style={{ width: `${topStationRevenue ? (item.revenue / topStationRevenue) * 100 : 0}%` }}/></div>
          </li>)}
        </ol>}
      </section>
      <section className="panel chart-panel admin-chart-wide">
        <div className="chart-heading"><div><h2>Bookings per day</h2><p>Reservations in the last 30 days, with no-shows</p></div></div>
        <div className="admin-chart-body"><ResponsiveContainer width="100%" height={250}><BarChart data={revenueDays} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line-2)"/>
          <XAxis dataKey="day" tickLine={false} axisLine={false} interval={4} tick={axisTick} dy={6}/>
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={axisTick} width={56}/>
          <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: 'var(--surface-3)' }}/>
          <Legend iconType="circle" iconSize={8} wrapperStyle={legendStyle}/>
          <Bar dataKey="served" name="Bookings" stackId="day" fill="var(--jade)" maxBarSize={18}/>
          <Bar dataKey="noShows" name="No-shows" stackId="day" fill="var(--amber)" radius={[4, 4, 0, 0]} maxBarSize={18}/>
        </BarChart></ResponsiveContainer></div>
      </section>
      <section className="panel chart-panel">
        <div className="chart-heading"><div><h2>Bookings by area</h2><p>All time, across the network</p></div></div>
        <div className="admin-chart-body"><ResponsiveContainer width="100%" height={250}><BarChart data={bookingsByArea} layout="vertical" margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke="var(--line-2)"/>
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={axisTick}/>
          <YAxis type="category" dataKey="area" width={104} tickLine={false} axisLine={false} tick={{ ...axisTick, fill: 'var(--text-2)' }}/>
          <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} cursor={{ fill: 'var(--surface-3)' }}/>
          <Bar dataKey="bookings" name="Bookings" fill="var(--sky)" radius={[0, 4, 4, 0]} maxBarSize={18}/>
        </BarChart></ResponsiveContainer></div>
      </section>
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
      notify(status === 'active' ? `${station.name} ${station.status === 'pending' ? 'approved' : 'reactivated'}.` : station.status === 'pending' ? `${station.name} rejected. The owner has been notified.` : `${station.name} suspended.`)
    } catch {
      notify('Could not update station status. Check your admin permissions and retry.')
    } finally {
      setSaving(null)
    }
  }
  return <>
    <section className="panel admin-map-panel">
      <div className="section-heading"><div><h2>All network locations</h2><p>Each marker is coloured by station status.</p></div><div className="map-status-key"><span><i className="status-active-dot"/> Active</span><span><i className="status-pending-dot"/> Pending</span><span><i className="status-suspended-dot"/> Suspended</span></div></div>
      <div className="admin-network-map"><NetworkMap stations={stations} center={[30.0193, 31.5009]} colorByStatus/></div>
    </section>
    <section className="panel admin-table-panel">
      <div className="section-heading"><div><h2>Stations</h2><p>{stations.length} locations across the network. Bookings and revenue cover the last 30 days.</p></div><label className="admin-search search-box"><Search size={16}/><input aria-label="Search stations" placeholder="Search stations or areas" value={query} onChange={(event) => setQuery(event.target.value)}/></label></div>
      <div className="table-scroll"><table className="admin-stations-table"><thead><tr><th>Location</th><th>Owner</th><th className="num">Chargers</th><th>Plan</th><th className="num">Bookings</th><th className="num">Revenue</th><th className="actions">Status and action</th></tr></thead><tbody>{stations.map((station) => {
        const subscription = data.subscriptions.find((item) => item.station_id === station.id)
        const plan = data.plans.find((item: any) => item.id === subscription?.plan_id)
        const since = Date.now() - 30 * 86400000
        const bookings = data.bookings.filter((booking) => booking.stationId === station.id && new Date(`${booking.date}T00:00:00`).getTime() >= since)
        const revenue = data.payments.filter((payment) => payment.station_id === station.id && new Date(payment.created_at).getTime() >= since).reduce((sum, payment) => sum + Number(payment.amount_egp), 0)
        return <tr key={station.id}>
          <td><b>{station.name}</b><small>{station.brand}, {station.area}</small></td>
          <td>{ownerName(station.ownerId)}</td>
          <td className="num">{station.chargers.length}</td>
          <td className="admin-plan-cell"><span className={plan ? '' : 'admin-muted'}>{plan?.name || 'No plan'}</span><small className={`admin-sub-state sub-${subscription?.status || 'none'}`}><i/>{subscription ? subscription.status.replace('_', ' ') : 'Not subscribed'}</small></td>
          <td className="num">{bookings.length}</td>
          <td className="num">{currency(revenue)}</td>
          <td className="actions"><div className="admin-row-actions"><span className={`status-chip status-${station.status}`}>{station.status}</span>{station.status === 'pending' ? <><button className="small-action-button" disabled={saving === station.id} onClick={() => changeStatus(station, 'active')}>Approve</button><button className="small-action-button danger" disabled={saving === station.id} onClick={() => changeStatus(station, 'suspended')}>Reject</button></> : station.status === 'active' ? <button className="small-action-button danger" disabled={saving === station.id} onClick={() => changeStatus(station, 'suspended')}>Suspend</button> : <button className="small-action-button" disabled={saving === station.id} onClick={() => changeStatus(station, 'active')}>Reactivate</button>}</div></td>
        </tr>
      })}</tbody></table>{stations.length === 0 && <EmptyState label="No stations match this search."/>}</div>
    </section>
  </>
}

function Subscriptions({ data }: { data: AdminData }) {
  const [filter, setFilter] = useState('all')
  const plans = data.plans as { id: string; name: string }[]
  const rows = data.subscriptions.filter((subscription) => filter === 'all' || subscription.status === filter)
  const active = data.subscriptions.filter((subscription) => subscription.status === 'active')
  const mrr = active.reduce((sum, subscription) => sum + Number(subscription.monthly_price_egp), 0)
  const planMix = plans.map((plan) => {
    const planRows = active.filter((subscription) => subscription.plan_id === plan.id)
    return { id: plan.id, name: plan.name, count: planRows.length, mrr: planRows.reduce((sum, subscription) => sum + Number(subscription.monthly_price_egp), 0) }
  })
  return <>
    <div className="admin-summary-cards">
      <Metric label="Active MRR" value={currency(mrr)} note="Current contracted monthly value" icon={CreditCard}/>
      <Metric label="Active plans" value={String(active.length)} note="Recurring subscriptions" icon={ShieldCheck}/>
      <Metric label="Past due" value={String(data.subscriptions.filter((item) => item.status === 'past_due').length)} note="Require follow-up" icon={Activity}/>
      <article className="panel admin-plan-mix">
        <div className="admin-metric-head"><small>Plan mix</small><span className="admin-muted">{active.length} active</span></div>
        <ul>{planMix.map((plan) => <li key={plan.id}>
          <div className="admin-share-row"><span>{plan.name}</span><b>{plan.count}<small>{currency(plan.mrr)}</small></b></div>
          <div className="admin-meter"><i style={{ width: `${active.length ? (plan.count / active.length) * 100 : 0}%` }}/></div>
        </li>)}</ul>
      </article>
    </div>
    <section className="panel admin-table-panel">
      <div className="section-heading"><div><h2>Network subscriptions</h2><p>{rows.length} subscription records</p></div><label className="filter-select-label">Status<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="past_due">Past due</option><option value="cancelled">Cancelled</option></select></label></div>
      <div className="table-scroll"><table><thead><tr><th>Station</th><th>Plan</th><th>Status</th><th className="num">Monthly price</th><th className="num">Started</th><th className="num">Renews</th></tr></thead><tbody>{rows.map((subscription) => <tr key={subscription.id}><td><b>{data.stations.find((station) => station.id === subscription.station_id)?.name || subscription.station_id}</b></td><td>{plans.find((plan) => plan.id === subscription.plan_id)?.name || subscription.plan_id}</td><td><span className={`status-chip status-${subscription.status}`}>{subscription.status.replace('_', ' ')}</span></td><td className="num">{currency(Number(subscription.monthly_price_egp))}</td><td className="num">{shortDate(subscription.started_at)}</td><td className="num">{shortDate(subscription.renews_at)}</td></tr>)}</tbody></table>{rows.length === 0 && <EmptyState label="No subscriptions match this filter."/>}</div>
    </section>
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
  return <section className="panel admin-table-panel">
    <div className="section-heading"><div><h2>Network bookings</h2><p>{rows.length.toLocaleString()} matching of {data.bookingCount.toLocaleString()} total bookings</p></div><label className="admin-search search-box"><Search size={16}/><input aria-label="Search bookings" placeholder="Search station, driver, reference" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }}/></label></div>
    <div className="table-scroll"><table><thead><tr><th>Reference</th><th>Date and slot</th><th>Station</th><th>Driver</th><th>Status</th><th className="num">Total</th></tr></thead><tbody>{visibleRows.map((booking) => <tr key={booking.id}><td><b className="admin-ref">{booking.bookingRef}</b></td><td className="admin-date-cell">{booking.date}<span>{booking.slot}</span></td><td>{data.stations.find((station) => station.id === booking.stationId)?.name || booking.stationId}</td><td>{data.profiles.find((profile) => profile.id === booking.userId)?.full_name || booking.userId.slice(0, 8)}</td><td><span className={`status-chip status-${booking.status.toLowerCase().replaceAll(' ', '-').replace('–', '')}`}>{booking.status}</span></td><td className="num">{currency(booking.total)}</td></tr>)}</tbody></table>{rows.length === 0 && <EmptyState label="No bookings match this search."/>}</div>
    <div className="admin-pager"><small>Page <b>{currentPage + 1}</b> of {pageCount}, showing {visibleRows.length} of {rows.length.toLocaleString()} matching bookings</small><div className="admin-row-actions"><button className="outline-button" disabled={currentPage === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</button><button className="outline-button" disabled={currentPage >= pageCount - 1} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}>Next</button></div></div>
  </section>
}

function UsersTable({ data }: { data: AdminData }) {
  const [filter, setFilter] = useState('all')
  const profiles = data.profiles.filter((profile) => filter === 'all' || profile.role === filter)
  return <section className="panel admin-table-panel">
    <div className="section-heading"><div><h2>Platform users</h2><p>{profiles.length} profiles</p></div><label className="filter-select-label">Role<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All roles</option><option value="driver">Drivers</option><option value="owner">Owners</option><option value="admin">Admins</option><option value="staff">Staff</option></select></label></div>
    <div className="table-scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th className="num">Joined</th></tr></thead><tbody>{profiles.map((profile) => <tr key={profile.id}><td><span className="admin-user-cell"><i aria-hidden="true">{initials(profile.full_name || '?')}</i><b>{profile.full_name}</b></span></td><td>{profile.email}</td><td className="admin-phone">{profile.phone || <span className="admin-muted">None</span>}</td><td><span className={`status-chip status-${profile.role}`}>{profile.role}</span></td><td className="num">{profile.created_at ? shortDate(profile.created_at) : '—'}</td></tr>)}</tbody></table>{profiles.length === 0 && <EmptyState label="No profiles match this filter."/>}</div>
  </section>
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

  return <div className={`admin-screen admin-${currentSection}`}>
    <div className="page-heading-row"><div><h1>{page.title}</h1><p className="page-subtitle">{page.subtitle}</p></div><span className="period-chip"><ShieldCheck size={14}/> Platform-wide</span></div>
    {isLoading && <div className="admin-skeleton-grid" aria-label="Loading analytics"><div/><div/><div/><div/><div/><div/></div>}
    {error && <div className="data-error" role="alert">Could not load the platform data. Check the Supabase session and admin row-level security policies.</div>}
    {data && content}
  </div>
}
