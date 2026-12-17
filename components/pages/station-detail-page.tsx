'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import useSWR from 'swr'
import { AlertTriangle, ArrowLeft, BatteryCharging, CalendarDays, Car, Check, CheckCircle2, Clock3, MapPin, Zap } from 'lucide-react'
import { useDemo } from '@/components/demo-provider'
import { useAuth } from '@/components/auth-provider'
import { useToast } from '@/components/toaster'
import CheckoutDialog, { type PaymentReceipt } from '@/components/checkout-dialog'
import { createBookings, getBookedSlots, joinWaitlist, recordPayment } from '@/lib/data'
import { createClient } from '@/lib/supabase/client'
import type { BookingInput } from '@/lib/data'
import { cairoDay, cairoTime, paymentMethod } from '@/lib/utils'

const slots = Array.from({ length: 30 }, (_, index) => `${String(6 + Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`)
const DEPOSIT = 50
const KWH_PER_SLOT = 25

function nextDay(day: string) {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

export default function StationDetailPage(_props: { notify: (message: string) => void }) {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const toast = useToast()
  const { stations, vehicles, loading, refresh } = useDemo()
  const { user } = useAuth()
  const station = stations.find((item) => item.id === params.id)
  const today = cairoDay()
  const [chargerId, setChargerId] = useState('')
  // After the last slot of the day, open tomorrow instead of a grid of passed slots.
  const [date, setDate] = useState(() => cairoTime() >= slots[slots.length - 1] ? nextDay(today) : today)
  const [selected, setSelected] = useState<string[]>([])
  const [vehicleId, setVehicleId] = useState('')
  const [balance, setBalance] = useState<'in_app' | 'at_station'>('in_app')
  const [checkout, setCheckout] = useState(false)
  const [confirmed, setConfirmed] = useState('')
  const [waitlistCandidate, setWaitlistCandidate] = useState<{ chargerId: string; date: string; slot: string } | null>(null)
  const announced = useRef('')
  const currentVehicle = vehicles.find((vehicle) => vehicle.id === vehicleId) || vehicles[0]
  const compatible = (connector: string) => currentVehicle?.connectorType === connector
  const charger = station?.chargers.find((item) => item.id === chargerId) || station?.chargers.find((item) => item.online && compatible(item.connectorType)) || station?.chargers[0]
  const chargerFits = Boolean(charger && currentVehicle && charger.online && compatible(charger.connectorType))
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

  // Tell the driver once per station/vehicle whether anything here fits their car.
  useEffect(() => {
    if (!station || !currentVehicle) return
    const key = `${station.id}:${currentVehicle.id}`
    if (announced.current === key) return
    announced.current = key
    const fits = station.chargers.filter((item) => item.online && compatible(item.connectorType))
    if (fits.length) toast.success(`${fits.length} compatible charger${fits.length > 1 ? 's' : ''} here`, { description: `${fits.map((item) => `${item.connectorType} ${item.powerKw} kW`).join(', ')} ${fits.length > 1 ? 'fit' : 'fits'} your ${currentVehicle.make} ${currentVehicle.model}.` })
    else toast.warning('No compatible charger at this station', { description: `Your ${currentVehicle.model} uses ${currentVehicle.connectorType}. Try another station from the map.` })
  }, [station?.id, currentVehicle?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const energy = useMemo(() => currentVehicle ? Math.round(Math.min(KWH_PER_SLOT * selected.length, currentVehicle.batteryKwh * 0.8)) : 0, [currentVehicle, selected.length])
  const total = Math.round(energy * (charger?.pricePerKwh || 0))
  const balanceDue = selected.length ? Math.max(0, total - DEPOSIT) : 0

  const locked = (selectedChargerId: string, slot: string) => bookedSlots.some((booking) => booking.chargerId === selectedChargerId && booking.slot === slot)
  const isPast = (slot: string) => date === today && slot <= cairoTime()

  function pickCharger(id: string) {
    const next = station?.chargers.find((item) => item.id === id)
    if (!next || !currentVehicle) return
    setChargerId(id); setSelected([])
    if (!next.online) { toast.warning('This charger is out of order', { description: 'The station owner has taken it out of service. Pick another charger.' }); return }
    if (compatible(next.connectorType)) toast.success('Compatible charger selected', { description: `${next.connectorType} · ${next.powerKw} kW fits your ${currentVehicle.make} ${currentVehicle.model}.` })
    else toast.warning('Not compatible with your car', { description: `This is a ${next.connectorType} charger; your ${currentVehicle.model} needs ${currentVehicle.connectorType}.` })
  }

  function pickVehicle(id: string) {
    const next = vehicles.find((vehicle) => vehicle.id === id)
    setVehicleId(id); setSelected([])
    const fit = station?.chargers.find((item) => item.online && item.connectorType === next?.connectorType)
    if (fit) setChargerId(fit.id)
  }

  function toggleSlot(slot: string) {
    if (!charger) return
    if (locked(charger.id, slot)) { setWaitlistCandidate({ chargerId: charger.id, date, slot }); return }
    if (isPast(slot)) return
    const next = selected.includes(slot) ? selected.filter((item) => item !== slot) : [...selected, slot].sort()
    if (next.length > 4) { toast.warning('Up to 4 slots per booking', { description: 'That is two hours of charging.' }); return }
    if (next.length > 1) {
      const indexes = next.map((item) => slots.indexOf(item))
      if (Math.max(...indexes) - Math.min(...indexes) !== next.length - 1) { toast.warning('Choose back-to-back slots', { description: 'A booking must be one continuous block of time.' }); return }
    }
    setSelected(next)
  }

  async function addWaitlist(candidate = waitlistCandidate) {
    if (!candidate || !station || !user) return
    try {
      await joinWaitlist({ stationId: station.id, chargerId: candidate.chargerId, date: candidate.date, slot: candidate.slot, userId: user.id })
      setWaitlistCandidate(null)
      toast.success(`You're on the waitlist for ${candidate.slot}`, { description: 'If the driver doesn\'t show up within 15 minutes, the slot is yours and we\'ll notify you.' })
    } catch {
      toast.error('Could not join the waitlist', { description: 'You may already be on the list for this slot.' })
    }
  }

  function openCheckout() {
    if (!station || !charger || !currentVehicle || selected.length === 0) { toast.warning('Choose a time slot first'); return }
    if (!chargerFits) { toast.warning('Pick a compatible charger', { description: `Your ${currentVehicle.model} needs a ${currentVehicle.connectorType} charger.` }); return }
    const newlyLocked = selected.find((slot) => locked(charger.id, slot))
    if (newlyLocked) { setWaitlistCandidate({ chargerId: charger.id, date, slot: newlyLocked }); toast.warning('Someone just booked that slot', { description: 'Join the waitlist or choose another time.' }); return }
    setCheckout(true)
  }

  async function completePayment(paid: PaymentReceipt) {
    if (!station || !charger || !user || !currentVehicle) throw new Error('Your session expired. Please sign in again.')
    const reference = `AUC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
    // Split energy and price across the slots so the rows add up exactly to what the summary showed.
    const share = (amount: number, index: number) => {
      const base = Math.floor(amount / selected.length)
      return index === selected.length - 1 ? amount - base * (selected.length - 1) : base
    }
    const inputs: BookingInput[] = selected.map((slot, index) => ({
      stationId: station.id, chargerId: charger.id, driverId: user.id, vehicleId: currentVehicle.id, date, slot,
      kwh: Math.max(1, share(energy, index)),
      totalEgp: share(total, index),
      depositEgp: index === 0 ? DEPOSIT : 0,
      balanceMethod: balance, bookingRef: reference,
    }))
    let created
    try {
      created = await createBookings(inputs)
    } catch (error) {
      if ((error as Error & { code?: string }).code === '23505') {
        void refreshBookedSlots().then((latest) => {
          const collided = selected.find((slot) => latest?.some((entry) => entry.chargerId === charger.id && entry.slot === slot)) || selected[0]
          setWaitlistCandidate({ chargerId: charger.id, date, slot: collided })
        })
        setCheckout(false) // retrying can't succeed; close so the waitlist prompt is visible
        throw new Error('Another driver booked this slot a moment ago, so nothing was charged. You can join its waitlist.')
      }
      if ((error as Error & { code?: string }).code === 'EV001') throw new Error('This charger was just marked out of order, so nothing was charged. Pick another charger.')
      throw new Error('We could not create the booking, so nothing was charged. Please try again.')
    }
    try {
      await recordPayment({ reference: paid.reference, bookingId: created[0]?.id, stationId: station.id, payerId: user.id, kind: 'deposit', method: paymentMethod(paid.method), amountEgp: DEPOSIT })
    } catch {
      toast.warning('Receipt not saved', { description: 'Your booking is confirmed, but the deposit receipt could not be recorded.' })
    }
    setConfirmed(reference)
    setSelected([])
    setWaitlistCandidate(null)
    toast.success('Booking confirmed', { description: `${reference} · ${station.name}, ${date} at ${inputs[0].slot}. Deposit EGP ${DEPOSIT} paid.` })
    void refreshBookedSlots(); void refresh() // refresh in the background so the dialog doesn't wait
  }

  if (loading && !station) return <div className="owner-skeleton" aria-label="Loading station"><div/><div/><div/></div>
  if (!station) return <div className="panel empty-state"><MapPin size={28}/><h2>Station not found</h2><p>It may have been removed or is awaiting approval.</p><button className="primary-button" onClick={() => router.push('/chargers')}>Browse chargers</button></div>
  if (!currentVehicle) return <div className="panel empty-state"><Car size={28}/><h2>Add your car first</h2><p>We need your car&apos;s charging port to show which chargers fit it.</p><button className="primary-button" onClick={() => router.push('/vehicles')}>Add vehicle</button></div>

  const range = selected.length ? `${selected[0]} – ${slots[slots.indexOf(selected[selected.length - 1]) + 1] || '21:00'}` : ''

  return <>
    <button className="back-link" onClick={() => router.push('/chargers')}><ArrowLeft size={16}/> Back to chargers</button>
    <div className="detail-hero"><div className="detail-brand">{station.brand.slice(0, 2).toUpperCase()}</div><div><span className="eyebrow">{station.brand} · {station.area}</span><h1>{station.name}</h1><p>{station.address} · {station.hours}</p></div><span className="availability available"><i/> Open now</span></div>
    {confirmed && <div className="confirmed-banner"><span className="confirmed-icon"><Check size={18}/></span><div><b>Booking confirmed</b><span>Reference {confirmed} · Deposit EGP {DEPOSIT} paid</span></div><button className="primary-button" onClick={() => router.push('/bookings')}>View booking</button></div>}
    <div className="detail-columns"><section className="panel charger-panel">
      <div className="section-heading"><div><h2>Choose a charger</h2><p>Matched against your {currentVehicle.make} {currentVehicle.model} ({currentVehicle.connectorType}).</p></div><span className="subtle-pill">{station.chargers.length} chargers</span></div>
      <div className="charger-list">{station.chargers.map((item) => {
        const fits = compatible(item.connectorType)
        return <button key={item.id} disabled={!item.online} onClick={() => pickCharger(item.id)} className={`charger-option ${charger?.id === item.id ? 'charger-selected' : ''} ${!item.online ? 'disabled-option' : ''} ${fits ? 'is-compatible' : 'is-incompatible'}`}>
          <div className="charger-symbol"><Zap size={18}/></div>
          <div className="charger-main"><b>{item.connectorType} <small>{item.powerKw} kW · {item.powerKw >= 50 ? 'DC fast' : 'AC'}</small></b><span className={`fit-badge ${fits ? 'fit-yes' : 'fit-no'}`}>{fits ? <><CheckCircle2 size={12}/> Fits your car</> : <><AlertTriangle size={12}/> Not compatible</>}</span></div>
          <div className="charger-rate"><b>EGP {item.pricePerKwh}</b><small>per kWh</small></div>
          <span className={`charger-state ${item.online ? 'state-online' : 'state-offline'}`}><i/>{item.online ? 'Online' : 'Out of order'}</span>
        </button>
      })}</div>
      <div className="field-row"><label>Date<input type="date" value={date} min={today} onChange={(event) => { setDate(event.target.value); setSelected([]); setWaitlistCandidate(null) }}/></label><label>Your vehicle<select value={currentVehicle.id} onChange={(event) => pickVehicle(event.target.value)}>{vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.make} {vehicle.model} · {vehicle.connectorType}</option>)}</select></label></div>
      <div className="slot-heading"><div><h3><CalendarDays size={15}/> Pick up to 4 back-to-back slots</h3><p>Each slot is 30 minutes. Tap a booked slot to join its waitlist.</p></div><span className="slot-legend"><span><i className="legend-free"/> Free</span><span><i className="legend-selected"/> Yours</span><span><i className="legend-booked"/> Booked</span></span></div>
      <div className="slot-periods">{[['Morning', '06:00', '11:30'], ['Afternoon', '12:00', '16:30'], ['Evening', '17:00', '20:30']].map(([period, from, to]) => <div className="slot-period" key={period}>
        <span className="slot-period-label">{period}</span>
        <div className="slot-grid">{slots.filter((slot) => slot >= from && slot <= to).map((slot) => {
          const booked = charger ? locked(charger.id, slot) : false
          const past = isPast(slot)
          const isSelected = selected.includes(slot)
          const index = slots.indexOf(slot)
          const edge = isSelected ? `${!selected.includes(slots[index - 1]) ? 'run-start' : ''} ${!selected.includes(slots[index + 1]) ? 'run-end' : ''}` : ''
          return <button key={slot} className={`time-slot ${isSelected ? `slot-selected ${edge}` : ''} ${booked ? 'slot-booked' : ''} ${past ? 'slot-past' : ''}`} disabled={past || !chargerFits} aria-pressed={isSelected} aria-label={`${slot}${booked ? ', booked, join waitlist' : past ? ', passed' : isSelected ? ', selected' : ', free'}`} onClick={() => toggleSlot(slot)}><span>{slot}</span><small>{booked ? 'Waitlist' : past ? 'Passed' : isSelected ? 'Yours' : 'Free'}</small></button>
        })}</div>
      </div>)}</div>
      {!chargerFits && <p className="inline-warning"><AlertTriangle size={15}/> {charger && !charger.online ? 'This charger is out of order. Pick another one to choose a time.' : <>Select a charger that fits your {currentVehicle.model} to choose a time.</>}</p>}
      {waitlistCandidate && <div className="waitlist-prompt" role="status"><span><b>{waitlistCandidate.slot} is taken.</b> Join the waitlist and get it automatically if the driver doesn&apos;t show.</span><button className="primary-button" onClick={() => void addWaitlist()}>Join waitlist</button><button className="quiet-button" onClick={() => setWaitlistCandidate(null)}>Dismiss</button></div>}
    </section>
    <aside className="panel booking-summary">
      <span className="eyebrow">Booking summary</span>
      <h2>{selected.length ? `${selected.length * 30} min of charging` : 'Your next charge'}</h2>
      <div className="summary-facts"><span><MapPin size={14}/>{station.name}</span><span><CalendarDays size={14}/>{date === today ? 'Today' : date}{range && ` · ${range}`}</span><span><Car size={14}/>{currentVehicle.make} {currentVehicle.model}</span><span><Zap size={14}/>{charger?.connectorType} · {charger?.powerKw} kW {chargerFits ? <em className="fit-yes-text">compatible</em> : <em className="fit-no-text">not compatible</em>}</span></div>
      <div className="summary-breakdown">
        <div className="summary-row"><span><BatteryCharging size={13}/> Estimated energy</span><b>{energy} kWh</b></div>
        <div className="summary-row"><span><Clock3 size={13}/> Rate</span><b>EGP {charger?.pricePerKwh || 0}/kWh</b></div>
        <div className="summary-row"><span>Estimated total</span><b>EGP {total.toLocaleString()}</b></div>
        <div className="summary-row deposit-row"><span>Pay now · deposit</span><b>EGP {selected.length ? DEPOSIT : 0}</b></div>
        <div className="summary-row"><span>Balance after charging</span><b>EGP {balanceDue.toLocaleString()}</b></div>
        <div className="balance-toggle" role="radiogroup" aria-label="Pay the balance"><span>Pay the balance</span><div><button role="radio" aria-checked={balance === 'in_app'} className={balance === 'in_app' ? 'active' : ''} onClick={() => setBalance('in_app')}>In the app</button><button role="radio" aria-checked={balance === 'at_station'} className={balance === 'at_station' ? 'active' : ''} onClick={() => setBalance('at_station')}>At the station</button></div></div>
      </div>
      <button className="primary-button book-now-button" disabled={!selected.length || !chargerFits} onClick={openCheckout}>{selected.length ? `Pay EGP ${DEPOSIT} deposit` : 'Select a time slot'}</button>
      <p className="commission-note">The deposit holds your slot. Arrive within 15 minutes of the start time or the slot is released to the waitlist.</p>
    </aside></div>
    {checkout && <CheckoutDialog amount={DEPOSIT} title="Pay booking deposit" subtitle={`${station.name} · ${date === today ? 'Today' : date}, ${range}`}
      lineItems={[{ label: 'Charger', value: `${charger?.connectorType} · ${charger?.powerKw} kW` }, { label: 'Estimated total', value: `EGP ${total.toLocaleString()}` }, { label: 'Balance later', value: `EGP ${balanceDue.toLocaleString()} (${balance === 'in_app' ? 'in the app' : 'at the station'})` }]}
      onClose={() => setCheckout(false)} onPaid={completePayment}/>}
  </>
}
