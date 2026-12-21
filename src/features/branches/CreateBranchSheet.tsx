import { useId, useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useCreateBranch } from '@/api/hooks/branches'
import { ErrorNotice } from '@/components/ErrorNotice'
import { OfflineNote } from '@/components/OfflineNote'
import { Switch } from '@/components/Switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { branchNameError } from '@/lib/branches'
import { useOnline } from '@/lib/online'
import { bottomSheet } from '@/lib/utils'

/** Create a preview branch: a name, an optional git branch to follow, and whether it stays when idle. */
export function CreateBranchSheet({
  projectRef,
  open,
  onOpenChange,
  onCreated,
}: {
  projectRef: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (branchRef: string) => void
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className={bottomSheet} onOpenAutoFocus={(e) => e.preventDefault()}>
        <SheetHeader>
          <SheetTitle className="text-xl tracking-tight">New branch</SheetTitle>
          <SheetDescription>
            A branch is a separate project with its own database, set up from your migrations. Branches can add to your
            bill while they exist; check your plan in the Supabase dashboard.
          </SheetDescription>
        </SheetHeader>
        {open && <CreateBranchForm projectRef={projectRef} onCreated={onCreated} />}
      </SheetContent>
    </Sheet>
  )
}

function CreateBranchForm({ projectRef, onCreated }: { projectRef: string; onCreated: (branchRef: string) => void }) {
  const online = useOnline()
  const create = useCreateBranch(projectRef)
  const [name, setName] = useState('')
  const [gitBranch, setGitBranch] = useState('')
  const [persistent, setPersistent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ids = { name: useId(), git: useId() }

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    const nameError = branchNameError(trimmed)
    if (nameError) return setError(nameError)
    setError(null)
    create.mutate(
      { name: trimmed, gitBranch, persistent },
      {
        onSuccess: (created) => {
          toast.success(`Creating ${trimmed}`)
          onCreated(created.project_ref)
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
          onChange={(e) => setName(e.target.value)}
          placeholder="feature-checkout"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="h-11 font-mono text-base sm:text-sm"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={ids.git}>
          Git branch <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id={ids.git}
          value={gitBranch}
          onChange={(e) => setGitBranch(e.target.value)}
          placeholder="feature/checkout"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="h-11 font-mono text-base sm:text-sm"
        />
        <p className="text-xs text-muted-foreground">If the project uses the GitHub integration, this is the git branch the preview branch follows.</p>
      </div>
      <div className="grid gap-1">
        <Switch label="Persistent" checked={persistent} onChange={setPersistent} />
        <p className="text-xs text-muted-foreground">
          Persistent branches stay until you delete them. Others may be paused or removed automatically, for example when their pull request closes.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <ErrorNotice error={create.error} />
      <OfflineNote />
      <Button type="submit" className="h-11" disabled={!online || create.isPending}>
        {create.isPending && <Loader2 className="animate-spin" aria-hidden />}
        Create branch
      </Button>
    </form>
  )
}
