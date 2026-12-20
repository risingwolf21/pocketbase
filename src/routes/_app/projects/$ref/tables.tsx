import { useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ChevronLeft, ChevronRight, Eye, Plus, Table2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  PAGE_SIZE,
  useColumns,
  useRowChange,
  useRows,
  useSchemas,
  useTables,
  type RowChange,
  type TableInfo,
  type TextRow,
} from '@/api/hooks/tables'
import { DataGrid } from '@/components/DataGrid'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { OfflineNote } from '@/components/OfflineNote'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { RowEditor } from '@/features/tables/RowEditor'
import { useOnline } from '@/lib/online'
import type { Sort } from '@/lib/sql'

type Search = { schema?: string; table?: string; page?: number; sort?: string; dir?: 'asc' | 'desc' }

export const Route = createFileRoute('/_app/projects/$ref/tables')({
  validateSearch: (search: Record<string, unknown>): Search => ({
    schema: typeof search.schema === 'string' && search.schema ? search.schema : undefined,
    table: typeof search.table === 'string' && search.table ? search.table : undefined,
    page: typeof search.page === 'number' && Number.isInteger(search.page) && search.page > 0 ? search.page : undefined,
    sort: typeof search.sort === 'string' && search.sort ? search.sort : undefined,
    dir: search.dir === 'desc' ? 'desc' : search.dir === 'asc' ? 'asc' : undefined,
  }),
  component: TablesPage,
})

function TablesPage() {
  const { ref } = Route.useParams()
  const { schema = 'public', table } = Route.useSearch()
  return table ? <TableView projectRef={ref} schema={schema} table={table} /> : <TableList projectRef={ref} schema={schema} />
}

