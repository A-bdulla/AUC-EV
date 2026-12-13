'use client'

import { useEffect, useMemo, useState } from 'react'
import useSWR from 'swr'
import { CalendarPlus, Search, UserPlus, Users, X } from 'lucide-react'
import { useDemo } from '@/components/demo-provider'
import { useAuth } from '@/components/auth-provider'
import { addStationStaff, addWalkInCustomer, createBooking, getBookedSlots, getStationCustomers, getStationStaff } from '@/lib/data'
import type { ConnectorType } from '@/lib/mock-data'
import { cairoDay } from '@/lib/utils'

const vehicleCatalog: { name: string; connector: ConnectorType }[] = [
  { name: 'BYD Atto 3', connector: 'CCS2' }, { name: 'MG4', connector: 'CCS2' }, { name: 'Hyundai Ioniq 5', connector: 'CCS2' },
  { name: 'Tesla Model 3', connector: 'CCS2' }, { name: 'Tesla Model Y', connector: 'CCS2' }, { name: 'Kia EV6', connector: 'CCS2' },
  { name: 'Mercedes EQA', connector: 'CCS2' }, { name: 'BMW iX3', connector: 'CCS2' }, { name: 'Nissan Leaf', connector: 'CHAdeMO' }, { name: 'Chery Tiggo EV', connector: 'GB/T' },
]
const availableSlots = Array.from({ length: 28 }, (_, index) => `${String(6 + Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`)

