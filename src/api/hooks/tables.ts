import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  columnsSql,
  deleteRowSql,
  insertRowSql,
  isSystemSchema,
  schemasSql,
  selectRowsSql,
  tablesSql,
  updateRowSql,
  type RowValues,
  type Sort,
  type TableRef,
} from '@/lib/sql'
import { useApi } from '../useApi'
import { runSql } from './database'

export const PAGE_SIZE = 50

export const tableKeys = {
  all: (ref: string) => ['projects', ref, 'db'] as const,
  schemas: (ref: string) => ['projects', ref, 'db', 'schemas'] as const,
  tables: (ref: string, schema: string) => ['projects', ref, 'db', 'tables', schema] as const,
  columns: (ref: string, t: TableRef) => ['projects', ref, 'db', 'columns', t.schema, t.table] as const,
  rows: (ref: string, t: TableRef) => ['projects', ref, 'db', 'rows', t.schema, t.table] as const,
}

export type SchemaInfo = { name: string; system: boolean }

export function useSchemas(ref: string) {
  const api = useApi()
  return useQuery({
    queryKey: tableKeys.schemas(ref),
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<SchemaInfo[]> =>
      (await runSql(api, ref, schemasSql)).map((r) => {
        const name = String(r.name)
        return { name, system: isSystemSchema(name) }
      }),
  })
}

export type TableKind = 'table' | 'view' | 'foreign table'
export type TableInfo = { name: string; kind: TableKind; estimate: number | null }

const KINDS: Record<string, TableKind> = { r: 'table', p: 'table', v: 'view', m: 'view', f: 'foreign table' }

export function useTables(ref: string, schema: string) {
  const api = useApi()
  return useQuery({
    queryKey: tableKeys.tables(ref, schema),
    queryFn: async (): Promise<TableInfo[]> =>
      (await runSql(api, ref, tablesSql(schema))).map((r) => {
        const kind = KINDS[String(r.kind)] ?? 'table'
        const estimate = Number(r.estimate)
        // Postgres reports -1 for tables never analysed; views have no estimate at all.
        return { name: String(r.name), kind, estimate: kind === 'table' && estimate >= 0 ? estimate : null }
      }),
  })
}

export type ColumnInfo = {
  name: string
  type: string
  notNull: boolean
  hasDefault: boolean
  /** Generated or GENERATED ALWAYS identity columns cannot be written. */
  readOnly: boolean
  primaryKey: boolean
}

export function useColumns(ref: string, table: TableRef) {
  const api = useApi()
  return useQuery({
    queryKey: tableKeys.columns(ref, table),
    queryFn: async () => {
      const columns: ColumnInfo[] = (await runSql(api, ref, columnsSql(table))).map((r) => ({
        name: String(r.name),
        type: String(r.type),
        notNull: r.not_null === true,
        hasDefault: r.has_default === true || Boolean(r.identity),
        readOnly: r.identity === 'a' || Boolean(r.generated),
        primaryKey: r.primary_key === true,
      }))
      return { columns, primaryKey: columns.filter((c) => c.primaryKey).map((c) => c.name) }
    },
  })
}

export type TextRow = Record<string, string | null>

/** One page of rows, every value as Postgres text. `page` counts from 0. */
export function useRows(
  ref: string,
  { columns, sort, page, ...table }: TableRef & { columns: string[]; sort: Sort | null; page: number },
) {
  const api = useApi()
  return useQuery({
    queryKey: [...tableKeys.rows(ref, table), { columns, sort, page }],
    enabled: columns.length > 0,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const sql = selectRowsSql({
        ...table,
        columns,
        orderBy: sort ? [sort] : [],
        limit: PAGE_SIZE + 1,
        offset: page * PAGE_SIZE,
      })
      const rows = (await runSql(api, ref, sql)) as TextRow[]
      return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE }
    },
  })
}

export type RowChange =
  | { kind: 'insert'; values: RowValues }
  | { kind: 'update'; key: RowValues; set: RowValues }
  | { kind: 'delete'; key: RowValues }

/** Insert, update or delete one row, then refresh the rows and the table list's estimates. */
export function useRowChange(ref: string, table: TableRef) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (change: RowChange) => {
      const sql =
        change.kind === 'insert'
          ? insertRowSql({ ...table, values: change.values })
          : change.kind === 'update'
            ? updateRowSql({ ...table, set: change.set, key: change.key })
            : deleteRowSql({ ...table, key: change.key })
      const changed = await runSql(api, ref, sql)
      // The key is the whole primary key, so it matches one row or none. None means someone else changed
      // or deleted the row since it was loaded.
      if (change.kind !== 'insert' && changed.length !== 1) {
        throw new Error('That row is not there any more. It may have been changed or deleted elsewhere; refresh and try again.')
      }
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: tableKeys.rows(ref, table) }),
        queryClient.invalidateQueries({ queryKey: tableKeys.tables(ref, table.schema) }),
      ]),
  })
}
