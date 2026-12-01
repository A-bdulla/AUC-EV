'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { BatteryCharging, CarFront, Plus, Zap } from 'lucide-react'
import { useDemo } from '@/components/demo-provider'
import { useAuth } from '@/components/auth-provider'
import { addVehicle, deleteVehicle, getEvModels } from '@/lib/data'

export default function VehiclesPage({ notify }: { notify: (message: string) => void }) {
  const { vehicles, refresh, loading } = useDemo()
  const { user } = useAuth()
  const { data: models = [], isLoading: modelsLoading, error } = useSWR('ev-model-catalog', getEvModels)
  const [adding, setAdding] = useState(false)
  const [modelId, setModelId] = useState('')
  const [plate, setPlate] = useState('')
  const [saving, setSaving] = useState(false)
  const selectedModel = models.find((model: any) => model.id === modelId) || models[0]

  async function save() {
    if (!user || !selectedModel) { notify('Select an EV model from the catalog.'); return }
    setSaving(true)
    try {
      await addVehicle({ ownerId: user.id, make: selectedModel.make, model: selectedModel.model, year: Number(selectedModel.year), batteryKwh: Number(selectedModel.battery_kwh), connectorType: selectedModel.connector_type, plate: plate.trim() || null })
      await refresh()
      setAdding(false); setPlate(''); setModelId('')
      notify('Vehicle saved to your garage.')
    } catch { notify('Could not add the vehicle. Check your account permissions.') }
    finally { setSaving(false) }
  }

  async function remove(id: string, name: string) {
    if (vehicles.length <= 1) { notify('Keep at least one vehicle in your garage.'); return }
    try { await deleteVehicle(id); await refresh(); notify(`${name} removed from your garage.`) }
    catch { notify('Could not remove this vehicle.') }
  }

  if (loading || modelsLoading) return <div className="owner-skeleton" aria-label="Loading vehicles"><div/><div/><div/></div>

  return <>
    <div className="page-heading-row"><div><div className="eyebrow">YOUR GARAGE</div><h1>My <em>vehicles.</em></h1><p className="page-subtitle">Your saved EVs and their catalog connector specifications.</p></div><button className="primary-button" onClick={() => setAdding(!adding)}><Plus size={16}/> Add vehicle</button></div>
    {error && <div className="data-error" role="alert">Could not load the EV model catalog from Supabase.</div>}
    {adding && <section className="panel vehicle-form"><label>EV model<select value={modelId || selectedModel?.id || ''} onChange={(event) => setModelId(event.target.value)}>{models.map((model: any) => <option key={model.id} value={model.id}>{model.make} {model.model} · {model.year} · {model.connector_type}</option>)}</select></label><label>Plate number (optional)<input value={plate} onChange={(event) => setPlate(event.target.value)} placeholder="e.g. ABC 1234"/></label><button className="primary-button" disabled={saving || !models.length} onClick={() => void save()}>{saving ? 'Saving…' : 'Save vehicle'}</button></section>}
    <div className="vehicles-grid">{vehicles.map((vehicle, index) => <article className="panel vehicle-card" key={vehicle.id}><div className={`vehicle-illustration vehicle-color-${index % 4}`}><CarFront size={45}/><span>{vehicle.make.toUpperCase()}</span></div><div className="vehicle-info"><div className="vehicle-title"><div><h3>{vehicle.make} {vehicle.model}</h3><p>{vehicle.year} model{(vehicle as typeof vehicle & { plate?: string }).plate ? ` · ${(vehicle as typeof vehicle & { plate?: string }).plate}` : ''}</p></div><button className="quiet-button" aria-label={`Remove ${vehicle.make} ${vehicle.model}`} onClick={() => void remove(vehicle.id, `${vehicle.make} ${vehicle.model}`)}>Remove</button></div><div className="vehicle-specs"><span><BatteryCharging size={15}/>{vehicle.batteryKwh} kWh</span><span><Zap size={15}/>{vehicle.connectorType}</span></div></div></article>)}</div>
    {!vehicles.length && <div className="panel empty-panel">No vehicles yet. Add an EV to see compatible charging stations.</div>}
  </>
}
