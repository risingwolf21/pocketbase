/** True when the typed text matches the project name exactly (surrounding whitespace ignored). */
export function nameConfirmed(typed: string, name: string): boolean {
  const value = typed.trim()
  return value.length > 0 && value === name.trim()
}

/**
 * DROP, DELETE, TRUNCATE or ALTER as a whole word. A letter or underscore next to it makes it part of a
 * longer name (deleted_at, _drop), so that is not a match; anything else around it, `$` included, is.
 */
const DANGEROUS = /(?<![\p{L}_])(drop|delete|truncate|alter)(?![\p{L}\p{N}_$])/iu

/**
 * True when the SQL contains DROP, DELETE, TRUNCATE or ALTER anywhere, including inside comments,
 * strings and dollar-quoted bodies.
 *
 * Nothing is skipped on purpose. Function bodies and DO blocks are dollar-quoted strings that run, and
 * EXECUTE runs plain strings. Skipping comments would need a lexer that agrees with Postgres's on every
 * input; where they disagree (identifiers such as a$$b$$ or non-ASCII letters before a quote), real
 * code can be hidden inside what the lexer takes for a comment. A comment that mentions one of the
 * words only costs one extra confirmation.
 */
export function isDangerousSql(sql: string): boolean {
  return DANGEROUS.test(sql)
}