function TableList({ projectRef, schema }: { projectRef: string; schema: string }) {
  const navigate = useNavigate({ from: Route.fullPath })
  const schemas = useSchemas(projectRef)
  const tables = useTables(projectRef, schema)
  const [showSystem, setShowSystem] = useState(false)

  const visible = (schemas.data ?? []).filter((s) => showSystem || !s.system || s.name === schema)

  return (
    <div className="grid gap-5">
      <div className="grid gap-3 sm:flex sm:items-end sm:justify-between">
        <label className="grid gap-1.5 text-sm font-medium sm:w-64">
          Schema
          <NativeSelect
            value={schema}
            onChange={(e) => void navigate({ search: { schema: e.target.value } })}
            className="h-11 text-base sm:h-9 sm:text-sm"
          >
            {!visible.some((s) => s.name === schema) && <option value={schema}>{schema}</option>}
            {visible.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={showSystem}
            onChange={(e) => setShowSystem(e.target.checked)}
            className="size-4 accent-[var(--primary)]"
          />
          Show system schemas
        </label>
      </div>

      <Freshness
        updatedAt={tables.dataUpdatedAt}
        isFetching={tables.isFetching}
        onRefresh={() => void Promise.all([tables.refetch(), schemas.refetch()])}
      />
      <ErrorNotice error={tables.error ?? schemas.error} />

      {!tables.data ? (
        !tables.error && <Skeleton className="h-48 w-full rounded-2xl" />
      ) : tables.data.length === 0 ? (
        <p className="rounded-2xl border border-dashed px-4 py-8 text-center text-muted-foreground">
          No tables in <span className="font-mono">{schema}</span>.
        </p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {tables.data.map((t) => (
            <li key={t.name}>
              <TableLink projectRef={projectRef} schema={schema} info={t} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function TableLink({ projectRef, schema, info }: { projectRef: string; schema: string; info: TableInfo }) {
  const Icon = info.kind === 'table' ? Table2 : Eye
  return (
    <Link
      to="/projects/$ref/tables"
      params={{ ref: projectRef }}
      search={{ schema, table: info.name }}
      className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/60 sm:px-5"
    >
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1 truncate font-mono text-[15px] font-medium">{info.name}</span>
      <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
        {info.kind !== 'table' ? info.kind : info.estimate === null ? '' : `~${info.estimate.toLocaleString()} rows`}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  )
}

function TableView({ projectRef, schema, table }: { projectRef: string; schema: string; table: string }) {
  const navigate = useNavigate({ from: Route.fullPath })
  const search = Route.useSearch()
  const online = useOnline()
  const ref = { schema, table }
  const columns = useColumns(projectRef, ref)
  const change = useRowChange(projectRef, ref)
  const [editing, setEditing] = useState<TextRow | 'new' | null>(null)

  const page = search.page ?? 0
  const primaryKey = columns.data?.primaryKey ?? []
  const firstKey = primaryKey[0]
  const sort: Sort | null = search.sort
    ? { column: search.sort, direction: search.dir ?? 'asc' }
    : firstKey
      ? { column: firstKey, direction: 'asc' }
      : null
  const rows = useRows(projectRef, {
    ...ref,
    columns: columns.data?.columns.map((c) => c.name) ?? [],
    sort,
    page,
  })

  const editable = primaryKey.length > 0
  const qualifiedName = `${schema}.${table}`

  function toggleSort(column: string) {
    // Tap cycles: ascending, descending, back to the default order.
    const next =
      sort?.column !== column
        ? { sort: column, dir: 'asc' as const }
        : sort.direction === 'asc'
          ? { sort: column, dir: 'desc' as const }
          : { sort: undefined, dir: undefined }
    void navigate({ search: (prev) => ({ ...prev, ...next, page: undefined }) })
  }

  function goToPage(next: number) {
    void navigate({ search: (prev) => ({ ...prev, page: next > 0 ? next : undefined }) })
  }

  function submit(c: RowChange) {
    change.mutate(c, {
      onSuccess: () => {
        setEditing(null)
        toast.success(c.kind === 'insert' ? 'Row inserted' : c.kind === 'update' ? 'Row saved' : 'Row deleted')
      },
      onError: (e) => toast.error(e.message),
    })
  }

  const from = page * PAGE_SIZE + 1
  const shown = rows.data?.rows.length ?? 0

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Link
          to="/projects/$ref/tables"
          params={{ ref: projectRef }}
          search={{ schema }}
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Tables in {schema}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="min-w-0 font-mono text-xl font-semibold tracking-tight break-all">{table}</h2>
          {editable && (
            <Button className="h-10 rounded-full" disabled={!online} onClick={() => setEditing('new')}>
              <Plus aria-hidden />
              Insert row
            </Button>
          )}
        </div>
        {columns.data && !editable && (
          <p className="text-sm text-muted-foreground">
            This has no primary key, so its rows can be viewed but not changed here.
          </p>
        )}
        {editable && <OfflineNote />}
      </div>

      <Freshness
        updatedAt={rows.dataUpdatedAt}
        isFetching={rows.isFetching}
        onRefresh={() => void Promise.all([columns.refetch(), rows.refetch()])}
      />
      <ErrorNotice error={columns.error ?? rows.error} />

      {!columns.data || !rows.data ? (
        !(columns.error ?? rows.error) && <Skeleton className="h-64 w-full rounded-2xl" />
      ) : rows.data.rows.length === 0 && page === 0 ? (
        <p className="rounded-2xl border border-dashed px-4 py-8 text-center text-muted-foreground">No rows yet.</p>
      ) : (
        <DataGrid
          columns={columns.data.columns}
          rows={rows.data.rows}
          sort={sort}
          onSort={toggleSort}
          onRowClick={editable ? (i) => setEditing(rows.data!.rows[i]) : undefined}
          rowLabel={(i) => `Open row ${from + i}`}
        />
      )}

      {rows.data && (page > 0 || rows.data.hasMore) && (
        <nav aria-label="Pages" className="flex items-center justify-between gap-3">
          <Button variant="outline" className="h-11 sm:h-9" disabled={page === 0} onClick={() => goToPage(page - 1)}>
            <ChevronLeft aria-hidden />
            Previous
          </Button>
          <span className="text-sm text-muted-foreground tabular-nums">
            {shown ? `Rows ${from.toLocaleString()}–${(from + shown - 1).toLocaleString()}` : 'No more rows'}
          </span>
          <Button
            variant="outline"
            className="h-11 sm:h-9"
            disabled={!rows.data.hasMore}
            onClick={() => goToPage(page + 1)}
          >
            Next
            <ChevronRight aria-hidden />
          </Button>
        </nav>
      )}

      {columns.data && editable && (
        <RowEditor
          open={editing !== null}
          onOpenChange={(open) => !open && setEditing(null)}
          tableName={qualifiedName}
          columns={columns.data.columns}
          primaryKey={primaryKey}
          row={editing === 'new' ? null : editing}
          pending={change.isPending}
          onSubmit={submit}
        />
      )}
    </div>
  )
}
