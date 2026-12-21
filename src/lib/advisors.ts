import type { Lint, LintLevel } from '@/api/types'
import { quoteIdent } from './sql'

export const LINT_LEVELS: LintLevel[] = ['ERROR', 'WARN', 'INFO']

/** Lints grouped by level, most severe first. Levels with no lints are left out. */
export function groupByLevel(lints: Lint[]): { level: LintLevel; lints: Lint[] }[] {
  return LINT_LEVELS.map((level) => ({ level, lints: lints.filter((l) => l.level === level) })).filter(
    (g) => g.lints.length > 0,
  )
}

export function countByLevel(lints: Lint[]): Record<LintLevel, number> {
  const counts: Record<LintLevel, number> = { ERROR: 0, WARN: 0, INFO: 0 }
  for (const l of lints) counts[l.level] += 1
  return counts
}

/** The database object or area a lint is about, or null when it is about the whole project. */
export function affectedObject(lint: Lint): { name: string; kind: string | null } | null {
  const m = lint.metadata
  if (!m) return null
  const name = m.name ? (m.schema ? `${m.schema}.${m.name}` : m.name) : m.entity
  return name ? { name, kind: m.type ?? null } : null
}

/** Lints whose fix is one obvious statement: turning on row level security for the affected table. */
const ENABLE_RLS = new Set<Lint['name']>(['rls_disabled_in_public', 'policy_exists_rls_disabled'])

/**
 * SQL that fixes the lint, or null. The API sends no fix SQL, so this covers only fixes that need no
 * judgement; everything else links to the remediation guide.
 */
export function fixSql(lint: Lint): string | null {
  const m = lint.metadata
  if (!ENABLE_RLS.has(lint.name) || !m?.schema || !m.name || m.type !== 'table') return null
  return `alter table ${quoteIdent(m.schema)}.${quoteIdent(m.name)} enable row level security;`
}
