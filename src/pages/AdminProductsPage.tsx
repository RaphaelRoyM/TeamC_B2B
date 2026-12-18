import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, FileSpreadsheet, PackagePlus, Pencil, Search, ScanLine, Trash2, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { btnGhost, btnPrimary, input } from '../styles/ui'
import AddProductPanel, { type EditProductData } from './AdminAddProductPage'
import BarcodeScanner from '../components/BarcodeScanner'
import CsvUploadPanel from '../components/CsvUploadPanel'

const LOW_STOCK = 10
const inr = (n: number) => '₹' + Number(n).toLocaleString('en-IN')
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null)

type Row = {
  id: string
  sku: string
  barcode: string | null
  name: string
  description: string | null
  actual_price: number
  wholesale_discount_percentage: number
  unit: string
  status: 'active' | 'draft' | 'deleted'
  specifications: Record<string, string>
  brands: { name: string; id?: string } | { name: string; id?: string }[] | null
  categories: { name: string; id?: string } | { name: string; id?: string }[] | null
  inventory: { quantity_available: number } | { quantity_available: number }[] | null
  product_images: { id: string; image_url: string; sort_order: number }[]
}

// ── Product detail modal ──────────────────────────────────────────────────────

function ProductModal({ product, onClose }: { product: Row; onClose: () => void }) {
  const images = [...product.product_images].sort((a, b) => a.sort_order - b.sort_order)
  const [imgIdx, setImgIdx] = useState(0)
  const stock = one(product.inventory)?.quantity_available ?? 0
  const specEntries = Object.entries(product.specifications ?? {})

  const prev = () => setImgIdx((i) => (i - 1 + images.length) % images.length)
  const next = () => setImgIdx((i) => (i + 1) % images.length)

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40" aria-hidden onClick={onClose} />
      <div
        role="dialog" aria-modal="true" aria-label={product.name}
        className="fixed left-1/2 top-1/2 z-50 w-full max-w-2xl -translate-x-1/2 -translate-y-1/2 max-h-[90vh] overflow-y-auto rounded-xl bg-white shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#e6ebed] bg-white px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#2F4858] leading-snug">{product.name}</h2>
            <p className="text-xs text-[#4b5963] mt-0.5">SKU: {product.sku}</p>
          </div>
          <button onClick={onClose} aria-label="Close"
            className="shrink-0 rounded-md p-1 hover:bg-[#e6ebed] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F4858]">
            <X size={22} aria-hidden />
          </button>
        </div>

        <div className="px-5 py-5 space-y-6">
          {images.length > 0 ? (
            <div className="space-y-2">
              <div className="relative overflow-hidden rounded-lg bg-[#f5f7f8]">
                <img src={images[imgIdx].image_url} alt={`${product.name} image ${imgIdx + 1}`}
                  className="mx-auto max-h-72 w-full object-contain" />
                {images.length > 1 && (
                  <>
                    <button onClick={prev} aria-label="Previous image"
                      className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-1 shadow hover:bg-white">
                      <ChevronLeft size={20} aria-hidden />
                    </button>
                    <button onClick={next} aria-label="Next image"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-1 shadow hover:bg-white">
                      <ChevronRight size={20} aria-hidden />
                    </button>
                    <span className="absolute bottom-2 right-3 rounded-full bg-black/50 px-2 py-0.5 text-xs text-white">
                      {imgIdx + 1} / {images.length}
                    </span>
                  </>
                )}
              </div>
              {images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {images.map((img, i) => (
                    <button key={i} onClick={() => setImgIdx(i)} aria-label={`Image ${i + 1}`}
                      className={`shrink-0 size-14 overflow-hidden rounded border-2 transition ${i === imgIdx ? 'border-[#F2B705]' : 'border-transparent'}`}>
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

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Detail label="Original Price">
              {inr(product.actual_price)}
            </Detail>
            <Detail label="Wholesale Discount">
              {Number(product.wholesale_discount_percentage ?? 0)}%
            </Detail>
            <Detail label="Wholesale Price">
              {inr(
                product.actual_price *
                (1 - Number(product.wholesale_discount_percentage ?? 0) / 100)
              )}
            </Detail>
            <Detail label="Stock">
              <span className={stock <= LOW_STOCK ? 'text-[#b3261e] font-semibold' : ''}>
                {stock}{stock <= LOW_STOCK && stock > 0 ? ' (low)' : stock === 0 ? ' (out)' : ''}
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
            <Detail label="SKU">{product.sku}</Detail>
          </div>

          {product.description && (
            <section>
              <h3 className="mb-1 text-sm font-semibold text-[#2F4858]">Description</h3>
              <p className="text-sm text-[#1F2A33] leading-relaxed whitespace-pre-wrap">{product.description}</p>
            </section>
          )}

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

// ── Delete confirmation dialog ────────────────────────────────────────────────

function DeleteConfirm({ name, onConfirm, onCancel, busy }: {
  name: string; onConfirm: () => void; onCancel: () => void; busy: boolean
}) {
  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40" aria-hidden onClick={onCancel} />
      <div
        role="dialog" aria-modal="true" aria-label="Delete product"
        className="fixed left-1/2 top-1/2 z-50 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white p-6 shadow-2xl"
      >
        <h2 className="text-lg font-bold text-[#2F4858]">Delete product?</h2>
        <p className="mt-2 text-sm text-[#4b5963]">
          <span className="font-semibold text-[#1F2A33]">"{name}"</span> will be hidden from the catalogue. This can be undone from the database.
        </p>
        <div className="mt-5 flex gap-3 justify-end">
          <button onClick={onCancel} disabled={busy} className={btnGhost}>Cancel</button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-[#b3261e] px-4 text-sm font-semibold text-white disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b3261e]"
          >
            {busy ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </>
  )
}

// ── Products page ─────────────────────────────────────────────────────────────

export default function AdminProductsPage() {
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'draft'>('all')

  // Panel state: null = closed, undefined = add mode, Row = edit mode
  const [panelProduct, setPanelProduct] = useState<Row | null | undefined>(undefined)
  const panelOpen = panelProduct !== undefined

  const [selected, setSelected] = useState<Row | null>(null)         // view detail modal
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null) // delete confirm
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'warning' } | null>(null)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [csvPanelOpen, setCsvPanelOpen] = useState(false)

  const fetchProducts = async () => {
    const { data, error: err } = await supabase
      .from('products')
      .select('id, sku, barcode, name, description, actual_price, wholesale_discount_percentage, unit, status, specifications, brands(id, name), categories(id, name), inventory(quantity_available), product_images(id, image_url, sort_order)')
      .neq('status', 'deleted')
      .order('created_at', { ascending: false })
      .limit(500)
    if (err) setError(navigator.onLine ? 'Could not load products. Please try again.' : "You're offline.")
    else setRows((data ?? []) as unknown as Row[])
    setLoading(false)
  }

  useEffect(() => { fetchProducts() }, [])

  const handlePanelDone = (name: string, warning?: string) => {
    setPanelProduct(undefined)
    setNotice(warning
      ? { text: warning, type: 'warning' }
      : { text: `"${name}" ${panelProduct ? 'updated' : 'added'} successfully.`, type: 'success' }
    )
    fetchProducts()
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleteBusy(true)
    const { error: derr } = await supabase
      .from('products')
      .update({ status: 'deleted', deleted_at: new Date().toISOString() })
      .eq('id', deleteTarget.id)
    setDeleteBusy(false)
    if (derr) {
      setNotice({ text: 'Could not delete the product. Please try again.', type: 'warning' })
    } else {
      setNotice({ text: `"${deleteTarget.name}" was deleted.`, type: 'success' })
      fetchProducts()
    }
    setDeleteTarget(null)
  }

  // Build EditProductData from a Row
  const toEditData = (r: Row): EditProductData => ({
    id: r.id,
    sku: r.sku,
    barcode: r.barcode,
    name: r.name,
    description: r.description,
    category_id: (one(r.categories) as { id?: string })?.id ?? '',
    brand_id: (one(r.brands) as { id?: string })?.id ?? null,
    unit: r.unit,
    actual_price: r.actual_price,
    wholesale_discount_percentage: r.wholesale_discount_percentage ?? 0,
    stock: one(r.inventory)?.quantity_available ?? 0,
    status: r.status,
    specifications: r.specifications ?? {},
    product_images: r.product_images.map((img) => ({
      id: img.id,
      image_url: img.image_url,
      sort_order: img.sort_order,
    })),
  })

  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return rows.filter((r) => (status === 'all' || r.status === status) && (!t || `${r.name} ${r.sku} ${r.barcode ?? ''}`.toLowerCase().includes(t)))
  }, [rows, q, status])

  const discountedPrice = (price: number, discount: number) => {
    return price - (price * discount) / 100
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4 md:p-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#2F4858]">
          Products <span className="text-base font-normal text-[#4b5963]">({list.length})</span>
        </h1>
        <div className="flex gap-2">
          <button onClick={() => setCsvPanelOpen(true)} className={btnGhost}>
            <FileSpreadsheet size={20} aria-hidden className="mr-2" />Import CSV
          </button>
          <button onClick={() => { setNotice(null); setPanelProduct(null) }} className={btnPrimary}>
            <PackagePlus size={20} aria-hidden className="mr-2" />Add product
          </button>
        </div>
      </div>

      {notice && (
        <p
          role={notice.type === 'warning' ? 'alert' : 'status'}
          className={`rounded-md px-3 py-2 text-sm ${notice.type === 'success' ? 'bg-[#cfe3d6] text-[#1d4d2f]' : 'bg-[#F2B705] text-[#1F2A33]'}`}
        >
          {notice.text}
        </p>
      )}
      {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search size={20} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#4b5963]" />
          <input type="search" aria-label="Search products" placeholder="Search name, SKU or barcode"
            value={q} onChange={(e) => setQ(e.target.value)} className={`${input} pl-10 pr-12`} />
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            aria-label="Scan barcode with camera"
            title="Scan barcode"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[#4b5963] hover:bg-[#e6ebed] hover:text-[#2F4858] transition-colors"
          >
            <ScanLine size={20} aria-hidden />
          </button>
        </div>
        <select aria-label="Filter by status" className={`${input} sm:w-44`}
          value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="draft">Draft</option>
        </select>
      </div>

      {loading && <p>Loading…</p>}
      {!loading && !error && list.length === 0 && <p className="text-[#4b5963]">No products found.</p>}

      {list.length > 0 && (
        <div className="overflow-x-auto rounded-md bg-white">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="border-b border-[#e6ebed] text-[#4b5963]">
              <tr>
                <th className="p-3 font-medium">Product</th>
                <th className="p-3 font-medium">Brand</th>
                <th className="p-3 font-medium">Category</th>
                <th className="p-3 text-right font-medium">Price</th>
                <th className="p-3 text-right font-medium">Wholesale Discount</th>
                <th className="p-3 text-right font-medium">Stock</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Actions</th>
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
                    <td className="p-3 text-right">
                      <div className="font-semibold text-green-700">
                        {Number(r.wholesale_discount_percentage ?? 0)}% OFF
                      </div>
                      <div className="text-xs text-gray-500">
                        {inr(
                          discountedPrice(
                            r.actual_price,
                            Number(r.wholesale_discount_percentage ?? 0)
                          )
                        )}
                      </div>
                    </td>
                    <td className={`p-3 text-right font-semibold ${stock <= LOW_STOCK ? 'text-[#b3261e]' : ''}`}>{stock}</td>
                    <td className="p-3 capitalize">{r.status}</td>
                    <td className="p-3">
                      <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          aria-label={`Edit ${r.name}`}
                          onClick={() => { setNotice(null); setPanelProduct(r) }}
                          className="inline-flex size-9 items-center justify-center rounded-md border border-[#2F4858] text-[#2F4858] hover:bg-[#e6ebed] transition-colors"
                        >
                          <Pencil size={15} aria-hidden />
                        </button>
                        <button
                          aria-label={`Delete ${r.name}`}
                          onClick={() => setDeleteTarget(r)}
                          className="inline-flex size-9 items-center justify-center rounded-md border border-[#b3261e] text-[#b3261e] hover:bg-[#fce9e8] transition-colors"
                        >
                          <Trash2 size={15} aria-hidden />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* View detail modal */}
      {selected && <ProductModal product={selected} onClose={() => setSelected(null)} />}

      {/* Delete confirm */}
      {deleteTarget && (
        <DeleteConfirm
          name={deleteTarget.name}
          busy={deleteBusy}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {/* Barcode scanner */}
      {scannerOpen && (
        <BarcodeScanner
          onScanned={(value) => {
            setScannerOpen(false)
            const c = value.trim()
            const match = rows.find(
              (r) => r.sku === c || (r.barcode && r.barcode === c)
            )
            if (match) {
              setSelected(match)
            } else {
              setQ(c)
            }
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}

      {/* CSV import panel */}
      {csvPanelOpen && (
        <CsvUploadPanel
          onClose={() => setCsvPanelOpen(false)}
          onImported={(count) => {
            setCsvPanelOpen(false)
            setNotice({ text: `${count} product(s) imported successfully.`, type: 'success' })
            fetchProducts()
          }}
        />
      )}

      {/* Add / Edit panel */}
      {panelOpen && (
        <AddProductPanel
          onClose={() => setPanelProduct(undefined)}
          onAdded={handlePanelDone}
          editProduct={panelProduct ? toEditData(panelProduct) : null}
        />
      )}
    </div>
  )
}
