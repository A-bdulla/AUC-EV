'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { CreditCard, KeyRound, UserRound, Wallet } from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { useDemo } from '@/components/demo-provider'
import { getListingPlans, getSubscriptions, updateSubscriptionPlan } from '@/lib/data'

export default function SettingsPage({ notify }: { notify: (message: string) => void }) {
  const { user, updateProfile, changePassword } = useAuth()
  const { stations } = useDemo()
  const [tab, setTab] = useState('Profile')
  const [profile, setProfile] = useState({ name: user?.name || '', phone: user?.phone || '', email: user?.email || '' })
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const owner = user?.role === 'owner'
  const { data: subscriptions = [], mutate: refreshSubscriptions } = useSWR(owner ? `my-subscriptions:${user?.id}` : null, getSubscriptions)
  const { data: plans = [] } = useSWR(owner ? 'listing-plans' : null, getListingPlans)
  const stationIds = new Set(stations.map((station) => station.id))
  const ownSubscriptions = subscriptions.filter((subscription) => stationIds.has(subscription.station_id))

  useEffect(() => {
    setProfile({ name: user?.name || '', phone: user?.phone || '', email: user?.email || '' })
  }, [user?.id, user?.name, user?.phone, user?.email])

  async function saveProfile() {
    setSaving(true)
    try { await updateProfile(profile); notify('Profile changes saved to Supabase.') }
    catch { notify('Could not save your profile. Check your profile update policy.') }
    finally { setSaving(false) }
  }

  async function savePassword() {
    if (password.length < 8) { notify('Use at least 8 characters for your password.'); return }
    setSaving(true)
    try { await changePassword(password); setPassword(''); notify('Password updated securely.') }
    catch { notify('Could not update your password.') }
    finally { setSaving(false) }
  }

  async function changePlan(subscriptionId: string, planId: 'basic' | 'premium') {
    setSaving(true)
    try { await updateSubscriptionPlan(subscriptionId, planId); await refreshSubscriptions(); notify('Listing plan updated.') }
    catch { notify('Could not update the subscription plan.') }
    finally { setSaving(false) }
  }

  const nav = [['Profile', UserRound], ['Account security', KeyRound], ...(owner ? [['Listing plan', Wallet] as [string, typeof Wallet]] : [['Payment information', CreditCard] as [string, typeof CreditCard]])] as const

  return <><div className="page-heading-row"><div><h1>Settings & <em>account.</em></h1><p className="page-subtitle">Manage your account details and connected platform settings.</p></div></div><div className="settings-layout"><nav className="settings-nav" aria-label="Settings sections">{nav.map(([label, Icon]) => <button key={label} className={tab === label ? 'settings-nav-active' : ''} onClick={() => setTab(label)}><Icon size={16}/>{label}</button>)}</nav><section className="panel settings-panel">
    {tab === 'Profile' && <><div className="section-heading"><div><h2>Profile</h2><p>Information used for reservations and station updates.</p></div><div className="settings-avatar">{profile.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</div></div><div className="profile-form-grid"><label>Full name<input value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })}/></label><label>Phone number<input value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })}/></label><label>Email address<input type="email" value={profile.email} readOnly/></label></div><button className="primary-button" disabled={saving} onClick={() => void saveProfile()}>Save profile</button></>}
    {tab === 'Account security' && <><div className="section-heading"><div><h2>Account security</h2><p>Password changes are handled by Supabase Auth.</p></div></div><label className="settings-field">New password<input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters"/></label><button className="primary-button" disabled={saving} onClick={() => void savePassword()}>Update password</button></>}
    {tab === 'Payment information' && <><div className="section-heading"><div><h2>Payment information</h2><p>Payment methods are used only for the prototype checkout. No card data is stored in the AUC EV database.</p></div></div><div className="empty-panel">Mock payments are recorded as ledger rows after checkout. No payment gateway is connected.</div></>}
    {tab === 'Listing plan' && owner && <><div className="section-heading"><div><h2>Listing plans</h2><p>Current subscription and monthly plan for each station.</p></div><span className="subtle-pill">{ownSubscriptions.filter((subscription) => subscription.status === 'active').length} active</span></div>{ownSubscriptions.length === 0 && <div className="empty-panel">No subscriptions found for your stations.</div>}{ownSubscriptions.map((subscription) => { const station = stations.find((item) => item.id === subscription.station_id); const currentPlan = plans.find((plan: any) => plan.id === subscription.plan_id); return <article className="owner-plan-row" key={subscription.id}><div><b>{station?.name || subscription.station_id}</b><span>{currentPlan?.name || subscription.plan_id} plan, EGP {Number(subscription.monthly_price_egp).toLocaleString()} per month</span><small><span className={`status-chip status-${subscription.status}`}>{subscription.status}</span> Renews {new Date(subscription.renews_at).toLocaleDateString()}</small></div><label>Change plan<select value={subscription.plan_id} disabled={saving} onChange={(event) => void changePlan(subscription.id, event.target.value as 'basic' | 'premium')}><option value="basic">Basic · EGP {Number(plans.find((plan: any) => plan.id === 'basic')?.price_egp || 1500).toLocaleString()}</option><option value="premium">Premium · EGP {Number(plans.find((plan: any) => plan.id === 'premium')?.price_egp || 3000).toLocaleString()}</option></select></label></article>})}<p className="owner-note">Plan edits update the existing subscription record. New subscriptions are recorded with mock checkout payment rows.</p></>}
  </section></div></>
}
