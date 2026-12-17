import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  BrickWall, Cog, Drill, Droplets, Hammer, HardHat, LayoutGrid, Nut, Package, PaintBucket, Wrench, Zap, type LucideIcon,
} from 'lucide-react'
import SearchBox from '../components/SearchBox'
import ImageCarousel from '../components/ImageCarousel'
import { useStore } from './Store'
import { useAuth } from '../lib/auth'
import { categoryIdsFor, inr, stockInfo, useCatalogue } from '../lib/Catalogue'
import { productImages } from '../data/images'
import { btnPrimary } from '../styles/ui'

const categoryIcons: Record<string, LucideIcon> = {
  'Construction Materials': BrickWall,
  'Electrical Supplies': Zap,
  'Fasteners': Nut,
  'Hand Tools': Hammer,
  'Hardware & Fittings': Wrench,
  'Paints & Accessories': PaintBucket,
  'Plumbing Supplies': Droplets,
  'Power Tools': Drill,
  'Safety Equipment': HardHat,
  'Spare Parts': Cog,
}
const PAGE = 24

export default function HomePage() {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string | null>(null) // null = all products
  const [sub, setSub] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE)
  const sentinel = useRef<HTMLDivElement>(null)
  const { add } = useStore()
  const { role, approvedDealer } = useAuth()
  const { products, categories, loading, error } = useCatalogue()
  const nav = useNavigate()
  const signedIn = role !== 'guest'
  const canEnquire = signedIn // the enquiry button shows only after login

  const tops = categories.filter((c) => !c.parent_id)
  const subs = cat ? categories.filter((c) => c.parent_id === cat) : []
  const list = useMemo(() => {
    const ids = sub ? [sub] : cat ? categoryIdsFor(categories, cat) : null
    return ids ? products.filter((p) => p.categoryId && ids.includes(p.categoryId)) : products
  }, [products, categories, cat, sub])
  const heading = categories.find((c) => c.id === (sub ?? cat))?.name ?? 'All products'

  useEffect(() => setShown(PAGE), [cat, sub])
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setShown((n) => n + PAGE))
    io.observe(el)
    return () => io.disconnect()
  }, [list])

  const railItem = (on: boolean) =>
    `flex min-h-11 min-w-20 shrink-0 flex-col items-center gap-1 rounded-md px-3 py-2 md:w-full md:min-w-0 md:flex-row md:gap-3 md:text-left ${
      on ? 'bg-[#2F4858] text-white' : 'text-[#2F4858] hover:bg-[#e6ebed] active:bg-[#e6ebed]'}`
  const railLabel = 'text-xs font-medium md:text-sm'

  return (
    <div className="p-4 md:p-8">
      <h1 className="mb-3 text-2xl font-bold text-[#2F4858] md:sr-only">PartsBook</h1>
      <div className="md:max-w-xl">
        <SearchBox
          value={q}
          onChange={setQ}
          onSubmit={() => nav(`/products?q=${encodeURIComponent(q)}`)}
          onScan={(code) => {
            const c = code.trim()
            const match = products.find((p) => p.sku === c || (p.barcode && p.barcode === c))
            if (match) {
              nav(`/product/${match.sku}`)
            } else {
              nav(`/products?q=${encodeURIComponent(c)}`)
            }
          }}
        />
      </div>

      <div className="mt-4 flex flex-col gap-3 md:flex-row md:gap-6">
        {/* Categories: a scrolling row on phones, a vertical list on the left from md up */}
        <nav aria-label="Categories" className="-mx-4 overflow-x-auto px-4 pb-1 md:sticky md:top-4 md:mx-0 md:max-h-[calc(100vh-2rem)] md:w-48 md:shrink-0 md:self-start md:overflow-y-auto md:overflow-x-visible md:px-0 md:pb-0">
          <ul className="flex gap-1 md:flex-col">
            <li className="hidden md:block">
              <button type="button" aria-pressed={cat === null} onClick={() => { setCat(null); setSub(null) }} className={railItem(cat === null)}>
                <LayoutGrid size={26} strokeWidth={1.8} aria-hidden /><span className={railLabel}>All</span>
              </button>
            </li>
            {tops.map((c) => {
              const Icon = categoryIcons[c.name] ?? Package
              const on = cat === c.id
              return (
                <li key={c.id} className="shrink-0 md:shrink">
                  <button type="button" aria-pressed={on} onClick={() => { setCat(on ? null : c.id); setSub(null) }} className={railItem(on)}>
                    <Icon size={26} strokeWidth={1.8} aria-hidden /><span className={railLabel}>{c.name}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        <section className="min-w-0 flex-1 space-y-3" aria-live="polite">
          {subs.length > 0 && (
            <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Subcategories">
              {subs.map((s) => (
                <li key={s.id} className="shrink-0">
                  <button type="button" aria-pressed={sub === s.id} onClick={() => setSub(sub === s.id ? null : s.id)}
                    className={`min-h-11 rounded-full border px-4 text-sm ${sub === s.id ? 'border-[#2F4858] bg-[#2F4858] text-white' : 'border-[#9aa5ab] bg-white'}`}>{s.name}</button>
                </li>
              ))}
            </ul>
          )}

          {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}
          {loading && products.length === 0 && <p>Loading products…</p>}

          <h2 className="text-lg font-bold">{heading} <span className="text-sm font-normal text-[#4b5963]">({list.length})</span></h2>
          {!loading && list.length === 0 && !error && <p className="text-[#4b5963]">No products here yet.</p>}

          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
            {list.slice(0, shown).map((p) => {
              const stock = stockInfo(p.stock)
              return (
                <li key={p.id} className="flex flex-col gap-2 rounded-md bg-white p-2">
                  <ImageCarousel images={p.images.length ? p.images : [productImages(p.sku)[0]]} alt={p.name} />
                  <Link to={`/product/${p.sku}`} className="flex-1 px-1">
                    <span className="block font-semibold leading-snug">{p.name}</span>
                    {signedIn && <span className="block text-sm text-[#4b5963]">{p.sku}{p.brand && ` · ${p.brand}`}</span>}
                    {approvedDealer && p.dealerPrice != null && p.dealerPrice < p.price ? (
                      <>
                        <span className="block font-bold">{inr(p.dealerPrice)} <span className="text-xs font-normal text-[#4b5963]">your price</span></span>
                        <span className="block text-sm text-[#4b5963] line-through">{inr(p.price)}</span>
                      </>
                    ) : <span className="block font-bold">{inr(p.price)}</span>}
                    {signedIn && <span className={`block text-sm font-medium ${stock.cls}`}>{stock.text}</span>}
                  </Link>
                  {canEnquire && <button type="button" className={`${btnPrimary} w-full`} onClick={() => add(p.sku)}>Add to enquiry</button>}
                </li>
              )
            })}
          </ul>
          <div ref={sentinel} className="h-1" />
        </section>
      </div>
    </div>
  )
}