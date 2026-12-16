'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { BatteryCharging, Car, Check, PenLine, Search, X, Zap } from 'lucide-react'
import type { ConnectorType } from '@/lib/mock-data'

export type EvModel = { id: string; make: string; model: string; year: number; battery_kwh: number; connector_type: ConnectorType }
export type VehicleDraft = {
  mode: 'catalog' | 'other'
  modelId: string | null
  make: string
  model: string
  year: number
  batteryKwh: number
  connectorType: ConnectorType
  plate: string
}

export const CONNECTORS: { type: ConnectorType; title: string; hint: string }[] = [
  { type: 'CCS2', title: 'CCS2', hint: 'Most European, Korean and US-brand EVs. DC fast charging.' },
  { type: 'GB/T', title: 'GB/T', hint: 'China-spec imports (common in parallel-imported cars).' },
  { type: 'CHAdeMO', title: 'CHAdeMO', hint: 'Nissan Leaf and older Japanese EVs.' },
  { type: 'Type 2 (AC)', title: 'Type 2 (AC only)', hint: 'Charges on AC wall boxes only, no DC fast port.' },
]

export const emptyDraft = (): VehicleDraft => ({ mode: 'catalog', modelId: null, make: '', model: '', year: new Date().getFullYear(), batteryKwh: 0, connectorType: 'CCS2', plate: '' })

export function draftProblem(draft: VehicleDraft): string {
  if (draft.mode === 'catalog' && !draft.modelId) return 'Search for your car and pick it from the list, or choose "My car isn\'t listed".'
  if (draft.mode === 'other') {
    if (!draft.make.trim()) return 'Enter the car brand.'
    if (!draft.model.trim()) return 'Enter the car model.'
    if (!draft.year || draft.year < 2010 || draft.year > new Date().getFullYear() + 1) return 'Enter a valid model year.'
  }
  if (draft.plate.trim().length < 3) return 'Enter your plate number.'
  return ''
}

const normalise = (text: string) => text.toLowerCase().replace(/[^a-z0-9#+]+/g, ' ').trim()

function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]; row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const saved = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1))
      previous = saved
    }
  }
  return row[b.length]
}

/** Higher is better; 0 means no match. Handles prefixes, substrings, abbreviations and small typos. */
export function scoreModel(query: string, model: EvModel) {
  const q = normalise(query)
  if (!q) return 1
  const full = normalise(`${model.make} ${model.model}`)
  const compact = full.replace(/ /g, '')
  const words = full.split(' ')
  const terms = q.split(' ')
  let score = 0
  for (const term of terms) {
    let best = 0
    if (full.startsWith(term)) best = 100
    else if (words.some((word) => word.startsWith(term))) best = 80
    else if (compact.includes(term.replace(/ /g, ''))) best = 60
    else {
      // typo tolerance: compare against word prefixes of the same length
      const allowed = term.length <= 3 ? 0 : term.length <= 6 ? 1 : 2
      // compare against prefixes one shorter/longer too, so a missing or extra letter still matches
      const typo = Math.min(...words.flatMap((word) => [-1, 0, 1].map((delta) => distance(term, word.slice(0, term.length + delta)))))
      if (typo <= allowed) best = 40 - typo * 10
    }
    if (!best) return 0
    score += best
  }
  return score + (full.length < 14 ? 2 : 0)
}

function highlight(text: string, query: string) {
  const term = normalise(query).split(' ').filter(Boolean).sort((a, b) => b.length - a.length)[0]
  if (!term) return text
  const index = text.toLowerCase().indexOf(term)
  if (index < 0) return text
  return <>{text.slice(0, index)}<mark>{text.slice(index, index + term.length)}</mark>{text.slice(index + term.length)}</>
}

