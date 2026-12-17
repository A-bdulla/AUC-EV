'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { Activity, CarFront, LocateFixed, MapPin, Search, Sparkles, Zap } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useDemo } from '@/components/demo-provider'
import { useAuth } from '@/components/auth-provider'
import { getFeaturedStationIds, getNetworkBookedSlots } from '@/lib/data'
import { createClient } from '@/lib/supabase/client'
import { cairoDay } from '@/lib/utils'

const StationMap = dynamic(() => import('@/components/station-map'), { ssr: false, loading: () => <div className="map-loading">Loading Cairo map…</div> })
const cairo: [number, number] = [30.0193, 31.5009]
function km(a: [number, number], b: [number, number]) { const r = (n: number) => n * Math.PI / 180; const dl = r(b[0] - a[0]); const dn = r(b[1] - a[1]); const q = Math.sin(dl / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dn / 2) ** 2; return 6371 * 2 * Math.atan2(Math.sqrt(q), Math.sqrt(1 - q)) }

export default function FindChargersPage() {
  const { stations, vehicles, loading } = useDemo()
  const { user } = useAuth()
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [vehicleId, setVehicleId] = useState('')
  const [compatible, setCompatible] = useState(true)
  const [speed, setSpeed] = useState('All speeds')
  const [available, setAvailable] = useState(false)
  const [center, setCenter] = useState<[number, number]>(cairo)
  const today = cairoDay()
  const ids = stations.map((station) => station.id).join(',')
  const { data: booked = [], mutate: refreshBooked } = useSWR(ids ? `network-slots:${today}` : null, () => getNetworkBookedSlots(today), { refreshInterval: 30000, revalidateOnFocus: false })
  const { data: featuredIds = [] } = useSWR('featured-stations', getFeaturedStationIds, { revalidateOnFocus: false })
  const featured = useMemo(() => new Set(featuredIds), [featuredIds])
  const vehicle = vehicles.find((item) => item.id === vehicleId) || vehicles[0]

  useEffect(() => {
    if (!vehicleId && vehicles[0]) setVehicleId(vehicles[0].id)
  }, [vehicleId, vehicles])
  useEffect(() => {
    if (!user || !ids) return
    const client = createClient()
    const channel = client.channel(`charger-discovery-${user.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => { void refreshBooked() }).subscribe()
    return () => { void client.removeChannel(channel) }
  }, [user?.id, ids, refreshBooked])

  const list = useMemo(() => stations.map((station) => ({ ...station, km: km(center, [station.lat, station.lng]) }))
    .filter((station) => !query || `${station.name} ${station.area} ${station.brand}`.toLowerCase().includes(query.toLowerCase()))
    .filter((station) => !compatible || !vehicle || station.chargers.some((charger) => charger.online && charger.connectorType === vehicle?.connectorType))
    .filter((station) => speed === 'All speeds' || station.chargers.some((charger) => speed === 'DC fast' ? charger.powerKw >= 50 : charger.powerKw < 50))
    .filter((station) => !available || station.chargers.some((charger) => charger.online && !booked.some((entry) => entry.stationId === station.id && entry.chargerId === charger.id)))
    .sort((a, b) => Number(featured.has(b.id)) - Number(featured.has(a.id)) || a.km - b.km), [stations, center, query, compatible, vehicle, speed, available, booked, featured])

  function locate() {
    if (!navigator.geolocation) { setCenter(cairo); return }
    navigator.geolocation.getCurrentPosition((position) => setCenter([position.coords.latitude, position.coords.longitude]), () => setCenter(cairo), { timeout: 5000 })
  }

  if (loading) return <div className="owner-skeleton" aria-label="Loading chargers"><div/><div/><div/></div>

  return <>
    <div className="page-heading-row"><div><div className="eyebrow"><span className="live-dot"/> CAIRO CHARGING NETWORK</div><h1>Find a charger</h1><p className="page-subtitle">{vehicle ? `Showing stations with a charger that fits your ${vehicle.make} ${vehicle.model}, nearest first.` : 'Charging stations at gas stations across Greater Cairo, nearest first.'}</p></div><button className="outline-button location-button" onClick={locate}><LocateFixed size={16}/> Use my location</button></div>
    <div className="discovery-toolbar"><div className="search-box"><Search size={17}/><input aria-label="Search stations" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by area, station or brand"/></div><div className="vehicle-select"><CarFront size={16}/><select aria-label="Select vehicle" value={vehicle?.id || ''} onChange={(event) => setVehicleId(event.target.value)}><option value="">Choose vehicle</option>{vehicles.map((item) => <option key={item.id} value={item.id}>{item.make} {item.model}</option>)}</select></div><button className={`filter-chip ${compatible ? 'chip-selected' : ''}`} onClick={() => setCompatible(!compatible)}>Compatible</button><select className="speed-select" aria-label="Charger speed" value={speed} onChange={(event) => setSpeed(event.target.value)}><option>All speeds</option><option>DC fast</option><option>AC</option></select><button className={`filter-chip ${available ? 'chip-selected' : ''}`} onClick={() => setAvailable(!available)}><Activity size={14}/> Available now</button></div>
    {!vehicles.length && <div className="add-car-banner"><CarFront size={20}/><div><b>Add your car to see compatible chargers</b><span>We match each charger&apos;s connector to your car&apos;s charging port.</span></div><button className="primary-button" onClick={() => router.push('/vehicles')}>Add my car</button></div>}
    <div className="discovery-layout"><section className="station-results"><div className="results-header"><div><strong>{list.length} charging stations</strong><span> {featured.size ? 'featured first, then nearest' : 'sorted by nearest'}</span></div></div><div className="station-list">{list.map((station, index) => {
      const fits = station.chargers.filter((charger) => !vehicle || charger.connectorType === vehicle.connectorType)
      const shown = compatible && vehicle ? fits : station.chargers
      const online = shown.filter((charger) => charger.online).length
      const types = [...new Set(station.chargers.map((charger) => charger.connectorType))]
      const fastest = Math.max(...shown.map((charger) => charger.powerKw), 0)
      return <article className={`station-card${featured.has(station.id) ? ' station-featured' : ''}`} key={station.id} role="button" tabIndex={0} style={{ ['--i' as string]: Math.min(index, 10) }} onClick={() => router.push(`/stations/${station.id}`)} onKeyDown={(event) => event.key === 'Enter' && router.push(`/stations/${station.id}`)}>
        <div className="station-card-top"><div className="brand-avatar">{station.brand.slice(0, 2).toUpperCase()}</div><div className="station-card-title"><span>{station.brand} · {station.area}</span><h2>{station.name}</h2>{featured.has(station.id) && <em className="featured-badge"><Sparkles size={12}/> Featured</em>}</div><span className="distance-badge">{station.km.toFixed(1)} km</span></div>
        <p className="station-address"><MapPin size={13}/>{station.address}</p>
        <div className="station-card-chips">{types.map((type) => <span key={type} className={`connector-chip ${vehicle && type === vehicle.connectorType ? '' : 'chip-muted'}`}>{type}{vehicle && type === vehicle.connectorType ? ' ✓' : ''}</span>)}</div>
        <div className="station-card-footer"><span className={`availability ${online ? 'available' : 'busy'}`}><i/>{online} of {shown.length} online{online < shown.length ? ` · ${shown.length - online} out of order` : ''}</span><span><Zap size={13}/> Up to {fastest} kW</span><span className="station-price">from <b>EGP {shown.length ? Math.min(...shown.map((charger) => charger.pricePerKwh)) : '—'}</b>/kWh</span></div>
      </article>})}{list.length === 0 && <div className="panel empty-state"><Search size={26}/><h2>No stations match</h2><p>Try clearing the filters or searching another area.</p><button className="outline-button" onClick={() => { setQuery(''); setAvailable(false); setSpeed('All speeds') }}>Clear filters</button></div>}</div></section><section className="map-panel"><StationMap stations={list} center={center} onSelect={(station) => router.push(`/stations/${station.id}`)}/></section></div>
  </>
}
