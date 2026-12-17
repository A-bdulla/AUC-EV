'use client'

import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, CalendarDays, Clock3, MapPin, Radio, Zap } from 'lucide-react'
import { useDemo } from '@/components/demo-provider'
import { cairoDay } from '@/lib/utils'

// Read-only listing view for station owners (drivers get the booking page at the same URL).
export default function StationListingPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { stations, bookings, loading } = useDemo()
  const station = stations.find((item) => item.id === params.id) as (typeof stations)[number] | undefined

  if (loading && !station) return <div className="owner-skeleton" aria-label="Loading listing"><div/><div/><div/></div>
  if (!station) return <div className="empty-panel">Listing not found. <button className="text-button" onClick={() => router.push('/owner/stations')}>Back to my stations</button></div>

  const today = cairoDay()
  const upcoming = bookings
    .filter((booking) => booking.stationId === station.id && ['Reserved', 'Checked-in', 'Charging'].includes(booking.status) && booking.date >= today)
    .sort((a, b) => `${a.date}${a.slot}`.localeCompare(`${b.date}${b.slot}`))
  const live = station.status === 'active'

  return <>
    <button className="back-link" onClick={() => router.push('/owner/stations')}><ArrowLeft size={16}/> Back to my stations</button>
    <div className="panel listing-hero"><div className="owner-brand-avatar listing-brand">{station.brand.slice(0, 2).toUpperCase()}</div><div className="listing-hero-copy"><div className="owner-station-title"><h1>{station.name}</h1><span className={`status-chip status-${station.status}`}>{station.status}</span></div><p><span><MapPin size={14}/>{station.address}</span><span><Clock3 size={14}/>{station.hours}</span><span>{station.brand}, {station.area}</span></p></div></div>
    <section className="panel listing-panel">
      <div className="section-heading"><div><h2>Chargers</h2><p>How drivers see this listing.</p></div><span className="subtle-pill"><Zap size={13}/> {station.chargers.length} chargers</span></div>
      <div className="table-scroll"><table><thead><tr><th>Charger</th><th>Connector</th><th className="num">Power</th><th className="num">Price</th><th>Status</th></tr></thead><tbody>
        {station.chargers.map((charger, index) => <tr key={charger.id}><td><b>Charger {index + 1}</b></td><td>{charger.connectorType}</td><td className="num">{charger.powerKw} kW</td><td className="num">EGP {charger.pricePerKwh} per kWh</td><td><span className={`charger-state ${charger.online ? 'state-online' : 'state-offline'}`}><i/>{charger.online ? 'Online' : 'Out of order'}</span></td></tr>)}
      </tbody></table></div>
      <div className={`owner-station-live ${live ? 'is-live' : 'is-pending'}`}><Radio size={14}/><span>{live ? 'Live on the driver network' : 'Pending approval by AUC EV admin'}</span></div>
    </section>
    <section className="panel listing-panel">
      <div className="section-heading"><div><h2>Upcoming bookings</h2><p>Reserved, checked-in and charging sessions at this station.</p></div><span className="subtle-pill">{upcoming.length}</span></div>
      {upcoming.length === 0 ? <div className="empty-panel">No upcoming bookings yet.</div> : <div className="table-scroll"><table><thead><tr><th>Date</th><th>Time</th><th>Charger</th><th>Status</th><th>Reference</th></tr></thead><tbody>
        {upcoming.map((booking) => { const index = station.chargers.findIndex((charger) => charger.id === booking.chargerId); return <tr key={booking.id}><td><span className="cell-icon"><CalendarDays size={14}/>{booking.date}</span></td><td><span className="cell-icon"><Clock3 size={14}/>{booking.slot}</span></td><td>{index >= 0 ? `Charger ${index + 1}` : '—'}</td><td><span className={`status-chip status-${booking.status.toLowerCase()}`}>{booking.status}</span></td><td className="ref">{booking.bookingRef || booking.id.slice(0, 8)}</td></tr> })}
      </tbody></table></div>}
    </section>
    <p className="listing-footnote"><MapPin size={14}/> Drivers book slots from the Find chargers page; reservations appear here live.</p>
  </>
}
