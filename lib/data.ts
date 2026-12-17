import type { Booking, BookingStatus, Charger, ConnectorType, Station, Vehicle, WaitlistEntry } from './mock-data'
import { createClient } from './supabase/client'

const db = () => createClient() as any

export type Profile = {
  id: string
  full_name: string
  phone: string | null
  email: string
  role: 'driver' | 'owner' | 'admin' | 'staff'
  created_at?: string
}

export type DbNotification = {
  id: string
  user_id: string
  station_id: string | null
  booking_id: string | null
  type: string
  message: string
  read: boolean
  created_at: string
}

export type DbPayment = {
  id: string
  reference: string
  booking_id: string | null
  subscription_id: string | null
  station_id: string
  payer_id: string
  kind: 'deposit' | 'balance' | 'subscription'
  method: 'card' | 'wallet' | 'instapay' | 'cash' | 'bank'
  amount_egp: number
  platform_fee_egp: number
  owner_net_egp: number
  created_at: string
}

export type DbSubscription = {
  id: string
  station_id: string
  plan_id: 'basic' | 'premium'
  status: 'active' | 'past_due' | 'cancelled'
  monthly_price_egp: number
  started_at: string
  renews_at: string
}

export type WalkInCustomer = {
  id: string
  station_id: string
  profile_id: string | null
  full_name: string
  phone: string
  email: string | null
  vehicle: string | null
  connector_type: ConnectorType | null
  plate: string | null
  created_by: string
  created_at: string
}

export type StationStaff = {
  id: string
  station_id: string
  full_name: string
  phone: string
  role: 'Attendant' | 'Manager'
  active: boolean
}

export type BookingInput = {
  stationId: string
  chargerId: string
  driverId: string
  vehicleId?: string | null
  bookedBy?: string | null
  date: string
  slot: string
  kwh: number
  totalEgp: number
  depositEgp: number
  balanceMethod?: 'in_app' | 'at_station' | null
  bookingRef?: string
}

function raise(error: { message?: string; code?: string } | null): never | void {
  if (!error) return
  const result = new Error(error.message || 'Supabase request failed') as Error & { code?: string }
  result.code = error.code
  throw result
}

const PAGE_SIZE = 1000

async function fetchAllRows<T>(queryForRange: (from: number, to: number) => Promise<{ data: T[] | null; error: { message?: string; code?: string } | null }>): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await queryForRange(from, from + PAGE_SIZE - 1)
    raise(error)
    rows.push(...(data || []))
    if ((data?.length || 0) < PAGE_SIZE) return rows
  }
}

function toCharger(row: any): Charger {
  return {
    id: row.id,
    connectorType: row.connector_type,
    powerKw: Number(row.power_kw),
    pricePerKwh: Number(row.price_per_kwh),
    online: Boolean(row.online),
  }
}

function toStation(row: any, chargers: any[] = []): Station & { status: string } {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    brand: row.brand,
    address: row.address,
    area: row.area,
    lat: Number(row.lat),
    lng: Number(row.lng),
    hours: row.hours,
    chargers: chargers.map(toCharger),
    status: row.status,
  }
}

function toBooking(row: any): Booking & { vehicleId?: string | null; bookedBy?: string | null; balanceMethod?: string | null } {
  return {
    id: row.id,
    bookingRef: row.booking_ref,
    stationId: row.station_id,
    chargerId: row.charger_id,
    userId: row.driver_id,
    vehicleId: row.vehicle_id,
    bookedBy: row.booked_by,
    date: row.date,
    slot: row.slot,
    status: row.status,
    kwh: Number(row.kwh || 0),
    total: Number(row.total_egp || 0),
    deposit: Number(row.deposit_egp || 0),
    paidBalance: Boolean(row.balance_paid),
    paymentMethod: row.balance_method,
  }
}

function toVehicle(row: any): Vehicle & { ownerId: string; plate?: string | null } {
  return {
    id: row.id,
    make: row.make,
    model: row.model,
    year: Number(row.year),
    batteryKwh: Number(row.battery_kwh),
    connectorType: row.connector_type,
    ownerId: row.owner_id,
    plate: row.plate,
  }
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await db().from('profiles').select('id, full_name, phone, email, role, created_at').eq('id', userId).maybeSingle()
  raise(error)
  return data as Profile | null
}

