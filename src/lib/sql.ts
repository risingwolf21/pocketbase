/**
 * Builds the SQL that the table browser sends to the Management API's database/query endpoint.
 * Identifiers and values always pass through quoteIdent / quoteLiteral; nothing typed by the user
 * is ever concatenated into SQL raw.
 */

/** Quote a Postgres identifier (schema, table or column name). */
export function quoteIdent(name: string): string {
  if (!name) throw new Error('An identifier cannot be empty.')
  if (name.includes('\u0000')) throw new Error('An identifier cannot contain a NUL character.')
  return `"${name.replace(/"/g, '""')}"`
}

/**
 * Quote a value as a Postgres string literal, the way quote_literal() does. Postgres coerces the
 * untyped literal to the column's type on insert, update and comparison. Null becomes NULL.
 */
export function quoteLiteral(value: string | null): string {
  if (value === null) return 'NULL'
  if (value.includes('\u0000')) throw new Error('A value cannot contain a NUL character.')
  const quoted = value.replace(/'/g, "''")
  // An E-string reads backslashes the same way whatever standard_conforming_strings is set to.
  return value.includes('\\') ? `E'${quoted.replace(/\\/g, '\\\\')}'` : `'${quoted}'`
}

export type TableRef = { schema: string; table: string }
export type SortDirection = 'asc' | 'desc'
export type Sort = { column: string; direction: SortDirection }

function qualified({ schema, table }: TableRef) {
  return `${quoteIdent(schema)}.${quoteIdent(table)}`
}

function wholeNumber(n: number, what: string) {
  if (!Number.isInteger(n) || n < 0) throw new Error(`${what} must be a whole number of 0 or more.`)
  return String(n)
}

/**
 * One page of rows. Every column comes back as Postgres text, so what the user sees and edits is the
 * exact value Postgres will parse back. Sorting uses the real column type, not the text.
 */
export function selectRowsSql({
  columns,
  orderBy,
  limit,
  offset,
  ...ref
}: TableRef & { columns: string[]; orderBy: Sort[]; limit: number; offset: number }): string {
  const list = columns.map((c) => `${quoteIdent(c)}::text as ${quoteIdent(c)}`).join(', ')
  const order = orderBy.length
    ? ` order by ${orderBy.map((s) => `t.${quoteIdent(s.column)} ${s.direction === 'desc' ? 'desc' : 'asc'} nulls last`).join(', ')}`
    : ''
  return `select ${list} from ${qualified(ref)} as t${order} limit ${wholeNumber(limit, 'Limit')} offset ${wholeNumber(offset, 'Offset')}`
}

/** Column name to value. A value is Postgres text input; null means SQL NULL. */
export type RowValues = Record<string, string | null>

/** Insert one row. Columns that are left out get their default. */
export function insertRowSql({ values, ...ref }: TableRef & { values: RowValues }): string {
  const entries = Object.entries(values)
  if (!entries.length) return `insert into ${qualified(ref)} default values`
  const names = entries.map(([name]) => quoteIdent(name)).join(', ')
  const literals = entries.map(([, value]) => quoteLiteral(value)).join(', ')
  return `insert into ${qualified(ref)} (${names}) values (${literals})`
}

function whereKey(key: RowValues): string {
  const entries = Object.entries(key)
  if (!entries.length) throw new Error('A row can only be changed through its primary key.')
  return entries
    .map(([name, value]) => {
      if (value === null) throw new Error('A primary key value cannot be null.')
      return `${quoteIdent(name)} = ${quoteLiteral(value)}`
    })
    .join(' and ')
}

/**
 * Update one row, found by every column of its primary key. Returns one row per row changed, so the
 * caller can tell when the row was not there any more.
 */
export function updateRowSql({ set, key, ...ref }: TableRef & { set: RowValues; key: RowValues }): string {
  const entries = Object.entries(set)
  if (!entries.length) throw new Error('Nothing to update.')
  const assignments = entries.map(([name, value]) => `${quoteIdent(name)} = ${quoteLiteral(value)}`).join(', ')
  return `update ${qualified(ref)} set ${assignments} where ${whereKey(key)} returning 1 as changed`
}

/** Delete one row, found by every column of its primary key. Returns one row per row deleted. */
export function deleteRowSql({ key, ...ref }: TableRef & { key: RowValues }): string {
  return `delete from ${qualified(ref)} where ${whereKey(key)} returning 1 as changed`
}

/** Every schema in the database. */
export const schemasSql = 'select nspname as name from pg_namespace order by nspname'

const SYSTEM_SCHEMAS = new Set([
  'information_schema',
  'auth',
  'storage',
  'realtime',
  'extensions',
  'graphql',
  'graphql_public',
  'vault',
  'pgsodium',
  'pgsodium_masks',
  'pgbouncer',
  'net',
  'cron',
  'pgmq',
  'supabase_functions',
  'supabase_migrations',
  '_realtime',
  '_analytics',
  '_supavisor',
])

/** Schemas that belong to Postgres or Supabase rather than to you. */
export function isSystemSchema(name: string): boolean {
  return name.startsWith('pg_') || SYSTEM_SCHEMAS.has(name)
}

/** Tables, views and foreign tables in a schema, with Postgres's row-count estimate (-1 when unknown). */
export function tablesSql(schema: string): string {
  return [
    'select c.relname as name, c.relkind::text as kind, c.reltuples::bigint as estimate',
    'from pg_class c join pg_namespace n on n.oid = c.relnamespace',
    `where n.nspname = ${quoteLiteral(schema)} and c.relkind in ('r', 'p', 'v', 'm', 'f') and not c.relispartition`,
    'order by c.relname',
  ].join(' ')
}

/** Columns of a table in order, with their type, nullability, default and primary key membership. */
export function columnsSql(ref: TableRef): string {
  return [
    'select a.attname as name, format_type(a.atttypid, a.atttypmod) as type, a.attnotnull as not_null,',
    'a.atthasdef as has_default, a.attidentity::text as identity, a.attgenerated::text as generated,',
    'coalesce(a.attnum = any(i.indkey), false) as primary_key',
    'from pg_attribute a',
    'join pg_class c on c.oid = a.attrelid',
    'join pg_namespace n on n.oid = c.relnamespace',
    'left join pg_index i on i.indrelid = c.oid and i.indisprimary',
    `where n.nspname = ${quoteLiteral(ref.schema)} and c.relname = ${quoteLiteral(ref.table)}`,
    'and a.attnum > 0 and not a.attisdropped',
    'order by a.attnum',
  ].join(' ')
}
