import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'

export type Category = { id: string; name: string; slug: string; parent_id: string | null }
type Base = {
  id: string; sku: string; name: string; description: string | null; unit: string; price: number
  brand: string | null; categoryId: string | null; category: string | null; stock: number
  images: string[]; specs: Record<string, string>; datasheetUrl: string | null
}
export type CatalogueProduct = Base & { dealerPrice: number | null }
type Snapshot = { products: Base[]; categories: Category[] }

export const inr = (n: number) => '₹' + n.toLocaleString('en-IN')
export const stockInfo = (n: number) =>
  n <= 0 ? { text: 'Out of stock', cls: 'text-[#b3261e]' }
  : n <= 5 ? { text: `Only ${n} left`, cls: 'text-[#8a5a00]' }
  : { text: 'In stock', cls: 'text-[#1d4d2f]' }
export const categoryIdsFor = (cats: Category[], id: string) => [id, ...cats.filter((c) => c.parent_id === id).map((c) => c.id)]

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>
const toProduct = (r: Row): Base => ({
  id: r.id, sku: r.sku, name: r.name, description: r.description, unit: r.unit ?? 'piece', price: Number(r.actual_price),
  brand: one<{ name: string }>(r.brands)?.name ?? null,
  categoryId: r.category_id, category: one<{ name: string }>(r.categories)?.name ?? null,
  stock: one<{ quantity_available: number }>(r.inventory)?.quantity_available ?? 0,
  images: [...(r.product_images ?? [])].sort((a: Row, b: Row) => a.sort_order - b.sort_order).map((i: Row) => i.image_url as string),
  specs: (r.specifications ?? {}) as Record<string, string>, datasheetUrl: r.datasheet_url,
})

// Last good catalogue is kept on the device so browsing still works offline. Dealer prices are never cached.
const CACHE_KEY = 'pb_catalogue_v1'
let memory: Snapshot | null = null
let fetchedAt = 0
let inflight: Promise<Snapshot> | null = null
const readCache = (): Snapshot | null => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') } catch { return null } }
const writeCache = (s: Snapshot) => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(s)) } catch { /* storage full */ } }

async function fetchCatalogue(): Promise<Snapshot> {
  const [p, c] = await Promise.all([
    supabase.from('products')
      .select('id, sku, name, description, unit, actual_price, specifications, datasheet_url, category_id, brands(name), categories(name), inventory(quantity_available), product_images(image_url, sort_order)')
      .eq('status', 'active').order('name').limit(1000),
    supabase.from('categories').select('id, name, slug, parent_id').order('name'),
  ])
  if (p.error || c.error) throw new Error('load failed')
  const snap: Snapshot = { products: (p.data ?? []).map(toProduct), categories: (c.data ?? []) as Category[] }
  memory = snap; fetchedAt = Date.now(); writeCache(snap)
  return snap
}
const load = () => (inflight ??= fetchCatalogue().finally(() => { inflight = null }))

export function useCatalogue() {
  const { approvedDealer } = useAuth()
  const [snap, setSnap] = useState<Snapshot | null>(() => memory ?? readCache())
  const [loading, setLoading] = useState(!snap)
  const [error, setError] = useState('')
  const [prices, setPrices] = useState<Record<string, number>>({})

  useEffect(() => {
    if (memory && Date.now() - fetchedAt < 60_000) { setLoading(false); return }
    let off = false
    load().then((s) => { if (!off) { setSnap(s); setError('') } })
      .catch(() => { if (!off) setError(navigator.onLine ? 'Could not load the catalogue. Please try again.' : "You're offline. Showing the last saved catalogue.") })
      .finally(() => { if (!off) setLoading(false) })
    return () => { off = true }
  }, [])

  useEffect(() => {
    if (!approvedDealer) { setPrices({}); return }
    let off = false
    supabase.from('customer_product_prices').select('product_id, dealer_price').then(({ data }) => {
      if (!off && data) setPrices(Object.fromEntries(data.map((r) => [r.product_id, Number(r.dealer_price)])))
    })
    return () => { off = true }
  }, [approvedDealer])

  const products = useMemo<CatalogueProduct[]>(() => (snap?.products ?? []).map((p) => ({ ...p, dealerPrice: prices[p.id] ?? null })), [snap, prices])
  return { products, categories: snap?.categories ?? [], loading, error }
}