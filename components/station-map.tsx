'use client'

import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Station } from '@/lib/mock-data'
import { useEffect } from 'react'

type MapStation = Station & { status?: string }
function createPin(status?: string) {
  const markerStatus = status ? `auc-map-pin-${status}` : 'auc-map-pin-default'
  return L.divIcon({ className: `auc-map-pin ${markerStatus}`, html: '<span></span>', iconSize: [28, 36], iconAnchor: [14, 34] })
}
function Recenter({ center }: { center: [number, number] }) {
  const map = useMap()
  useEffect(() => { map.setView(center, map.getZoom()) }, [center, map])
  return null
}

export default function StationMap({ stations, center, onSelect, colorByStatus = false }: {
  stations: MapStation[]
  center: [number, number]
  onSelect?: (station: MapStation) => void
  colorByStatus?: boolean
}) {
  return <MapContainer center={center} zoom={11} scrollWheelZoom className="h-full w-full rounded-3xl">
    <Recenter center={center}/>
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
    {stations.map((station) => <Marker key={station.id} position={[station.lat, station.lng]} icon={createPin(colorByStatus ? station.status : undefined)} eventHandlers={{ click: () => onSelect?.(station) }}>
      <Popup><strong>{station.name}</strong><br/>{station.area}<br/>{station.chargers.length} chargers{station.status && <><br/>Status: {station.status}</>}</Popup>
    </Marker>)}
  </MapContainer>
}
