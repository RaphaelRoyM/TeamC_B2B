import csv from '../data/products.csv?raw'
import type { Product } from './types'

export const products: Product[] = csv.trim().split(/\r?\n/).slice(1).map((line) => {
  const [sku, name, brand, category, price] = line.split(',')
  return { sku, name, brand, category, price: Number(price) }
})
export const categories = [...new Set(products.map((p) => p.category))]
export const brands = [...new Set(products.map((p) => p.brand))].sort()
export const price = (n: number) => '₹' + n.toLocaleString('en-IN')