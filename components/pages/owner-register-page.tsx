'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import { ArrowLeft, Check, MapPin, Plus, Trash2, Zap } from 'lucide-react'
import CheckoutDialog, { type PaymentReceipt } from '@/components/checkout-dialog'
import { useDemo } from '@/components/demo-provider'
import { useAuth } from '@/components/auth-provider'
import { registerStation } from '@/lib/data'
import type { ConnectorType } from '@/lib/mock-data'

const StationMap = dynamic(() => import('@/components/station-map'), { ssr: false, loading: () => <div className="map-loading">Loading location map…</div> })
const starterChargers = [{ connectorType: 'CCS2' as ConnectorType, powerKw: 60, pricePerKwh: 8 }]

export default function OwnerRegisterPage({ notify }: { notify: (message: string) => void }) {
  const { stations } = useDemo()
  const { user } = useAuth()
  const router = useRouter()
  const [name, setName] = useState('')
  const [brand, setBrand] = useState('Wataniya')
  const [address, setAddress] = useState('')
  const [area, setArea] = useState('New Cairo')
  const [hours, setHours] = useState('Open 24 hours')
  const [latlng, setLatlng] = useState<[number, number]>([30.0193, 31.5009])
  const [plan, setPlan] = useState<'basic' | 'premium'>('basic')
  const [chargers, setChargers] = useState(starterChargers)
  const [checkout, setCheckout] = useState(false)
  const [saving, setSaving] = useState(false)
  const planPrice = plan === 'basic' ? 1500 : 3000

  function updateCharger(index: number, patch: Partial<(typeof chargers)[number]>) {
    setChargers((current) => current.map((charger, chargerIndex) => chargerIndex === index ? { ...charger, ...patch } : charger))
  }

  async function finishCheckout(receipt: PaymentReceipt) {
    if (!user || saving) return
    const normalizedMethod = receipt.method.toLowerCase().includes('instapay') ? 'instapay' : receipt.method.toLowerCase().includes('wallet') || receipt.method.toLowerCase().includes('vodafone') ? 'wallet' : 'card'
    setSaving(true)
    try {
      await registerStation({ ownerId: user.id, name: name.trim(), brand, address: address.trim(), area, lat: latlng[0], lng: latlng[1], hours, planId: plan, chargers, paymentMethod: normalizedMethod })
      setCheckout(false)
      notify('Station registered. Pending approval by AUC EV admin.')
      router.push('/owner/stations')
    } catch {
      notify('Station registration could not be completed. Check that all station fields are valid.')
    } finally {
      setSaving(false)
    }
  }

  function startRegistration() {
    if (!name.trim() || !address.trim() || chargers.length === 0) {
      notify('Add a station name, address and at least one charger.')
      return
    }
    setCheckout(true)
  }

  return <>
    <button className="back-link" onClick={() => router.push('/owner/stations')}><ArrowLeft size={15}/> Back to stations</button>
    <div className="page-heading-row"><div><div className="eyebrow">PARTNER ONBOARDING</div><h1>List your <em>station.</em></h1><p className="page-subtitle">Register your location and subscription plan for AUC EV review.</p></div><span className="subtle-pill">Pending approval workflow</span></div>
    <div className="register-grid"><div className="register-main"><section className="panel onboarding-panel"><h2>Station details</h2><div className="register-fields"><label>Station name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Wataniya New Cairo"/></label><label>Station brand<select value={brand} onChange={(event) => setBrand(event.target.value)}>{['Wataniya', 'TotalEnergies', 'Mobil', 'Shell', 'Emarat Misr', 'ChillOut', 'Misr Petroleum'].map((item) => <option key={item}>{item}</option>)}</select></label><label>Area<select value={area} onChange={(event) => setArea(event.target.value)}>{['New Cairo', '5th Settlement', 'Maadi', 'Heliopolis', 'Nasr City', 'Sheikh Zayed', '6th of October', 'New Capital', 'Cairo–Alex Desert Road', 'Ain Sokhna Road'].map((item) => <option key={item}>{item}</option>)}</select></label><label>Street address<input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Street, district, Cairo"/></label><label>Operating hours<select value={hours} onChange={(event) => setHours(event.target.value)}><option>Open 24 hours</option><option>06:00 – 00:00</option><option>08:00 – 22:00</option></select></label></div><div className="location-picker"><div className="section-heading"><div><h3>Pin your location</h3><p>Select a nearby point on the map to set coordinates.</p></div><span className="subtle-pill">{latlng[0].toFixed(4)}, {latlng[1].toFixed(4)}</span></div><div className="register-map"><StationMap stations={stations} center={latlng} onSelect={(station) => { setLatlng([station.lat, station.lng]); setArea(station.area); if (!address) setAddress(station.address) }}/></div></div></section>
      <section className="panel onboarding-panel"><div className="section-heading"><div><h2>Chargers</h2><p>Set connector, output and customer price.</p></div><button className="outline-button" onClick={() => setChargers((current) => [...current, { connectorType: 'Type 2 (AC)', powerKw: 22, pricePerKwh: 7 }])}><Plus size={14}/> Add charger</button></div>{chargers.map((charger, index) => <div className="charger-editor" key={index}><label>Connector<select value={charger.connectorType} onChange={(event) => updateCharger(index, { connectorType: event.target.value as ConnectorType })}>{['CCS2', 'Type 2 (AC)', 'CHAdeMO', 'GB/T'].map((item) => <option key={item}>{item}</option>)}</select></label><label>Power kW<input type="number" min="1" value={charger.powerKw} onChange={(event) => updateCharger(index, { powerKw: Number(event.target.value) })}/></label><label>Price / kWh<input type="number" min="1" value={charger.pricePerKwh} onChange={(event) => updateCharger(index, { pricePerKwh: Number(event.target.value) })}/></label><button className="icon-button" aria-label="Remove charger" disabled={chargers.length === 1} onClick={() => setChargers((current) => current.filter((_, chargerIndex) => chargerIndex !== index))}><Trash2 size={15}/></button></div>)}</section></div>
      <aside className="panel plan-panel"><span className="eyebrow">LISTING SUBSCRIPTION</span><h2>Choose your plan</h2><p>Your subscription becomes active once approved by AUC EV.</p><label className={`plan-option ${plan === 'basic' ? 'plan-selected' : ''}`}><input type="radio" name="plan" checked={plan === 'basic'} onChange={() => setPlan('basic')}/><span><b>Basic</b><small>Standard station listing</small></span><strong>EGP 1,500<small> / month</small></strong></label><label className={`plan-option ${plan === 'premium' ? 'plan-selected' : ''}`}><input type="radio" name="plan" checked={plan === 'premium'} onChange={() => setPlan('premium')}/><span><b>Premium</b><small>Featured placement + priority support</small></span><strong>EGP 3,000<small> / month</small></strong></label><div className="summary-facts"><span><MapPin size={14}/> Visible to local EV drivers</span><span><Zap size={14}/> Real-time booking schedule</span><span><Check size={14}/> Admin approval required</span></div><button className="primary-button book-now-button" disabled={saving} onClick={startRegistration}>Continue to payment · EGP {planPrice.toLocaleString()} <ArrowLeft size={15}/></button><p className="commission-note">Mock checkout only. Your subscription payment is recorded in the platform ledger after checkout succeeds.</p></aside>
    </div>
    {checkout && <CheckoutDialog amount={planPrice} title="Pay listing subscription" onClose={() => setCheckout(false)} onPaid={(receipt) => void finishCheckout(receipt)}/>}
  </>
}
