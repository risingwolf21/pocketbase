import { useId, useState, type FormEvent } from 'react'
import { KeyRound, Loader2, Trash2 } from 'lucide-react'
import type { ColumnInfo, RowChange, TextRow } from '@/api/hooks/tables'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useOnline } from '@/lib/online'
import type { RowValues } from '@/lib/sql'
import { cn, phoneSheet } from '@/lib/utils'

type Field = { text: string; isNull: boolean; touched: boolean }

/** Insert (row = null) or edit one row. Values are Postgres text, exactly as Postgres will parse them. */
export function RowEditor({
  open,
  onOpenChange,
  tableName,
  columns,
  primaryKey,
  row,
  pending,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  tableName: string
  columns: ColumnInfo[]
  primaryKey: string[]
  row: TextRow | null
  pending: boolean
  onSubmit: (change: RowChange) => void
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[90dvh] w-full max-w-2xl gap-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
        // Focusing the first field would pop up the phone keyboard over the row.
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <SheetHeader>
          <SheetTitle className="text-xl tracking-tight">{row ? 'Edit row' : 'Insert row'}</SheetTitle>
          <SheetDescription className="font-mono text-xs">{tableName}</SheetDescription>
        </SheetHeader>
        {/* Keyed so a different row starts from a fresh form. */}
        <RowForm
          key={row ? primaryKey.map((k) => row[k]).join('\u0000') : 'new'}
          columns={columns}
          primaryKey={primaryKey}
          row={row}
          pending={pending}
          onSubmit={onSubmit}
          tableName={tableName}
        />
      </SheetContent>
    </Sheet>
  )
}

function RowForm({
  columns,
  primaryKey,
  row,
  pending,
  onSubmit,
  tableName,
}: {
  columns: ColumnInfo[]
  primaryKey: string[]
  row: TextRow | null
  pending: boolean
  onSubmit: (change: RowChange) => void
  tableName: string
}) {
  const online = useOnline()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [fields, setFields] = useState<Record<string, Field>>(() =>
    Object.fromEntries(
      columns.map((c) => {
        const value = row ? row[c.name] : null
        return [c.name, { text: value ?? '', isNull: row ? value === null : false, touched: false }]
      }),
    ),
  )

  const key: RowValues | null = row ? Object.fromEntries(primaryKey.map((k) => [k, row[k]])) : null
  const writable = columns.filter((c) => !c.readOnly)

  const set: RowValues = {}
  for (const c of writable) {
    const f = fields[c.name]
    if (row) {
      const original = row[c.name]
      const value = f.isNull ? null : f.text
      if (value !== original) set[c.name] = value
    } else if (f.touched) {
      set[c.name] = f.isNull ? null : f.text
    }
  }
  const changed = Object.keys(set).length > 0

  function update(name: string, patch: Partial<Field>) {
    setFields((all) => ({ ...all, [name]: { ...all[name], ...patch, touched: true } }))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (pending || !online) return
    if (row && key) {
      if (changed) onSubmit({ kind: 'update', key, set })
    } else {
      onSubmit({ kind: 'insert', values: set })
    }
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className="grid gap-4 overflow-y-auto px-4 pb-4">
        {columns.map((c) => (
          <FieldInput
            key={c.name}
            column={c}
            field={fields[c.name]}
            isNew={!row}
            onChange={(patch) => update(c.name, patch)}
          />
        ))}
      </div>
      <div className="grid gap-2 border-t bg-background px-4 pt-3 pb-4 sm:flex sm:items-center">
        {row && (
          <Button
            type="button"
            variant="ghost"
            className="h-11 text-destructive hover:bg-destructive/10 hover:text-destructive sm:mr-auto sm:h-9"
            disabled={!online || pending}
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 aria-hidden />
            Delete row
          </Button>
        )}
        <Button type="submit" className="h-11 sm:ml-auto sm:h-9" disabled={!online || pending || (row !== null && !changed)}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {row ? 'Save changes' : 'Insert row'}
        </Button>
      </div>

      {key && (
        <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <DialogContent className={cn(phoneSheet, 'gap-5')}>
            <DialogHeader className="text-left">
              <DialogTitle className="text-xl tracking-tight">Delete this row?</DialogTitle>
              <DialogDescription className="text-base">
                The row is removed from <span className="font-mono text-foreground">{tableName}</span> right away. This
                cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <dl className="grid gap-1 rounded-lg border bg-muted/50 p-3 font-mono text-xs">
              {Object.entries(key).map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="break-all">{v}</dd>
                </div>
              ))}
            </dl>
            <DialogFooter className="gap-2 max-sm:flex-col-reverse">
              <Button variant="outline" className="h-11 sm:h-9" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                className="h-11 sm:h-9"
                disabled={pending || !online}
                onClick={() => {
                  setConfirmDelete(false)
                  onSubmit({ kind: 'delete', key })
                }}
              >
                Delete row
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </form>
  )
}

function FieldInput({
  column,
  field,
  isNew,
  onChange,
}: {
  column: ColumnInfo
  field: Field
  isNew: boolean
  onChange: (patch: Partial<Field>) => void
}) {
  const id = useId()
  const usesDefault = isNew && !field.touched && column.hasDefault
  const hint = column.readOnly
    ? 'Generated'
    : usesDefault
      ? 'Default'
      : isNew && !field.touched && !column.notNull
        ? 'Default (NULL)'
        : null

  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id} className="inline-flex items-center gap-1.5 font-mono text-sm">
          {column.primaryKey && <KeyRound className="size-3.5 text-primary" aria-label="Primary key" />}
          {column.name}
          <span className="font-normal text-muted-foreground">{column.type}</span>
        </Label>
        {!column.notNull && !column.readOnly && (
          <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={field.isNull}
              onChange={(e) => onChange({ isNull: e.target.checked })}
              className="size-4 accent-[var(--primary)]"
            />
            NULL
          </label>
        )}
      </div>
      <textarea
        id={id}
        rows={field.text.length > 60 || field.text.includes('\n') ? 4 : 1}
        value={field.isNull ? '' : field.text}
        placeholder={field.isNull ? 'NULL' : (hint ?? '')}
        disabled={column.readOnly || field.isNull}
        onChange={(e) => onChange({ text: e.target.value, isNull: false })}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className="min-h-11 w-full resize-y rounded-md border border-input bg-transparent px-3 py-2.5 font-mono text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm dark:bg-input/30"
      />
    </div>
  )
}
