import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { LogOut } from 'lucide-react'
import { toast } from 'sonner'
import { unwrap } from '@/api/client'
import { useApi } from '@/api/useApi'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DEFAULT_API_BASE_URL, forgetToken, setApiBaseUrl, useSettings } from '@/lib/settings'
import { cn, phoneSheet } from '@/lib/utils'

export const Route = createFileRoute('/_app/settings')({
  component: SettingsPage,
})

function SettingsPage() {
  return (
    <div className="grid gap-10">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Settings</h1>
      <Account />
      <ApiBaseUrl />
      <Appearance />
      <About />
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <div className="grid gap-4 rounded-2xl border bg-card p-4 sm:p-5">{children}</div>
    </section>
  )
}

function Account() {
  const api = useApi()
  // Scoped tokens can't read the profile, so a failure just means "scoped token", not an error to show.
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => unwrap(api.GET('/v1/profile')), retry: false })
  const [confirming, setConfirming] = useState(false)

  return (
    <Section title="Account">
      <div className="grid gap-0.5">
        <span className="font-medium">
          {profile.data?.username ?? (profile.isError ? 'Scoped access token' : '…')}
        </span>
        {profile.data?.primary_email && (
          <span className="text-sm text-muted-foreground">{profile.data.primary_email}</span>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        Your access token is stored in this browser. Forgetting it also clears the saved project data. Your SQL
        history and saved queries stay on this device; clear them from the SQL editor's Queries list.
      </p>
      <Button variant="outline" className="h-11 w-full sm:h-9 sm:w-fit" onClick={() => setConfirming(true)}>
        <LogOut aria-hidden />
        Forget token
      </Button>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className={cn(phoneSheet, 'gap-5')}>
          <DialogHeader className="text-left">
            <DialogTitle className="text-xl tracking-tight">Forget this token?</DialogTitle>
            <DialogDescription className="text-base">
              You will need to paste a token again to use Supadeck. The token itself stays valid until you revoke it
              in Supabase.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 max-sm:flex-col-reverse">
            <Button variant="outline" className="h-11 sm:h-9" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button variant="destructive" className="h-11 sm:h-9" onClick={() => forgetToken()}>
              Forget token
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  )
}

function ApiBaseUrl() {
  const { apiBaseUrl } = useSettings()
  const [value, setValue] = useState(apiBaseUrl)
  const [error, setError] = useState<string | null>(null)

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    try {
      setApiBaseUrl(value)
      setError(null)
      toast.success('API base URL saved')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Section title="API base URL">
      <form onSubmit={onSubmit} className="grid gap-3">
        <Label htmlFor="api-base" className="sr-only">
          API base URL
        </Label>
        <Input
          id="api-base"
          type="url"
          inputMode="url"
          autoCapitalize="off"
          spellCheck={false}
          className="h-11 font-mono text-base sm:h-9 sm:text-sm"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={error ? true : undefined}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          Default is <span className="font-mono">{DEFAULT_API_BASE_URL}</span>. If your browser blocks calls to it,
          deploy the forwarder from the repo's <span className="font-mono">worker/</span> folder and put its URL here.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="h-11 sm:h-9">
            Save
          </Button>
          {apiBaseUrl !== DEFAULT_API_BASE_URL && (
            <Button
              type="button"
              variant="ghost"
              className="h-11 sm:h-9"
              onClick={() => {
                setApiBaseUrl('')
                setValue(DEFAULT_API_BASE_URL)
                toast.success('Using the default API base URL')
              }}
            >
              Use default
            </Button>
          )}
        </div>
      </form>
    </Section>
  )
}

const darkQuery = '(prefers-color-scheme: dark)'

function usePrefersDark() {
  return useSyncExternalStore(
    (listener) => {
      const mq = window.matchMedia(darkQuery)
      mq.addEventListener('change', listener)
      return () => mq.removeEventListener('change', listener)
    },
    () => window.matchMedia(darkQuery).matches,
  )
}

function Appearance() {
  const dark = usePrefersDark()
  return (
    <Section title="Appearance">
      <p className="text-sm">
        Supadeck follows your system setting. It is <span className="font-medium">{dark ? 'dark' : 'light'}</span>{' '}
        right now.
      </p>
    </Section>
  )
}

function About() {
  return (
    <Section title="About">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Version</dt>
        <dd className="font-mono">{__APP_VERSION__}</dd>
        <dt className="text-muted-foreground">Source</dt>
        <dd>
          <a
            href="https://github.com/risingwolf21/pocketbase"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            github.com/risingwolf21/pocketbase
          </a>
        </dd>
      </dl>
    </Section>
  )
}
