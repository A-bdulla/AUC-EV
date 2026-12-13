'use client'

import { createContext, useCallback, useContext, useEffect, useMemo } from 'react'
import useSWR from 'swr'
import type { Booking, Station, Vehicle, WaitlistEntry } from '@/lib/mock-data'
import * as data from '@/lib/data'
import { useAuth } from '@/components/auth-provider'
import { createClient } from '@/lib/supabase/client'

export type DemoWorkspace = {
  bookings: Booking[]
  stations: (Station & { status?: string })[]
  waitlist: WaitlistEntry[]
  vehicles: Vehicle[]
  loading: boolean
  error: Error | null
  setVehicles: (vehicles: Vehicle[]) => void
  refresh: () => Promise<unknown>
  reset: () => void
  create: (booking: Booking) => void
  cancel: (id: string) => void
  join: (entry: WaitlistEntry) => void
  update: (id: string, status: Booking['status']) => void
  markPaid: (id: string, method: string) => void
  saveStation: (station: Station) => void
  addStation: (station: Station) => void
}

const WorkspaceContext = createContext<DemoWorkspace | null>(null)

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const key = user ? `workspace:${user.id}:${user.role}` : null
  const { data: workspace, error, isLoading, mutate } = useSWR(key, async () => {
    // Each role loads only what its screens use: admin analytics fetch their own data,
    // owners need today's schedule onwards, drivers need their own history.
    const role = user?.role
    const [stations, bookings, waitlist, vehicles] = await Promise.all([
      data.getStations({ includeInactive: role === 'owner' || role === 'admin', ownerId: role === 'owner' ? user!.id : undefined }),
      role === 'admin' ? Promise.resolve([]) : data.getBookings(role === 'owner' ? { since: data.daysAgo(1) } : {}),
      role === 'admin' ? Promise.resolve([]) : data.getWaitlist(),
      role === 'driver' ? data.getMyVehicles() : Promise.resolve([]),
    ])
    return { stations, bookings, waitlist, vehicles }
  }, { revalidateOnFocus: false, revalidateOnReconnect: true, dedupingInterval: 4000, keepPreviousData: true })

  useEffect(() => {
    if (!user) return
    const client = createClient()
    // Bursts of changes (e.g. a 4-slot booking) trigger one refetch, not one per row.
    let timer = 0
    const refetch = () => { window.clearTimeout(timer); timer = window.setTimeout(() => { void mutate() }, 600) }
    const channel = client.channel(`workspace-live-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, refetch)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stations' }, refetch)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'waitlist_entries' }, refetch)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chargers' }, refetch)
      .subscribe()
    return () => { window.clearTimeout(timer); void client.removeChannel(channel) }
  }, [user?.id, mutate])

  const refresh = useCallback(() => mutate(), [mutate])
  const setVehicles = useCallback((next: Vehicle[]) => {
    if (!user) return
    const current = workspace?.vehicles || []
    const currentIds = new Set(current.map((vehicle) => vehicle.id))
    const nextIds = new Set(next.map((vehicle) => vehicle.id))
    const writes = [
      ...next.filter((vehicle) => !currentIds.has(vehicle.id)).map((vehicle) => data.addVehicle({
        ownerId: user.id,
        make: vehicle.make,
        model: vehicle.model,
        year: vehicle.year,
        batteryKwh: vehicle.batteryKwh,
        connectorType: vehicle.connectorType,
      })),
      ...current.filter((vehicle) => !nextIds.has(vehicle.id)).map((vehicle) => data.deleteVehicle(vehicle.id)),
    ]
    void Promise.all(writes).then(() => mutate())
  }, [user, workspace?.vehicles, mutate])

  const context = useMemo<DemoWorkspace>(() => ({
    bookings: workspace?.bookings || [],
    stations: workspace?.stations || [],
    waitlist: workspace?.waitlist || [],
    vehicles: workspace?.vehicles || [],
    loading: isLoading,
    error: error || null,
    setVehicles,
    refresh,
    reset: () => { void refresh() },
    create: (booking) => {
      void data.createBooking({
        stationId: booking.stationId,
        chargerId: booking.chargerId,
        driverId: booking.userId,
        vehicleId: (booking as Booking & { vehicleId?: string }).vehicleId,
        date: booking.date,
        slot: booking.slot,
        kwh: booking.kwh,
        totalEgp: booking.total,
        depositEgp: booking.deposit,
      }).then(() => refresh())
    },
    cancel: (id) => { void data.cancelBooking(id).then(() => refresh()) },
    join: (entry) => { void data.joinWaitlist({ stationId: entry.stationId, chargerId: entry.chargerId, date: entry.date, slot: entry.slot, userId: entry.userId }).then(() => refresh()) },
    update: (id, status) => { void data.updateBooking(id, status).then(() => refresh()) },
    markPaid: (id, method) => {
      if (!user) return
      void data.payBookingBalance(id, user.id, method === 'Cash at station' || method === 'cash' ? 'cash' : 'card').then(() => refresh())
    },
    saveStation: (station) => {
      void Promise.all(station.chargers.map((charger) => data.updateChargerPrice(charger.id, charger.pricePerKwh))).then(() => refresh())
    },
    addStation: (station) => {
      if (!user) return
      void data.registerStation({
        ownerId: user.id,
        name: station.name,
        brand: station.brand,
        address: station.address,
        area: station.area,
        lat: station.lat,
        lng: station.lng,
        hours: station.hours,
        planId: 'basic',
        paymentMethod: 'card',
        chargers: station.chargers.map(({ connectorType, powerKw, pricePerKwh }) => ({ connectorType, powerKw, pricePerKwh })),
      }).then(() => refresh())
    },
  }), [workspace, error, isLoading, setVehicles, refresh, user])

  return <WorkspaceContext.Provider value={context}>{children}</WorkspaceContext.Provider>
}

export function useDemo() {
  const value = useContext(WorkspaceContext)
  if (!value) throw new Error('useDemo must be used inside DemoProvider')
  return value
}
