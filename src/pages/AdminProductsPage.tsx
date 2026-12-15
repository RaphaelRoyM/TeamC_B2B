import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, ExternalLink, PackagePlus, Search, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { btnGhost, btnPrimary, input } from '../styles/ui'
import AddProductPanel from './AdminAddProductPage'

const LOW_STOCK = 10
const inr = (n: number) => '₹' + Number(n).toLocaleString('en-IN')
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null)

type Row = {
  id: string
  sku: string
  name: string
  description: string | null
  actual_price: number
  unit: string
  status: 'active' | 'draft' | 'deleted'
  specifications: Record<string, string>
  datasheet_url: string | null
  brands: { name: string } | { name: string }[] | null
  categories: { name: string } | { name: string }[] | null
  inventory: { quantity_available: number } | { quantity_available: number }[] | null
  product_images: { image_url: string; sort_order: number }[]
}

// ── Product detail modal ──────────────────────────────────────────────────────

function ProductModal({ product, onClose }: { product: Row; onClose: () => void }) {
  const images = [...product.product_images].sort((a, b) => a.sort_order - b.sort_order)
  const [imgIdx, setImgIdx] = useState(0)
  const stock = one(product.inventory)?.quantity_available ?? 0
  const specs = product.specifications ?? {}
  const specEntries = Object.entries(specs)

  const prev = () => setImgIdx((i) => (i - 1 + images.length) % images.length)
  const next = () => setImgIdx((i) => (i + 1) % images.length)

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40 bg-black/40" aria-hidden onClick={onClose} />

      {/* Modal */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={product.name}
        className="fixed left-1/2 top-1/2 z-50 w-full max-w-2xl -translate-x-1/2 -translate-y-1/2 max-h-[90vh] overflow-y-auto rounded-xl bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#e6ebed] bg-white px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#2F4858] leading-snug">{product.name}</h2>
            <p className="text-xs text-[#4b5963] mt-0.5">SKU: {product.sku}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 rounded-md p-1 hover:bg-[#e6ebed] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F4858]"
          >
            <X size={22} aria-hidden />
          </button>
        </div>

        <div className="px-5 py-5 space-y-6">

          {/* Images */}
          {images.length > 0 ? (
            <div className="space-y-2">
              <div className="relative overflow-hidden rounded-lg bg-[#f5f7f8]">
                <img
                  src={images[imgIdx].image_url}
                  alt={`${product.name} image ${imgIdx + 1}`}
                  className="mx-auto max-h-72 w-full object-contain"
                />
                {images.length > 1 && (
                  <>
                    <button
                      onClick={prev}
                      aria-label="Previous image"
                      className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-1 shadow hover:bg-white"
                    >
                      <ChevronLeft size={20} aria-hidden />
                    </button>
                    <button
                      onClick={next}
                      aria-label="Next image"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-1 shadow hover:bg-white"
                    >
                      <ChevronRight size={20} aria-hidden />
                    </button>
                    <span className="absolute bottom-2 right-3 rounded-full bg-black/50 px-2 py-0.5 text-xs text-white">
                      {imgIdx + 1} / {images.length}
                    </span>
                  </>
                )}
              </div>

              {/* Thumbnail strip */}
              {images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {images.map((img, i) => (
                    <button
                      key={i}
                      onClick={() => setImgIdx(i)}
                      aria-label={`Image ${i + 1}`}
                      className={`shrink-0 size-14 overflow-hidden rounded border-2 transition ${i === imgIdx ? 'border-[#F2B705]' : 'border-transparent'}`}
                    >
                      <img src={img.image_url} alt="" className="size-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex h-40 items-center justify-center rounded-lg bg-[#f5f7f8] text-sm text-[#4b5963]">
              No images uploaded
            </div>
          )}

          {/* Key details grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Detail label="Price">{inr(product.actual_price)}</Detail>
            <Detail label="Stock">
              <span className={stock <= LOW_STOCK ? 'text-[#b3261e] font-semibold' : ''}>
                {stock} {stock <= LOW_STOCK && stock > 0 ? '(low)' : stock === 0 ? '(out)' : ''}
              </span>
            </Detail>
            <Detail label="Unit">{product.unit}</Detail>
            <Detail label="Status">
              <span className={`capitalize font-medium ${product.status === 'active' ? 'text-[#1d4d2f]' : 'text-[#4b5963]'}`}>
                {product.status}
              </span>
            </Detail>
            <Detail label="Brand">{one(product.brands)?.name ?? '—'}</Detail>
            <Detail label="Category">{one(product.categories)?.name ?? '—'}</Detail>
            {product.sku && <Detail label="SKU">{product.sku}</Detail>}
          </div>

          {/* Description */}
          {product.description && (
            <section>
              <h3 className="mb-1 text-sm font-semibold text-[#2F4858]">Description</h3>
              <p className="text-sm text-[#1F2A33] leading-relaxed whitespace-pre-wrap">{product.description}</p>
            </section>
          )}

          {/* Specifications */}
          {specEntries.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold text-[#2F4858]">Specifications</h3>
              <dl className="divide-y divide-[#e6ebed] rounded-lg border border-[#e6ebed] overflow-hidden">
                {specEntries.map(([k, v]) => (
                  <div key={k} className="flex gap-2 px-3 py-2 text-sm even:bg-[#f5f7f8]">
                    <dt className="w-2/5 shrink-0 font-medium text-[#2F4858]">{k}</dt>
                    <dd className="text-[#1F2A33]">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* Datasheet */}
          {product.datasheet_url && (
            <a
              href={product.datasheet_url}
              target="_blank"
              rel="noopener noreferrer"
              className={`${btnGhost} inline-flex`}
            >
              <ExternalLink size={16} aria-hidden className="mr-2" />
              View datasheet (PDF)
            </a>
          )}
        </div>
      </div>
    </>
  )
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-[#f5f7f8] px-3 py-2">
      <p className="text-xs text-[#4b5963]">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-[#1F2A33]">{children}</p>
    </div>
  )
}

// ── Products page ─────────────────────────────────────────────────────────────

export default function AdminProductsPage() {
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'draft'>('all')
  const [panelOpen, setPanelOpen] = useState(false)
  const [selected, setSelected] = useState<Row | null>(null)
  const [notice, setNotice] = useState<{ added?: string; warning?: string }>({})

  const fetchProducts = async () => {
    const { data, error: err } = await supabase
      .from('products')
      .select('id, sku, name, description, actual_price, unit, status, specifications, datasheet_url, brands(name), categories(name), inventory(quantity_available), product_images(image_url, sort_order)')
      .neq('status', 'deleted')
      .order('created_at', { ascending: false })
      .limit(500)
    if (err) setError(navigator.onLine ? 'Could not load products. Please try again.' : "You're offline. Connect to the internet to see products.")
    else setRows((data ?? []) as unknown as Row[])
    setLoading(false)
  }

  useEffect(() => { fetchProducts() }, [])

  const handleAdded = (name: string, warning?: string) => {
    setPanelOpen(false)
    setNotice({ added: name, warning })
    fetchProducts()
  }

  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return rows.filter((r) => (status === 'all' || r.status === status) && (!t || `${r.name} ${r.sku}`.toLowerCase().includes(t)))
  }, [rows, q, status])

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4 md:p-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#2F4858]">
          Products <span className="text-base font-normal text-[#4b5963]">({list.length})</span>
        </h1>
        <button onClick={() => { setNotice({}); setPanelOpen(true) }} className={btnPrimary}>
          <PackagePlus size={20} aria-hidden className="mr-2" />Add product
        </button>
      </div>

      {notice.added && <p role="status" className="rounded-md bg-[#cfe3d6] px-3 py-2 text-sm text-[#1d4d2f]">"{notice.added}" was added.</p>}
      {notice.warning && <p role="alert" className="rounded-md bg-[#F2B705] px-3 py-2 text-sm">{notice.warning}</p>}
      {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search size={20} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#4b5963]" />
          <input
            type="search"
            aria-label="Search products"
            placeholder="Search name or SKU"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={`${input} pl-10`}
          />
        </div>
        <select
          aria-label="Filter by status"
          className={`${input} sm:w-44`}
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="draft">Draft</option>
        </select>
      </div>

      {loading && <p>Loading…</p>}
      {!loading && !error && list.length === 0 && <p className="text-[#4b5963]">No products found.</p>}

      {list.length > 0 && (
        <div className="overflow-x-auto rounded-md bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-[#e6ebed] text-[#4b5963]">
              <tr>
                <th className="p-3 font-medium">Product</th>
                <th className="p-3 font-medium">Brand</th>
                <th className="p-3 font-medium">Category</th>
                <th className="p-3 text-right font-medium">Price</th>
                <th className="p-3 text-right font-medium">Stock</th>
                <th className="p-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const stock = one(r.inventory)?.quantity_available ?? 0
                const img = [...r.product_images].sort((a, b) => a.sort_order - b.sort_order)[0]?.image_url
                return (
                  <tr
                    key={r.id}
                    onClick={() => setSelected(r)}
                    className="cursor-pointer border-b border-[#e6ebed] last:border-0 hover:bg-[#f5f7f8] transition-colors"
                  >
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        {img
                          ? <img src={img} alt="" className="size-10 rounded object-cover" />
                          : <div className="size-10 rounded bg-[#dfe4e6]" aria-hidden />
                        }
                        <div>
                          <div className="font-semibold">{r.name}</div>
                          <div className="text-xs text-[#4b5963]">{r.sku}</div>
                        </div>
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

      {selected && <ProductModal product={selected} onClose={() => setSelected(null)} />}

      {panelOpen && (
        <AddProductPanel
          onClose={() => setPanelOpen(false)}
          onAdded={handleAdded}
        />
      )}
    </div>
  )
}