export async function getStations(options: { includeInactive?: boolean; ownerId?: string } = {}): Promise<(Station & { status: string })[]> {
  const client = db()
  const rows = await fetchAllRows((from, to) => {
    let query = client.from('stations').select('id, owner_id, name, brand, address, area, lat, lng, hours, status')
    if (!options.includeInactive) query = query.eq('status', 'active')
    if (options.ownerId) query = query.eq('owner_id', options.ownerId)
    return query.order('name').range(from, to)
  })
  if (!rows.length) return []
  const chargerRows = await fetchAllRows((from, to) => client
    .from('chargers')
    .select('id, station_id, connector_type, power_kw, price_per_kwh, online')
    .in('station_id', rows.map((row: any) => row.id))
    .range(from, to))
  return rows.map((row: any) => toStation(row, chargerRows.filter((charger: any) => charger.station_id === row.id)))
}

/** Every active reservation on the network for one day, in a single request (no driver details). */
export async function getNetworkBookedSlots(date: string): Promise<{ stationId: string; chargerId: string; slot: string; status: BookingStatus }[]> {
  const { data, error } = await db().rpc('network_booked_slots', { p_date: date })
  raise(error)
  return (data || []).map((row: any) => ({ stationId: row.station_id, chargerId: row.charger_id, slot: row.slot, status: row.status }))
}

/** Ids of stations on an active Premium plan (featured placement). Drivers can't read subscriptions, so this goes through an RPC. */
export async function getFeaturedStationIds(): Promise<string[]> {
  const { data, error } = await db().rpc('featured_station_ids')
  raise(error)
  return (data || []).map((row: any) => row.station_id)
}

export function daysAgo(days: number) {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toLocaleDateString('sv-SE', { timeZone: 'Africa/Cairo' })
}

export async function getBookedSlots(stationId: string, date: string): Promise<{ chargerId: string; slot: string; status: BookingStatus }[]> {
  const { data, error } = await db().rpc('booked_slots', { p_station: stationId, p_date: date })
  raise(error)
  return (data || []).map((row: any) => ({ chargerId: row.charger_id, slot: row.slot, status: row.status }))
}

export async function getBookings(options: { since?: string } = {}): Promise<(Booking & { vehicleId?: string | null; bookedBy?: string | null })[]> {
  const rows = await fetchAllRows((from, to) => {
    let query = db()
      .from('bookings')
      .select('id, booking_ref, station_id, charger_id, driver_id, vehicle_id, booked_by, date, slot, status, kwh, total_egp, deposit_egp, balance_paid, balance_method')
    if (options.since) query = query.gte('date', options.since)
    return query.order('date', { ascending: false }).order('slot', { ascending: false }).range(from, to)
  })
  return rows.map(toBooking)
}

export async function getMyBookings(): Promise<(Booking & { vehicleId?: string | null; bookedBy?: string | null })[]> {
  return getBookings()
}

