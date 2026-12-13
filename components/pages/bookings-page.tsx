'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BatteryCharging, CalendarDays, Car, Check, Clock3, Loader2, MapPin, Plug, Timer, X, Zap } from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { useDemo } from '@/components/demo-provider'
import { useToast } from '@/components/toaster'
import CheckoutDialog, { type PaymentReceipt } from '@/components/checkout-dialog'
import { paymentMethod } from '@/lib/utils'
import { payBookingBalance, releaseNoShow, updateBooking, cancelBooking } from '@/lib/data'
import type { Booking, BookingStatus } from '@/lib/mock-data'

type BookingTab = 'Upcoming' | 'Active' | 'Past'
const GRACE_MINUTES = 15
const PAST: BookingStatus[] = ['Completed', 'No-show – released', 'Cancelled']

/** One reservation as the driver sees it: consecutive 30-minute rows that share a reference. */
type Trip = { key: string; ref: string; rows: Booking[]; first: Booking; status: BookingStatus; date: string; start: string; end: string; kwh: number; total: number; deposit: number; due: number; paid: boolean; balanceMethod?: string | null }

function endOf(slot: string) {
  const [h, m] = slot.split(':').map(Number)
  const minutes = h * 60 + m + 30
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

function cairoMinutesSince(date: string, slot: string, now: number) {
  const cairoNow = Date.parse(new Date(now).toLocaleString('sv-SE', { timeZone: 'Africa/Cairo' }).replace(' ', 'T') + 'Z')
  return Math.floor((cairoNow - Date.parse(`${date}T${slot}:00Z`)) / 60000)
}

function graceNote(date: string, slot: string, now: number) {
  const minutes = cairoMinutesSince(date, slot, now)
  if (minutes < 0) {
    const until = -minutes
    if (until > 24 * 60) return null
    return { tone: 'calm', text: `Starts in ${until >= 60 ? `${Math.floor(until / 60)}h ${until % 60}m` : `${until} min`}` }
  }
  if (minutes < GRACE_MINUTES) return { tone: 'urgent', text: `Arrive within ${GRACE_MINUTES - minutes} min or the slot is released` }
  return { tone: 'urgent', text: 'Grace period over · releasing slot…' }
}

function statusClass(status: string) { return `status-${status.toLowerCase().replaceAll(' ', '-').replace('–', '')}` }

export default function BookingsPage(_props: { notify: (message: string) => void }) {
  const router = useRouter()
  const { user } = useAuth()
  const toast = useToast()
  const { bookings, stations, vehicles, loading, refresh } = useDemo()
  const [tab, setTab] = useState<BookingTab>('Upcoming')
  const [paying, setPaying] = useState<Trip | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [settled, setSettled] = useState(false)

  useEffect(() => {
    // Tick the grace countdown and pick up reservations the server released.
    const timer = window.setInterval(() => { setNow(Date.now()); void refresh() }, 20000)
    return () => window.clearInterval(timer)
  }, [refresh])

  const trips = useMemo(() => {
    const groups = new Map<string, Booking[]>()
    for (const booking of bookings) {
      if (booking.userId !== user?.id) continue
      const key = `${booking.bookingRef || booking.id}|${booking.date}|${booking.chargerId}`
      groups.set(key, [...(groups.get(key) || []), booking])
    }
    return [...groups.entries()].map(([key, rows]): Trip => {
      rows.sort((a, b) => a.slot.localeCompare(b.slot))
      const first = rows[0]
      const live = rows.find((row) => !PAST.includes(row.status))
      // Slots that were cancelled or released on their own are not billed.
      const billable = rows.filter((row) => row.status !== 'Cancelled' && row.status !== 'No-show – released')
      const billed = billable.length ? billable : rows
      const total = billed.reduce((sum, row) => sum + row.total, 0)
      const deposit = rows.reduce((sum, row) => sum + row.deposit, 0)
      const paid = billed.every((row) => row.paidBalance)
      return { key, ref: first.bookingRef || first.id.slice(0, 8), rows, first, status: (live || first).status, date: first.date, start: first.slot, end: endOf(rows[rows.length - 1].slot),
        kwh: billed.reduce((sum, row) => sum + row.kwh, 0), total, deposit, due: paid ? 0 : Math.max(0, total - deposit), paid, balanceMethod: first.paymentMethod }
    })
  }, [bookings, user?.id])

  const inTab = (trip: Trip, which: BookingTab) => which === 'Active' ? ['Checked-in', 'Charging'].includes(trip.status) : which === 'Past' ? PAST.includes(trip.status) : trip.status === 'Reserved'
  const visible = trips.filter((trip) => inTab(trip, tab)).sort((a, b) => tab === 'Past' ? `${b.date}${b.start}`.localeCompare(`${a.date}${a.start}`) : `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`))

  async function run(trip: Trip, action: () => Promise<unknown>, success: () => void, failure: string) {
    setBusyKey(trip.key)
    try { await action(); await refresh(); success() }
    catch { toast.error(failure) }
    finally { setBusyKey(null) }
  }

  const live = (trip: Trip) => trip.rows.filter((row) => !PAST.includes(row.status))

  const checkIn = (trip: Trip) => run(trip, () => Promise.all(live(trip).map((row) => updateBooking(row.id, 'Checked-in'))),
    () => { toast.success('Checked in', { description: 'Plug in your car, then tap Start charging.' }); setTab('Active') }, 'Could not check you in. Please try again.')
  const start = (trip: Trip) => run(trip, () => Promise.all(live(trip).map((row) => updateBooking(row.id, 'Charging'))),
    () => { toast.success('Charging started', { description: 'Tap Finish charging when you unplug to settle the balance.' }); setTab('Active') }, 'Could not start the session.')
  const cancel = (trip: Trip) => run(trip, () => Promise.all(live(trip).map((row) => cancelBooking(row.id))),
    () => toast.success('Booking cancelled', { description: 'The slot is free again for other drivers.' }), 'Could not cancel this booking.')
  const noShow = (trip: Trip) => {
    let promoted = false
    return run(trip, async () => { for (const row of live(trip)) if (await releaseNoShow(row.id)) promoted = true },
      () => toast.warning('Reservation released as a no-show', { description: promoted ? 'The first driver on the waitlist was given the slot.' : 'The slot is free again for other drivers.' }), 'Could not release this reservation.')
  }

  function finish(trip: Trip) {
    if (trip.due > 0) { setPaying(trip); return }
    void run(trip, () => Promise.all(live(trip).map((row) => updateBooking(row.id, 'Completed'))),
      () => { toast.success('Session complete', { description: 'Nothing left to pay. See you next time!' }); setTab('Past') }, 'Could not complete the session.')
  }

  async function settle(trip: Trip, receipt: PaymentReceipt) {
    const method = paymentMethod(receipt.method)
    try {
      for (const row of trip.rows) if (!row.paidBalance && row.status !== 'Cancelled' && row.status !== 'No-show – released') await payBookingBalance(row.id, user?.id || '', method)
    } catch {
      throw new Error('We could not record the payment, so nothing was charged. Please try again.')
    }
    setSettled(true)
    toast.success(method === 'cash' ? 'Cash payment confirmed' : 'Payment successful', { description: `EGP ${trip.due.toLocaleString()} · ${trip.ref} is complete.` })
    void refresh()
  }

  if (loading) return <div className="owner-skeleton" aria-label="Loading bookings"><div/><div/><div/></div>

  const counts = { Upcoming: 0, Active: 0, Past: 0 }
  trips.forEach((trip) => { (['Upcoming', 'Active', 'Past'] as const).forEach((which) => { if (inTab(trip, which)) counts[which]++ }) })
  const nextReserved = trips.filter((trip) => trip.status === 'Reserved').sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`))[0]

  return <>
    <div className="page-heading-row"><div><div className="eyebrow">YOUR CHARGING ACTIVITY</div><h1>My <em>bookings.</em></h1><p className="page-subtitle">Check in when you arrive, start charging, and pay the balance when you finish.</p></div>
      <button className="outline-button" disabled={!nextReserved || busyKey !== null} title="Demo: release your next reservation as if you never arrived" onClick={() => nextReserved && void noShow(nextReserved)}><Timer size={15}/> Simulate no-show</button></div>
    <div className="segmented" role="tablist">{(['Upcoming', 'Active', 'Past'] as const).map((item) => <button key={item} role="tab" aria-selected={tab === item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item}<span>{counts[item]}</span></button>)}</div>
    <div className="trip-list" key={tab}>{visible.slice(0, tab === 'Past' ? 40 : undefined).map((trip, index) => {
      const station = stations.find((item) => item.id === trip.first.stationId)
      const charger = station?.chargers.find((item) => item.id === trip.first.chargerId)
      const vehicle = vehicles.find((item) => item.id === (trip.first as Booking & { vehicleId?: string | null }).vehicleId)
      const busy = busyKey === trip.key
      const grace = trip.status === 'Reserved' ? graceNote(trip.date, trip.start, now) : null
      const day = new Date(`${trip.date}T12:00:00Z`)
      return <article className={`panel trip-card trip-${trip.status === 'Charging' ? 'charging' : 'idle'}`} key={trip.key} style={{ ['--i' as string]: Math.min(index, 8) }}>
        <div className="trip-date"><b>{day.getUTCDate()}</b><span>{day.toLocaleString('en', { month: 'short', timeZone: 'UTC' })}</span></div>
        <div className="trip-main">
          <div className="trip-title"><h2>{station?.name || 'Charging station'}</h2><span className={`status-chip ${statusClass(trip.status)}`}>{trip.status}</span>{trip.paid && trip.status === 'Completed' && <span className="status-chip status-paid"><Check size={11}/> Paid</span>}</div>
          <div className="trip-meta"><span><Clock3 size={14}/> {trip.start} – {trip.end}</span><span><Plug size={14}/> {charger ? `${charger.connectorType} · ${charger.powerKw} kW` : '—'}</span><span><BatteryCharging size={14}/> {Math.round(trip.kwh)} kWh</span>{vehicle && <span><Car size={14}/> {vehicle.make} {vehicle.model}</span>}<span><MapPin size={14}/> {station?.area || 'Cairo'}</span></div>
          {trip.status === 'Charging' && <div className="charge-progress" aria-label="Charging in progress"><i/><span><Zap size={13}/> Charging in progress</span></div>}
          {grace && <p className={`grace-note grace-${grace.tone}`}><Timer size={13}/> {grace.text}</p>}
          <span className="trip-ref">{trip.ref}{trip.rows.length > 1 ? ` · ${trip.rows.length} slots` : ''}</span>
        </div>
        <div className="trip-side">
          <div className="trip-price"><small>{trip.status === 'Completed' ? 'Total' : 'Estimated total'}</small><b>EGP {trip.total.toLocaleString()}</b><span>{trip.deposit ? `EGP ${trip.deposit} deposit paid` : 'No deposit'}{trip.due > 0 && !PAST.includes(trip.status) ? ` · EGP ${trip.due.toLocaleString()} due` : ''}</span></div>
          <div className="trip-actions">
            {trip.status === 'Reserved' && <><button className="quiet-button" disabled={busy} onClick={() => void cancel(trip)}><X size={14}/> Cancel</button><button className="primary-button" disabled={busy} onClick={() => void checkIn(trip)}>{busy ? <Loader2 size={14} className="spin"/> : <Check size={14}/>} I&apos;ve arrived</button></>}
            {trip.status === 'Checked-in' && <button className="primary-button" disabled={busy} onClick={() => void start(trip)}>{busy ? <Loader2 size={14} className="spin"/> : <Zap size={14}/>} Start charging</button>}
            {trip.status === 'Charging' && <button className="primary-button finish-button" disabled={busy} onClick={() => finish(trip)}>{busy ? <Loader2 size={14} className="spin"/> : null}{trip.due > 0 ? `Finish & pay EGP ${trip.due.toLocaleString()}` : 'Finish charging'}</button>}
            {trip.status === 'Completed' && trip.due > 0 && <button className="primary-button" onClick={() => setPaying(trip)}>Pay EGP {trip.due.toLocaleString()}</button>}
          </div>
        </div>
      </article>
    })}
      {visible.length === 0 && <div className="panel empty-state"><CalendarDays size={28}/><h2>No {tab.toLowerCase()} bookings</h2><p>{tab === 'Active' ? 'Check in to a reservation when you arrive at the station.' : tab === 'Past' ? 'Finished and cancelled sessions will show up here.' : 'Find a compatible charger and reserve a slot in seconds.'}</p>{tab === 'Upcoming' && <button className="primary-button" onClick={() => router.push('/chargers')}><MapPin size={15}/> Find a charger</button>}</div>}
      {tab === 'Past' && visible.length > 40 && <p className="list-footnote">Showing your 40 most recent sessions.</p>}
    </div>
    {paying && <CheckoutDialog amount={paying.due} title="Finish & pay" allowCash subtitle={`${stations.find((item) => item.id === paying.first.stationId)?.name || 'Charging session'} · ${paying.ref}`}
      lineItems={[{ label: 'Energy delivered', value: `${Math.round(paying.kwh)} kWh` }, { label: 'Session total', value: `EGP ${paying.total.toLocaleString()}` }, { label: 'Deposit already paid', value: `− EGP ${paying.deposit}` }]}
      onClose={() => { setPaying(null); if (settled) { setTab('Past'); setSettled(false) } }} onPaid={(receipt) => settle(paying, receipt)}/>}
  </>
}
