'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Clock3, MapPin, Pencil, Plus, Radio, Save, Wrench, Zap } from 'lucide-react'
import { useDemo } from '@/components/demo-provider'
import { setChargerOnline, updateChargerPrice } from '@/lib/data'
import { cairoDay } from '@/lib/utils'

export default function OwnerStationsPage({ notify }: { notify: (message: string) => void }) {
  const { stations, bookings, waitlist, loading, refresh } = useDemo()
  const router = useRouter()
  const [editing, setEditing] = useState<Record<string, string>>({})
  const today = cairoDay()
  if (loading) return <div className="owner-skeleton" aria-label="Loading stations"><div/><div/><div/></div>

  async function toggleService(chargerId: string, label: string, goOnline: boolean) {
    try {
      await setChargerOnline(chargerId, goOnline)
      await refresh()
      const upcoming = goOnline ? 0 : bookings.filter((booking) => booking.chargerId === chargerId && booking.date >= today && booking.status === 'Reserved').length
      notify(goOnline ? `${label} is back in service.` : upcoming ? `${label} is out of order. ${upcoming} existing reservation${upcoming > 1 ? 's' : ''} still stand, so contact those drivers.` : `${label} is out of order. Drivers can't book it.`)
    } catch {
      notify('Could not update the charger. Check your owner permissions.')
    }
  }

  async function savePrice(chargerId: string) {
    const value = Number(editing[chargerId])
    if (!Number.isFinite(value) || value <= 0) { notify('Enter a valid charger price.'); return }
    try {
      await updateChargerPrice(chargerId, value)
      setEditing((current) => { const next = { ...current }; delete next[chargerId]; return next })
      await refresh()
      notify('Charger price updated.')
    } catch {
      notify('Could not update charger pricing. Check your owner permissions.')
    }
  }

  return <>
    <div className="page-heading-row"><div><h1>My <em>stations.</em></h1><p className="page-subtitle">Manage chargers, pricing and live schedules for your locations.</p></div><button className="primary-button" onClick={() => router.push('/owner/register')}><Plus size={16}/> Register station</button></div>
    <div className="owner-station-list">{stations.map((station) => <section key={station.id} className="panel owner-station-panel"><div className="owner-station-head"><div className="owner-brand-avatar">{station.brand.slice(0, 2).toUpperCase()}</div><div className="owner-station-name"><div className="owner-station-title"><h2>{station.name}</h2><span className={`status-chip status-${station.status}`}>{station.status}</span></div><p><span><MapPin size={13}/>{station.address}</span><span><Clock3 size={13}/>{station.hours}</span><span><Zap size={13}/>{station.chargers.length} chargers</span></p></div><button className="outline-button" onClick={() => router.push(`/stations/${station.id}`)}>View listing</button></div><div className="table-scroll"><table><thead><tr><th>Charger</th><th className="num">Power</th><th className="num">Price per kWh</th><th>Availability</th><th>Today&apos;s schedule</th></tr></thead><tbody>{station.chargers.map((charger) => {
      const current = bookings.filter((booking) => booking.stationId === station.id && booking.chargerId === charger.id && booking.date === today && ['Reserved', 'Checked-in', 'Charging'].includes(booking.status)).sort((a, b) => a.slot.localeCompare(b.slot))
      const waiting = waitlist.filter((entry) => entry.stationId === station.id && entry.chargerId === charger.id && entry.date === today)
      return <tr key={charger.id}><td><b>{charger.connectorType}</b></td><td className="num">{charger.powerKw} kW</td><td className="num">{editing[charger.id] !== undefined ? <span className="inline-price"><span>EGP</span><input aria-label={`Price for ${charger.connectorType}`} type="number" min="1" max="100" value={editing[charger.id]} onChange={(event) => setEditing({ ...editing, [charger.id]: event.target.value })}/><button aria-label="Save price" onClick={() => void savePrice(charger.id)}><Save size={14}/></button></span> : <button className="edit-price" onClick={() => setEditing({ ...editing, [charger.id]: String(charger.pricePerKwh) })}>EGP {charger.pricePerKwh}<Pencil size={13}/></button>}</td><td><span className="service-cell"><span className={`charger-state ${charger.online ? 'state-online' : 'state-offline'}`}><i/>{charger.online ? 'Online' : 'Out of order'}</span><button className="service-toggle" onClick={() => void toggleService(charger.id, charger.connectorType, !charger.online)}>{charger.online ? <><Wrench size={12}/> Mark out of order</> : 'Back in service'}</button></span></td><td><div className="owner-schedule-inline">{current.length ? current.map((booking) => <span className={`schedule-chip status-${booking.status.toLowerCase()}`} key={booking.id}><b>{booking.slot}</b> {booking.status}</span>) : <small><Clock3 size={12}/> No bookings</small>}{waiting.length > 0 && <span className="waitlist-count">{waiting.length} waiting</span>}</div></td></tr>
    })}</tbody></table></div><div className={`owner-station-live ${station.status === 'active' ? 'is-live' : 'is-pending'}`}><Radio size={14}/><span>{station.status === 'active' ? 'Live on the driver network' : 'Pending approval by AUC EV admin'}</span></div></section>)}{stations.length === 0 && <div className="panel empty-panel">No stations registered yet. Add your first station to get started.</div>}</div>
  </>
}
