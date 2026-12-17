import { useEffect, useState } from 'react'
import { db, type OfflineEnquiry } from './db'
import { supabase } from './supabase'

// ── Sync one queued enquiry to Supabase ───────────────────────────────────────

async function syncOne(enq: OfflineEnquiry): Promise<'ok' | 'fail'> {
  const { error } = await supabase.rpc('submit_enquiry', {
    p_items: enq.items,
    p_notes: enq.notes,
  })
  if (error) {
    // Increment retry count but keep in queue
    await db.offline_enquiries.update(enq.id, {
      retry_count: enq.retry_count + 1,
    })
    return 'fail'
  }
  // Success — remove from queue
  await db.offline_enquiries.delete(enq.id)
  return 'ok'
}

// ── Sync all pending enquiries ────────────────────────────────────────────────

export async function syncOfflineEnquiries(): Promise<number> {
  const pending = await db.offline_enquiries.orderBy('created_at').toArray()
  if (pending.length === 0) return 0

  let synced = 0
  for (const enq of pending) {
    const result = await syncOne(enq)
    if (result === 'ok') synced++
  }
  return synced
}

// ── Hook: auto-sync when coming back online ───────────────────────────────────

export function useOfflineSync() {
  const [pendingCount, setPendingCount] = useState(0)
  const [syncing, setSyncing] = useState(false)
  const [lastSynced, setLastSynced] = useState(0) // count synced in last attempt

  // Count pending on mount and after any sync
  const refreshCount = async () => {
    const count = await db.offline_enquiries.count()
    setPendingCount(count)
  }

  useEffect(() => {
    refreshCount()
  }, [])

  // Listen for reconnect → auto sync
  useEffect(() => {
    const handleOnline = async () => {
      await refreshCount()
      const count = await db.offline_enquiries.count()
      if (count === 0) return

      setSyncing(true)
      const synced = await syncOfflineEnquiries()
      setSyncing(false)
      setLastSynced(synced)
      await refreshCount()
    }

    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [])

  return { pendingCount, syncing, lastSynced, refreshCount }
}
