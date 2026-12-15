import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const LOW_STOCK = 5
const head = { count: 'exact' as const, head: true }
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

type Recent = { id: string; status: string; created_at: string; customers: { shop_name: string } | null }

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<{ products: number; low: number; newEnq: number; pending: number } | null>(null)
  const [recent, setRecent] = useState<Recent[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    ;(async () => {
      const [p, l, e, d, r] = await Promise.all([
        supabase.from('products').select('id', head).neq('status', 'deleted'),
        supabase.from('inventory').select('id', head).lte('quantity_available', LOW_STOCK),
        supabase.from('enquiries').select('id', head).eq('status', 'new'),
        supabase.from('customers').select('id', head).eq('approval_status', 'pending'),
        supabase.from('enquiries').select('id, status, created_at, customers(shop_name)').order('created_at', { ascending: false }).limit(5),
      ])
      if ([p, l, e, d, r].some((x) => x.error)) {
        return setError(navigator.onLine ? 'Could not load the dashboard. Please try again.' : "You're offline. Connect to the internet to see the dashboard.")
      }
      setStats({ products: p.count ?? 0, low: l.count ?? 0, newEnq: e.count ?? 0, pending: d.count ?? 0 })
      setRecent((r.data ?? []) as unknown as Recent[])
    })()
  }, [])

  const cards = stats && [
    { label: 'Products', value: stats.products, to: '/admin/products' },
    { label: `Low stock (${LOW_STOCK} or fewer)`, value: stats.low, to: '/admin/products' },
    { label: 'New enquiries', value: stats.newEnq, to: '/admin/enquiries' },
    { label: 'Dealers awaiting approval', value: stats.pending, to: '/admin/dealers' },
  ]

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8">
      <h1 className="text-2xl font-bold text-[#2F4858]">Dashboard</h1>
      {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}
      {!stats && !error && <p>Loading…</p>}

      {cards && (
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cards.map((c) => {
            const body = (<><span className="block text-3xl font-bold">{c.value}</span><span className="block text-sm text-[#4b5963]">{c.label}</span></>)
            return (
              <li key={c.label}>
                <Link to={c.to} className="block min-h-24 rounded-md bg-white p-4 hover:bg-[#f0f2f3]">{body}</Link>
              </li>
            )
          })}
        </ul>
      )}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-bold">Recent enquiries</h2>
          <Link to="/admin/enquiries" className="text-sm underline">View all</Link>
        </div>
        {stats && recent.length === 0 && <p className="text-[#4b5963]">No enquiries yet.</p>}
        <ul className="divide-y divide-[#e6ebed] rounded-md bg-white px-3">
          {recent.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-3">
              <span className="truncate font-medium">{r.customers?.shop_name ?? 'Unknown shop'}</span>
              <span className="shrink-0 text-sm text-[#4b5963]">{r.status} · {when(r.created_at)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}