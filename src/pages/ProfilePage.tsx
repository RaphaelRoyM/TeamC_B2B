import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { btnGhost } from '../styles/ui'

const head = { count: 'exact' as const, head: true }
const date = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { dateStyle: 'medium' })

type Details = {
  name: string; email: string; phone: string | null; created_at: string
  customers: { shop_name: string; gstin: string; approval_status: 'pending' | 'approved' | 'rejected' } | { shop_name: string; gstin: string; approval_status: 'pending' | 'approved' | 'rejected' }[] | null
}
const approvalText = {
  pending: { text: 'Awaiting approval', cls: 'bg-[#F2B705] text-[#1F2A33]' },
  approved: { text: 'Approved', cls: 'bg-[#cfe3d6] text-[#1d4d2f]' },
  rejected: { text: 'Not approved', cls: 'bg-[#f5d5d1] text-[#b3261e]' },
}

export default function ProfilePage() {
  const { user, role, isStaff, signOut } = useAuth()
  const nav = useNavigate()
  const [d, setD] = useState<Details | null>(null)
  const [counts, setCounts] = useState<{ all: number; open: number } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user) return
    ;(async () => {
      const [p, all, open] = await Promise.all([
        supabase.from('profiles').select('name, email, phone, created_at, customers(shop_name, gstin, approval_status)').eq('id', user.id).single(),
        supabase.from('enquiries').select('id', head).eq('created_by', user.id),
        supabase.from('enquiries').select('id', head).eq('created_by', user.id).neq('status', 'closed'),
      ])
      if (p.error) return setError(navigator.onLine ? 'Could not load your profile. Please try again.' : "You're offline. Connect to the internet to see your profile.")
      setD(p.data as unknown as Details)
      setCounts({ all: all.count ?? 0, open: open.count ?? 0 })
    })()
  }, [user])

  const shop = Array.isArray(d?.customers) ? d?.customers[0] : d?.customers
  const row = (label: string, value: string | null | undefined) => (
    <div className="flex justify-between gap-4 border-b border-[#e6ebed] py-3 last:border-0"><dt className="text-[#4b5963]">{label}</dt><dd className="text-right font-medium">{value || '—'}</dd></div>
  )

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 p-4 md:p-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#2F4858]">Profile</h1>
        <button className={btnGhost} aria-label="Log out" onClick={async () => { await signOut(); nav('/') }}>
          <LogOut size={20} aria-hidden /><span className="ml-2 text-sm">Logout</span>
        </button>
      </div>

      {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}
      {!d && !error && <p>Loading…</p>}

      {d && (
        <>
          {shop && (
            <section className="space-y-1 rounded-md bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-bold">{shop.shop_name}</h2>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${approvalText[shop.approval_status].cls}`}>{approvalText[shop.approval_status].text}</span>
              </div>
              <dl>{row('GSTIN', shop.gstin)}</dl>
              {shop.approval_status !== 'approved' && <p className="pt-2 text-sm text-[#4b5963]">Dealer prices and enquiries unlock once the distributor approves your shop.</p>}
            </section>
          )}

          <section className="rounded-md bg-white p-4">
            <h2 className="mb-1 text-lg font-bold">Contact</h2>
            <dl>{row('Name', d.name)}{row('Email', d.email)}{row('Phone', d.phone)}{row('Member since', date(d.created_at))}</dl>
          </section>

          {counts && role === 'dealer' && (
            <section className="grid grid-cols-2 gap-3">
              <div className="rounded-md bg-white p-4"><span className="block text-3xl font-bold">{counts.all}</span><span className="text-sm text-[#4b5963]">Enquiries sent</span></div>
              <div className="rounded-md bg-white p-4"><span className="block text-3xl font-bold">{counts.open}</span><span className="text-sm text-[#4b5963]">Still open</span></div>
            </section>
          )}

          {isStaff && <Link to="/admin" className="inline-block min-h-11 underline">Go to admin dashboard</Link>}
        </>
      )}
    </div>
  )
}