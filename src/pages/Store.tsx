import { createContext, useContext, useState, type ReactNode } from 'react'
import type { EnquiryItem } from '../data/types'

type Store = {
  dealer: boolean; toggleDealer: () => void
  items: EnquiryItem[]; count: number
  add: (sku: string, qty?: number) => void
  setQty: (sku: string, qty: number) => void
  remove: (sku: string) => void; clear: () => void
}
const Ctx = createContext<Store>(null!)
export const useStore = () => useContext(Ctx)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [dealer, setDealer] = useState(false) 
  const [items, setItems] = useState<EnquiryItem[]>([])
  const add = (sku: string, qty = 1) =>
    setItems((cur) => cur.some((i) => i.sku === sku) ? cur.map((i) => i.sku === sku ? { ...i, qty: i.qty + qty } : i) : [...cur, { sku, qty }])
  const setQty = (sku: string, qty: number) =>
    setItems((cur) => qty < 1 ? cur.filter((i) => i.sku !== sku) : cur.map((i) => i.sku === sku ? { ...i, qty } : i))
  const remove = (sku: string) => setItems((cur) => cur.filter((i) => i.sku !== sku))
  return (
    <Ctx.Provider value={{ dealer, toggleDealer: () => setDealer((d) => !d), items, count: items.reduce((n, i) => n + i.qty, 0), add, setQty, remove, clear: () => setItems([]) }}>
      {children}
    </Ctx.Provider>
  )
}
