import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import SearchBox from '../components/SearchBox'
import { useStore } from './Store'
import { useAuth } from '../lib/auth'
import { categoryIdsFor, inr, stockInfo, useCatalogue } from '../lib/Catalogue'
import { productImages } from '../data/images'
import { btnPrimary, input } from '../styles/ui'

const PAGE = 20

export default function ProductListPage() {
  const [params, setParams] = useSearchParams()
  const [pickedBrands, setPickedBrands] = useState<string[]>([])
  const [shown, setShown] = useState(PAGE)
  const sentinel = useRef<HTMLDivElement>(null)
  const { add } = useStore()
  const { role, approvedDealer } = useAuth()
  const { products, categories, loading, error } = useCatalogue()
  const signedIn = role !== 'guest'
  const q = params.get('q') ?? '', category = params.get('category') ?? '', sort = params.get('sort') ?? 'name'

  const brands = useMemo(() => [...new Set(products.map((p) => p.brand).filter(Boolean) as string[])].sort(), [products])
  const unit = (p: (typeof products)[number]) => (approvedDealer && p.dealerPrice != null ? p.dealerPrice : p.price)

  const list = useMemo(() => {
    const ids = category ? categoryIdsFor(categories, category) : null
    const t = q.trim().toLowerCase()
    const out = products.filter((p) =>
      (!ids || (p.categoryId && ids.includes(p.categoryId))) &&
      (!pickedBrands.length || (p.brand && pickedBrands.includes(p.brand))) &&
      (!t || `${p.name} ${p.sku}`.toLowerCase().includes(t)))
    return out.sort((a, b) => sort === 'price-asc' ? unit(a) - unit(b) : sort === 'price-desc' ? unit(b) - unit(a) : a.name.localeCompare(b.name))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, categories, q, category, sort, pickedBrands, approvedDealer])

  useEffect(() => setShown(PAGE), [q, category, sort, pickedBrands])
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setShown((n) => n + PAGE))
    io.observe(el)
    return () => io.disconnect()
  }, [list])

  const set = (k: string, v: string) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }) }
  const tops = categories.filter((c) => !c.parent_id)

  return (
    <div className="space-y-3 p-4 md:p-8">
      <div className="md:max-w-xl"><SearchBox value={q} onChange={(v) => set('q', v)} /></div>

      <div className="grid gap-2 sm:grid-cols-2">
        <select aria-label="Category" className={input} value={category} onChange={(e) => set('category', e.target.value)}>
          <option value="">All categories</option>
          {tops.map((t) => (
            <optgroup key={t.id} label={t.name}>
              <option value={t.id}>All {t.name}</option>
              {categories.filter((c) => c.parent_id === t.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </optgroup>
          ))}
        </select>
        <select aria-label="Sort by" className={input} value={sort} onChange={(e) => set('sort', e.target.value)}>
          <option value="name">Name A to Z</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option>
        </select>
      </div>

      {brands.length > 0 && (
        <details className="rounded-md border border-[#c9d0d3] bg-white p-3">
          <summary className="min-h-11 cursor-pointer font-semibold leading-[2.75rem]">Brands{pickedBrands.length > 0 && ` (${pickedBrands.length})`}</summary>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3">
            {brands.map((b) => (
              <label key={b} className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" className="size-5" checked={pickedBrands.includes(b)}
                  onChange={() => setPickedBrands((cur) => cur.includes(b) ? cur.filter((x) => x !== b) : [...cur, b])} />{b}
              </label>
            ))}
          </div>
        </details>
      )}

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
                <span className="block font-bold">{inr(unit(p))}{approvedDealer && p.dealerPrice != null && <span className="ml-1 text-xs font-normal text-[#4b5963] line-through">{inr(p.price)}</span>}</span>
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