import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Cog, Drill, Hammer, Package, Wrench, type LucideIcon } from 'lucide-react'
import SearchBox from '../components/SearchBox'
import ImageCarousel from '../components/ImageCarousel'
import { useStore } from './Store'
import { categories, price, products } from '../data/data'
import { productImages } from '../data/images'
import { btnPrimary } from '../styles/ui'

const categoryIcons: Record<string, LucideIcon> = {
  'Hand Tools': Hammer,
  'Power Tools': Drill,
  'Hardware': Wrench,
  'Spare Parts': Cog,
}

const PAGE = 24

export default function HomePage() {
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<string | null>(null) // null = all products
  const [shown, setShown] = useState(PAGE)
  const sentinel = useRef<HTMLDivElement>(null)
  const { dealer, add } = useStore()
  const nav = useNavigate()

  const list = useMemo(() => (selected ? products.filter((p) => p.category === selected) : products), [selected])

  useEffect(() => setShown(PAGE), [selected])
  useEffect(() => { // endless scroll for large catalogs
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setShown((n) => n + PAGE))
    io.observe(el)
    return () => io.disconnect()
  }, [list])

  return (
    <div className="space-y-5 p-4 md:p-8">
      <h1 className="text-2xl font-bold text-[#2F4858] md:sr-only">PartsBook</h1>
      <div className="md:max-w-xl">
        <SearchBox value={q} onChange={setQ} onSubmit={() => nav(`/products?q=${encodeURIComponent(q)}`)} />
      </div>

      <ul className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:gap-3 md:overflow-visible md:px-0">
        {categories.map((c) => {
          const Icon = categoryIcons[c] ?? Package
          const on = selected === c
          return (
            <li key={c} className="shrink-0">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => setSelected(on ? null : c)} // tap again to show all
                className={`flex min-h-11 min-w-20 flex-col items-center gap-1 rounded-md px-3 py-2 md:min-w-32 md:flex-row md:gap-3 md:px-4 ${
                  on ? 'bg-[#2F4858] text-white' : 'text-[#2F4858] hover:bg-[#e6ebed] active:bg-[#e6ebed]'}`}
              >
                <Icon size={28} strokeWidth={1.8} aria-hidden />
                <span className="text-xs font-medium md:text-sm">{c}</span>
              </button>
            </li>
          )
        })}
      </ul>

      <section aria-live="polite">
        <h2 className="mb-3 text-lg font-bold">
          {selected ?? 'All products'} <span className="text-sm font-normal text-[#4b5963]">({list.length})</span>
        </h2>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {list.slice(0, shown).map((p) => (
            <li key={p.sku} className="flex flex-col gap-2 rounded-md bg-white p-2">
              <ImageCarousel images={productImages(p.sku)} alt={p.name} />
              <Link to={`/product/${p.sku}`} className="flex-1 px-1">
                <span className="block font-semibold leading-snug">{p.name}</span>
                {dealer && <span className="block text-sm text-[#4b5963]">{p.sku} · {p.brand}</span>}
                <span className="block font-bold">{price(p.price)}</span>
              </Link>
              <button type="button" className={`${btnPrimary} w-full`} onClick={() => add(p.sku)}>Add to enquiry</button>
            </li>
          ))}
        </ul>
        <div ref={sentinel} className="h-1" />
      </section>
    </div>
  )
}