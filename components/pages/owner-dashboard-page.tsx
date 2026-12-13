'use client'

import { useEffect, useMemo } from 'react'
import useSWR from 'swr'
import { Activity, ArrowDownRight, ArrowUpRight, CalendarCheck, CreditCard, Gauge, Radio, Zap } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '@/components/auth-provider'
import { getNotifications, getOwnerData } from '@/lib/data'
import { createClient } from '@/lib/supabase/client'
import { cairoDay } from '@/lib/utils'

const money = (value: number) => `EGP ${Math.round(value).toLocaleString('en-EG')}`
const dayKey = (date: Date) => cairoDay(date)

function greeting() {
  const hour = Number(new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hour12: false }))
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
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

  return <>
    <div className="page-heading-row"><div><div className="eyebrow"><span className="live-dot"/> PARTNER OVERVIEW</div><h1>{greeting()}, <em>{user?.name.split(' ')[0]}.</em></h1><p className="page-subtitle">Live performance from your registered charging locations.</p></div><span className="period-chip"><Radio size={14}/> Live · updates automatically</span></div>
    <div className="kpi-grid">
      <article className="panel kpi-card"><div className="kpi-top"><span>Today&apos;s bookings</span><CalendarCheck size={17}/></div><strong>{todayBookings.length}</strong><small>Across {data?.stations.length || 0} stations</small></article>
      <article className="panel kpi-card"><div className="kpi-top"><span>Gross charging · 30 days</span><CreditCard size={17}/></div><strong>{money(gross)}</strong><small>Settled charging payments</small></article>
      <article className="panel kpi-card"><div className="kpi-top"><span>Platform fee · 30 days</span><ArrowDownRight size={17}/></div><strong>{money(fee)}</strong><small>10% AUC EV commission</small></article>
      <article className="panel kpi-card"><div className="kpi-top"><span>Owner net · 30 days</span><Zap size={17}/></div><strong>{money(net)}</strong><small>After platform fees</small></article>
      <article className="panel kpi-card"><div className="kpi-top"><span>Charger utilization</span><Gauge size={17}/></div><strong>{utilization}%</strong><small>Today&apos;s reservations vs slots</small></article>
      <article className="panel kpi-card"><div className="kpi-top"><span>No-show rate · 30 days</span><Activity size={17}/></div><strong>{noShowRate.toFixed(1)}%</strong><small>{noShowCount} released reservations</small></article>
    </div>
    <div className="charts-grid">
      <section className="panel chart-card revenue-chart"><div className="section-heading"><div><h2>Charging payments</h2><p>Last 30 days · gross vs platform commission · EGP</p></div><span className="chart-legend"><i/> Gross <i className="legend-secondary"/> Fee</span></div><ResponsiveContainer width="100%" height={250}><AreaChart data={revenueChart}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4"/><XAxis dataKey="day" tickLine={false} axisLine={false} interval={4}/><YAxis tickLine={false} axisLine={false} tickFormatter={(value) => `${Math.round(Number(value) / 1000)}k`}/><Tooltip formatter={(value) => [money(Number(value)), '']}/><Area type="monotone" dataKey="gross" name="Gross" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.13}/><Area type="monotone" dataKey="fee" name="Fee" stroke="#4b79a1" fill="#4b79a1" fillOpacity={0.1}/></AreaChart></ResponsiveContainer></section>
      <section className="panel chart-card hourly-chart"><div className="section-heading"><div><h2>Today&apos;s schedule</h2><p>{todayBookings.length} reservations across {chargerCount} chargers</p></div><span className="subtle-pill">Live</span></div><ResponsiveContainer width="100%" height={250}><BarChart data={hoursChart}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4"/><XAxis dataKey="hour" tickLine={false} axisLine={false} interval={2}/><YAxis allowDecimals={false} tickLine={false} axisLine={false}/><Tooltip/><Bar dataKey="bookings" name="Bookings" fill="var(--chart-1)" radius={[4, 4, 0, 0]}/></BarChart></ResponsiveContainer></section>
    </div>
    <div className="owner-live-grid">
      <section className="panel owner-live-panel"><div className="section-heading"><div><h2><span className="live-dot"/> Live activity</h2><p>Booking events and station notifications</p></div><button className="quiet-button" onClick={() => { void mutate(); void refreshNotifications() }}>Refresh</button></div>{activity.length ? <div className="live-activity-list">{activity.map((item) => <article key={item.id}><span className="activity-indicator"><Activity size={14}/></span><div><b>{item.message}</b><small>{new Date(item.created_at).toLocaleString()}</small></div><span className={item.read ? 'activity-read' : 'activity-new'}>{item.read ? 'Seen' : 'New'}</span></article>)}</div> : <div className="empty-panel">New bookings, cancellations, check-ins and completions will appear here.</div>}</section>
      <section className="panel owner-live-panel"><div className="section-heading"><div><h2>Today&apos;s charger schedule</h2><p>Reservations grouped by station and charger</p></div><span className="subtle-pill">{today}</span></div>{data?.stations.map((station) => <div className="owner-schedule-station" key={station.id}><b>{station.name}</b>{station.chargers.map((charger) => { const scheduled = todayBookings.filter((booking) => booking.stationId === station.id && booking.chargerId === charger.id).sort((a, b) => a.slot.localeCompare(b.slot)); return <div className="owner-schedule-row" key={charger.id}><span>{charger.connectorType} · {charger.powerKw} kW</span><div>{scheduled.length ? scheduled.map((booking) => <span className={`schedule-chip status-${booking.status.toLowerCase().replaceAll(' ', '-').replace('–', '')}`} key={booking.id}>{booking.slot} · {booking.status}</span>) : <small>No reservations yet</small>}</div></div>})}</div>)}</section>
    </div>
  </>
}
