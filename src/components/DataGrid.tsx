import { ArrowDown, ArrowUp, KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

export type GridColumn = { name: string; type?: string; primaryKey?: boolean }
export type GridSort = { column: string; direction: 'asc' | 'desc' } | null

/** Text for a cell, or null for SQL NULL. JSON values are shown as JSON. */
export function cellText(value: unknown): string | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'string') return value
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

const MAX_CELL = 300

/**
 * A scrollable results table. Scrolls sideways on phones with a sticky header.
 * Without onRowClick, tapping a cell copies its value; with it, tapping a row opens it.
 */
export function DataGrid({
  columns,
  rows,
  sort,
  onSort,
  onRowClick,
  rowLabel,
  className,
}: {
  columns: GridColumn[]
  rows: Record<string, unknown>[]
  sort?: GridSort
  onSort?: (column: string) => void
  onRowClick?: (index: number) => void
  rowLabel?: (index: number) => string
  className?: string
}) {
  return (
    <div className={cn('max-h-[70dvh] overflow-auto rounded-2xl border bg-card', className)}>
      <table className="w-max min-w-full border-separate border-spacing-0 font-mono text-[13px]">
        <thead>
          <tr>
            {onRowClick && <th className={cn(headCell, 'w-0 px-2')} aria-label="Open row" />}
            {columns.map((column) => {
              const active = sort?.column === column.name
              const label = (
                <span className="flex flex-col items-start gap-0.5">
                  <span className="inline-flex items-center gap-1 font-sans text-[13px] font-semibold text-foreground">
                    {column.primaryKey && <KeyRound className="size-3 text-primary" aria-label="Primary key" />}
                    {column.name}
                    {active && sort?.direction === 'asc' && <ArrowUp className="size-3" aria-hidden />}
                    {active && sort?.direction === 'desc' && <ArrowDown className="size-3" aria-hidden />}
                  </span>
                  {column.type && <span className="font-normal text-muted-foreground">{column.type}</span>}
                </span>
              )
              return (
                <th
                  key={column.name}
                  scope="col"
                  className={headCell}
                  aria-sort={active ? (sort?.direction === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  {onSort ? (
                    <button
                      type="button"
                      className="-mx-1 rounded px-1 py-0.5 text-left hover:bg-muted"
                      onClick={() => onSort(column.name)}
                    >
                      {label}
                    </button>
                  ) : (
                    label
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="group">
              {onRowClick && (
                <td className={cn(bodyCell, 'px-1')}>
                  <button
                    type="button"
                    onClick={() => onRowClick(index)}
                    className="inline-flex h-9 items-center rounded-md px-3 font-sans text-xs font-medium text-primary hover:bg-accent"
                    aria-label={rowLabel?.(index) ?? `Open row ${index + 1}`}
                  >
                    Open
                  </button>
                </td>
              )}
              {columns.map((column) => {
                const text = cellText(row[column.name])
                const shown =
                  text === null ? (
                    <span className="text-muted-foreground/70 italic">NULL</span>
                  ) : text.length > MAX_CELL ? (
                    `${text.slice(0, MAX_CELL)}…`
                  ) : (
                    text
                  )
                return (
                  <td key={column.name} className={cn(bodyCell, 'max-w-[18rem] group-hover:bg-muted/40')}>
                    {onRowClick ? (
                      <span className="block truncate">{shown}</span>
                    ) : (
                      <button
                        type="button"
                        className="block w-full truncate text-left"
                        title="Copy value"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(text ?? 'NULL')
                            toast.success(`Copied ${column.name}`)
                          } catch {
                            toast.error('Could not copy. The browser did not allow it.')
                          }
                        }}
                      >
                        {shown}
                      </button>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const headCell =
  'sticky top-0 z-10 border-b bg-card/95 px-3 py-2 text-left align-bottom whitespace-nowrap backdrop-blur-sm'
const bodyCell = 'border-b px-3 py-2 align-top whitespace-nowrap group-last:border-b-0'
