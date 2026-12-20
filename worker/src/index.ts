/**
 * Supadeck forwarder: passes /v1/* to the Supabase Management API and adds CORS headers,
 * for the Supadeck Pages origin only. It stores nothing and adds no credentials of its own:
 * the caller's Authorization header goes through as is.
 */
const UPSTREAM = 'https://api.supabase.com'
const ALLOWED_ORIGIN = 'https://risingwolf21.github.io'

const corsHeaders = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Expose-Headers': 'Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Origin') !== ALLOWED_ORIGIN) {
      return new Response('Forbidden origin', { status: 403 })
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders })
    }

    const url = new URL(request.url)
    if (!url.pathname.startsWith('/v1/')) {
      return new Response('Not found', { status: 404, headers: corsHeaders })
    }

    const headers = new Headers()
    for (const name of ['authorization', 'content-type', 'accept']) {
      const value = request.headers.get(name)
      if (value) headers.set(name, value)
    }

    const upstream = await fetch(
      new Request(UPSTREAM + url.pathname + url.search, {
        method: request.method,
        headers,
        body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
      }),
    )

    const response = new Response(upstream.body, upstream)
    for (const [name, value] of Object.entries(corsHeaders)) response.headers.set(name, value)
    return response
  },
}
