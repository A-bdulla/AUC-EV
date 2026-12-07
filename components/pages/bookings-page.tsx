'use client'

import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/components/auth-provider'
import { useDemo } from '@/components/demo-provider'
import CheckoutDialog, { type PaymentReceipt } from '@/components/checkout-dialog'
import { payBookingBalance, releaseNoShow, updateBooking, cancelBooking } from '@/lib/data'
import { CalendarDays, CarFront, Check, Clock3, MapPin, X } from 'lucide-react'

type BookingTab = 'Upcoming' | 'Active' | 'Past'
const GRACE_MINUTES = 15
function graceNote(date: string, slot: string, now: number) {
  // Compare wall-clock time in Cairo, where slots are defined.
  const cairoNow = Date.parse(new Date(now).toLocaleString('sv-SE', { timeZone: 'Africa/Cairo' }).replace(' ', 'T') + 'Z')
  const minutes = Math.floor((cairoNow - Date.parse(`${date}T${slot}:00Z`)) / 60000)
  if (minutes < 0) {
    const until = -minutes
    return until > 180 ? '' : `Starts in ${until >= 60 ? `${Math.floor(until / 60)}h ${until % 60}m` : `${until} min`}`
  }
  if (minutes < GRACE_MINUTES) return `Arrive within ${GRACE_MINUTES - minutes} min or the slot is released`
  return 'Grace period over · releasing slot…'
}
function paymentMethod(method: string): 'card' | 'wallet' | 'instapay' | 'cash' {
  const lower = method.toLowerCase()
  if (lower.includes('instapay')) return 'instapay'
  if (lower.includes('wallet') || lower.includes('vodafone')) return 'wallet'
  if (lower.includes('cash')) return 'cash'
  return 'card'
}