export default function OwnerCustomersPage({ notify }: { notify: (message: string) => void }) {
  const { stations, refresh } = useDemo()
  const { user } = useAuth()
  const stationIds = stations.map((station) => station.id)
  const stationKey = stationIds.join(',')
  const [tab, setTab] = useState<'Customers' | 'Staff'>('Customers')
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [vehicle, setVehicle] = useState(vehicleCatalog[0].name)
  const [plate, setPlate] = useState('')
  const [stationId, setStationId] = useState('')
  const [staffName, setStaffName] = useState('')
  const [staffPhone, setStaffPhone] = useState('')
  const [staffRole, setStaffRole] = useState<'Attendant' | 'Manager'>('Attendant')
  const [staffStation, setStaffStation] = useState('')
  const [bookCustomer, setBookCustomer] = useState<Awaited<ReturnType<typeof getStationCustomers>>[number] | null>(null)
  const [chargerId, setChargerId] = useState('')
  const [date, setDate] = useState(cairoDay())
  const [slot, setSlot] = useState('10:00')
  const [submitting, setSubmitting] = useState(false)
  const { data: customers = [], error: customerError, isLoading: customersLoading, mutate: refreshCustomers } = useSWR(stationKey ? `station-customers:${stationKey}` : null, () => getStationCustomers(stationIds))
  const { data: staff = [], error: staffError, isLoading: staffLoading, mutate: refreshStaff } = useSWR(stationKey ? `station-staff:${stationKey}` : null, () => getStationStaff(stationIds))
  const bookingKey = bookCustomer && stationId ? `booked-slots:${stationId}:${date}` : null
  const { data: bookedSlots = [], mutate: refreshBookedSlots } = useSWR(bookingKey, () => getBookedSlots(stationId, date))
  const station = stations.find((item) => item.id === stationId)
  const customerConnector = vehicleCatalog.find((item) => item.name === vehicle)?.connector || 'CCS2'
  const chargerOptions = station?.chargers.filter((charger) => charger.online && charger.connectorType === (bookCustomer?.connector_type || customerConnector)) || []
  const chosenCharger = station?.chargers.find((charger) => charger.id === chargerId) || chargerOptions[0]
  const filteredCustomers = useMemo(() => customers.filter((customer) => `${customer.full_name} ${customer.phone} ${customer.email || ''} ${customer.vehicle || ''} ${customer.plate || ''}`.toLowerCase().includes(search.toLowerCase())), [customers, search])

  useEffect(() => {
    if (!stationId && stationIds[0]) setStationId(stationIds[0])
    if (!staffStation && stationIds[0]) setStaffStation(stationIds[0])
  }, [stationId, staffStation, stationKey])

  async function addCustomer() {
    if (!user || !stationId || !fullName.trim() || !phone.trim() || !plate.trim()) { notify('Choose a station and enter the customer name, phone and plate.'); return }
    setSubmitting(true)
    try {
      await addWalkInCustomer({ station_id: stationId, profile_id: null, full_name: fullName.trim(), phone: phone.trim(), email: email.trim() || null, vehicle, connector_type: customerConnector, plate: plate.trim(), created_by: user.id })
      await refreshCustomers()
      setFullName(''); setPhone(''); setEmail(''); setPlate(''); setShowForm(false)
      notify('Walk-in customer saved to the station register.')
    } catch {
      notify('Could not save the customer. Confirm owner access to this station.')
    } finally { setSubmitting(false) }
  }

  async function addStaffMember() {
    if (!staffName.trim() || !staffPhone.trim() || !staffStation) { notify('Choose a station and enter the staff name and phone.'); return }
    setSubmitting(true)
    try {
      await addStationStaff({ station_id: staffStation, full_name: staffName.trim(), phone: staffPhone.trim(), role: staffRole, active: true })
      await refreshStaff()
      setStaffName(''); setStaffPhone('')
      notify('Station staff member added.')
    } catch {
      notify('Could not add the staff member. Confirm owner access to this station.')
    } finally { setSubmitting(false) }
  }

  function openBooking(customer: (typeof customers)[number]) {
    setBookCustomer(customer)
    setStationId(customer.station_id)
    setChargerId('')
  }

  async function confirmBooking() {
    if (!bookCustomer || !chosenCharger || !user) { notify('Choose a compatible online charger.'); return }
    const isLocked = bookedSlots.some((entry) => entry.chargerId === chosenCharger.id && entry.slot === slot)
    if (isLocked) { notify('Someone just booked this slot — choose another or ask the driver to join the waitlist.'); return }
    setSubmitting(true)
    try {
      const totalEgp = 25 * chosenCharger.pricePerKwh
      const booking = await createBooking({ stationId: stationId, chargerId: chosenCharger.id, driverId: bookCustomer.profile_id || user.id, bookedBy: user.id, date, slot, kwh: 25, totalEgp, depositEgp: 0, balanceMethod: 'at_station' })
      setBookCustomer(null)
      await Promise.all([refresh(), refreshBookedSlots()])
      notify(`Reserved for ${bookCustomer.full_name} · ${booking.bookingRef}.`)
    } catch (error) {
      const code = (error as Error & { code?: string }).code
      notify(code === '23505' ? 'Someone just booked this slot — choose another or ask the driver to join the waitlist.' : 'Could not create the reservation. Check this station and try again.')
      await refreshBookedSlots()
    } finally { setSubmitting(false) }
  }

  return <>
    <div className="page-heading-row"><div><h1>People at your <em>stations.</em></h1><p className="page-subtitle">Register walk-in customers, book for them, and manage your team.</p></div><button className="primary-button" onClick={() => tab === 'Customers' ? setShowForm(!showForm) : document.getElementById('station-staff-name')?.focus()}>{tab === 'Customers' ? <><UserPlus size={16}/> Register customer</> : <><UserPlus size={16}/> Add staff</>}</button></div>
    <div className="segmented owner-tabs"><button className={tab === 'Customers' ? 'active' : ''} onClick={() => setTab('Customers')}><Users size={15}/> Customers <span>{customers.length}</span></button><button className={tab === 'Staff' ? 'active' : ''} onClick={() => setTab('Staff')}><Users size={15}/> Staff <span>{staff.length}</span></button></div>
    {tab === 'Customers' && <>
      {showForm && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowForm(false) }}><section className="sheet-modal owner-modal customer-form" role="dialog" aria-modal="true" aria-labelledby="owner-customer-heading"><header><div><h2 id="owner-customer-heading">Register walk-in customer</h2><p>The record is stored against this station; no auth account is created.</p></div><button className="icon-button" aria-label="Close form" onClick={() => setShowForm(false)}><X size={17}/></button></header><div className="customer-form-grid"><label>Full name<input value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Customer name"/></label><label>Phone number<input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+20 100 000 0000"/></label><label className="span-2">Email (optional)<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="driver@email.com"/></label><label>Vehicle<select value={vehicle} onChange={(event) => setVehicle(event.target.value)}>{vehicleCatalog.map((item) => <option key={item.name}>{item.name}</option>)}</select></label><label>Connector<input value={customerConnector} readOnly/></label><label>Plate number<input value={plate} onChange={(event) => setPlate(event.target.value)} placeholder="e.g. ABC 1234"/></label><label>Linked station<select value={stationId} onChange={(event) => setStationId(event.target.value)}>{stations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div><div className="sheet-actions"><button className="quiet-button" onClick={() => setShowForm(false)}>Cancel</button><button className="primary-button" disabled={submitting} onClick={() => void addCustomer()}>Save customer</button></div></section></div>}
      <section className="panel people-panel"><div className="section-heading"><div><h2>Registered customers</h2><p>Walk-ins and linked station customers</p></div><label className="search-box people-search"><Search size={15}/><input aria-label="Search customers" placeholder="Search name, phone or vehicle" value={search} onChange={(event) => setSearch(event.target.value)}/></label></div>{customerError && <div className="data-error">Could not load station customers.</div>}{customersLoading ? <div className="loading-skeleton-row"/> : <div className="table-scroll"><table><thead><tr><th>Customer</th><th>Contact</th><th>Vehicle</th><th>Connector</th><th>Plate</th><th>Station</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{filteredCustomers.map((customer) => <tr key={customer.id}><td><b>{customer.full_name}</b>{customer.profile_id && <small>Linked AUC EV driver</small>}</td><td>{customer.phone}<small>{customer.email || '—'}</small></td><td>{customer.vehicle || '—'}</td><td>{customer.connector_type ? <span className="connector-chip">{customer.connector_type}</span> : '—'}</td><td><span className="plate">{customer.plate || '—'}</span></td><td>{stations.find((item) => item.id === customer.station_id)?.name}</td><td className="row-action"><button className="outline-button owner-row-button" onClick={() => openBooking(customer)}><CalendarPlus size={15}/> Book</button></td></tr>)}</tbody></table>{filteredCustomers.length === 0 && <div className="empty-panel">No customers saved for your stations yet.</div>}</div>}</section>
    </>}
    {tab === 'Staff' && <section className="panel people-panel"><div className="section-heading"><div><h2>Station staff</h2><p>Attendants and managers assigned to your locations.</p></div></div><div className="customer-form-grid staff-form"><label>Full name<input id="station-staff-name" value={staffName} onChange={(event) => setStaffName(event.target.value)} placeholder="Staff member"/></label><label>Phone<input value={staffPhone} onChange={(event) => setStaffPhone(event.target.value)} placeholder="+20 100 000 0000"/></label><label>Role<select value={staffRole} onChange={(event) => setStaffRole(event.target.value as 'Attendant' | 'Manager')}><option>Attendant</option><option>Manager</option></select></label><label>Station<select value={staffStation} onChange={(event) => setStaffStation(event.target.value)}>{stations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><button className="primary-button" disabled={submitting} onClick={() => void addStaffMember()}>Add staff</button></div>{staffError && <div className="data-error">Could not load station staff.</div>}{staffLoading ? <div className="loading-skeleton-row"/> : <div className="table-scroll"><table><thead><tr><th>Name</th><th>Phone</th><th>Role</th><th>Station</th><th>Status</th></tr></thead><tbody>{staff.map((member) => <tr key={member.id}><td><b>{member.full_name}</b></td><td>{member.phone}</td><td>{member.role}</td><td>{stations.find((item) => item.id === member.station_id)?.name}</td><td><span className={`status-chip ${member.active ? 'status-active' : 'status-suspended'}`}>{member.active ? 'Active' : 'Inactive'}</span></td></tr>)}</tbody></table>{staff.length === 0 && <div className="empty-panel">No staff members are registered yet.</div>}</div>}</section>}
    {bookCustomer && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setBookCustomer(null) }}><section className="sheet-modal owner-modal owner-book-modal" role="dialog" aria-modal="true" aria-labelledby="owner-book-heading"><header><div><h2 id="owner-book-heading">Book for {bookCustomer.full_name}</h2><p>{bookCustomer.vehicle || 'Vehicle not set'}{bookCustomer.plate ? `, plate ${bookCustomer.plate}` : ''}</p></div><button className="icon-button" aria-label="Close" onClick={() => setBookCustomer(null)}><X size={17}/></button></header><div className="modal-form owner-book-fields"><label className="span-2">Station<select value={stationId} onChange={(event) => { setStationId(event.target.value); setChargerId('') }}>{stations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="span-2">Compatible charger<select value={chosenCharger?.id || ''} onChange={(event) => setChargerId(event.target.value)}>{chargerOptions.map((charger) => <option key={charger.id} value={charger.id}>{charger.connectorType} · {charger.powerKw} kW · EGP {charger.pricePerKwh}/kWh</option>)}</select></label><label>Date<input type="date" value={date} min={cairoDay()} onChange={(event) => { setDate(event.target.value); void refreshBookedSlots() }}/></label><label>Time slot<select value={slot} onChange={(event) => setSlot(event.target.value)}>{availableSlots.map((time) => { const locked = bookedSlots.some((entry) => entry.chargerId === chosenCharger?.id && entry.slot === time); return <option key={time} value={time} disabled={locked}>{time}{locked ? ' · booked' : ''}</option>})}</select></label></div><p className="owner-note">Customer identity: {bookCustomer.profile_id ? 'linked driver profile' : 'owner account attribution'}. The reservation is recorded under your owner account.</p><button className="primary-button owner-modal-submit" disabled={submitting || !chosenCharger} onClick={() => void confirmBooking()}>{submitting ? 'Saving reservation…' : 'Confirm reservation'}</button></section></div>}
  </>
}
