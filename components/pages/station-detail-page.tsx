'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import useSWR from 'swr'
import { ArrowLeft, CalendarDays, Check, Clock3, MapPin, Zap } from 'lucide-react'
import { useDemo } from '@/components/demo-provider'
import { useAuth } from '@/components/auth-provider'
import CheckoutDialog, { type PaymentReceipt } from '@/components/checkout-dialog'
import { createBookings, getBookedSlots, joinWaitlist, recordPayment } from '@/lib/data'
import { createClient } from '@/lib/supabase/client'
import type { BookingInput } from '@/lib/data'

const slots = Array.from({ length: 30 }, (_, index) => `${String(6 + Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`)

function paymentMethod(method: string): 'card' | 'wallet' | 'instapay' | 'cash' {
  const lower = method.toLowerCase()
  if (lower.includes('instapay')) return 'instapay'
  if (lower.includes('wallet') || lower.includes('vodafone')) return 'wallet'
  if (lower.includes('cash')) return 'cash'
  return 'card'
}

export default function StationDetailPage({ notify }: { notify: (message: string) => void }) {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { stations, vehicles, loading, refresh } = useDemo()
  const { user } = useAuth()
  const station = stations.find((item) => item.id === params.id)
  const [chargerId, setChargerId] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [selected, setSelected] = useState<string[]>([])
  const [vehicleId, setVehicleId] = useState('')
  const [balance, setBalance] = useState<'in_app' | 'at_station'>('in_app')
  const [checkout, setCheckout] = useState(false)
  const [confirmed, setConfirmed] = useState('')
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null)
  const [waitlistCandidate, setWaitlistCandidate] = useState<{ chargerId: string; date: string; slot: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const currentVehicle = vehicles.find((vehicle) => vehicle.id === vehicleId) || vehicles[0]
  const charger = station?.chargers.find((item) => item.id === chargerId) || station?.chargers.find((item) => item.online && item.connectorType === currentVehicle?.connectorType) || station?.chargers[0]
  const slotKey = station ? `booked-slots:${station.id}:${date}` : null
  const { data: bookedSlots = [], mutate: refreshBookedSlots } = useSWR(slotKey, () => getBookedSlots(station!.id, date), { revalidateOnFocus: true })

  useEffect(() => {
    if (!station || !user) return
    const client = createClient()
    const channel = client.channel(`station-bookings-${station.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `station_id=eq.${station.id}` }, () => { void refreshBookedSlots(); void refresh() })
      .subscribe()
    return () => { void client.removeChannel(channel) }
  }, [station?.id, user?.id, refreshBookedSlots, refresh])

  const locked = (selectedChargerId: string, slot: string) => bookedSlots.some((booking) => booking.chargerId === selectedChargerId && booking.slot === slot)
  const isPast = (slot: string) => date === new Date().toISOString().slice(0, 10) && slot <= new Date().toTimeString().slice(0, 5)

  function toggleSlot(slot: string) {
    if (!charger) return
    if (locked(charger.id, slot)) { setWaitlistCandidate({ chargerId: charger.id, date, slot }); return }
    if (isPast(slot)) return
    const next = selected.includes(slot) ? selected.filter((item) => item !== slot) : [...selected, slot].sort()
    if (next.length > 4) { notify('Choose one to four consecutive 30-minute slots.'); return }
    if (next.length > 1) {
      const indexes = next.map((item) => slots.indexOf(item))
      if (Math.max(...indexes) - Math.min(...indexes) !== next.length - 1) { notify('Choose consecutive time slots.'); return }
    }
    setSelected(next)
  }

  async function addWaitlist(candidate = waitlistCandidate) {
    if (!candidate || !station || !user) return
    try {
      await joinWaitlist({ stationId: station.id, chargerId: candidate.chargerId, date: candidate.date, slot: candidate.slot, userId: user.id })
      setWaitlistCandidate(null)
      notify(`You joined the waitlist for ${candidate.slot}. We will notify you if it opens.`)
    } catch {
      notify('Could not join the waitlist. You may already be on this slot list.')
    }
  }

  function openCheckout() {
    if (!station || !charger || !currentVehicle || selected.length === 0) { notify('Choose an available charger, vehicle and time slot first.'); return }
    if (!charger.online || currentVehicle.connectorType !== charger.connectorType) { notify('Choose a compatible online charger for your vehicle.'); return }
    const newlyLocked = selected.find((slot) => locked(charger.id, slot))
    if (newlyLocked) { setWaitlistCandidate({ chargerId: charger.id, date, slot: newlyLocked }); notify('Someone just booked this slot — join the waitlist?'); return }
    setCheckout(true)
  }

  async function completePayment(paid: PaymentReceipt) {
    if (!station || !charger || !user || !currentVehicle || submitting) return
    setSubmitting(true)
    const reference = `AUC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
    const total = Math.round(Math.min(25 * selected.length, currentVehicle.batteryKwh * 0.8) * charger.pricePerKwh)
    const totalKwh = Math.round(Math.min(25 * selected.length, currentVehicle.batteryKwh * 0.8))
    const inputs: BookingInput[] = selected.map((slot, index) => ({
      stationId: station.id,
      chargerId: charger.id,
      driverId: user.id,
      vehicleId: currentVehicle.id,
      date,
      slot,
      kwh: Math.max(1, Math.round(totalKwh / selected.length)),
      totalEgp: Math.round(total / selected.length),
      depositEgp: index === 0 ? 50 : 0,
      balanceMethod: balance,
      bookingRef: reference,
    }))
    try {
      const created = await createBookings(inputs)
      setReceipt(paid)
      setConfirmed(reference)
      setCheckout(false)
      setSelected([])
      setWaitlistCandidate(null)
      let depositRecorded = true
      try {
        await recordPayment({ reference: paid.reference, bookingId: created[0]?.id, stationId: station.id, payerId: user.id, kind: 'deposit', method: paymentMethod(paid.method), amountEgp: 50 })
      } catch {
        depositRecorded = false
      }
      await Promise.all([refreshBookedSlots(), refresh()])
      notify(depositRecorded ? `Booking confirmed · ${reference}` : 'Booking confirmed, but the deposit receipt could not be recorded. Please contact AUC EV support.')
    } catch (error) {
      const code = (error as Error & { code?: string }).code
      setCheckout(false)
      if (code === '23505') {
        const latestSlots = await refreshBookedSlots()
        const collidedSlot = selected.find((slot) => latestSlots?.some((entry) => entry.chargerId === charger.id && entry.slot === slot)) || selected[0]
        setWaitlistCandidate({ chargerId: charger.id, date, slot: collidedSlot })
        notify('Someone just booked this slot — join the waitlist?')
      } else {
        notify('We could not complete that booking. Please try again.')
        await refreshBookedSlots()
      }
    } finally { setSubmitting(false) }
  }

  if (loading && !station) return <div className="owner-skeleton" aria-label="Loading station"><div/><div/><div/></div>
  if (!station) return <div className="empty-panel">Station not found or unavailable. <button className="text-button" onClick={() => router.push('/chargers')}>Browse chargers</button></div>
  if (!currentVehicle) return <div className="empty-panel">Add a vehicle before booking a compatible charger. <button className="text-button" onClick={() => router.push('/vehicles')}>Add vehicle</button></div>

  return <>
    <button className="back-link" onClick={() => router.push('/chargers')}><ArrowLeft size={16}/> Back to chargers</button>
    <div className="detail-hero"><div className="detail-brand">{station.brand.slice(0, 2).toUpperCase()}</div><div><span className="eyebrow">{station.brand} · {station.area}</span><h1>{station.name}</h1><p>{station.address} · {station.hours}</p></div><span className="availability available"><i/> Open now</span></div>
    {confirmed && <div className="confirmed-banner"><Check size={18}/><div><b>Booking confirmed</b><span>Reference {confirmed} · Deposit EGP 50 paid</span></div><button className="text-button" onClick={() => router.push('/bookings')}>View booking</button></div>}
    {receipt && <section className="panel receipt-panel"><div><span className="eyebrow">MOCK PAYMENT RECEIPT</span><h2>EGP {receipt.amount} · {receipt.method}</h2><p>{receipt.date} · Ref {receipt.reference}</p></div><Check size={20}/></section>}
    <div className="detail-columns"><section className="panel charger-panel"><div className="section-heading"><div><h2>Choose a charger</h2><p>Compatibility and availability update live.</p></div><span className="subtle-pill">{station.chargers.length} chargers</span></div>
      {station.chargers.map((item) => <button key={item.id} disabled={!item.online} onClick={() => { setChargerId(item.id); setSelected([]) }} className={`charger-option ${charger?.id === item.id ? 'charger-selected' : ''} ${!item.online ? 'disabled-option' : ''}`}><div className="charger-symbol"><Zap size={18}/></div><div className="charger-main"><b>{item.connectorType}</b><span>{item.powerKw} kW · {item.powerKw >= 50 ? 'DC fast' : 'AC'} · {currentVehicle.connectorType === item.connectorType ? 'Compatible' : `Not compatible with ${currentVehicle.model}`}</span></div><div className="charger-rate"><b>EGP {item.pricePerKwh}</b><small>per kWh</small></div><span className={`charger-state ${item.online ? 'state-online' : 'state-offline'}`}><i/>{item.online ? 'Online' : 'Offline'}</span></button>)}
      <div className="field-row"><label>Choose a date<input type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(event) => { setDate(event.target.value); setSelected([]); setWaitlistCandidate(null) }}/></label><label>Your vehicle<select value={currentVehicle.id} onChange={(event) => { setVehicleId(event.target.value); setSelected([]) }}>{vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.make} {vehicle.model}</option>)}</select></label></div>
      <div className="slot-heading"><div><h3><CalendarDays size={15}/> Select a 30-minute slot</h3><p>Booked slots are locked. Select one to join its waitlist.</p></div><span className="slot-legend"><i/> Available <i className="legend-booked"/> Booked</span></div>
      <div className="slot-grid">{slots.map((slot) => { const booked = charger ? locked(charger.id, slot) : false; const past = isPast(slot); return <div className="slot-wrap" key={slot}><button className={`time-slot ${selected.includes(slot) ? 'slot-selected' : ''} ${booked || past ? 'slot-booked' : ''}`} disabled={past} onClick={() => toggleSlot(slot)}><span>{slot}</span><small>{booked ? 'Join list' : past ? 'Passed' : selected.includes(slot) ? 'Selected' : 'Available'}</small></button></div>})}</div>
      {waitlistCandidate && <div className="waitlist-prompt" role="status"><span>Someone just booked this slot — join the waitlist?</span><button className="small-action-button" onClick={() => void addWaitlist()}>Join waitlist</button><button className="quiet-button" onClick={() => setWaitlistCandidate(null)}>Dismiss</button></div>}
    </section><aside className="panel booking-summary"><span className="eyebrow">BOOKING SUMMARY</span><h2>{selected.length ? `${selected.length} selected slot${selected.length > 1 ? 's' : ''}` : 'Your next charge'}</h2><div className="summary-facts"><span><MapPin size={14}/>{station.area}</span><span><Clock3 size={14}/>{selected.length ? `${selected[0]}${selected.length > 1 ? ` – ${selected[selected.length - 1]}` : ''}` : 'Choose a time slot'}</span><span><Zap size={14}/>{charger?.connectorType || 'Compatible connector'} · {charger?.powerKw || 0} kW</span></div><div className="summary-breakdown"><div className="summary-row"><span>Estimated energy</span><b>{Math.min(25 * selected.length, currentVehicle.batteryKwh * 0.8)} kWh</b></div><div className="summary-row"><span>Estimated total</span><b>EGP {Math.round(Math.min(25 * selected.length, currentVehicle.batteryKwh * 0.8) * (charger?.pricePerKwh || 0)).toLocaleString()}</b></div><div className="summary-row deposit-row"><span>Pay now · deposit</span><b>EGP {selected.length ? 50 : 0}</b></div><div className="summary-row"><span>Balance at charging</span><b>EGP {selected.length ? Math.max(0, Math.round(Math.min(25 * selected.length, currentVehicle.batteryKwh * 0.8) * (charger?.pricePerKwh || 0)) - 50) : 0}</b></div><label>Pay balance<select value={balance} onChange={(event) => setBalance(event.target.value as 'in_app' | 'at_station')}><option value="in_app">In the app</option><option value="at_station">At the station</option></select></label></div><button className="primary-button book-now-button" disabled={!selected.length || submitting} onClick={openCheckout}>Continue · EGP 50 deposit</button><p className="commission-note">Mock checkout only. Payments are recorded in your AUC EV booking history.</p></aside></div>
    {checkout && <CheckoutDialog amount={50} title="Pay booking deposit" onClose={() => setCheckout(false)} onPaid={(paid) => void completePayment(paid)}/>}
  </>
}

