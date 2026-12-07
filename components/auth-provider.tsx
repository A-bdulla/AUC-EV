'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import useSWR from 'swr'
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js'
import { getProfile, updateProfile as saveProfile, type Profile } from '@/lib/data'
import { createClient } from '@/lib/supabase/client'

export type DemoUser = {
  id: string
  name: string
  phone: string
  email: string
  role: 'driver' | 'owner' | 'admin' | 'staff'
}

type AuthContextValue = {
  user: DemoUser | null
  ready: boolean
  login: (role: 'driver' | 'owner' | 'admin', name?: string, email?: string) => Promise<void>
  signIn: (email: string, password: string) => Promise<DemoUser>
  register: (role: 'driver' | 'owner', name: string, phone: string, email: string, password: string) => Promise<{ session: boolean }>
  authenticate: (email: string, password: string) => Promise<DemoUser['role'] | null>
  changePassword: (password: string) => Promise<void>
  logout: () => Promise<void>
  updateProfile: (patch: Partial<DemoUser>) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)
const client = createClient()
const demoAccounts = {
  driver: { email: 'driver@aucev.demo', password: 'AucEv2026!' },
  owner: { email: 'owner@aucev.demo', password: 'AucEv2026!' },
  admin: { email: 'admin@aucev.demo', password: 'AucEv2026!' },
} as const

function toUser(profile: Profile): DemoUser {
  return {
    id: profile.id,
    name: profile.full_name || profile.email.split('@')[0],
    phone: profile.phone || '',
    email: profile.email,
    role: profile.role,
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authUser, setAuthUser] = useState<User | null>(null)
  const [sessionChecked, setSessionChecked] = useState(false)
  const profileKey = authUser ? `profile:${authUser.id}` : null
  const { data: profile, error: profileError, isLoading: profileLoading, mutate: refreshProfile } = useSWR(
    profileKey,
    () => getProfile(authUser!.id),
    { revalidateOnFocus: false },
  )

  useEffect(() => {
    let alive = true
    // getSession reads the stored session locally (no network round trip); the server proxy and RLS still verify it.
    client.auth.getSession().then((result: { data: { session: Session | null } }) => {
      if (!alive) return
      setAuthUser(result.data.session?.user ?? null)
      setSessionChecked(true)
    }).catch(() => {
      if (alive) setSessionChecked(true)
    })
    const { data: { subscription } } = client.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      setAuthUser(session?.user ?? null)
      setSessionChecked(true)
    })
    return () => {
      alive = false
      subscription.unsubscribe()
    }
  }, [])

  const user = profile ? toUser(profile) : null
  const ready = sessionChecked && (!authUser || !profileLoading || Boolean(profileError))

  const signIn = async (email: string, password: string) => {
      const { data, error } = await client.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
      if (error) throw error
      if (!data.user) throw new Error('Sign-in did not return a user.')
      const signedInProfile = await getProfile(data.user.id)
      if (!signedInProfile) throw new Error('Your account profile is not available yet.')
      await refreshProfile(signedInProfile, { revalidate: false })
      return toUser(signedInProfile)
  }

  const value = useMemo<AuthContextValue>(() => ({
    user,
    ready,
    signIn,
    login: async (role) => {
      const account = demoAccounts[role]
      const { error } = await client.auth.signInWithPassword(account)
      if (error) throw error
    },
    register: async (role, name, phone, email, password) => {
      const { data, error } = await client.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          emailRedirectTo: process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? `${window.location.origin}/auth/callback`,
          data: { full_name: name.trim(), phone: phone.trim(), role },
        },
      })
      if (error) throw error
      if (data.user && data.session) {
        setAuthUser(data.user)
        const nextProfile = await getProfile(data.user.id)
        if (nextProfile) await refreshProfile(nextProfile, { revalidate: false })
      }
      return { session: Boolean(data.session) }
    },
    authenticate: async (email, password) => {
      try {
        return (await signIn(email, password)).role
      } catch {
        return null
      }
    },
    changePassword: async (password) => {
      const { error } = await client.auth.updateUser({ password })
      if (error) throw error
    },
    logout: async () => {
      // Local sign-out clears the session cookie even if the network call fails.
      await client.auth.signOut({ scope: 'local' }).catch(() => undefined)
      setAuthUser(null)
      await refreshProfile(null, { revalidate: false })
    },
    updateProfile: async (patch) => {
      if (!user) return
      await saveProfile(user.id, {
        ...(patch.name !== undefined ? { full_name: patch.name.trim() } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone.trim() } : {}),
      })
      await refreshProfile()
    },
  }), [user, ready, refreshProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
