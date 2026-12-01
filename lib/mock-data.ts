export type ConnectorType = 'CCS2' | 'Type 2 (AC)' | 'CHAdeMO' | 'GB/T'
export type Charger = { id: string; connectorType: ConnectorType; powerKw: number; pricePerKwh: number; online: boolean }
export type Station = { id: string; name: string; brand: string; address: string; area: string; lat: number; lng: number; chargers: Charger[]; hours: string; ownerId: string }
export type Vehicle = { id: string; make: string; model: string; year: number; batteryKwh: number; connectorType: ConnectorType }
export type BookingStatus = 'Reserved' | 'Checked-in' | 'Charging' | 'Completed' | 'No-show – released' | 'Cancelled' | 'Waitlisted'
export type Booking = { id: string; stationId: string; chargerId: string; userId: string; date: string; slot: string; status: BookingStatus; kwh: number; total: number; deposit: number; paidBalance?: boolean; paymentMethod?: string; bookingRef?: string }
export type WaitlistEntry = { id: string; stationId: string; chargerId: string; date: string; slot: string; userId: string; createdAt: string }
