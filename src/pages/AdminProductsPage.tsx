import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { PackagePlus, Search } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { btnPrimary, input } from '../styles/ui'

const LOW_STOCK = 5
const inr = (n: number) => '₹' + Number(n).toLocaleString('en-IN')
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null)

type Row = {
  id: string; sku: string; name: string; actual_price: number; status: 'active' | 'draft' | 'deleted'
  brands: { name: string } | { name: string }[] | null
  categories: { name: string } | { name: string }[] | null
  inventory: { quantity_available: number } | { quantity_available: number }[] | null
  product_images: { image_url: string; sort_order: number }[]
}

export default function AdminProductsPage() {
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'draft'>('all')
  const notice = (useLocation().state ?? {}) as { added?: string; warning?: string }

  useEffect(() => {
    ;(async () => {
      const { data, error: err } = await supabase
        .from('products')
        .select('id, sku, name, actual_price, status, brands(name), categories(name), inventory(quantity_available), product_images(image_url, sort_order)')
        .neq('status', 'deleted')
        .order('created_at', { ascending: false })
        .limit(500)
      if (err) setError(navigator.onLine ? 'Could not load products. Please try again.' : "You're offline. Connect to the internet to see products.")
      else setRows((data ?? []) as unknown as Row[])
      setLoading(false)
    })()
  }, [])

  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return rows.filter((r) => (status === 'all' || r.status === status) && (!t || `${r.name} ${r.sku}`.toLowerCase().includes(t)))
  }, [rows, q, status])

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4 md:p-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#2F4858]">Products <span className="text-base font-normal text-[#4b5963]">({list.length})</span></h1>
        <Link to="/admin/products/new" className={btnPrimary}><PackagePlus size={20} aria-hidden className="mr-2" />Add product</Link>
      </div>

      {notice.added && <p role="status" className="rounded-md bg-[#cfe3d6] px-3 py-2 text-sm text-[#1d4d2f]">“{notice.added}” was added.</p>}
      {notice.warning && <p role="alert" className="rounded-md bg-[#F2B705] px-3 py-2 text-sm">{notice.warning}</p>}
      {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search size={20} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#4b5963]" />
          <input type="search" aria-label="Search products" placeholder="Search name or SKU" value={q} onChange={(e) => setQ(e.target.value)} className={`${input} pl-10`} />
        </div>
        <select aria-label="Filter by status" className={`${input} sm:w-44`} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="all">All statuses</option><option value="active">Active</option><option value="draft">Draft</option>
        </select>
      </div>

      {loading && <p>Loading…</p>}
      {!loading && !error && list.length === 0 && <p className="text-[#4b5963]">No products found.</p>}

      {list.length > 0 && (
        <div className="overflow-x-auto rounded-md bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-[#e6ebed] text-[#4b5963]">
              <tr><th className="p-3 font-medium">Product</th><th className="p-3 font-medium">Brand</th><th className="p-3 font-medium">Category</th><th className="p-3 text-right font-medium">Price</th><th className="p-3 text-right font-medium">Stock</th><th className="p-3 font-medium">Status</th></tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const stock = one(r.inventory)?.quantity_available ?? 0
                const img = [...r.product_images].sort((a, b) => a.sort_order - b.sort_order)[0]?.image_url
                return (
                  <tr key={r.id} className="border-b border-[#e6ebed] last:border-0">
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        {img ? <img src={img} alt="" className="size-10 rounded object-cover" /> : <div className="size-10 rounded bg-[#dfe4e6]" aria-hidden />}
                        <div><div className="font-semibold">{r.name}</div><div className="text-xs text-[#4b5963]">{r.sku}</div></div>
                      </div>
                    </td>
                    <td className="p-3">{one(r.brands)?.name ?? '—'}</td>
                    <td className="p-3">{one(r.categories)?.name ?? '—'}</td>
                    <td className="p-3 text-right">{inr(r.actual_price)}</td>
                    <td className={`p-3 text-right font-semibold ${stock <= LOW_STOCK ? 'text-[#b3261e]' : ''}`}>{stock}</td>
                    <td className="p-3 capitalize">{r.status}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}