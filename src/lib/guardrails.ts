/** True when the typed text matches the project name exactly (surrounding whitespace ignored). */
export function nameConfirmed(typed: string, name: string): boolean {
  const value = typed.trim()
  return value.length > 0 && value === name.trim()
}

const DANGEROUS = /\b(drop|delete|truncate|alter)\b/i

/**
 * True when the SQL contains DROP, DELETE, TRUNCATE or ALTER as a keyword.
 * Comments, string literals, quoted identifiers and dollar-quoted bodies are ignored.
 */
export function isDangerousSql(sql: string): boolean {
  return DANGEROUS.test(stripNonCode(sql))
}

/** Replace comments, literals and quoted identifiers with spaces, leaving only SQL code. */
function stripNonCode(sql: string): string {
  let out = ''
  let i = 0
  const n = sql.length

  while (i < n) {
    const ch = sql[i]
    const next = sql[i + 1]

    if (ch === '-' && next === '-') {
      const end = sql.indexOf('\n', i)
      i = end === -1 ? n : end
      out += ' '
      continue
    }

    if (ch === '/' && next === '*') {
      let depth = 1
      i += 2
      while (i < n && depth > 0) {
        if (sql[i] === '/' && sql[i + 1] === '*') {
          depth++
          i += 2
        } else if (sql[i] === '*' && sql[i + 1] === '/') {
          depth--
          i += 2
        } else {
          i++
        }
      }
      out += ' '
      continue
    }

    if (ch === "'" || ch === '"') {
      const backslashEscapes = ch === "'" && /[eE]/.test(sql[i - 1] ?? '') && !/\w/.test(sql[i - 2] ?? '')
      i++
      while (i < n) {
        if (backslashEscapes && sql[i] === '\\') {
          i += 2
          continue
        }
        if (sql[i] === ch) {
          if (sql[i + 1] === ch) {
            i += 2
            continue
          }
          i++
          break
        }
        i++
      }
      out += ' '
      continue
    }

    if (ch === '$') {
      const tag = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i))
      if (tag && !/\w/.test(sql[i - 1] ?? '')) {
        const close = sql.indexOf(tag[0], i + tag[0].length)
        i = close === -1 ? n : close + tag[0].length
        out += ' '
        continue
      }
    }

    out += ch
    i++
  }

  return out
}
