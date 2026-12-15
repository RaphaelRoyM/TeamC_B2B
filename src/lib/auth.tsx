import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { supabase } from './supabase'

export type Role = 'guest' | 'dealer' | 'staff' | 'admin'
export type Profile = {
  role: Exclude<Role, 'guest'>
  status: 'active' | 'blocked' | 'pending'
  shopName: string | null
  approval: 'pending' | 'approved' | 'rejected' | null 
}

const CACHE = 'pb_profile' 

export async function loadProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('role, status, customers(shop_name, approval_status)')
    .eq('id', userId)
    .maybeSingle()
  if (error || !data) return null
  const c = Array.isArray(data.customers) ? data.customers[0] : data.customers
  return {
    role: data.role === 'admin' ? 'admin' : data.role === 'seller_staff' ? 'staff' : 'dealer',
    status: data.status,
    shopName: c?.shop_name ?? null,
    approval: c?.approval_status ?? null,
  }
}

type Auth = {
  user: User | null
  profile: Profile | null
  role: Role
  isStaff: boolean            // admin or staff
  approvedDealer: boolean     // can see dealer prices and submit enquiries
  loading: boolean
  signOut: () => Promise<void>
}
const Ctx = createContext<Auth>(null!)
export const useAuth = () => useContext(Ctx)

const readCache = (userId: string): Profile | null => {
  try { const c = JSON.parse(localStorage.getItem(CACHE) ?? 'null'); return c?.userId === userId ? c.profile : null } catch { return null }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setUser(data.session?.user ?? null); if (!data.session) setLoading(false) })
    const { data } = supabase.auth.onAuthStateChange((_e, session) => { setUser(session?.user ?? null); if (!session) { setProfile(null); setLoading(false) } })
    return () => data.subscription.unsubscribe()
  }, [])

  // Load the profile after the user is known (not inside the auth callback).
  useEffect(() => {
    if (!user) return
    setLoading(true) // hold route guards until the profile is known
    let cancelled = false
    ;(async () => {
      const fresh = await loadProfile(user.id)
      if (cancelled) return
      const p = fresh ?? readCache(user.id) // offline: fall back to the last known profile
      if (p?.status === 'blocked') { await supabase.auth.signOut(); return }
      if (fresh) { try { localStorage.setItem(CACHE, JSON.stringify({ userId: user.id, profile: fresh })) } catch { /* ignore */ } }
      setProfile(p); setLoading(false)
    })()
    return () => { cancelled = true }
  }, [user])

  const role: Role = user && profile ? profile.role : 'guest'
  const value: Auth = {
    user, profile, role, loading,
    isStaff: role === 'admin' || role === 'staff',
    approvedDealer: role === 'dealer' && profile?.approval === 'approved',
    signOut: async () => { try { localStorage.removeItem(CACHE) } catch { /* ignore */ } await supabase.auth.signOut() },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// Hides pages from the wrong role. This is a convenience, not security: the database policies protect the data.
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { role, loading } = useAuth()
  if (loading) return <p className="p-4">Loading…</p>
  if (role === 'guest') return <Navigate to="/login" replace />
  if (!roles.includes(role)) return <Navigate to="/" replace />
  return <>{children}</>
}