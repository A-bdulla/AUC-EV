'use client'

import { useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import useSWR, { useSWRConfig } from 'swr'
import { ArrowLeft, ArrowRight, BatteryCharging, Loader2, ShieldCheck, Zap } from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { useToast } from '@/components/toaster'
import { VehicleFields, draftProblem, emptyDraft, type EvModel, type VehicleDraft } from '@/components/ev-model-picker'
import { addVehicle, getEvModels } from '@/lib/data'
import { createClient } from '@/lib/supabase/client'

type DemoRole = 'driver' | 'owner' | 'admin'
const demoAccounts: { role: DemoRole; label: string; email: string }[] = [
  { role: 'driver', label: 'Demo driver', email: 'driver@aucev.demo' },
  { role: 'owner', label: 'Demo station owner', email: 'owner@aucev.demo' },
  { role: 'admin', label: 'Demo admin', email: 'admin@aucev.demo' },
]

function destination(role: string) {
  return role === 'admin' ? '/admin/overview' : role === 'owner' ? '/owner/dashboard' : '/chargers'
}

// Station positions projected from their real coordinates (Sheikh Zayed in the west to Ain Sokhna in the east).
const NODES: [number, number][] = [[347, 137], [324, 149], [265, 173], [289, 97], [288, 115], [154, 127], [139, 167], [440, 144], [89, 103], [40, 40], [410, 246], [460, 340], [338, 126], [275, 163], [299, 119]]
const LINKS: [number, number][] = [[9, 8], [8, 5], [5, 6], [6, 2], [5, 4], [4, 3], [4, 14], [14, 12], [12, 0], [0, 1], [1, 13], [13, 2], [0, 7], [7, 10], [10, 11], [3, 12]]

function NetworkMap() {
  return <svg className="network-map" viewBox="0 0 500 380" role="presentation">
    <path className="nile" d="M248 0 C 262 60, 238 120, 262 175 S 250 300, 270 380"/>
    {LINKS.map(([a, b], index) => <line key={index} className="net-link" x1={NODES[a][0]} y1={NODES[a][1]} x2={NODES[b][0]} y2={NODES[b][1]} style={{ animationDelay: `${index * 70}ms` }}/>)}
    {NODES.map(([x, y], index) => <g key={index} className="net-node" style={{ animationDelay: `${300 + index * 60}ms` }}><circle className="net-halo" cx={x} cy={y} r="11"/><circle className="net-dot" cx={x} cy={y} r="4.5"/></g>)}
    <text className="net-label" x="150" y="210">6th of October</text><text className="net-label" x="300" y="80">Heliopolis</text><text className="net-label" x="352" y="168">New Cairo</text>
  </svg>
}

export default function LoginPage() {
  const { signIn, register, user } = useAuth()
  const router = useRouter()
  const [tab, setTab] = useState<'signin' | 'create'>('signin')
  const [role, setRole] = useState<'driver' | 'owner'>('driver')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState<1 | 2>(1)
  const [draft, setDraft] = useState<VehicleDraft>(emptyDraft)
  const toast = useToast()
  const skipCar = useRef(false)
  const { mutate } = useSWRConfig()
  const needsCar = tab === 'create' && role === 'driver'
  const { data: models = [] } = useSWR(needsCar ? 'ev-model-catalog' : null, getEvModels)

  const continueToWorkspace = (userRole: string) => router.replace(destination(userRole))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice('')
    if (busy) return
    setBusy(true)
    try {
      if (tab === 'signin') {
        const signedIn = await signIn(email, password)
        continueToWorkspace(signedIn.role)
      } else {
        if (!name.trim() || !phone.trim() || password.length < 8) {
          setNotice('Enter your name, phone number, and a password with at least 8 characters.')
          return
        }
        if (needsCar && step === 1) { setStep(2); return }
        const withCar = needsCar && !skipCar.current
        skipCar.current = false
        if (withCar) {
          const problem = draftProblem(draft)
          if (problem) { setNotice(problem); return }
        }
        const result = await register(role, name, phone, email, password)
        if (!result.session) {
          setNotice('Check your email to confirm your account, then sign in.')
          setTab('signin')
          return
        }
        if (withCar) {
          const { data: { session } } = await createClient().auth.getSession()
          if (session?.user) {
            try {
              await addVehicle({ ownerId: session.user.id, make: draft.make.trim(), model: draft.model.trim(), year: draft.year, batteryKwh: draft.batteryKwh || 60, connectorType: draft.connectorType, plate: draft.plate.trim() || null })
              await mutate((key) => typeof key === 'string' && key.startsWith('workspace:'))
            } catch { toast.warning('Account created, but your car was not saved', { description: 'Add it from My vehicles.' }) }
          }
        }
        toast.success(`Welcome to AUC EV, ${name.trim().split(' ')[0]}!`, { description: role === 'owner' ? 'Register your first station to start taking bookings.' : 'Find a compatible charger near you.' })
        continueToWorkspace(role === 'owner' ? 'owner' : 'driver')
      }
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : ''
      setNotice(message.includes('not confirmed') || message.includes('email_not_confirmed')
        ? 'Check your email and confirm your account before signing in.'
        : tab === 'signin' ? 'Invalid email or password.' : 'We could not create your account. Check your details and try again.')
    } finally {
      setBusy(false)
    }
  }

  async function signInDemo(demoRole: DemoRole) {
    setNotice('')
    setBusy(true)
    try {
      const account = demoAccounts.find((item) => item.role === demoRole)!
      const signedIn = await signIn(account.email, 'AucEv2026!')
      toast.success(`Signed in as ${account.label.replace('Demo ', '')}`)
      continueToWorkspace(signedIn.role)
    } catch {
      setNotice('Demo sign-in is unavailable. Use the email and password form to sign in.')
    } finally {
      setBusy(false)
    }
  }

  if (user) {
    return <main className="login-screen"><section className="login-form-side"><div className="login-brand"><span className="brand-mark"><Zap size={20} fill="currentColor"/></span><b>AUC <i>EV</i></b></div><h1>You&apos;re signed in.</h1><p className="page-subtitle">Continue to your AUC EV workspace.</p><button className="primary-button login-submit" onClick={() => continueToWorkspace(user.role)}>Continue <ArrowRight size={16}/></button></section></main>
  }

  return <main className="login-screen">
    <section className="login-art" aria-hidden="true">
      <a href="/login" className="login-brand"><span className="rail-logo"><Zap size={18} strokeWidth={2.4}/></span><b>AUC EV</b></a>
      <div className="login-art-copy">
        <h1>Charge anywhere in Cairo. Book the slot before you leave.</h1>
        <p>Compatible chargers at gas stations across the city, held for you with a 50 EGP deposit.</p>
      </div>
      <NetworkMap/>
      <div className="login-booking-card">
        <div className="lbc-head"><span className="lbc-station">Wataniya New Cairo 1</span><span className="status-chip status-charging">Charging</span></div>
        <div className="lbc-meter"><i/></div>
        <div className="lbc-foot"><span><BatteryCharging size={15}/> 38 of 48 kWh</span><span>CCS2 · 60 kW</span></div>
      </div>
    </section>
    <section className="login-form-side"><div className="login-mobile-brand"><span className="rail-logo"><Zap size={16} strokeWidth={2.4}/></span>AUC EV</div><div className="login-form-wrap">
      <div className="login-welcome"><h2>{tab === 'signin' ? 'Welcome back' : 'Create your account'}</h2><p>{tab === 'signin' ? 'Sign in to book chargers and manage your sessions.' : needsCar && step === 2 ? 'Step 2 of 2 · Tell us your car so we only show chargers that fit it.' : 'Create a driver or station owner account.'}</p></div>
      <div className="login-tabs"><button className={tab === 'signin' ? 'active' : ''} onClick={() => { setTab('signin'); setNotice(''); setStep(1) }}>Sign in</button><button className={tab === 'create' ? 'active' : ''} onClick={() => { setTab('create'); setNotice(''); setStep(1) }}>Create account</button></div>
      <form className="login-fields" onSubmit={submit}>
        {needsCar && step === 2 ? <div className="signup-car"><VehicleFields compact models={models as EvModel[]} draft={draft} onChange={(next) => { setDraft(next); setNotice('') }}/></div> : <>
        {tab === 'create' && <><div className="role-choice" role="group" aria-label="Account type"><button type="button" className={role === 'driver' ? 'selected' : ''} onClick={() => setRole('driver')}>Driver</button><button type="button" className={role === 'owner' ? 'selected' : ''} onClick={() => setRole('owner')}>Station owner</button></div><label>Full name<input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required/></label><label>Phone number<input value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" required/></label></>}
        <label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required/></label>
        <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={tab === 'signin' ? 'current-password' : 'new-password'} required minLength={tab === 'create' ? 8 : undefined}/></label>
        </>}
        {notice && <div className="form-notice" role="alert" key={notice}>{notice}</div>}
        <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? <><Loader2 size={16} className="spin"/> Please wait…</> : tab === 'signin' ? <>Sign in <ArrowRight size={16}/></> : needsCar && step === 1 ? <>Continue <ArrowRight size={16}/></> : <>Create account <ArrowRight size={16}/></>}</button>
        {needsCar && step === 2 && <div className="signup-step-actions"><button type="button" className="text-link" onClick={() => { setStep(1); setNotice('') }}><ArrowLeft size={14}/> Back</button><button type="submit" className="text-link" onClick={() => { skipCar.current = true }}>Skip, I&apos;ll add my car later</button></div>}
      </form>
      {tab === 'signin' && <div className="demo-access"><div className="demo-access-heading"><span><ShieldCheck size={15}/> Demo access</span><small>Use password AucEv2026!</small></div><div className="demo-access-buttons">{demoAccounts.map((account) => <button type="button" key={account.role} disabled={busy} onClick={() => signInDemo(account.role)}>{account.label}<ArrowRight size={13}/></button>)}</div></div>}
      <p className="login-legal">By continuing, you agree to the AUC EV platform terms.</p>
    </div></section>
  </main>
}
