'use client'

import { useEffect, useMemo } from 'react'
import useSWR from 'swr'
import { Activity, CalendarCheck, CreditCard, Gauge, Zap } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '@/components/auth-provider'
import { getNotifications, getOwnerData } from '@/lib/data'
import { createClient } from '@/lib/supabase/client'
import { cairoDay } from '@/lib/utils'

const money = (value: number) => `EGP ${Math.round(value).toLocaleString('en-EG')}`
const dayKey = (date: Date) => cairoDay(date)

function greeting() {
  const hour = Number(new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hour12: false }))
  return hour < 5 ? 'Welcome back' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

export default function OwnerDashboardPage({ notify }: { notify: (message: string) => void }) {
  const { user } = useAuth()
  const key = user ? `owner-data:${user.id}` : null
  const { data, error, isLoading, mutate } = useSWR(key, () => getOwnerData(user!.id), { refreshInterval: 20000, revalidateOnFocus: true })
  const noticeKey = user ? `notifications:${user.id}` : null
  const { data: notifications = [], mutate: refreshNotifications } = useSWR(noticeKey, getNotifications)
  const stationIds = data?.stations.map((station) => station.id).join(',') || ''

  useEffect(() => {
    if (!user || !stationIds) return
    const client = createClient()
    const channel = client.channel(`owner-bookings-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => { void mutate(); void refreshNotifications() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, () => { void mutate() })
      .subscribe()
    return () => { void client.removeChannel(channel) }
  }, [user?.id, stationIds, mutate, refreshNotifications])

  const today = dayKey(new Date())
  const last30Start = new Date()
  last30Start.setDate(last30Start.getDate() - 29)
  last30Start.setHours(0, 0, 0, 0)
  const bookings = data?.bookings || []
  const payments = data?.payments || []
  const todayBookings = bookings.filter((booking) => booking.date === today && booking.status !== 'Cancelled')
  const chargingPayments = payments.filter((payment) => payment.kind === 'deposit' || payment.kind === 'balance')
  const last30Payments = chargingPayments.filter((payment) => new Date(payment.created_at) >= last30Start)
  const gross = last30Payments.reduce((sum, payment) => sum + Number(payment.amount_egp), 0)
  const fee = last30Payments.reduce((sum, payment) => sum + Number(payment.platform_fee_egp), 0)
  const net = last30Payments.reduce((sum, payment) => sum + Number(payment.owner_net_egp), 0)
  const last30Bookings = bookings.filter((booking) => new Date(`${booking.date}T00:00:00`) >= last30Start)
  const noShowCount = last30Bookings.filter((booking) => booking.status === 'No-show – released').length
  const considered = last30Bookings.filter((booking) => booking.status !== 'Cancelled').length
  const noShowRate = considered ? (noShowCount / considered) * 100 : 0
  const chargerCount = data?.stations.reduce((sum, station) => sum + station.chargers.length, 0) || 0
  const utilization = chargerCount ? Math.min(100, Math.round((todayBookings.length / (chargerCount * 28)) * 100)) : 0
  const revenueChart = useMemo(() => Array.from({ length: 30 }, (_, index) => {
    const date = new Date()
    date.setDate(date.getDate() - 29 + index)
    const key = dayKey(date)
    const daily = chargingPayments.filter((payment) => dayKey(new Date(payment.created_at)) === key)
    return { day: String(date.getDate()).padStart(2, '0'), gross: daily.reduce((sum, payment) => sum + Number(payment.amount_egp), 0), fee: daily.reduce((sum, payment) => sum + Number(payment.platform_fee_egp), 0) }
  }), [chargingPayments])
  const hoursChart = Array.from({ length: 16 }, (_, index) => {
    const hour = index + 6
    return { hour: `${String(hour).padStart(2, '0')}:00`, bookings: todayBookings.filter((booking) => Number(booking.slot.slice(0, 2)) === hour).length }
  })
  const activity = notifications.slice(0, 6)

  if (isLoading) return <div className="owner-skeleton" aria-label="Loading owner dashboard"><div/><div/><div/><div/><div/></div>
  if (error) return <div className="data-error" role="alert">Could not load station analytics. Verify that your profile owns active stations and RLS permits owner reads.</div>

  const netShare = gross ? Math.round((net / gross) * 100) : 0
  const axisTick = { fontSize: 12, fill: 'var(--text-3)' }
  const tooltipStyle = { borderRadius: 12, border: '1px solid var(--line)', boxShadow: 'var(--float)', fontSize: 13, padding: '8px 12px' }

  return <>
    <div className="page-heading-row"><div><h1>{greeting()}, <em>{user?.name.split(' ')[0]}.</em></h1><p className="page-subtitle">Live performance from your registered charging locations.</p></div><span className="period-chip"><span className="live-dot"/> Updating live</span></div>
    <div className="owner-kpis">
      <article className="owner-kpi owner-kpi-hero"><div className="owner-kpi-top"><span>Owner net, last 30 days</span><Zap size={18}/></div><strong>{money(net)}</strong><small>Your share after platform fees</small><div className="revenue-split"><div className="revenue-split-bar" role="img" aria-label={`You keep ${netShare}% of gross charging revenue`}><i style={{ width: `${netShare}%` }}/></div><dl><div><dt><i className="split-net"/>You keep</dt><dd>{netShare}%</dd></div><div><dt><i className="split-fee"/>Platform fee</dt><dd>{money(fee)}</dd></div></dl></div></article>
      <article className="panel owner-kpi"><div className="owner-kpi-top"><span>Gross charging</span><CreditCard size={17}/></div><strong>{money(gross)}</strong><small>Settled payments, last 30 days</small></article>
      <article className="panel owner-kpi"><div className="owner-kpi-top"><span>Today&apos;s bookings</span><CalendarCheck size={17}/></div><strong>{todayBookings.length}</strong><small>Across {data?.stations.length || 0} stations</small></article>
      <article className="panel owner-kpi"><div className="owner-kpi-top"><span>Charger utilization</span><Gauge size={17}/></div><strong>{utilization}%</strong><div className="owner-meter" role="img" aria-label={`${utilization}% of today's slots reserved`}><i style={{ width: `${utilization}%` }}/></div><small>Today&apos;s reservations vs open slots</small></article>
      <article className="panel owner-kpi"><div className="owner-kpi-top"><span>No-show rate</span><Activity size={17}/></div><strong>{noShowRate.toFixed(1)}%</strong><small>{noShowCount} released reservations, last 30 days</small></article>
    </div>
    <div className="owner-charts">
      <section className="panel owner-chart"><div className="section-heading"><div><h2>Charging payments</h2><p>Gross vs platform commission over the last 30 days, in EGP</p></div><span className="chart-legend"><span><i/> Gross</span><span><i className="legend-secondary"/> Fee</span></span></div><div className="owner-chart-body"><ResponsiveContainer width="100%" height={240}><AreaChart data={revenueChart} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}><defs><linearGradient id="ownerGross" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--jade)" stopOpacity={0.28}/><stop offset="100%" stopColor="var(--jade)" stopOpacity={0.02}/></linearGradient><linearGradient id="ownerFee" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--sky)" stopOpacity={0.22}/><stop offset="100%" stopColor="var(--sky)" stopOpacity={0.02}/></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--line-2)"/><XAxis dataKey="day" tickLine={false} axisLine={false} interval={4} tick={axisTick} dy={6}/><YAxis tickLine={false} axisLine={false} tick={axisTick} tickFormatter={(value) => Number(value) >= 1000 ? `${Number((Number(value) / 1000).toFixed(1))}k` : String(value)}/><Tooltip contentStyle={tooltipStyle} cursor={{ stroke: 'var(--line)' }} formatter={(value, name) => [money(Number(value)), name]}/><Area type="monotone" dataKey="gross" name="Gross" stroke="var(--jade)" strokeWidth={2.2} fill="url(#ownerGross)" activeDot={{ r: 4, strokeWidth: 0, fill: 'var(--jade)' }}/><Area type="monotone" dataKey="fee" name="Fee" stroke="var(--sky)" strokeWidth={1.8} fill="url(#ownerFee)" activeDot={{ r: 4, strokeWidth: 0, fill: 'var(--sky)' }}/></AreaChart></ResponsiveContainer></div></section>
      <section className="panel owner-chart"><div className="section-heading"><div><h2>Today by hour</h2><p>{todayBookings.length} reservations across {chargerCount} chargers</p></div></div><div className="owner-chart-body"><ResponsiveContainer width="100%" height={240}><BarChart data={hoursChart} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--line-2)"/><XAxis dataKey="hour" tickLine={false} axisLine={false} interval={2} tick={axisTick} dy={6}/><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={axisTick}/><Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'var(--surface-3)' }}/><Bar dataKey="bookings" name="Bookings" fill="var(--jade)" radius={[6, 6, 0, 0]} maxBarSize={22}/></BarChart></ResponsiveContainer></div></section>
    </div>
    <div className="owner-live-grid">
      <section className="panel owner-live-panel"><div className="section-heading"><div><h2><span className="live-dot"/> Live activity</h2><p>Booking events and station notifications</p></div><button className="quiet-button" onClick={() => { void mutate(); void refreshNotifications() }}>Refresh</button></div>{activity.length ? <div className="live-activity-list">{activity.map((item) => <article key={item.id} className={item.read ? '' : 'is-new'}><span className="activity-indicator"><Activity size={14}/></span><div><b>{item.message}</b><small>{new Date(item.created_at).toLocaleString()}</small></div><span className={item.read ? 'activity-read' : 'activity-new'}>{item.read ? 'Seen' : 'New'}</span></article>)}</div> : <div className="empty-panel">New bookings, cancellations, check-ins and completions will appear here.</div>}</section>
      <section className="panel owner-live-panel"><div className="section-heading"><div><h2>Today&apos;s charger schedule</h2><p>Reservations by station and charger, out of 28 half-hour slots</p></div><span className="subtle-pill">{today}</span></div><div className="owner-schedule">{data?.stations.map((station) => <div className="owner-schedule-station" key={station.id}><h3>{station.name}</h3>{station.chargers.map((charger) => { const scheduled = todayBookings.filter((booking) => booking.stationId === station.id && booking.chargerId === charger.id).sort((a, b) => a.slot.localeCompare(b.slot)); const load = Math.min(100, Math.round((scheduled.length / 28) * 100)); return <div className="owner-schedule-row" key={charger.id}><div className="owner-schedule-charger"><b>{charger.connectorType}</b><span>{charger.powerKw} kW</span></div><div className="owner-schedule-load"><div className="owner-meter" role="img" aria-label={`${scheduled.length} of 28 slots reserved`}><i style={{ width: `${load}%` }}/></div><span>{scheduled.length}/28</span></div><div className="owner-schedule-chips">{scheduled.length ? scheduled.map((booking) => <span className={`schedule-chip status-${booking.status.toLowerCase().replaceAll(' ', '-').replace('–', '')}`} key={booking.id}><b>{booking.slot}</b> {booking.status}</span>) : <small>No reservations yet</small>}</div></div>})}</div>)}</div></section>
    </div>
  </>
}
