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

/** Set the Management API base URL. An empty value restores the default. */
export function setApiBaseUrl(input: string) {
  const value = input.trim()
  if (!value) {
    localStorage.removeItem(API_BASE_KEY)
    notify()
    return
  }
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
  localStorage.setItem(API_BASE_KEY, value.replace(/\/+$/, ''))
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
