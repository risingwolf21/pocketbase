import { useCallback, useSyncExternalStore } from 'react'

/**
 * Local, per-project SQL history and saved queries, kept in localStorage on this device only.
 * They never leave the browser.
 */

export type HistoryEntry = { sql: string; at: number }
export type SavedQuery = { id: string; name: string; sql: string; savedAt: number }

export const HISTORY_LIMIT = 50

const historyKey = (ref: string) => `supadeck.sqlHistory.${ref}`
const savedKey = (ref: string) => `supadeck.sqlSaved.${ref}`

const listeners = new Set<() => void>()
// Parsed lists by storage key and raw string, so a snapshot keeps its identity until storage changes.
const snapshots = new Map<string, { raw: string | null; value: unknown[] }>()

function read<T>(key: string): T[] {
  const raw = localStorage.getItem(key)
  const cached = snapshots.get(key)
  if (cached && cached.raw === raw) return cached.value as T[]
  let value: T[] = []
  try {
    const parsed: unknown = JSON.parse(raw ?? '[]')
    if (Array.isArray(parsed)) value = parsed as T[]
  } catch {
    // Damaged storage reads as empty; the next write replaces it.
  }
  snapshots.set(key, { raw, value })
  return value
}

function write<T>(key: string, value: T[]) {
  if (value.length) localStorage.setItem(key, JSON.stringify(value))
  else localStorage.removeItem(key)
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith('supadeck.sql')) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

/** Queries run against a project, newest first. */
export function getHistory(ref: string): HistoryEntry[] {
  return read<HistoryEntry>(historyKey(ref))
}

/** Remember a query. Blank queries are skipped; a repeat moves to the top. */
export function addToHistory(ref: string, sql: string, at = Date.now()) {
  const text = sql.trim()
  if (!text) return
  const rest = getHistory(ref).filter((entry) => entry.sql !== text)
  write(historyKey(ref), [{ sql: text, at }, ...rest].slice(0, HISTORY_LIMIT))
}

export function clearHistory(ref: string) {
  write(historyKey(ref), [])
}

/** Queries saved by name for a project, newest first. */
export function getSaved(ref: string): SavedQuery[] {
  return read<SavedQuery>(savedKey(ref))
}

/** Save a query by name. Saving again under the same name replaces it. */
export function saveQuery(ref: string, name: string, sql: string, savedAt = Date.now()): SavedQuery {
  const label = name.trim()
  const entry: SavedQuery = { id: crypto.randomUUID(), name: label, sql: sql.trim(), savedAt }
  write(savedKey(ref), [entry, ...getSaved(ref).filter((q) => q.name !== label)])
  return entry
}

export function deleteSaved(ref: string, id: string) {
  write(
    savedKey(ref),
    getSaved(ref).filter((q) => q.id !== id),
  )
}

export function useHistory(ref: string): HistoryEntry[] {
  return useSyncExternalStore(subscribe, useCallback(() => getHistory(ref), [ref]))
}

export function useSaved(ref: string): SavedQuery[] {
  return useSyncExternalStore(subscribe, useCallback(() => getSaved(ref), [ref]))
}
