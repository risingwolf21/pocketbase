import { ApiError, messageFrom, retryAfter } from './client'
import type { ApiKey } from './types'

/**
 * A project's own APIs (Auth admin, Storage), which the Management API does not cover. They are called
 * with the project's secret or service_role key. That key is held in memory only: it lives in a query
 * that is never persisted (see `doNotPersist`) and is never written to local storage.
 */

/** The project's API host. */
export function projectUrl(ref: string): string {
  return `https://${ref}.supabase.co`
}

export type ServiceKey = { key: string; kind: 'secret' | 'service_role' }

/** The key with full access from GET /api-keys?reveal=true: a new secret key, else the legacy service_role JWT. */
export function pickServiceKey(keys: Pick<ApiKey, 'name' | 'type' | 'api_key'>[]): ServiceKey | null {
  const secret = keys.find((k) => k.type === 'secret' && k.api_key)
  if (secret?.api_key) return { key: secret.api_key, kind: 'secret' }
  const legacy = keys.find((k) => (k.type === 'legacy' || !k.type) && k.name === 'service_role' && k.api_key)
  if (legacy?.api_key) return { key: legacy.api_key, kind: 'service_role' }
  return null
}

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  query?: Record<string, string | number | undefined>
  /** Sent as JSON. */
  json?: unknown
  /** Sent as is (a file upload). */
  body?: BodyInit
  headers?: Record<string, string>
  parseAs?: 'json' | 'blob'
}

export type DataPlane = {
  url: string
  request: <T = unknown>(path: string, options?: RequestOptions) => Promise<T>
}

export function createDataPlane(ref: string, { key, kind }: ServiceKey): DataPlane {
  const url = projectUrl(ref)
  // New secret keys are not JWTs. The gateway accepts them in `apikey` and must not see them as a bearer token.
  const auth: Record<string, string> = kind === 'secret' ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` }

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', query, json, body, headers, parseAs = 'json' } = options
    const target = new URL(url + path)
    for (const [name, value] of Object.entries(query ?? {})) {
      if (value !== undefined) target.searchParams.set(name, String(value))
    }

    let response: Response
    try {
      response = await fetch(target, {
        method,
        headers: { ...auth, ...(json !== undefined && { 'Content-Type': 'application/json' }), ...headers },
        body: json !== undefined ? JSON.stringify(json) : body,
      })
    } catch {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new ApiError('offline', 'You are offline. Showing the last data Supadeck saw.')
      }
      throw new ApiError('network', `Could not reach the project at ${url}. Is it paused?`)
    }

    if (!response.ok) throw await errorFor(response)
    if (parseAs === 'blob') return (await response.blob()) as T
    const text = await response.text()
    return (text ? JSON.parse(text) : undefined) as T
  }

  return { url, request }
}

async function errorFor(response: Response): Promise<ApiError> {
  const { status } = response
  if (status === 429) {
    const seconds = retryAfter(response.headers)
    return new ApiError(
      'rate_limited',
      seconds === undefined
        ? 'Too many requests. Wait a minute and try again.'
        : `Too many requests. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`,
      { status, retryAfterSeconds: seconds },
    )
  }
  // Never 'unauthorized': that kind makes Supadeck forget the Management API token, which is not at fault.
  if (status === 401) {
    return new ApiError('http', 'The project rejected its service key. Refresh the page to fetch it again.', { status })
  }
  const text = await response.text().catch(() => '')
  let body: unknown = text
  try {
    body = JSON.parse(text)
  } catch {
    // Plain text body.
  }
  return new ApiError('http', messageFrom(body) ?? `Request failed (${status}).`, { status })
}
