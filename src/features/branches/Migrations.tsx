import { useState } from 'react'
import { ChevronRight, History } from 'lucide-react'
import { useMigration, useMigrations } from '@/api/hooks/migrations'
import type { Migration } from '@/api/types'
import { CopyButton } from '@/components/CopyButton'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { migrationDate, statementsSql } from '@/lib/branches'
import { bottomSheet } from '@/lib/utils'

/** Migrations applied to the database, newest first. Read-only; tap one to read its SQL. */
export function Migrations({ projectRef }: { projectRef: string }) {
  const migrations = useMigrations(projectRef)
  const [open, setOpen] = useState<Migration | null>(null)

  return (
    <div className="grid gap-4">
      <Freshness
        updatedAt={migrations.dataUpdatedAt}
        isFetching={migrations.isFetching}
        onRefresh={() => void migrations.refetch()}
      />
      <ErrorNotice error={migrations.error} />
      {!migrations.data ? (
        !migrations.error && <Skeleton className="h-48 w-full rounded-2xl" />
      ) : migrations.data.length === 0 ? (
        <p className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-10 text-center text-muted-foreground">
          <History className="size-6" aria-hidden />
          No migrations recorded. Migrations in the database&rsquo;s migration history, such as those applied with the Supabase CLI, show up here.
        </p>
      ) : (
        <ul aria-label="Migrations" className="divide-y overflow-hidden rounded-2xl border bg-card">
          {migrations.data.map((m) => (
            <li key={m.version}>
              <button
                type="button"
                onClick={() => setOpen(m)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60 sm:px-5"
              >
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="truncate font-mono text-sm font-medium">{m.name || 'Unnamed migration'}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    <span className="font-mono">{m.version}</span>
                    {migrationDate(m.version) !== null && ` · ${new Date(migrationDate(m.version)!).toLocaleString()}`}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent side="bottom" className={bottomSheet}>
          <SheetHeader>
            <SheetTitle className="font-mono text-lg tracking-tight break-all">{open?.name || open?.version}</SheetTitle>
            <SheetDescription className="font-mono">{open?.version}</SheetDescription>
          </SheetHeader>
          {open && <MigrationSql projectRef={projectRef} version={open.version} />}
        </SheetContent>
      </Sheet>
    </div>
  )
}

function MigrationSql({ projectRef, version }: { projectRef: string; version: string }) {
  const migration = useMigration(projectRef, version)
  if (migration.error) return <ErrorNotice error={migration.error} className="mx-4 mb-4" />
  if (!migration.data) return <Skeleton className="mx-4 mb-4 h-40 rounded-2xl" />
  const sql = statementsSql(migration.data.statements)
  const rollback = statementsSql(migration.data.rollback)

  return (
    <div className="grid min-h-0 gap-4 overflow-y-auto px-4 pb-4">
      {[
        { title: 'Statements', text: sql, empty: 'No statements recorded for this migration.' },
        ...(rollback ? [{ title: 'Rollback', text: rollback, empty: '' }] : []),
      ].map(({ title, text, empty }) => (
        <section key={title} className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{title}</h3>
            {text && <CopyButton text={text} label="Copy SQL" />}
          </div>
          {text ? (
            <pre className="overflow-auto rounded-xl border bg-muted/50 p-3 font-mono text-xs leading-relaxed">{text}</pre>
          ) : (
            <p className="text-sm text-muted-foreground">{empty}</p>
          )}
        </section>
      ))}
      {migration.data.created_by && (
        <p className="text-xs text-muted-foreground">Applied by {migration.data.created_by}</p>
      )}
    </div>
  )
}
