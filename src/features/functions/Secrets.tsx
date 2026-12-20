import { useId, useState, type FormEvent } from 'react'
import { KeyRound, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { secretNameError, useDeleteSecret, useSaveSecret, useSecrets } from '@/api/hooks/functions'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { OfflineNote } from '@/components/OfflineNote'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { timeAgo } from '@/lib/format'
import { useOnline } from '@/lib/online'

/** Edge function secrets: names only. Values can be set but are never shown. */
export function Secrets({ projectRef }: { projectRef: string }) {
  const online = useOnline()
  const secrets = useSecrets(projectRef)
  const remove = useDeleteSecret(projectRef)
  // null: closed; '': new secret; a name: replace that secret's value.
  const [editing, setEditing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Freshness updatedAt={secrets.dataUpdatedAt} isFetching={secrets.isFetching} onRefresh={() => void secrets.refetch()} />
        <Button className="h-11 sm:h-9" disabled={!online} onClick={() => setEditing('')}>
          <Plus aria-hidden />
          Add secret
        </Button>
      </div>
      <OfflineNote />
      <ErrorNotice error={secrets.error} />

      {!secrets.data ? (
        !secrets.error && <Skeleton className="h-40 w-full rounded-2xl" />
      ) : secrets.data.length === 0 ? (
        <p className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-10 text-center text-muted-foreground">
          <KeyRound className="size-6" aria-hidden />
          No secrets yet. Functions read them with <code className="font-mono">Deno.env.get()</code>.
        </p>
      ) : (
        <ul aria-label="Secrets" className="divide-y overflow-hidden rounded-2xl border bg-card">
          {secrets.data.map((secret) => (
            <li key={secret.name} className="flex items-center gap-2 py-2 pr-2 pl-4 sm:pl-5">
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="truncate font-mono text-sm font-medium">{secret.name}</span>
                {secret.updated_at && (
                  <span className="text-xs text-muted-foreground">Updated {timeAgo(Date.parse(secret.updated_at))}</span>
                )}
              </span>
              {!secret.name.startsWith('SUPABASE_') && (
                <>
                  <Button
                    variant="ghost"
                    size="icon-lg"
                    disabled={!online}
                    aria-label={`Change ${secret.name}`}
                    onClick={() => setEditing(secret.name)}
                  >
                    <Pencil aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-lg"
                    disabled={!online}
                    aria-label={`Delete ${secret.name}`}
                    className="text-destructive"
                    onClick={() => setDeleting(secret.name)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <Sheet open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[85dvh] w-full max-w-2xl gap-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle className="text-xl tracking-tight">{editing ? `Change ${editing}` : 'Add secret'}</SheetTitle>
            <SheetDescription>
              {editing ? 'The new value replaces the old one.' : 'Saving a name that exists replaces its value.'} Functions
              pick it up on their next start.
            </SheetDescription>
          </SheetHeader>
          {editing !== null && (
            <SecretForm key={editing} projectRef={projectRef} name={editing} onSaved={() => setEditing(null)} />
          )}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting}?`}
        description="Functions that read it get undefined from their next start."
        actionLabel="Delete"
        pending={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting, {
            onSuccess: () => {
              toast.success(`Deleted ${deleting}`)
              setDeleting(null)
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />
    </div>
  )
}

function SecretForm({ projectRef, name: fixedName, onSaved }: { projectRef: string; name: string; onSaved: () => void }) {
  const save = useSaveSecret(projectRef)
  const online = useOnline()
  const [name, setName] = useState(fixedName)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const ids = { name: useId(), value: useId() }

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    const nameError = secretNameError(trimmed)
    if (nameError) return setError(nameError)
    if (!value) return setError('Enter a value.')
    setError(null)
    save.mutate(
      { name: trimmed, value },
      {
        onSuccess: () => {
          toast.success(`Saved ${trimmed}`)
          onSaved()
        },
      },
    )
  }

  return (
    <form onSubmit={submit} className="grid gap-4 overflow-y-auto px-4 pb-4">
      <div className="grid gap-2">
        <Label htmlFor={ids.name}>Name</Label>
        <Input
          id={ids.name}
          value={name}
          readOnly={!!fixedName}
          onChange={(e) => setName(e.target.value)}
          placeholder="STRIPE_SECRET_KEY"
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          className="h-11 font-mono text-base sm:text-sm"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={ids.value}>Value</Label>
        <Input
          id={ids.value}
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="new-password"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="h-11 font-mono text-base sm:text-sm"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <ErrorNotice error={save.error} />
      <Button type="submit" className="h-11" disabled={!online || save.isPending}>
        {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
        Save secret
      </Button>
    </form>
  )
}
