import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_API_BASE_URL,
  forgetToken,
  getSettings,
  normalizeApiBaseUrl,
  saveToken,
  setApiBaseUrl,
  subscribe,
} from './settings'

describe('settings store', () => {
  it('starts with no token and the default API base URL', () => {
    expect(getSettings()).toEqual({ token: null, apiBaseUrl: 'https://api.supabase.com' })
    expect(DEFAULT_API_BASE_URL).toBe('https://api.supabase.com')
  })
})

describe('token', () => {
  it('saves a trimmed token that survives a reload', () => {
    saveToken('  sbp_123  ')
    expect(getSettings().token).toBe('sbp_123')
    expect(localStorage.getItem('supadeck.token')).toBe('sbp_123')
  })

  it('forgets the token', () => {
    saveToken('sbp_123')
    forgetToken()
    expect(getSettings().token).toBeNull()
  })

  it('notifies subscribers on change and stops after unsubscribe', () => {
    const listener = vi.fn()
    const unsubscribe = subscribe(listener)
    saveToken('sbp_1')
    forgetToken()
    unsubscribe()
    saveToken('sbp_2')
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('returns the same snapshot object while nothing changes', () => {
    expect(getSettings()).toBe(getSettings())
  })
})

describe('API base URL', () => {
  it('stores a custom base URL without a trailing slash', () => {
    setApiBaseUrl('https://sb-proxy.example.workers.dev/')
    expect(getSettings().apiBaseUrl).toBe('https://sb-proxy.example.workers.dev')
  })

  it('resets to the default when given an empty value', () => {
    setApiBaseUrl('https://sb-proxy.example.workers.dev')
    setApiBaseUrl('  ')
    expect(getSettings().apiBaseUrl).toBe(DEFAULT_API_BASE_URL)
  })

  it('rejects something that is not an http(s) URL', () => {
    expect(() => setApiBaseUrl('ftp://nope')).toThrow('Enter a URL that starts with https://')
    expect(() => setApiBaseUrl('not a url')).toThrow('Enter a URL that starts with https://')
    expect(getSettings().apiBaseUrl).toBe(DEFAULT_API_BASE_URL)
  })
})

describe('normalizeApiBaseUrl', () => {
  it('refuses plain http except for localhost, and URLs with a query or fragment', () => {
    expect(() => normalizeApiBaseUrl('http://proxy.example.com')).toThrow()
    expect(normalizeApiBaseUrl('http://localhost:8787/')).toBe('http://localhost:8787')
    expect(() => normalizeApiBaseUrl('https://proxy.example.com/?x=1')).toThrow()
    expect(() => normalizeApiBaseUrl('https://proxy.example.com/#x')).toThrow()
    expect(normalizeApiBaseUrl('   ')).toBeNull()
  })
})