function toBookingInsert(input: BookingInput) {
  return {
    booking_ref: input.bookingRef || `AUC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    station_id: input.stationId,
    charger_id: input.chargerId,
    driver_id: input.driverId,
    vehicle_id: input.vehicleId || null,
    booked_by: input.bookedBy || input.driverId,
    date: input.date,
    slot: input.slot,
    status: 'Reserved',
    kwh: input.kwh,
    total_egp: input.totalEgp,
    deposit_egp: input.depositEgp,
    balance_paid: false,
    balance_method: input.balanceMethod || 'in_app',
  }
}

const bookingColumns = 'id, booking_ref, station_id, charger_id, driver_id, vehicle_id, booked_by, date, slot, status, kwh, total_egp, deposit_egp, balance_paid, balance_method'

export async function createBookings(inputs: BookingInput[]): Promise<Booking[]> {
  if (!inputs.length) return []
  const { data, error } = await db().from('bookings').insert(inputs.map(toBookingInsert)).select(bookingColumns)
  raise(error)
  return (data || []).map(toBooking)
}

export async function createBooking(input: BookingInput): Promise<Booking> {
  const [booking] = await createBookings([input])
  return booking
}

export async function cancelBooking(id: string) {
  const { error } = await db().from('bookings').update({ status: 'Cancelled' }).eq('id', id)
  raise(error)
}

export async function updateBooking(id: string, status: BookingStatus) {
  const { error } = await db().from('bookings').update({ status }).eq('id', id)
  raise(error)
}

export async function joinWaitlist(entry: { stationId: string; chargerId: string; date: string; slot: string; userId: string }) {
  const { error } = await db().from('waitlist_entries').insert({
    station_id: entry.stationId,
    charger_id: entry.chargerId,
    date: entry.date,
    slot: entry.slot,
    user_id: entry.userId,
    status: 'waiting',
  })
  raise(error)
}

export async function getWaitlist(): Promise<WaitlistEntry[]> {
  const rows = await fetchAllRows((from, to) => db().from('waitlist_entries').select('id, station_id, charger_id, date, slot, user_id, created_at, status').eq('status', 'waiting').order('created_at').range(from, to))
  return rows.map((row: any) => ({ id: row.id, stationId: row.station_id, chargerId: row.charger_id, date: row.date, slot: row.slot, userId: row.user_id, createdAt: row.created_at }))
}

export async function releaseNoShow(id: string) {
  const { data, error } = await db().rpc('release_no_show', { p_booking: id })
  raise(error)
  return data
}

export const releaseNoShowAndPromote = releaseNoShow

export async function recordPayment(input: {
  reference?: string
  bookingId?: string | null
  subscriptionId?: string | null
  stationId: string
  payerId: string
  kind: DbPayment['kind']
  method: DbPayment['method']
  amountEgp: number
}) {
  const { data, error } = await db()
    .from('payments')
    .insert({
      reference: input.reference || `PAY-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
      booking_id: input.bookingId || null,
      subscription_id: input.subscriptionId || null,
      station_id: input.stationId,
      payer_id: input.payerId,
      kind: input.kind,
      method: input.method,
      amount_egp: input.amountEgp,
    })
    .select('id, reference, booking_id, subscription_id, station_id, payer_id, kind, method, amount_egp, platform_fee_egp, owner_net_egp, created_at')
    .single()
  raise(error)
  return data as DbPayment
}

export async function payBookingBalance(bookingId: string, _payerId: string, method: DbPayment['method']) {
  // One database round trip: records the balance payment and completes the booking.
  const { data, error } = await db().rpc('pay_booking_balance', { p_booking: bookingId, p_method: method })
  raise(error)
  return Number(data || 0)
}

export async function getMyVehicles(): Promise<Vehicle[]> {
  const { data, error } = await db().from('vehicles').select('id, owner_id, make, model, year, battery_kwh, connector_type, plate').order('make').order('model')
  raise(error)
  return (data || []).map(toVehicle)
}

export async function getEvModels() {
  const { data, error } = await db().from('ev_models').select('id, make, model, year, battery_kwh, connector_type').order('make').order('model')
  raise(error)
  return data || []
}

export async function addVehicle(input: { ownerId: string; make: string; model: string; year: number; batteryKwh: number; connectorType: ConnectorType; plate?: string | null }) {
  const { data, error } = await db()
    .from('vehicles')
    .insert({ owner_id: input.ownerId, make: input.make, model: input.model, year: input.year, battery_kwh: input.batteryKwh, connector_type: input.connectorType, plate: input.plate || null })
    .select('id, owner_id, make, model, year, battery_kwh, connector_type, plate')
    .single()
  raise(error)
  return toVehicle(data)
}

export async function deleteVehicle(vehicleId: string) {
  const { error } = await db().from('vehicles').delete().eq('id', vehicleId)
  raise(error)
}

export async function updateProfile(userId: string, patch: { full_name?: string; phone?: string | null }) {
  const { error } = await db().from('profiles').update(patch).eq('id', userId)
  raise(error)
}

export async function getPayments(options: { since?: string } = {}): Promise<DbPayment[]> {
  return fetchAllRows((from, to) => {
    let query = db()
      .from('payments')
      .select('id, reference, booking_id, subscription_id, station_id, payer_id, kind, method, amount_egp, platform_fee_egp, owner_net_egp, created_at')
    if (options.since) query = query.gte('created_at', options.since)
    return query.order('created_at', { ascending: false }).range(from, to)
  })
}

