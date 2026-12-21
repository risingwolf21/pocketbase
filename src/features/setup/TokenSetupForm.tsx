import { useState, type FormEvent } from 'react'
import { ExternalLink, Loader2 } from 'lucide-react'
import { ApiError, createApi, unwrap } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DEFAULT_API_BASE_URL, getSettings, normalizeApiBaseUrl, saveToken, setApiBaseUrl } from '@/lib/settings'

export const TOKENS_URL = 'https://supabase.com/dashboard/account/tokens'

type Saved = { organizations: number }

const USE_PAT = 'Supadeck needs a personal access token (starts with sbp_) from your account tokens page.'

/** Catch project API keys pasted by mistake, before they are sent anywhere. */
export function wrongTokenKind(value: string): string | null {
  if (value.startsWith('sb_secret_')) return `That is a project secret key. ${USE_PAT}`
  if (value.startsWith('sb_publishable_')) return `That is a project publishable key. ${USE_PAT}`
  if (value.startsWith('eyJ')) return `That looks like a project API key (anon or service_role). ${USE_PAT}`
  return null
}

export function TokenSetupForm({ onSaved }: { onSaved: (result: Saved) => void }) {
  const [token, setToken] = useState('')
  const [baseUrl, setBaseUrl] = useState(() => getSettings().apiBaseUrl)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const value = token.trim()
    if (!value) {
      setError('Paste your access token first.')
      return
    }
    const wrongKind = wrongTokenKind(value)
    if (wrongKind) {
      setError(wrongKind)
      return
    }
    let checkedBaseUrl: string
    try {
      // Validate before the token is sent anywhere, so it never goes to a plain-http or malformed URL.
      checkedBaseUrl = normalizeApiBaseUrl(baseUrl) ?? DEFAULT_API_BASE_URL
    } catch (e) {
      setError((e as Error).message)
      return
    }
    setChecking(true)
    try {
      const api = createApi({ baseUrl: checkedBaseUrl, token: value })
      // Not /v1/profile: org- or project-scoped tokens are refused there ("requires a user-scoped access token").
      const organizations = await unwrap(api.GET('/v1/organizations'))
      setApiBaseUrl(baseUrl)
      saveToken(value)
      onSaved({ organizations: organizations.length })
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'unauthorized') {
        setError('Supabase rejected this token. Check you copied all of it, or create a new one.')
      } else if (e instanceof ApiError && e.kind === 'network') {
        setError(
          'Could not reach the Supabase Management API. Your browser may be blocking direct calls (CORS): deploy the forwarder from the README and enter its URL under "Use a different API base URL" below.',
        )
      } else {
        setError(e instanceof Error ? e.message : 'Could not check the token.')
      }
    } finally {
      setChecking(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="token">Personal access token</Label>
        <Input
          id="token"
          type="password"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="sbp_…"
          className="h-12 font-mono text-base"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby="token-help"
        />
        <p id="token-help" className="text-sm text-muted-foreground">
          Create one under Account → Access Tokens (it starts with <code className="font-mono">sbp_</code>). Project API
          keys from a project's settings won't work. Supadeck keeps the token in this browser only and sends it to the
          Management API, nowhere else.{' '}
          <a
            href={TOKENS_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
          >
            Create a token
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        </p>
      </div>

      <details className="group rounded-lg border bg-card px-4 py-3 text-sm">
        <summary className="cursor-pointer select-none font-medium marker:text-muted-foreground">
          Use a different API base URL
        </summary>
        <div className="mt-3 grid gap-2">
          <Label htmlFor="base-url" className="sr-only">
            API base URL
          </Label>
          <Input
            id="base-url"
            type="url"
            inputMode="url"
            autoCapitalize="off"
            spellCheck={false}
            className="font-mono"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
          />
          <p className="text-muted-foreground">
            Leave as is unless your browser blocks direct calls to Supabase. Then point it at your forwarder.
          </p>
        </div>
      </details>

      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" size="lg" className="h-12 text-base" disabled={checking}>
        {checking && <Loader2 className="animate-spin" aria-hidden />}
        {checking ? 'Checking token…' : 'Connect'}
      </Button>
    </form>
  )
}
