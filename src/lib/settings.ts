import { useSyncExternalStore } from 'react'

export const DEFAULT_API_BASE_URL = 'https://api.supabase.com'

const TOKEN_KEY = 'supadeck.token'
const API_BASE_KEY = 'supadeck.apiBaseUrl'

export type Settings = { token: string | null; apiBaseUrl: string }

const listeners = new Set<() => void>()
let cached: Settings | undefined

/** Current settings. Returns the same object until a value changes, so it works with useSyncExternalStore. */
export function getSettings(): Settings {
  const token = localStorage.getItem(TOKEN_KEY)
  const apiBaseUrl = localStorage.getItem(API_BASE_KEY) ?? DEFAULT_API_BASE_URL
  if (!cached || cached.token !== token || cached.apiBaseUrl !== apiBaseUrl) {
    cached = { token, apiBaseUrl }
  }
  return cached
}

export function saveToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token.trim())
  notify()
}

export function forgetToken() {
  localStorage.removeItem(TOKEN_KEY)
  notify()
}

/**
 * Check a Management API base URL and return it without a trailing slash, or null for "use the default".
 * Only https is accepted (http only for localhost), so the token is never sent in clear text.
 */
export function normalizeApiBaseUrl(input: string): string | null {
  const value = input.trim()
  if (!value) return null
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error('Enter a URL that starts with https://')
  }
  const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (url.protocol !== 'https:' && !(isLocal && url.protocol === 'http:')) {
    throw new Error('Enter a URL that starts with https://')
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('Enter just the base URL, without a query, fragment or credentials.')
  }
  return value.replace(/\/+$/, '')
}

/** Set the Management API base URL. An empty value restores the default. */
export function setApiBaseUrl(input: string) {
  const value = normalizeApiBaseUrl(input)
  if (value === null) localStorage.removeItem(API_BASE_KEY)
  else localStorage.setItem(API_BASE_KEY, value)
  notify()
}

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function notify() {
  for (const listener of listeners) listener()
}

if (typeof window !== 'undefined') {
  // Keep other open tabs in step.
  window.addEventListener('storage', (event) => {
    if (event.key === TOKEN_KEY || event.key === API_BASE_KEY) notify()
  })
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings)
}
