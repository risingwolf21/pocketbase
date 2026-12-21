import { useState, type FormEvent } from 'react'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import {
  LOG_SOURCES,
  RANGE_PRESETS,
  customRangeError,
  isLogSource,
  levelOptions,
  type LogLevel,
  type LogSourceId,
  type RangePreset,
  type TimeRange,
} from '@/lib/logs'

export type RangeChoice = RangePreset | 'custom'

/** The logs page's URL search params. Missing values mean the defaults. */
export type LogsSearch = {
  source?: LogSourceId
  range?: RangeChoice
  /** Custom range bounds, epoch milliseconds. */
  from?: number
  to?: number
  q?: string
  level?: LogLevel
}

const RANGE_CHOICES: RangeChoice[] = [...RANGE_PRESETS.map((p) => p.id), 'custom']
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/** Keeps the search params the logs page understands and drops anything else. */
export function parseLogsSearch(search: Record<string, unknown>): LogsSearch {
  return {
    source: isLogSource(search.source) ? search.source : undefined,
    range: RANGE_CHOICES.includes(search.range as RangeChoice) ? (search.range as RangeChoice) : undefined,
    from: isInt(search.from) ? search.from : undefined,
    to: isInt(search.to) ? search.to : undefined,
    q: typeof search.q === 'string' && search.q ? search.q : undefined,
    level: search.level === 'error' || search.level === 'warning' ? search.level : undefined,
  }
}

/** What to query for the given search params, with defaults filled in. */
export function logsView(search: LogsSearch) {
  const source = search.source ?? 'edge_logs'
  const levels = levelOptions(source)
  const level = levels.some((l) => l.id === search.level) ? search.level : undefined
  const choice = search.range ?? '15m'
  const customValid =
    choice === 'custom' && search.from !== undefined && search.to !== undefined
      ? customRangeError(search.from, search.to) === null
      : false
  // A custom range that is not set yet, or no longer valid, shows the last 15 minutes until it is applied.
  const range: TimeRange =
    choice === 'custom' ? (customValid ? { start: search.from!, end: search.to! } : { preset: '15m' }) : { preset: choice }
  return { source, levels, level, choice, range, canGoLive: choice !== 'custom' }
}

const field = 'h-11 text-base sm:h-9 sm:text-sm'

/** Source, level, time range and text search for the log explorer. */
export function LogFilters({ search, onChange }: { search: LogsSearch; onChange: (next: Partial<LogsSearch>) => void }) {
  const { source, levels, level, choice } = logsView(search)

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium">
          Source
          <NativeSelect
            value={source}
            onChange={(e) => onChange({ source: e.target.value as LogSourceId, level: undefined })}
            className={field}
          >
            {LOG_SOURCES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </NativeSelect>
        </label>
        {levels.length > 0 && (
          <label className="grid gap-1.5 text-sm font-medium">
            Show
            <NativeSelect
              value={level ?? ''}
              onChange={(e) => onChange({ level: (e.target.value || undefined) as LogLevel | undefined })}
              className={field}
            >
              <option value="">Everything</option>
              {levels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </NativeSelect>
          </label>
        )}
      </div>

      <div role="radiogroup" aria-label="Time range" className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1">
        {RANGE_CHOICES.map((id) => (
          <button
            key={id}
            role="radio"
            type="button"
            aria-checked={choice === id}
            onClick={() =>
              onChange(id === 'custom' ? { range: id } : { range: id === '15m' ? undefined : id, from: undefined, to: undefined })
            }
            className="inline-flex h-9 items-center justify-center rounded-lg text-sm font-medium text-muted-foreground transition-colors aria-checked:bg-background aria-checked:text-foreground aria-checked:shadow-sm"
          >
            {RANGE_PRESETS.find((p) => p.id === id)?.label ?? 'Custom'}
          </button>
        ))}
      </div>

      {choice === 'custom' && (
        <CustomRange
          key={`${search.from}-${search.to}`}
          from={search.from}
          to={search.to}
          onApply={(from, to) => onChange({ from, to })}
        />
      )}

      <SearchBox key={search.q ?? ''} initial={search.q ?? ''} onSearch={(q) => onChange({ q: q || undefined })} />
    </div>
  )
}

function SearchBox({ initial, onSearch }: { initial: string; onSearch: (q: string) => void }) {
  const [text, setText] = useState(initial)
  function submit(event: FormEvent) {
    event.preventDefault()
    onSearch(text.trim())
  }
  return (
    <form role="search" onSubmit={submit} className="flex gap-2">
      <Input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search messages"
        aria-label="Search messages"
        enterKeyHint="search"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className={field}
      />
      <Button type="submit" variant="outline" className="h-11 sm:h-9" aria-label="Search">
        <Search aria-hidden />
      </Button>
    </form>
  )
}

/** datetime-local values are local wall-clock time without a zone. */
function toLocalInput(ms: number): string {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000)
  return d.toISOString().slice(0, 16)
}

function CustomRange({ from, to, onApply }: { from?: number; to?: number; onApply: (from: number, to: number) => void }) {
  const [start, setStart] = useState(() => toLocalInput(from ?? Date.now() - 60 * 60_000))
  const [end, setEnd] = useState(() => toLocalInput(to ?? Date.now()))
  const startMs = new Date(start).getTime()
  const endMs = new Date(end).getTime()
  const error = customRangeError(startMs, endMs)
  const applied = from === startMs && to === endMs

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!error) onApply(startMs, endMs)
      }}
      className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
    >
      <label className="grid gap-1.5 text-sm font-medium">
        From
        <Input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className={field} />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        To
        <Input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} className={field} />
      </label>
      <Button type="submit" className="h-11 sm:h-9" disabled={Boolean(error) || applied}>
        {applied ? 'Applied' : 'Apply'}
      </Button>
      {error ? (
        <p className="text-sm text-destructive sm:col-span-3">{error}</p>
      ) : (
        !applied && <p className="text-xs text-muted-foreground sm:col-span-3">Up to 24 hours at a time.</p>
      )}
    </form>
  )
}