export function EvModelSearch({ models, selected, onSelect, onOther, onClear, autoFocus }: {
  models: EvModel[]
  selected: EvModel | null
  onSelect: (model: EvModel) => void
  onClear?: () => void
  onOther: (query: string) => void
  autoFocus?: boolean
}) {
  const [query, setQuery] = useState(selected ? `${selected.make} ${selected.model}` : '')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listId = useId()
  const wrap = useRef<HTMLDivElement>(null)
  const results = useMemo(() => models
    .map((model) => ({ model, score: scoreModel(query, model) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || `${a.model.make} ${a.model.model}`.localeCompare(`${b.model.make} ${b.model.model}`))
    .slice(0, 8)
    .map((entry) => entry.model), [models, query])

  useEffect(() => setActive(0), [query])
  useEffect(() => {
    const close = (event: MouseEvent) => { if (!wrap.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  function choose(model: EvModel) { onSelect(model); setQuery(`${model.make} ${model.model}`); setOpen(false) }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'ArrowDown') { event.preventDefault(); if (!open) { setOpen(true); return } setActive((value) => Math.min(value + 1, results.length)) }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((value) => Math.max(value - 1, 0)) }
    else if (event.key === 'Enter' && open) { event.preventDefault(); if (active < results.length) choose(results[active]); else { onOther(query); setOpen(false) } }
    else if (event.key === 'Escape') setOpen(false)
  }

  return <div className="ev-search" ref={wrap}>
    <div className={`ev-search-input ${open ? 'is-open' : ''}`}>
      <Search size={17}/>
      <input role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-label="Search your car model" autoFocus={autoFocus}
        value={query} placeholder="Start typing: Tesla, BYD Seal, MG4…" onFocus={() => setOpen(true)}
        onChange={(event) => { setQuery(event.target.value); setOpen(true); if (selected) onClear?.() }} onKeyDown={onKeyDown}/>
      {query && <button type="button" className="ev-search-clear" aria-label="Clear search" onClick={() => { setQuery(''); setOpen(true); if (selected) onClear?.() }}><X size={14}/></button>}
    </div>
    {open && <ul className="ev-search-list" id={listId} role="listbox">
      {results.map((model, index) => <li key={model.id} role="option" aria-selected={index === active} className={`${index === active ? 'active' : ''} ${selected?.id === model.id ? 'chosen' : ''}`}
        onMouseEnter={() => setActive(index)} onMouseDown={(event) => { event.preventDefault(); choose(model) }}>
        <span className="ev-option-icon"><Car size={16}/></span>
        <span className="ev-option-name"><b>{highlight(`${model.make} ${model.model}`, query)}</b><small>{model.year} · {Number(model.battery_kwh)} kWh battery</small></span>
        <span className={`connector-chip connector-${model.connector_type.replace(/[^a-z]/gi, '').toLowerCase()}`}>{model.connector_type}</span>
        {selected?.id === model.id && <Check size={15} className="ev-option-check"/>}
      </li>)}
      {!results.length && <li className="ev-search-empty">No catalog match for &ldquo;{query}&rdquo;.</li>}
      <li role="option" aria-selected={active === results.length} className={`ev-search-other ${active === results.length ? 'active' : ''}`} onMouseEnter={() => setActive(results.length)} onMouseDown={(event) => { event.preventDefault(); onOther(query); setOpen(false) }}>
        <span className="ev-option-icon"><PenLine size={16}/></span><span className="ev-option-name"><b>My car isn&apos;t listed</b><small>Add it manually with its charging port</small></span>
      </li>
    </ul>}
  </div>
}

/** Full vehicle form body: catalog search, or manual entry, plus port and plate. Controlled. */
export function VehicleFields({ models, draft, onChange, compact = false }: { models: EvModel[]; draft: VehicleDraft; onChange: (draft: VehicleDraft) => void; compact?: boolean }) {
  const [batteryText, setBatteryText] = useState(draft.batteryKwh ? String(draft.batteryKwh) : '')
  const selected = models.find((model) => model.id === draft.modelId) || null
  const set = (patch: Partial<VehicleDraft>) => onChange({ ...draft, ...patch })

  return <div className={`vehicle-fields ${compact ? 'is-compact' : ''}`}>
    {draft.mode === 'catalog' ? <>
      <label className="field-label">Your car</label>
      <EvModelSearch models={models} selected={selected} autoFocus={!compact}
        onSelect={(model) => set({ modelId: model.id, make: model.make, model: model.model, year: Number(model.year), batteryKwh: Number(model.battery_kwh), connectorType: model.connector_type })}
        onClear={() => set({ modelId: null })}
        onOther={(query) => { const [make = '', ...rest] = query.trim().split(/\s+/); set({ mode: 'other', modelId: null, make: make ? make[0].toUpperCase() + make.slice(1) : '', model: rest.join(' '), batteryKwh: 0, year: new Date().getFullYear() }) }}/>
      {selected && <div className="ev-picked">
        <div><b>{selected.make} {selected.model}</b><span><BatteryCharging size={14}/> {Number(selected.battery_kwh)} kWh</span><span><Zap size={14}/> {draft.connectorType} port</span></div>
        <label>Charging port<select value={draft.connectorType} onChange={(event) => set({ connectorType: event.target.value as ConnectorType })}>{CONNECTORS.map((item) => <option key={item.type} value={item.type}>{item.title}</option>)}</select></label>
        {draft.connectorType !== selected.connector_type && <p className="ev-picked-note">Changed from the catalog default ({selected.connector_type}). Useful for imported cars.</p>}
      </div>}
    </> : <>
      <div className="manual-head"><span className="field-label">Add your car manually</span><button type="button" className="text-link" onClick={() => set({ mode: 'catalog' })}>Back to search</button></div>
      <div className="manual-grid">
        <label>Brand<input value={draft.make} onChange={(event) => set({ make: event.target.value })} placeholder="e.g. Jetour"/></label>
        <label>Model<input value={draft.model} onChange={(event) => set({ model: event.target.value })} placeholder="e.g. X70 EV"/></label>
        <label>Year<input inputMode="numeric" value={draft.year || ''} onChange={(event) => set({ year: Number(event.target.value.replace(/\D/g, '').slice(0, 4)) })} placeholder="2025"/></label>
        <label>Battery (kWh, optional)<input inputMode="decimal" value={batteryText} onChange={(event) => { const text = event.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 6); setBatteryText(text); set({ batteryKwh: Number(text) || 0 }) }} placeholder="60"/></label>
      </div>
      <span className="field-label">Which charger does it accept?</span>
      <div className="connector-tiles" role="radiogroup" aria-label="Charging port">
        {CONNECTORS.map((item) => <button type="button" role="radio" aria-checked={draft.connectorType === item.type} key={item.type} className={`connector-tile ${draft.connectorType === item.type ? 'selected' : ''}`} onClick={() => set({ connectorType: item.type })}>
          <b>{item.title}</b><small>{item.hint}</small>
        </button>)}
      </div>
    </>}
    <label className="plate-field"><span>Plate number</span><input required aria-required="true" dir="auto" value={draft.plate} onChange={(event) => set({ plate: event.target.value })} placeholder="e.g. ب ج د 2814"/></label>
  </div>
}
