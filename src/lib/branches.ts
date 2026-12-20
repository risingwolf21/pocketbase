import type { Branch } from '@/api/types'
import type { Tone } from './logs'

/** The branch's last workflow state in words, with a tone for its badge. */
export function branchStatus(status: Branch['status']): { label: string; tone: Tone } {
  const label = status.toLowerCase().replace(/_/g, ' ')
  const tone: Tone = status.endsWith('_FAILED')
    ? 'error'
    : status === 'MIGRATIONS_PASSED' || status === 'FUNCTIONS_DEPLOYED'
      ? 'ok'
      : 'warning'
  return { label, tone }
}

/** Why a new branch name is not usable, or null. Names usually follow the git branch. */
export function branchNameError(name: string): string | null {
  if (!name) return 'Enter a name.'
  if (!/^[A-Za-z0-9._/-]+$/.test(name)) return 'Use letters, numbers, -, _, . or /, without spaces.'
  return null
}

/** Migration versions are usually UTC timestamps (YYYYMMDDHHMMSS). Epoch ms, or null for other versions. */
export function migrationDate(version: string): number | null {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(version)
  if (!m) return null
  const [year, month, day, hour, minute, second] = m.slice(1).map(Number)
  const ms = Date.UTC(year, month - 1, day, hour, minute, second)
  const d = new Date(ms)
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? ms : null
}

/** A migration's statements as one script. */
export function statementsSql(statements: string[] | undefined): string {
  return (statements ?? [])
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (s.endsWith(';') ? s : `${s};`))
    .join('\n\n')
}
