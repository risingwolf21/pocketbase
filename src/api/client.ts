import createClient, { type Client } from 'openapi-fetch'
import type { paths } from './schema'

export type Api = Client<paths>

export function createApi({ baseUrl, token }: { baseUrl: string; token: string }): Api {
  return createClient<paths>({
    baseUrl: baseUrl.replace(/\/+$/, ''),
    headers: { Authorization: `Bearer ${token}` },
  })
}

export type ApiErrorKind = 'unauthorized' | 'rate_limited' | 'offline' | 'network' | 'http'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status?: number
  readonly retryAfterSeconds?: number

  constructor(
    kind: ApiErrorKind,
    message: string,
    opts: { status?: number; retryAfterSeconds?: number } = {},
  ) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = opts.status
    this.retryAfterSeconds = opts.retryAfterSeconds
  }
}

/** Await an openapi-fetch call and return its data, or throw an ApiError with a user-facing message. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result: { data?: T; error?: unknown; response: Response }
  try {
    result = await call
  } catch {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new ApiError('offline', 'You are offline. Showing the last data Supadeck saw.')
    }
    throw new ApiError(
      'network',
      'Could not reach the Management API. If your browser blocks it (CORS), set the API base URL in Settings to a forwarder.',
    )
  }

  const { data, error, response } = result
  if (response.status === 401) {
    throw new ApiError('unauthorized', 'Your access token was rejected. Paste a new one.', { status: 401 })
  }
  if (response.status === 429) throw rateLimited(response.headers)
  if (!response.ok) {
    throw new ApiError('http', messageFrom(error) ?? `Request failed (${response.status}).`, {
      status: response.status,
    })
  }
  return data as T
}

/** The human-readable message in an error body. Covers the Management API, Auth (msg, error_description) and Storage. */
export function messageFrom(error: unknown): string | undefined {
  if (typeof error === 'string' && error.trim()) return error
  if (error && typeof error === 'object') {
    const body = error as Record<string, unknown>
    for (const field of ['message', 'msg', 'error_description', 'error']) {
      const value = body[field]
      if (typeof value === 'string' && value) return value
    }
  }
  return undefined
}

/** The error for a 429 response, saying how long to wait when the server says. */
export function rateLimited(headers: Headers): ApiError {
  const retryAfterSeconds = retryAfter(headers)
  const message =
    retryAfterSeconds === undefined
      ? 'Too many requests. Wait a minute and try again.'
      : `Too many requests. Try again in ${retryAfterSeconds} ${retryAfterSeconds === 1 ? 'second' : 'seconds'}.`
  return new ApiError('rate_limited', message, { status: 429, retryAfterSeconds })
}

function retryAfter(headers: Headers): number | undefined {
  const value = headers.get('retry-after')
  if (!value) return undefined
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds))
  const at = Date.parse(value)
  if (Number.isNaN(at)) return undefined
  return Math.max(0, Math.ceil((at - Date.now()) / 1000))
}
