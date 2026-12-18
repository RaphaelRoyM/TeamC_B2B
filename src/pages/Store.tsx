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

const CART_KEY = 'pb_cart'

const readCart = (): EnquiryItem[] => {
  try { return JSON.parse(localStorage.getItem(CART_KEY) ?? '[]') } catch { return [] }
}

const writeCart = (items: EnquiryItem[]) => {
  try { localStorage.setItem(CART_KEY, JSON.stringify(items)) } catch { /* storage full */ }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [dealer, setDealer] = useState(false)
  const [items, setItems] = useState<EnquiryItem[]>(readCart)

  const setItemsPersisted = (updater: EnquiryItem[] | ((cur: EnquiryItem[]) => EnquiryItem[])) => {
    setItems((cur) => {
      const next = typeof updater === 'function' ? updater(cur) : updater
      writeCart(next)
      return next
    })
  }

  const add = (sku: string, qty = 1) =>
    setItemsPersisted((cur) => cur.some((i) => i.sku === sku) ? cur.map((i) => i.sku === sku ? { ...i, qty: i.qty + qty } : i) : [...cur, { sku, qty }])
  const setQty = (sku: string, qty: number) =>
    setItemsPersisted((cur) => qty < 1 ? cur.filter((i) => i.sku !== sku) : cur.map((i) => i.sku === sku ? { ...i, qty } : i))
  const remove = (sku: string) => setItemsPersisted((cur) => cur.filter((i) => i.sku !== sku))
  const clear = () => setItemsPersisted([])

  return (
    <Ctx.Provider value={{ dealer, toggleDealer: () => setDealer((d) => !d), items, count: items.length, add, setQty, remove, clear }}>
      {children}
    </Ctx.Provider>
  )
}