export default function BookingsPage({ notify }: { notify: (message: string) => void }) {
  const { user } = useAuth()
  const { bookings, stations, loading, refresh } = useDemo()
  const [tab, setTab] = useState<BookingTab>('Upcoming')
  const [paying, setPaying] = useState<{ id: string; amount: number } | null>(null)
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    // Tick the grace-period countdown and pick up auto-released reservations.
    const timer = window.setInterval(() => { setNow(Date.now()); void refresh() }, 20000)
    return () => window.clearInterval(timer)
  }, [refresh])
  const mine = useMemo(() => bookings.filter((booking) => booking.userId === user?.id), [bookings, user?.id])
  const visible = mine.filter((booking) => {
    if (tab === 'Active') return booking.status === 'Checked-in' || booking.status === 'Charging'
    if (tab === 'Past') return ['Completed', 'No-show – released', 'Cancelled'].includes(booking.status)
    return booking.status === 'Reserved'
  }).sort((a, b) => `${a.date}${a.slot}`.localeCompare(`${b.date}${b.slot}`))

  async function simulateNoShow(id: string) {
    setBusyId(id)
    try {
      const promoted = await releaseNoShow(id)
      await refresh()
      notify(promoted ? 'No-show released. The first waitlisted driver was promoted.' : 'No-show released and the slot is available again.')
    } catch {
      notify('Could not release this reservation. It may no longer be active.')
    } finally { setBusyId(null) }
  }

  async function updateStatus(id: string, status: 'Checked-in' | 'Charging' | 'Completed') {
    setBusyId(id)
    try {
      await updateBooking(id, status)
      await refresh()
      notify(status === 'Checked-in' ? 'Checked in. Your reservation is ready.' : status === 'Charging' ? 'Charging session started.' : 'Session completed.')
    } catch { notify('Could not update this booking status.') }
    finally { setBusyId(null) }
  }

  async function cancel(id: string) {
    setBusyId(id)
    try {
      await cancelBooking(id)
      await refresh()
      notify('Booking cancelled and the slot released.')
    } catch { notify('Could not cancel this booking.') }
    finally { setBusyId(null) }
  }

  async function completePayment(result: PaymentReceipt) {
    if (!paying || !user) return
    setBusyId(paying.id)
    try {
      const method = paymentMethod(result.method)
      await payBookingBalance(paying.id, user.id, method)
      setReceipt(result)
      setPaying(null)
      await refresh()
      notify(`Balance payment recorded · ${result.reference}`)
    } catch { notify('Could not record the balance payment. Please retry.') }
    finally { setBusyId(null) }
  }

  if (loading) return <div className="owner-skeleton" aria-label="Loading bookings"><div/><div/><div/></div>

  return <>
    <div className="page-heading-row"><div><div className="eyebrow">YOUR CHARGING ACTIVITY</div><h1>My <em>bookings.</em></h1><p className="page-subtitle">Manage reservations, check in and settle balances.</p></div><button className="outline-button" disabled={busyId !== null} onClick={() => { const next = mine.find((booking) => booking.status === 'Reserved'); if (next) void simulateNoShow(next.id); else notify('No reserved booking to simulate.') }}><Clock3 size={15}/> Simulate no-show</button></div>
    <div className="booking-tabs">{(['Upcoming', 'Active', 'Past'] as const).map((item) => <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item}<span>{mine.filter((booking) => item === 'Upcoming' ? booking.status === 'Reserved' : item === 'Active' ? booking.status === 'Checked-in' || booking.status === 'Charging' : ['Completed', 'No-show – released', 'Cancelled'].includes(booking.status)).length}</span></button>)}</div>
    <div className="booking-list">{visible.map((booking) => {
      const station = stations.find((item) => item.id === booking.stationId)
      const charger = station?.chargers.find((item) => item.id === booking.chargerId)
      const due = Math.max(0, booking.total - booking.deposit)
      const upcoming = booking.status === 'Reserved'
      return <article className="panel booking-card" key={booking.id}><div className="booking-card-main"><div className="booking-brand">{station?.brand.slice(0, 2).toUpperCase() || 'EV'}</div><div className="booking-summary"><div className="booking-title-row"><h2>{station?.name || 'Charging station'}</h2><span className={`status-chip status-${booking.status.toLowerCase().replaceAll(' ', '-').replace('–', '')}`}>{booking.status}</span>{booking.paidBalance && <span className="status-chip status-paid">Balance paid</span>}</div><p><MapPin size={14}/> {station?.address || 'Cairo'} · {charger?.connectorType || '—'} · {charger?.powerKw || 0} kW</p><div className="booking-details"><span><CalendarDays size={14}/> {booking.date}</span><span><Clock3 size={14}/> {booking.slot} · 30 min</span><span><CarFront size={14}/> {booking.kwh} kWh</span></div></div><div className="booking-price"><small>Estimated total</small><b>EGP {booking.total.toLocaleString()}</b><span>EGP {booking.deposit} deposit</span></div></div><div className="booking-card-footer"><span>{booking.bookingRef || booking.id}{upcoming && <small style={{ display: 'block', marginTop: 4, color: '#b4561a' }}>{graceNote(booking.date, booking.slot, now)}</small>}</span><div className="booking-actions">{upcoming && <><button className="outline-button" disabled={busyId === booking.id} onClick={() => void updateStatus(booking.id, 'Checked-in')}><Check size={14}/> I&apos;ve arrived</button><button className="quiet-button" disabled={busyId === booking.id} onClick={() => void cancel(booking.id)}><X size={14}/> Cancel</button><button className="danger-outline" disabled={busyId === booking.id} onClick={() => void simulateNoShow(booking.id)}>Simulate no-show</button></>}{booking.status === 'Checked-in' && <button className="primary-button" disabled={busyId === booking.id} onClick={() => void updateStatus(booking.id, 'Charging')}>Start charging</button>}{booking.status === 'Charging' && <button className="outline-button" disabled={busyId === booking.id} onClick={() => void updateStatus(booking.id, 'Completed')}>Finish charging</button>}{due > 0 && ['Completed', 'Charging'].includes(booking.status) && !booking.paidBalance && <button className="primary-button" onClick={() => setPaying({ id: booking.id, amount: due })}>Pay balance · EGP {due}</button>}</div></div></article>
    })}{visible.length === 0 && <div className="panel empty-panel">No {tab.toLowerCase()} bookings yet. Find a charger to make your next reservation.</div>}</div>
    {receipt && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setReceipt(null) }}><section className="checkout-modal receipt-modal" role="dialog" aria-modal="true" aria-labelledby="receipt-heading"><div className="receipt-success"><span><Check size={22}/></span><div className="eyebrow">PAYMENT RECEIPT</div><h2 id="receipt-heading">Payment received</h2><p>Your mock payment is recorded.</p></div><div className="receipt-lines"><div><span>Amount</span><b>EGP {receipt.amount}</b></div><div><span>Method</span><b>{receipt.method}</b></div><div><span>Date</span><b>{receipt.date}</b></div><div><span>Reference</span><b>{receipt.reference}</b></div></div><button className="primary-button login-submit" onClick={() => setReceipt(null)}>Done</button></section></div>}
    {paying && <CheckoutDialog amount={paying.amount} title="Pay booking balance" allowCash onClose={() => setPaying(null)} onPaid={(result) => void completePayment(result)}/>}
  </>
}
