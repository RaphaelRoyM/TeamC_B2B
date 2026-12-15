import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import SearchBox from '../components/SearchBox'
import { brands, categories, price, products } from '../data/data'
import { useStore } from './Store'
import { btnPrimary } from '../styles/ui'

const PAGE = 20

export default function ProductListPage() {
  const [params, setParams] = useSearchParams()
  const [pickedBrands, setPickedBrands] = useState<string[]>([])
  const [shown, setShown] = useState(PAGE)
  const sentinel = useRef<HTMLDivElement>(null)
  const { dealer, add } = useStore()
  const q = params.get('q') ?? '', category = params.get('category') ?? ''

  const list = useMemo(() => products.filter((p) =>
    (!category || p.category === category) &&
    (!pickedBrands.length || pickedBrands.includes(p.brand)) &&
    (!q || `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase()))
  ), [q, category, pickedBrands])

  useEffect(() => setShown(PAGE), [q, category, pickedBrands])
  useEffect(() => { 
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setShown((n) => n + PAGE))
    io.observe(el)
    return () => io.disconnect()
  }, [list])

  const set = (k: string, v: string) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }) }

  return (
    <div className="space-y-3 p-4">
      <SearchBox value={q} onChange={(v) => set('q', v)} />
      <details className="rounded-md border border-[#c9d0d3] bg-white p-3">
        <summary className="min-h-11 cursor-pointer font-semibold leading-[2.75rem]">Filters</summary>
        <label className="block text-sm font-medium">Category
          <select className="mt-1 min-h-11 w-full rounded-md border border-[#9aa5ab] px-2" value={category} onChange={(e) => set('category', e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <fieldset className="mt-3"><legend className="text-sm font-medium">Brand</legend>
          {brands.map((b) => (
            <label key={b} className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" className="size-5" checked={pickedBrands.includes(b)}
                onChange={() => setPickedBrands((cur) => cur.includes(b) ? cur.filter((x) => x !== b) : [...cur, b])} />
              {b}
            </label>
          ))}
        </fieldset>
      </details>
      <p className="text-sm text-[#4b5963]">{list.length} products</p>
      <ul className="space-y-2">
        {list.slice(0, shown).map((p) => (
          <li key={p.sku} className="flex items-center gap-3 rounded-md bg-white p-3">
            <Link to={`/product/${p.sku}`} className="flex-1">
              <span className="block font-semibold">{p.name}</span>
              {dealer && <span className="block text-sm text-[#4b5963]">{p.sku} · {p.brand}</span>}
              <span className="block font-bold">{price(p.price)}</span>
            </Link>
            <button className={btnPrimary} onClick={() => add(p.sku)}>Add</button>
          </li>
        ))}
      </ul>
      {list.length === 0 && <p className="py-8 text-center">No products match. Clear a filter or check the spelling.</p>}
      <div ref={sentinel} className="h-1" />
    </div>
  )
}