'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { BatteryCharging, CarFront, Loader2, Plus, Trash2, X, Zap } from 'lucide-react'
import { useDemo } from '@/components/demo-provider'
import { useAuth } from '@/components/auth-provider'
import { useToast } from '@/components/toaster'
import { VehicleFields, draftProblem, emptyDraft, type EvModel, type VehicleDraft } from '@/components/ev-model-picker'
import { addVehicle, deleteVehicle, getEvModels } from '@/lib/data'

export default function VehiclesPage(_props: { notify: (message: string) => void }) {
  const { vehicles, refresh, loading } = useDemo()
  const { user } = useAuth()
  const toast = useToast()
  const { data: models = [], error } = useSWR('ev-model-catalog', getEvModels)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState<VehicleDraft>(emptyDraft)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)
  const [justAdded, setJustAdded] = useState<string | null>(null)

  function close() { setAdding(false); setDraft(emptyDraft()); setFormError('') }

  async function save() {
    const problem = draftProblem(draft)
    if (problem) { setFormError(problem); return }
    if (!user) return
    setSaving(true)
    try {
      const created = await addVehicle({ ownerId: user.id, make: draft.make.trim(), model: draft.model.trim(), year: draft.year, batteryKwh: draft.batteryKwh || 60, connectorType: draft.connectorType, plate: draft.plate.trim() || null })
      await refresh()
      setJustAdded(created.id)
      toast.success(`${draft.make} ${draft.model} added`, { description: `Chargers with a ${draft.connectorType} connector will show as compatible.` })
      close()
    } catch {
      setFormError('Could not save the vehicle. Please try again.')
      toast.error('Vehicle not saved', { description: 'Check your connection and try again.' })
    } finally { setSaving(false) }
  }

  async function remove(id: string, name: string) {
    if (vehicles.length <= 1) { toast.warning('Keep at least one vehicle', { description: 'You need a car in your garage to book compatible chargers.' }); return }
    setRemoving(id)
    try { await deleteVehicle(id); await refresh(); toast.success(`${name} removed`) }
    catch { toast.error('Could not remove this vehicle') }
    finally { setRemoving(null) }
  }

  if (loading) return <div className="owner-skeleton" aria-label="Loading vehicles"><div/><div/><div/></div>

  return <>
    <div className="page-heading-row"><div><div className="eyebrow">YOUR GARAGE</div><h1>My vehicles</h1><p className="page-subtitle">We use each car&apos;s charging port to show which chargers fit it.</p></div><button className="primary-button" onClick={() => setAdding(true)}><Plus size={16}/> Add vehicle</button></div>
    {error && <div className="data-error" role="alert">Could not load the EV model catalog.</div>}

    <div className="garage-grid">
      {vehicles.map((vehicle, index) => {
        const plate = (vehicle as typeof vehicle & { plate?: string | null }).plate
        return <article className={`panel garage-card ${justAdded === vehicle.id ? 'is-new' : ''}`} key={vehicle.id} style={{ ['--i' as string]: index }}>
          <div className={`garage-art vehicle-color-${index % 4}`}><CarFront size={40}/><span>{vehicle.make.toUpperCase()}</span></div>
          <div className="garage-body">
            <div className="garage-title"><h3>{vehicle.make} {vehicle.model}</h3><p>{vehicle.year} model{plate ? <> · <bdi dir="auto">{plate}</bdi></> : null}</p></div>
            <div className="garage-specs"><span><BatteryCharging size={15}/>{vehicle.batteryKwh} kWh</span><span className={`connector-chip connector-${vehicle.connectorType.replace(/[^a-z]/gi, '').toLowerCase()}`}><Zap size={13}/>{vehicle.connectorType}</span></div>
          </div>
          <button className="icon-button garage-remove" aria-label={`Remove ${vehicle.make} ${vehicle.model}`} disabled={removing === vehicle.id} onClick={() => void remove(vehicle.id, `${vehicle.make} ${vehicle.model}`)}>{removing === vehicle.id ? <Loader2 size={15} className="spin"/> : <Trash2 size={15}/>}</button>
        </article>
      })}
      <button className="garage-add" onClick={() => setAdding(true)}><span><Plus size={20}/></span><b>Add another car</b><small>Search 100 EV models sold in Egypt</small></button>
    </div>

    {adding && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}>
      <section className="sheet-modal" role="dialog" aria-modal="true" aria-labelledby="add-vehicle-heading">
        <header><div><span className="eyebrow">Add a vehicle</span><h2 id="add-vehicle-heading">Which car do you drive?</h2></div><button className="icon-button" aria-label="Close" onClick={close}><X size={18}/></button></header>
        <VehicleFields models={models as EvModel[]} draft={draft} onChange={(next) => { setDraft(next); setFormError('') }}/>
        {formError && <p className="pay-error" role="alert">{formError}</p>}
        <div className="sheet-actions"><button className="outline-button" onClick={close}>Cancel</button><button className="primary-button" disabled={saving} onClick={() => void save()}>{saving ? <><Loader2 size={15} className="spin"/> Saving…</> : 'Save vehicle'}</button></div>
      </section>
    </div>}
  </>
}
