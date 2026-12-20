import { queryOptions, useMutation, useQuery } from '@tanstack/react-query'
import { unwrap, type Api } from '../client'
import { useApi } from '../useApi'

export type Row = Record<string, unknown>

export type QueryResult = {
  rows: Row[]
  /** Column names in the order Postgres returned them. Empty when no rows came back. */
  columns: string[]
  /** Round trip time in milliseconds, as seen by the browser. */
  ms: number
}

/** Run SQL through the Management API and return the rows. Postgres errors become ApiErrors. */
export async function runSql(api: Api, ref: string, sql: string, { readOnly = false } = {}): Promise<Row[]> {
  // Keep Postgres's statement timeout on: a runaway query from a phone should not hold the database.
  const options = { params: { path: { ref } }, body: { query: sql, disable_statement_timeout: false } }
  const data = readOnly
    ? await unwrap(api.POST('/v1/projects/{ref}/database/query/read-only', options))
    : await unwrap(api.POST('/v1/projects/{ref}/database/query', options))
  // The OpenAPI spec does not describe the response; it is an array of row objects.
  return Array.isArray(data) ? (data as Row[]) : []
}

/** Run a query typed in the SQL editor. It may write, so it is a mutation: never retried or persisted. */
export function useRunQuery(ref: string) {
  const api = useApi()
  return useMutation({
    mutationFn: async ({ sql, readOnly }: { sql: string; readOnly: boolean }): Promise<QueryResult> => {
      const started = performance.now()
      const rows = await runSql(api, ref, sql, { readOnly })
      const ms = Math.round(performance.now() - started)
      return { rows, columns: rows.length ? Object.keys(rows[0]) : [], ms }
    },
  })
}

export const databaseKeys = {
  snippets: (ref: string) => ['projects', ref, 'snippets'] as const,
  snippet: (id: string) => ['snippets', id] as const,
}

/** SQL snippets saved in the Supabase dashboard for this project (first page, newest first). */
export function useSnippets(ref: string) {
  const api = useApi()
  return useQuery({
    queryKey: databaseKeys.snippets(ref),
    queryFn: async () =>
      (
        await unwrap(
          api.GET('/v1/snippets', {
            params: { query: { project_ref: ref, sort_by: 'inserted_at', sort_order: 'desc', limit: '100' } },
          }),
        )
      ).data,
  })
}

/** Query options for one snippet with its SQL, for useQuery or queryClient.fetchQuery. */
export function snippetQuery(api: Api, id: string) {
  return queryOptions({
    queryKey: databaseKeys.snippet(id),
    staleTime: 60_000,
    queryFn: () => unwrap(api.GET('/v1/snippets/{id}', { params: { path: { id } } })),
  })
}

/** One snippet with its SQL. */
export function useSnippet(id: string) {
  return useQuery(snippetQuery(useApi(), id))
}
