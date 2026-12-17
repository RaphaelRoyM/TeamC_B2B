import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { X } from 'lucide-react'
import SearchBox from '../components/SearchBox'
import { useStore } from './Store'
import { useAuth } from '../lib/auth'
import { categoryIdsFor, inr, stockInfo, useCatalogue } from '../lib/Catalogue'
import { productImages } from '../data/images'
import { btnPrimary, input } from '../styles/ui'

const PAGE = 20

const chip = (on: boolean) =>
  `inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4858] ${
    on ? 'border-[#2F4858] bg-[#2F4858] text-white' : 'border-[#c9d0d3] bg-white text-[#1F2A33] hover:bg-[#e6ebed]'
  }`

export default function ProductListPage() {
  const [params, setParams] = useSearchParams()
  const [pickedBrands, setPickedBrands] = useState<string[]>([])
  const [shown, setShown] = useState(PAGE)
  const sentinel = useRef<HTMLDivElement>(null)
  const { add } = useStore()
  const { role, approvedDealer } = useAuth()
  const { products, categories, loading, error } = useCatalogue()
  const nav = useNavigate()
  const signedIn = role !== 'guest'
  const q = params.get('q') ?? '', category = params.get('category') ?? '', sort = params.get('sort') ?? 'name'
  const t = q.trim().toLowerCase()

  /** On scan: navigate directly to the product if the code is an exact SKU or
   *  barcode match; otherwise fall back to filtering the list. */
  const handleScan = (code: string) => {
    const c = code.trim()
    const match = products.find(
      (p) => p.sku === c || (p.barcode && p.barcode === c)
    )
    if (match) {
      nav(`/product/${match.sku}`)
    } else {
      const n = new URLSearchParams(params)
      c ? n.set('q', c) : n.delete('q')
      setParams(n, { replace: true })
    }
  }

  const hasWholesaleDiscount = (p: (typeof products)[number]) =>
    approvedDealer && p.dealerPrice != null && p.dealerPrice < p.price
  const unit = (p: (typeof products)[number]) =>
    approvedDealer && p.dealerPrice != null && p.dealerPrice < p.price ? p.dealerPrice : p.price

  // 1. Products in the selected category
  const inCategory = useMemo(() => {
    const ids = category ? categoryIdsFor(categories, category) : null
    return products.filter((p) => !ids || (p.categoryId && ids.includes(p.categoryId)))
  }, [products, categories, category])

  // 2. Brands available in that category (matching the search text), with counts
  const brandCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of inCategory) {
      if (!p.brand) continue
      if (t && !`${p.name} ${p.sku}`.toLowerCase().includes(t)) continue
      m.set(p.brand, (m.get(p.brand) ?? 0) + 1)
    }
    return m
  }, [inCategory, t])
  const brands = useMemo(() => [...brandCounts.keys()].sort((a, b) => a.localeCompare(b)), [brandCounts])

  // Picked brands that don't exist in this category are ignored automatically
  const activeBrands = useMemo(() => pickedBrands.filter((b) => brandCounts.has(b)), [pickedBrands, brandCounts])
  const brandKey = activeBrands.join('|')

  const list = useMemo(() => {
    const out = inCategory.filter((p) =>
      (!activeBrands.length || (p.brand && activeBrands.includes(p.brand))) &&
      (!t || `${p.name} ${p.sku}`.toLowerCase().includes(t)))
    return out.sort((a, b) => sort === 'price-asc' ? unit(a) - unit(b) : sort === 'price-desc' ? unit(b) - unit(a) : a.name.localeCompare(b.name))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inCategory, t, sort, brandKey, approvedDealer])

  useEffect(() => setShown(PAGE), [q, category, sort, brandKey])
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setShown((n) => n + PAGE))
    io.observe(el)
    return () => io.disconnect()
  }, [list])

  const set = (k: string, v: string) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }) }
  const toggleBrand = (b: string) => setPickedBrands((cur) => (cur.includes(b) ? cur.filter((x) => x !== b) : [...cur, b]))
  const clearAll = () => { set('category', ''); setPickedBrands([]) }

  const tops = categories.filter((c) => !c.parent_id)
  const categoryName = categories.find((c) => String(c.id) === category)?.name
  const hasFilters = !!category || activeBrands.length > 0

  return (
    <div className="space-y-3 p-4 md:p-8">
      <div className="md:max-w-xl"><SearchBox value={q} onChange={(v) => set('q', v)} onScan={handleScan} /></div>

      {/* Filters */}
      <section aria-label="Filters" className="space-y-3 rounded-lg border border-[#c9d0d3] bg-white p-3 md:p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#4b5963]">Category</span>
            <select className={input} value={category} onChange={(e) => set('category', e.target.value)}>
              <option value="">All categories</option>
              {tops.map((c) => (
                <Fragment key={c.id}>
                  <option value={c.id}>{c.name}</option>
                  {categories.filter((s) => s.parent_id === c.id).map((s) => (
                    <option key={s.id} value={s.id}>{'\u00A0\u00A0\u00A0'}{s.name}</option>
                  ))}
                </Fragment>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#4b5963]">Sort by</span>
            <select className={input} value={sort} onChange={(e) => set('sort', e.target.value)}>
              <option value="name">Name A to Z</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
            </select>
          </label>
        </div>

        {brands.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#4b5963]">
                Brand{categoryName ? ` in ${categoryName}` : ''}
              </span>
              {activeBrands.length > 0 && (
                <button type="button" onClick={() => setPickedBrands([])} className="min-h-10 px-2 text-sm font-medium text-[#2F4858] underline">
                  Clear brands
                </button>
              )}
            </div>
            <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto pr-1" role="group" aria-label="Filter by brand">
              {brands.map((b) => {
                const on = activeBrands.includes(b)
                return (
                  <button key={b} type="button" aria-pressed={on} onClick={() => toggleBrand(b)} className={chip(on)}>
                    {b}
                    <span className={`text-xs ${on ? 'text-white/70' : 'text-[#4b5963]'}`}>{brandCounts.get(b)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {hasFilters && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#e6ebed] pt-3">
            <span className="text-sm text-[#4b5963]">Active:</span>
            {category && (
              <button type="button" onClick={() => set('category', '')} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[#F2B705]/25 px-3 text-sm font-medium text-[#1F2A33]">
                {categoryName ?? 'Category'} <X size={14} aria-label="Remove category filter" />
              </button>
            )}
            {activeBrands.map((b) => (
              <button key={b} type="button" onClick={() => toggleBrand(b)} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[#F2B705]/25 px-3 text-sm font-medium text-[#1F2A33]">
                {b} <X size={14} aria-label={`Remove ${b} filter`} />
              </button>
            ))}
            <button type="button" onClick={clearAll} className="ml-auto min-h-9 px-2 text-sm font-semibold text-[#2F4858] underline">Clear all</button>
          </div>
        )}
      </section>

      {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}
      {loading && products.length === 0 && <p>Loading products…</p>}
      <p className="text-sm text-[#4b5963]">{list.length} products</p>

      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {list.slice(0, shown).map((p) => {
          const stock = stockInfo(p.stock)
          return (
            <li key={p.id} className="flex items-center gap-3 rounded-md bg-white p-3">
              <img src={p.images[0] ?? productImages(p.sku)[0]} alt="" className="size-16 shrink-0 rounded object-cover" loading="lazy" />
              <Link to={`/product/${p.sku}`} className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug">{p.name}</span>
                {signedIn && <span className="block truncate text-sm text-[#4b5963]">{p.sku}{p.brand && ` · ${p.brand}`}</span>}
                <span className="block font-bold">{inr(unit(p))}{hasWholesaleDiscount(p) && <span className="ml-1 text-xs font-normal text-[#4b5963] line-through">{inr(p.price)}</span>}</span>
                {signedIn && <span className={`block text-xs font-medium ${stock.cls}`}>{stock.text}</span>}
              </Link>
              {signedIn && <button className={btnPrimary} onClick={() => add(p.sku)}>Add</button>}
            </li>
          )
        })}
      </ul>
      {!loading && list.length === 0 && !error && <p className="py-8 text-center">No products match. Clear a filter or check the spelling.</p>}
      <div ref={sentinel} className="h-1" />
    </div>
  )
}