export async function getSubscriptions(): Promise<DbSubscription[]> {
  return fetchAllRows((from, to) => db()
    .from('subscriptions')
    .select('id, station_id, plan_id, status, monthly_price_egp, started_at, renews_at')
    .order('started_at', { ascending: false })
    .range(from, to))
}

export async function getListingPlans() {
  const { data, error } = await db().from('listing_plans').select('id, name, price_egp, description').order('price_egp')
  raise(error)
  return data || []
}

export async function registerStation(input: {
  ownerId: string
  name: string
  brand: string
  address: string
  area: string
  lat: number
  lng: number
  hours: string
  planId: 'basic' | 'premium'
  chargers: { connectorType: ConnectorType; powerKw: number; pricePerKwh: number }[]
  paymentMethod: DbPayment['method']
}) {
  const client = db()
  const stationId = `st-${crypto.randomUUID().slice(0, 8)}`
  const { data: station, error: stationError } = await client
    .from('stations')
    .insert({ id: stationId, owner_id: input.ownerId, name: input.name, brand: input.brand, address: input.address, area: input.area, lat: input.lat, lng: input.lng, hours: input.hours, status: 'pending' })
    .select('id, owner_id, name, brand, address, area, lat, lng, hours, status')
    .single()
  raise(stationError)

  const chargerRows = input.chargers.map((charger, index) => ({
    id: `${stationId}-ch-${index + 1}`,
    station_id: stationId,
    connector_type: charger.connectorType,
    power_kw: charger.powerKw,
    price_per_kwh: charger.pricePerKwh,
    online: true,
  }))
  const { error: chargerError } = await client.from('chargers').insert(chargerRows)
  raise(chargerError)

  const { data: plan, error: planError } = await client.from('listing_plans').select('price_egp').eq('id', input.planId).single()
  raise(planError)
  const startedAt = new Date()
  const renewsAt = new Date(startedAt)
  renewsAt.setMonth(renewsAt.getMonth() + 1)
  const { data: subscription, error: subscriptionError } = await client
    .from('subscriptions')
    .insert({ station_id: stationId, plan_id: input.planId, status: 'active', monthly_price_egp: Number(plan.price_egp), started_at: startedAt.toISOString(), renews_at: renewsAt.toISOString() })
    .select('id, station_id, plan_id, status, monthly_price_egp, started_at, renews_at')
    .single()
  raise(subscriptionError)
  await recordPayment({ subscriptionId: subscription.id, stationId, payerId: input.ownerId, kind: 'subscription', method: input.paymentMethod, amountEgp: Number(plan.price_egp) })
  return toStation(station, chargerRows)
}

export async function updateSubscriptionPlan(subscriptionId: string, planId: 'basic' | 'premium') {
  const client = db()
  const { data: plan, error: planError } = await client.from('listing_plans').select('price_egp').eq('id', planId).single()
  raise(planError)
  const { error } = await client.from('subscriptions').update({ plan_id: planId, monthly_price_egp: Number(plan.price_egp) }).eq('id', subscriptionId)
  raise(error)
}

export async function updateChargerPrice(chargerId: string, pricePerKwh: number) {
  const { error } = await db().from('chargers').update({ price_per_kwh: pricePerKwh }).eq('id', chargerId)
  raise(error)
}

export async function setChargerOnline(chargerId: string, online: boolean) {
  const { error } = await db().from('chargers').update({ online }).eq('id', chargerId)
  raise(error)
}

export async function addWalkInCustomer(input: Omit<WalkInCustomer, 'id' | 'created_at'>) {
  const { data, error } = await db()
    .from('station_customers')
    .insert(input)
    .select('id, station_id, profile_id, full_name, phone, email, vehicle, connector_type, plate, created_by, created_at')
    .single()
  raise(error)
  return data as WalkInCustomer
}

export async function getStationCustomers(stationIds: string[]): Promise<WalkInCustomer[]> {
  if (!stationIds.length) return []
  return fetchAllRows((from, to) => db()
    .from('station_customers')
    .select('id, station_id, profile_id, full_name, phone, email, vehicle, connector_type, plate, created_by, created_at')
    .in('station_id', stationIds)
    .order('created_at', { ascending: false })
    .range(from, to))
}

