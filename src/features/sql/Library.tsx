import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Bookmark, Clock, FileCode2, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { snippetQuery, useSnippets } from '@/api/hooks/database'
import { useApi } from '@/api/useApi'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { timeAgo } from '@/lib/format'
import { cn } from '@/lib/utils'
import { clearHistory, deleteSaved, useHistory, useSaved } from './history'

type Tab = 'history' | 'saved' | 'snippets'

const TABS: { id: Tab; label: string; icon: typeof Clock }[] = [
  { id: 'history', label: 'History', icon: Clock },
  { id: 'saved', label: 'Saved', icon: Bookmark },
  { id: 'snippets', label: 'Snippets', icon: FileCode2 },
]

/** History, local saved queries and dashboard snippets for one project. Picking one loads it into the editor. */
export function Library({
  projectRef,
  open,
  onOpenChange,
  onPick,
}: {
  projectRef: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (sql: string) => void
}) {
  const [tab, setTab] = useState<Tab>('history')

  function pick(sql: string) {
    onPick(sql)
    onOpenChange(false)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[85dvh] w-full max-w-2xl gap-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader className="pb-2">
          <SheetTitle className="text-xl tracking-tight">Queries</SheetTitle>
          <SheetDescription>Pick a query to load it into the editor.</SheetDescription>
        </SheetHeader>
        <div role="tablist" aria-label="Query lists" className="mx-4 grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-medium text-muted-foreground transition-colors aria-selected:bg-background aria-selected:text-foreground aria-selected:shadow-sm"
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>
        <div role="tabpanel" className="min-h-48 overflow-y-auto px-4 pt-3 pb-4">
          {tab === 'history' && <HistoryList projectRef={projectRef} onPick={pick} />}
          {tab === 'saved' && <SavedList projectRef={projectRef} onPick={pick} />}
          {tab === 'snippets' && <SnippetList projectRef={projectRef} onPick={pick} />}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-8 text-center text-sm text-muted-foreground">{children}</p>
}

function Item({
  title,
  meta,
  sql,
  onClick,
  onDelete,
  busy,
}: {
  title?: string
  meta: string
  sql?: string
  onClick: () => void
  onDelete?: () => void
  busy?: boolean
}) {
  return (
    <li className="flex items-stretch gap-1">
      <button
        type="button"
        onClick={onClick}
        className="grid min-w-0 flex-1 gap-1 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-muted"
      >
        {title && <span className="truncate font-medium">{title}</span>}
        {sql && <code className="line-clamp-2 font-mono text-[13px] break-all text-foreground/90">{sql}</code>}
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {busy && <Loader2 className="size-3 animate-spin" aria-hidden />}
          {meta}
        </span>
      </button>
      {onDelete && (
        <Button variant="ghost" size="icon" className="self-center" onClick={onDelete} aria-label={`Delete ${title}`}>
          <Trash2 aria-hidden />
        </Button>
      )}
    </li>
  )
}

function HistoryList({ projectRef, onPick }: { projectRef: string; onPick: (sql: string) => void }) {
  const history = useHistory(projectRef)
  if (!history.length) return <Empty>Queries you run show up here. They stay on this device.</Empty>
  return (
    <div className="grid gap-2">
      <ul className="grid gap-0.5">
        {history.map((entry) => (
          <Item key={entry.at + entry.sql} sql={entry.sql} meta={timeAgo(entry.at)} onClick={() => onPick(entry.sql)} />
        ))}
      </ul>
      <Button variant="ghost" size="sm" className="justify-self-start text-muted-foreground" onClick={() => clearHistory(projectRef)}>
        Clear history
      </Button>
    </div>
  )
}

function SavedList({ projectRef, onPick }: { projectRef: string; onPick: (sql: string) => void }) {
  const saved = useSaved(projectRef)
  if (!saved.length) return <Empty>Save a query from the editor to keep it here, on this device.</Empty>
  return (
    <ul className="grid gap-0.5">
      {saved.map((q) => (
        <Item
          key={q.id}
          title={q.name}
          sql={q.sql}
          meta={`Saved ${timeAgo(q.savedAt)}`}
          onClick={() => onPick(q.sql)}
          onDelete={() => deleteSaved(projectRef, q.id)}
        />
      ))}
    </ul>
  )
}

function SnippetList({ projectRef, onPick }: { projectRef: string; onPick: (sql: string) => void }) {
  const api = useApi()
  const queryClient = useQueryClient()
  const snippets = useSnippets(projectRef)
  const [opening, setOpening] = useState<string | null>(null)

  async function open(id: string) {
    setOpening(id)
    try {
      const snippet = await queryClient.fetchQuery(snippetQuery(api, id))
      onPick(snippet.content.sql)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not open the snippet.')
    } finally {
      setOpening(null)
    }
  }

  if (snippets.error && !snippets.data) return <ErrorNotice error={snippets.error} />
  if (!snippets.data) return <Skeleton className="h-32 w-full rounded-xl" />
  if (!snippets.data.length) return <Empty>No snippets saved for this project in the Supabase dashboard.</Empty>
  return (
    <ul className={cn('grid gap-0.5', opening && 'pointer-events-none')}>
      {snippets.data.map((s) => (
        <Item
          key={s.id}
          title={s.name}
          meta={`${s.description ? `${s.description} · ` : ''}Updated ${timeAgo(Date.parse(s.updated_at))}`}
          busy={opening === s.id}
          onClick={() => void open(s.id)}
        />
      ))}
    </ul>
  )
}
