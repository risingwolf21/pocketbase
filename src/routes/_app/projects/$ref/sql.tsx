import { useId, useRef, useState, type FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { BookmarkPlus, Library as LibraryIcon, Loader2, Lock, Play } from 'lucide-react'
import { toast } from 'sonner'
import { useRunQuery, type QueryResult } from '@/api/hooks/database'
import { useProject } from '@/api/hooks/projects'
import { DataGrid } from '@/components/DataGrid'
import { ErrorNotice } from '@/components/ErrorNotice'
import { OfflineNote } from '@/components/OfflineNote'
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
import { addToHistory, saveQuery } from '@/features/sql/history'
import { Library } from '@/features/sql/Library'
import { RunGuard } from '@/features/sql/RunGuard'
import { SqlEditor, type SqlEditorHandle } from '@/features/sql/SqlEditor'
import { useOnline } from '@/lib/online'
import { cn, phoneSheet } from '@/lib/utils'

export const Route = createFileRoute('/_app/projects/$ref/sql')({
  component: SqlPage,
})

const draftKey = (ref: string) => `supadeck.sqlDraft.${ref}`
/** Rendering more rows than this makes phones crawl; the count still shows the full number. */
const MAX_ROWS_SHOWN = 1000

function SqlPage() {
  const { ref } = Route.useParams()
  const project = useProject(ref)
  const online = useOnline()
  const run = useRunQuery(ref)
  const [sql, setSql] = useState(() => localStorage.getItem(draftKey(ref)) ?? '')
  const [readOnly, setReadOnly] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const editor = useRef<SqlEditorHandle>(null)
  const [initialSql] = useState(sql)

  const projectName = project.data?.name ?? ref
  const empty = !sql.trim()
  const canRun = online && !empty && !run.isPending

  function edit(value: string) {
    setSql(value)
    if (value) localStorage.setItem(draftKey(ref), value)
    else localStorage.removeItem(draftKey(ref))
  }

  function execute(text: string) {
    addToHistory(ref, text)
    run.mutate({ sql: text, readOnly })
  }

  return (
    <RunGuard projectName={projectName} onRun={execute}>
      {(request) => {
        // Read-only queries cannot change anything, so they skip the confirmation. The text comes from the
        // editor itself: its onChange reaches React state in a later render, and a Run that lands first must
        // not run (or skip the guard for) the previous text.
        const start = () => {
          const text = editor.current?.getValue() ?? sql
          if (online && text.trim() && !run.isPending) (readOnly ? execute : request)(text)
        }
        return (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={readOnly}
                onClick={() => setReadOnly((v) => !v)}
                className="group inline-flex h-10 items-center gap-2.5 rounded-full border bg-card pr-4 pl-1.5 text-sm font-medium"
              >
                <span className="relative h-7 w-12 rounded-full bg-muted transition-colors group-aria-checked:bg-primary">
                  <span className="absolute top-1 left-1 flex size-5 items-center justify-center rounded-full bg-background shadow-sm transition-transform group-aria-checked:translate-x-5">
                    <Lock className="size-3 text-muted-foreground group-aria-checked:text-primary" aria-hidden />
                  </span>
                </span>
                Read-only
              </button>
              <div className="flex gap-2">
                <Button variant="outline" className="h-10 rounded-full" onClick={() => setLibraryOpen(true)}>
                  <LibraryIcon aria-hidden />
                  Queries
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-10 rounded-full"
                  disabled={empty}
                  onClick={() => setSaving(true)}
                  aria-label="Save query"
                >
                  <BookmarkPlus aria-hidden />
                </Button>
              </div>
            </div>

            <div
              className={cn(
                'overflow-hidden rounded-2xl border bg-card transition-shadow focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30',
                readOnly && 'border-primary/40',
              )}
            >
              <SqlEditor initialValue={initialSql} handle={editor} onChange={edit} onRun={start} label="SQL query" />
              {readOnly && (
                <p className="border-t bg-accent/50 px-4 py-2 text-xs text-accent-foreground">
                  Runs as a read-only user. Name every table with its schema, like public.orders.
                </p>
              )}
            </div>

            <div className="grid gap-2 sm:flex sm:items-center sm:justify-between">
              <OfflineNote />
              <Button className="h-12 w-full rounded-xl text-base sm:ml-auto sm:h-10 sm:w-auto sm:px-6" disabled={!canRun} onClick={start}>
                {run.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Play aria-hidden />}
                {run.isPending ? 'Running…' : readOnly ? 'Run read-only' : 'Run'}
                <kbd className="ml-1 hidden rounded border border-primary-foreground/30 px-1.5 font-mono text-[11px] opacity-80 sm:inline">
                  Ctrl ↵
                </kbd>
              </Button>
            </div>

            {run.error && <ErrorNotice error={run.error} className="font-mono text-[13px] whitespace-pre-wrap break-words" />}
            {run.data && !run.error && <Results result={run.data} />}

            <Library projectRef={ref} open={libraryOpen} onOpenChange={setLibraryOpen} onPick={(text) => editor.current?.setValue(text)} />
            <SaveDialog
              open={saving}
              onOpenChange={setSaving}
              onSave={(name) => {
                saveQuery(ref, name, sql)
                setSaving(false)
                toast.success(`Saved “${name}”`)
              }}
            />
          </div>
        )
      }}
    </RunGuard>
  )
}

function Results({ result }: { result: QueryResult }) {
  const { rows, columns, ms } = result
  const count = `${rows.length.toLocaleString()} ${rows.length === 1 ? 'row' : 'rows'}`
  return (
    <section aria-label="Results" className="grid gap-2">
      <p className="flex items-baseline justify-between gap-3 text-sm text-muted-foreground" aria-live="polite">
        <span>
          <span className="font-semibold text-foreground">{count}</span> in {ms.toLocaleString()} ms
        </span>
        {rows.length > 0 && <span className="text-xs">Tap a cell to copy</span>}
      </p>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          The query ran. It returned no rows.
        </p>
      ) : (
        <>
          <DataGrid columns={columns.map((name) => ({ name }))} rows={rows.slice(0, MAX_ROWS_SHOWN)} />
          {rows.length > MAX_ROWS_SHOWN && (
            <p className="text-xs text-muted-foreground">
              Showing the first {MAX_ROWS_SHOWN.toLocaleString()} rows. Add a limit to see the rest.
            </p>
          )}
        </>
      )}
    </section>
  )
}

function SaveDialog({
  open,
  onOpenChange,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: (name: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(phoneSheet, 'gap-5')}>
        <DialogHeader className="text-left">
          <DialogTitle className="text-xl tracking-tight">Save query</DialogTitle>
          <DialogDescription className="text-base">
            Saved queries stay on this device. A name you used before is replaced.
          </DialogDescription>
        </DialogHeader>
        <SaveForm onSave={onSave} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function SaveForm({ onSave, onCancel }: { onSave: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const id = useId()
  function submit(event: FormEvent) {
    event.preventDefault()
    if (name.trim()) onSave(name.trim())
  }
  return (
    <form onSubmit={submit} className="grid gap-5">
      <div className="grid gap-2">
        <Label htmlFor={id}>Name</Label>
        <Input id={id} value={name} onChange={(e) => setName(e.target.value)} className="h-11 text-base" autoFocus />
      </div>
      <DialogFooter className="gap-2 max-sm:flex-col-reverse">
        <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="h-11 sm:h-9" disabled={!name.trim()}>
          Save
        </Button>
      </DialogFooter>
    </form>
  )
}
