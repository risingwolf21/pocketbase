import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { SERVICES, axisTime, compactNumber, niceTicks, type ApiCountPoint, type UsageInterval } from '@/lib/usage'
import { cn } from '@/lib/utils'

const PLOT_HEIGHT = 176

/**
 * Total API requests over time as one area series in the accent colour, hand-drawn in SVG.
 * A crosshair snaps to the nearest point on hover, touch or arrow keys and lists every service at that time.
 * The same numbers are in the table below the chart.
 */
export function RequestsChart({
  series,
  interval,
  dimmed = false,
}: {
  series: ApiCountPoint[]
  interval: UsageInterval
  dimmed?: boolean
}) {
  const [active, setActive] = useState<number | null>(null)
  const ticks = niceTicks(Math.max(0, ...series.map((p) => p.total)))
  const top = ticks[ticks.length - 1]
  const n = series.length
  const x = (i: number) => (n === 1 ? 0.5 : i / (n - 1))
  const y = (v: number) => 1 - v / top

  const line = series.map((p, i) => `${i ? 'L' : 'M'}${x(i) * 1000},${y(p.total) * 1000}`).join('')
  const area = n > 1 ? `${line}L1000,1000L0,1000Z` : ''
  const point = active !== null ? series[active] : null

  function pick(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const fraction = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))
    setActive(n === 1 ? 0 : Math.round(fraction * (n - 1)))
  }

  function step(event: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }
    if (event.key === 'Escape') return setActive(null)
    if (!(event.key in moves)) return
    event.preventDefault()
    const from = active ?? (moves[event.key] < 0 ? n : -1)
    setActive(Math.min(n - 1, Math.max(0, from + moves[event.key])))
  }

  return (
    <div className={cn('grid gap-2 transition-opacity', dimmed && 'opacity-60')}>
      <div className="grid grid-cols-[auto_1fr] gap-x-2">
        {/* Y axis ticks, aligned to the gridlines. */}
        <div className="relative w-9 text-right text-[11px] text-muted-foreground tabular-nums" style={{ height: PLOT_HEIGHT }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2 leading-none" style={{ top: `${y(t) * 100}%` }}>
              {compactNumber(t)}
            </span>
          ))}
        </div>

        <div
          role="group"
          tabIndex={0}
          aria-label={`API requests over time, ${n} points, peak ${compactNumber(Math.max(0, ...series.map((p) => p.total)))}. Use the arrow keys to read each point, or open the table below.`}
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
          onKeyDown={step}
          onBlur={() => setActive(null)}
          className="relative touch-pan-y rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ height: PLOT_HEIGHT }}
        >
          {ticks.map((t) => (
            <div
              key={t}
              aria-hidden
              className={cn('absolute inset-x-0 h-px', t === 0 ? 'bg-foreground/25' : 'bg-border')}
              style={{ top: `${y(t) * 100}%` }}
            />
          ))}
          <svg
            aria-hidden
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible text-primary"
          >
            {area && <path d={area} fill="currentColor" fillOpacity={0.1} />}
            {n > 1 && (
              <path
                d={line}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
          {/* End marker on the latest point (or the only one). */}
          {n > 0 && point === null && <Dot left={x(n - 1)} top={y(series[n - 1].total)} />}

          {point && active !== null && (
            <>
              <div aria-hidden className="absolute inset-y-0 w-px bg-foreground/30" style={{ left: `${x(active) * 100}%` }} />
              <Dot left={x(active)} top={y(point.total)} />
              <div
                role="status"
                className="pointer-events-none absolute top-0 z-10 grid min-w-36 gap-1 rounded-lg border bg-popover px-3 py-2 text-xs shadow-md"
                style={{
                  left: `${x(active) * 100}%`,
                  transform: `translateX(${x(active) > 0.5 ? 'calc(-100% - 10px)' : '10px'})`,
                }}
              >
                <span className="text-muted-foreground">{pointTime(point.time)}</span>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-base font-semibold">{point.total.toLocaleString()}</span>
                  <span className="text-muted-foreground">requests</span>
                </span>
                {SERVICES.map((s) => (
                  <span key={s.id} className="flex justify-between gap-3 tabular-nums">
                    <span className="text-muted-foreground">{s.label}</span>
                    <span className="font-medium">{point[s.id].toLocaleString()}</span>
                  </span>
                ))}
              </div>
            </>
          )}
        </div>

        {/* X axis: first, middle and last times. */}
        <div />
        <div
          aria-hidden
          className={cn(
            'flex pt-1.5 text-[11px] text-muted-foreground tabular-nums',
            n === 1 ? 'justify-center' : 'justify-between',
          )}
        >
          {n > 0 &&
            [...new Set([0, Math.floor((n - 1) / 2), n - 1])].map((i) => (
              <span key={i}>{axisTime(series[i].time, interval)}</span>
            ))}
        </div>
      </div>

      <details className="group text-sm">
        <summary className="w-fit cursor-pointer text-muted-foreground hover:text-foreground">Show as table</summary>
        <div className="mt-2 max-h-72 overflow-auto rounded-xl border">
          <table className="w-full text-xs tabular-nums">
            <caption className="sr-only">API requests per point in time and service</caption>
            <thead className="sticky top-0 bg-muted text-left text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Time</th>
                {SERVICES.map((s) => (
                  <th key={s.id} className="px-3 py-2 text-right font-medium">
                    {s.label}
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {[...series].reverse().map((p) => (
                <tr key={p.time}>
                  <td className="px-3 py-1.5 whitespace-nowrap">{pointTime(p.time)}</td>
                  {SERVICES.map((s) => (
                    <td key={s.id} className="px-3 py-1.5 text-right">
                      {p[s.id].toLocaleString()}
                    </td>
                  ))}
                  <td className="px-3 py-1.5 text-right font-medium">{p.total.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}

function Dot({ left, top }: { left: number; top: number }) {
  return (
    <span
      aria-hidden
      className="absolute size-3 -translate-1/2 rounded-full border-2 border-card bg-primary"
      style={{ left: `${left * 100}%`, top: `${top * 100}%` }}
    />
  )
}

function pointTime(time: number) {
  return new Date(time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}
