'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Clock3, Pencil, Plus, Radio, Save, Zap } from 'lucide-react'
import { useDemo } from '@/components/demo-provider'
import { updateChargerPrice } from '@/lib/data'
import { cairoDay } from '@/lib/utils'

export default function OwnerStationsPage({ notify }: { notify: (message: string) => void }) {
  const { stations, bookings, waitlist, loading, refresh } = useDemo()
  const router = useRouter()
  const [editing, setEditing] = useState<Record<string, string>>({})
  const today = cairoDay()
  if (loading) return <div className="owner-skeleton" aria-label="Loading stations"><div/><div/><div/></div>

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
    <div className="page-heading-row"><div><div className="eyebrow">PARTNER OPERATIONS</div><h1>My <em>stations.</em></h1><p className="page-subtitle">Manage chargers, pricing and live schedules for your locations.</p></div><button className="primary-button" onClick={() => router.push('/owner/register')}><Plus size={16}/> Register station</button></div>
    <div className="owner-station-list">{stations.map((station) => <section key={station.id} className="panel owner-station-panel"><div className="owner-station-head"><div className="brand-avatar">{station.brand.slice(0, 2).toUpperCase()}</div><div className="owner-station-name"><h2>{station.name}</h2><span>{station.address} · {station.hours}</span></div><span className={`status-chip status-${station.status}`}>{station.status}</span><span className="station-count"><Zap size={14}/>{station.chargers.length} chargers</span><button className="outline-button" onClick={() => router.push(`/stations/${station.id}`)}>View listing <ArrowRight size={14}/></button></div><div className="table-scroll"><table><thead><tr><th>Charger</th><th>Power</th><th>Price / kWh</th><th>Availability</th><th>Today&apos;s schedule</th></tr></thead><tbody>{station.chargers.map((charger) => {
      const current = bookings.filter((booking) => booking.stationId === station.id && booking.chargerId === charger.id && booking.date === today && ['Reserved', 'Checked-in', 'Charging'].includes(booking.status)).sort((a, b) => a.slot.localeCompare(b.slot))
      const waiting = waitlist.filter((entry) => entry.stationId === station.id && entry.chargerId === charger.id && entry.date === today)
      return <tr key={charger.id}><td><b>{charger.connectorType}</b></td><td>{charger.powerKw} kW</td><td>{editing[charger.id] !== undefined ? <span className="inline-price"><input aria-label={`Price for ${charger.connectorType}`} type="number" min="1" max="100" value={editing[charger.id]} onChange={(event) => setEditing({ ...editing, [charger.id]: event.target.value })}/><button aria-label="Save price" onClick={() => void savePrice(charger.id)}><Save size={14}/></button></span> : <button className="edit-price" onClick={() => setEditing({ ...editing, [charger.id]: String(charger.pricePerKwh) })}><Pencil size={12}/> EGP {charger.pricePerKwh}</button>}</td><td><span className={`charger-state ${charger.online ? 'state-online' : 'state-offline'}`}><i/>{charger.online ? 'Online' : 'Offline'}</span></td><td><div className="owner-schedule-inline">{current.length ? current.map((booking) => <span className="schedule-chip" key={booking.id}>{booking.slot} · {booking.status}</span>) : <small><Clock3 size={12}/> No bookings</small>}{waiting.length > 0 && <span className="waitlist-count">{waiting.length} waiting</span>}</div></td></tr>
    })}</tbody></table></div><div className="owner-station-live"><Radio size={14}/><span>{station.status === 'active' ? 'Live on the driver network' : 'Pending approval by AUC EV admin'}</span></div></section>)}{stations.length === 0 && <div className="panel empty-panel">No stations registered yet. Add your first station to get started.</div>}</div>
  </>
}