export async function getStationStaff(stationIds: string[]): Promise<StationStaff[]> {
  if (!stationIds.length) return []
  return fetchAllRows((from, to) => db().from('station_staff').select('id, station_id, full_name, phone, role, active').in('station_id', stationIds).order('full_name').range(from, to))
}

export async function addStationStaff(input: Omit<StationStaff, 'id'>) {
  const { data, error } = await db().from('station_staff').insert(input).select('id, station_id, full_name, phone, role, active').single()
  raise(error)
  return data as StationStaff
}

export async function getNotifications(): Promise<DbNotification[]> {
  const { data, error } = await db().from('notifications').select('id, user_id, station_id, booking_id, type, message, read, created_at').order('created_at', { ascending: false }).limit(50)
  raise(error)
  return data || []
}

export async function markNotificationRead(id: string) {
  const { error } = await db().from('notifications').update({ read: true }).eq('id', id)
  raise(error)
}

export async function updateStationStatus(stationId: string, status: 'pending' | 'active' | 'suspended') {
  const { error } = await db().from('stations').update({ status }).eq('id', stationId)
  raise(error)
}

export async function getAdminData() {
  const client = db()
  const [stations, chargers, bookings, subscriptions, payments, profiles, plans, bookingCountResult] = await Promise.all([
    fetchAllRows((from, to) => client.from('stations').select('id, owner_id, name, brand, address, area, lat, lng, hours, status, created_at').order('created_at', { ascending: false }).range(from, to)),
    fetchAllRows((from, to) => client.from('chargers').select('id, station_id, connector_type, power_kw, price_per_kwh, online').range(from, to)),
    fetchAllRows((from, to) => client.from('bookings').select('id, booking_ref, station_id, charger_id, driver_id, vehicle_id, booked_by, date, slot, status, kwh, total_egp, deposit_egp, balance_paid, balance_method, created_at').gte('date', daysAgo(45)).order('created_at', { ascending: false }).range(from, to)),
    fetchAllRows((from, to) => client.from('subscriptions').select('id, station_id, plan_id, status, monthly_price_egp, started_at, renews_at').order('started_at', { ascending: false }).range(from, to)),
    fetchAllRows((from, to) => client.from('payments').select('id, reference, booking_id, subscription_id, station_id, payer_id, kind, method, amount_egp, platform_fee_egp, owner_net_egp, created_at').gte('created_at', daysAgo(45)).order('created_at', { ascending: false }).range(from, to)),
    fetchAllRows((from, to) => client.from('profiles').select('id, full_name, phone, email, role, created_at').order('created_at', { ascending: false }).range(from, to)),
    fetchAllRows<{ id: string; name: string; price_egp: number; description: string }>((from, to) => client.from('listing_plans').select('id, name, price_egp, description').range(from, to)), 
    client.from('bookings').select('id', { count: 'exact', head: true }),
  ])
  raise(bookingCountResult.error)
  return {
    stations: stations.map((row: any) => toStation(row, chargers.filter((charger: any) => charger.station_id === row.id))),
    bookings: bookings.map(toBooking),
    bookingCount: bookingCountResult.count ?? bookings.length,
    subscriptions: subscriptions as DbSubscription[],
    payments: payments as DbPayment[],
    profiles: profiles as Profile[],
    plans,
  }
}

export async function getOwnerData(ownerId: string) {
  const stations = await getStations({ includeInactive: true, ownerId })
  const stationIds = stations.map((station) => station.id)
  const [bookings, payments, waitlist, subscriptions, customers, staff] = await Promise.all([
    getBookings({ since: daysAgo(35) }),
    getPayments({ since: daysAgo(35) }),
    getWaitlist(),
    getSubscriptions(),
    getStationCustomers(stationIds),
    getStationStaff(stationIds),
  ])
  const ids = new Set(stationIds)
  return {
    stations,
    bookings: bookings.filter((booking) => ids.has(booking.stationId)),
    payments: payments.filter((payment) => ids.has(payment.station_id)),
    waitlist: waitlist.filter((entry) => ids.has(entry.stationId)),
    subscriptions: subscriptions.filter((subscription) => ids.has(subscription.station_id)),
    customers,
    staff,
  }
}
