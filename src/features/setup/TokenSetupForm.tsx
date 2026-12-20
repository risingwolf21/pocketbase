import { useState, type FormEvent } from 'react'
import { ExternalLink, Loader2 } from 'lucide-react'
import { ApiError, createApi, unwrap } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DEFAULT_API_BASE_URL, getSettings, normalizeApiBaseUrl, saveToken, setApiBaseUrl } from '@/lib/settings'

export const TOKENS_URL = 'https://supabase.com/dashboard/account/tokens'

type Saved = { email: string | null; username: string }

export function TokenSetupForm({ onSaved }: { onSaved: (profile: Saved) => void }) {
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
      const profile = await unwrap(api.GET('/v1/profile'))
      setApiBaseUrl(baseUrl)
      saveToken(value)
      onSaved({ email: profile.primary_email, username: profile.username })
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'unauthorized') {
        setError('Supabase rejected this token. Check you copied all of it, or create a new one.')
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
        <Label htmlFor="token">Access token</Label>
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
          Supadeck keeps it in this browser only and sends it to the Management API, nowhere else.{' '}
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
