import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Cog, Drill, Hammer, Package, Wrench, type LucideIcon } from 'lucide-react'
import SearchBox from '../components/SearchBox'
import { useStore } from './Store'
import { categories, price, products } from '../data/data'
import { btnPrimary } from '../styles/ui'

const categoryIcons: Record<string, LucideIcon> = {
  'Hand Tools': Hammer,
  'Power Tools': Drill,
  'Hardware': Wrench,
  'Spare Parts': Cog,
}

export default function HomePage() {
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const results = useRef<HTMLElement>(null)
  const { dealer, add } = useStore()
  const nav = useNavigate()

  const list = selected ? products.filter((p) => p.category === selected) : []

  const pick = (c: string) => {
    const next = selected === c ? null : c
    setSelected(next)
    if (next) setTimeout(() => results.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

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
                onClick={() => pick(c)}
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

      <section ref={results} aria-live="polite" className="scroll-mt-4">
        {selected ? (
          <>
            <h2 className="mb-3 text-lg font-bold">{selected} <span className="text-sm font-normal text-[#4b5963]">({list.length} products)</span></h2>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((p) => (
                <li key={p.sku} className="flex items-center gap-3 rounded-md bg-white p-3">
                  <Link to={`/product/${p.sku}`} className="flex-1">
                    <span className="block font-semibold">{p.name}</span>
                    {dealer && <span className="block text-sm text-[#4b5963]">{p.sku} · {p.brand}</span>}
                    <span className="block font-bold">{price(p.price)}</span>
                  </Link>
                  <button type="button" className={btnPrimary} onClick={() => add(p.sku)}>Add</button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-[#4b5963]">Choose a category to see its products.</p>
        )}
      </section>
    </div>
  )
}