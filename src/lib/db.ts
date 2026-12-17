import Dexie, { type Table } from 'dexie'

// ── Types ─────────────────────────────────────────────────────────────────────

export type OfflineEnquiry = {
  id: string                          // local UUID generated on device
  items: { product_id: string; quantity: number }[]
  notes: string
  created_at: string                  // ISO timestamp when queued
  retry_count: number                 // how many sync attempts have been made
}

// ── Database definition ───────────────────────────────────────────────────────

class PartsBookDB extends Dexie {
  offline_enquiries!: Table<OfflineEnquiry, string>

  constructor() {
    super('partsbook')
    this.version(1).stores({
      offline_enquiries: 'id, created_at',
      // id = primary key
      // created_at = indexed so we can query in order
    })
  }
}

export const db = new PartsBookDB()
