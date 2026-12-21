import { useId, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { FileUp, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { functionKeys, useDeployFunction } from '@/api/hooks/functions'
import type { EdgeFunction } from '@/api/types'
import { ErrorNotice } from '@/components/ErrorNotice'
import { OfflineNote } from '@/components/OfflineNote'
import { Switch } from '@/components/Switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { functionSlugError } from '@/lib/functions'
import { useOnline } from '@/lib/online'
import { bottomSheet } from '@/lib/utils'

/** Deploy a function from one file, chosen or pasted. With a slug, deploys a new version of that function. */
export function DeploySheet({
  projectRef,
  open,
  slug,
  onOpenChange,
  onDeployed,
}: {
  projectRef: string
  open: boolean
  slug?: string
  onOpenChange: (open: boolean) => void
  onDeployed: (slug: string) => void
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className={bottomSheet}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <SheetHeader>
          <SheetTitle className="text-xl tracking-tight">{slug ? `Deploy ${slug}` : 'Deploy a function'}</SheetTitle>
          <SheetDescription>
            One file with a <code className="font-mono">Deno.serve</code> handler. Imports from npm: or https: URLs work;
            other local files do not.
          </SheetDescription>
        </SheetHeader>
        <DeployForm key={slug ?? 'new'} projectRef={projectRef} slug={slug} onDeployed={onDeployed} />
      </SheetContent>
    </Sheet>
  )
}

function DeployForm({ projectRef, slug, onDeployed }: { projectRef: string; slug?: string; onDeployed: (slug: string) => void }) {
  const online = useOnline()
  const deploy = useDeployFunction(projectRef)
  // The list the page already loaded: deploying replaces a function of the same name.
  const existing = useQueryClient().getQueryData<EdgeFunction[]>(functionKeys.list(projectRef)) ?? []
  const [name, setName] = useState(slug ?? '')
  const [source, setSource] = useState('')
  const [fileName, setFileName] = useState<string | undefined>()
  // A new version keeps the function's current setting unless changed here.
  const [verifyJwt, setVerifyJwt] = useState(() => existing.find((f) => f.slug === slug)?.verify_jwt ?? true)
  const [error, setError] = useState<string | null>(null)
  const ids = { name: useId(), file: useId(), source: useId() }

  async function pick(file: File | undefined) {
    if (!file) return
    setSource(await file.text())
    setFileName(file.name)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const slugError = functionSlugError(name.trim())
    if (slugError) return setError(slugError)
    if (!slug && existing.some((f) => f.slug === name.trim())) {
      return setError(`${name.trim()} already exists. Open it and choose Deploy new version to replace its code.`)
    }
    if (!source.trim()) return setError('Add the function source.')
    setError(null)
    const target = name.trim()
    deploy.mutate(
      { slug: target, source, fileName, verifyJwt },
      {
        onSuccess: (result) => {
          toast.success(`Deployed ${target} (version ${result.version})`)
          onDeployed(target)
        },
      },
    )
  }

  return (
    <form onSubmit={submit} className="grid min-h-0 gap-4 overflow-y-auto px-4 pb-4">
      <div className="grid gap-2">
        <Label htmlFor={ids.name}>Name</Label>
        <Input
          id={ids.name}
          value={name}
          readOnly={!!slug}
          onChange={(e) => setName(e.target.value)}
          placeholder="hello-world"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="h-11 font-mono text-base sm:text-sm"
        />
      </div>

      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={ids.source}>Source</Label>
          <label
            htmlFor={ids.file}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-sm font-medium hover:bg-accent"
          >
            <FileUp className="size-4" aria-hidden />
            {fileName ?? 'Choose a file'}
          </label>
          <input
            id={ids.file}
            type="file"
            aria-label="Choose a file"
            accept=".ts,.js,.mjs,.tsx,.jsx,text/plain,text/javascript,application/typescript"
            className="sr-only"
            onChange={(e) => void pick(e.target.files?.[0])}
          />
        </div>
        <textarea
          id={ids.source}
          value={source}
          onChange={(e) => setSource(e.target.value)}
          rows={10}
          placeholder={"Deno.serve(async (req) => {\n  return new Response('Hello')\n})"}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="min-h-40 w-full resize-y rounded-md border border-input bg-transparent px-3 py-2.5 font-mono text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:text-xs dark:bg-input/30"
        />
      </div>

      <Switch label="Verify JWT" checked={verifyJwt} onChange={setVerifyJwt} />

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <ErrorNotice error={deploy.error} />
      <OfflineNote />
      <Button type="submit" className="h-11" disabled={!online || deploy.isPending}>
        {deploy.isPending && <Loader2 className="animate-spin" aria-hidden />}
        Deploy
      </Button>
    </form>
  )
}
