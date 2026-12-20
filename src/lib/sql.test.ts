import { describe, expect, it } from 'vitest'
import {
  columnsSql,
  deleteRowSql,
  insertRowSql,
  isSystemSchema,
  quoteIdent,
  quoteLiteral,
  selectRowsSql,
  tablesSql,
  updateRowSql,
} from './sql'

describe('quoteIdent', () => {
  it('wraps a name in double quotes and doubles embedded quotes', () => {
    expect(quoteIdent('users')).toBe('"users"')
    expect(quoteIdent('Mixed Case')).toBe('"Mixed Case"')
    expect(quoteIdent('we"ird')).toBe('"we""ird"')
  })
})

describe('quoteIdent rejects names Postgres cannot hold', () => {
  it('throws for an empty name or a NUL character', () => {
    expect(() => quoteIdent('')).toThrow()
    expect(() => quoteIdent('a\u0000b')).toThrow()
  })
})

describe('quoteLiteral', () => {
  it('wraps text in single quotes and doubles embedded single quotes', () => {
    expect(quoteLiteral('hello')).toBe("'hello'")
    expect(quoteLiteral("O'Brien")).toBe("'O''Brien'")
    expect(quoteLiteral("'; drop table users; --")).toBe("'''; drop table users; --'")
  })

  it('turns null into NULL', () => {
    expect(quoteLiteral(null)).toBe('NULL')
  })

  it('uses an E-string with doubled backslashes when the text has a backslash, like quote_literal()', () => {
    expect(quoteLiteral('C:\\temp')).toBe("E'C:\\\\temp'")
    expect(quoteLiteral("a\\'b")).toBe("E'a\\\\''b'")
  })

  it('keeps an empty string distinct from NULL', () => {
    expect(quoteLiteral('')).toBe("''")
  })

  it('refuses a NUL character, which Postgres text cannot hold', () => {
    expect(() => quoteLiteral('a\u0000b')).toThrow()
  })
})

describe('selectRowsSql', () => {
  it('selects every column as text so values round-trip exactly, sorted and paged', () => {
    expect(
      selectRowsSql({
        schema: 'public',
        table: 'Order Items',
        columns: ['id', 'note"s'],
        orderBy: [{ column: 'id', direction: 'desc' }],
        limit: 51,
        offset: 100,
      }),
    ).toBe(
      'select "id"::text as "id", "note""s"::text as "note""s" from "public"."Order Items" as t ' +
        'order by t."id" desc nulls last limit 51 offset 100',
    )
  })

  it('leaves out order by when there is nothing to sort on', () => {
    expect(selectRowsSql({ schema: 's', table: 't', columns: ['a'], orderBy: [], limit: 50, offset: 0 })).toBe(
      'select "a"::text as "a" from "s"."t" as t limit 50 offset 0',
    )
  })

  it('refuses a limit or offset that is not a non-negative whole number', () => {
    const base = { schema: 's', table: 't', columns: ['a'], orderBy: [] }
    expect(() => selectRowsSql({ ...base, limit: 1.5, offset: 0 })).toThrow()
    expect(() => selectRowsSql({ ...base, limit: 50, offset: -1 })).toThrow()
    expect(() => selectRowsSql({ ...base, limit: Number.NaN, offset: 0 })).toThrow()
  })
})

describe('insertRowSql', () => {
  it('inserts only the given columns, quoting names and values', () => {
    expect(
      insertRowSql({ schema: 'public', table: 'people', values: { name: "O'Brien", nickname: null, 'Age"': '42' } }),
    ).toBe(`insert into "public"."people" ("name", "nickname", "Age""") values ('O''Brien', NULL, '42')`)
  })

  it('uses default values when no column is given', () => {
    expect(insertRowSql({ schema: 'public', table: 'people', values: {} })).toBe(
      'insert into "public"."people" default values',
    )
  })
})

describe('updateRowSql', () => {
  it('sets the changed columns on the row matched by its whole primary key', () => {
    expect(
      updateRowSql({
        schema: 'public',
        table: 'memberships',
        set: { role: 'admin', note: null },
        key: { org_id: '7', user_id: "u'1" },
      }),
    ).toBe(
      `update "public"."memberships" set "role" = 'admin', "note" = NULL where "org_id" = '7' and "user_id" = 'u''1' returning 1 as changed`,
    )
  })

  it('refuses to build an update with nothing to set or no key, so it can never touch every row', () => {
    expect(() => updateRowSql({ schema: 's', table: 't', set: {}, key: { id: '1' } })).toThrow()
    expect(() => updateRowSql({ schema: 's', table: 't', set: { a: '1' }, key: {} })).toThrow()
  })

  it('refuses a null key value, which could never match', () => {
    expect(() => updateRowSql({ schema: 's', table: 't', set: { a: '1' }, key: { id: null } })).toThrow()
  })
})

describe('deleteRowSql', () => {
  it('deletes the row matched by its whole primary key', () => {
    expect(deleteRowSql({ schema: 'public', table: 'people', key: { id: '42' } })).toBe(
      `delete from "public"."people" where "id" = '42' returning 1 as changed`,
    )
  })

  it('refuses to build a delete without a key', () => {
    expect(() => deleteRowSql({ schema: 'public', table: 'people', key: {} })).toThrow()
  })
})

describe('catalog queries', () => {
  it('look up tables of a schema by its name as a quoted literal', () => {
    expect(tablesSql("it's")).toContain(`n.nspname = 'it''s'`)
  })

  it('look up columns of a table by schema and table name as quoted literals', () => {
    const sql = columnsSql({ schema: 'public', table: "o'k" })
    expect(sql).toContain(`n.nspname = 'public'`)
    expect(sql).toContain(`c.relname = 'o''k'`)
  })
})

describe('isSystemSchema', () => {
  it('marks Postgres and Supabase internal schemas as system', () => {
    for (const name of ['pg_catalog', 'pg_toast', 'information_schema', 'auth', 'storage', 'realtime', 'extensions', 'vault', 'graphql', 'supabase_migrations']) {
      expect(isSystemSchema(name), name).toBe(true)
    }
  })

  it('treats public and your own schemas as user schemas', () => {
    for (const name of ['public', 'billing', 'app_private']) expect(isSystemSchema(name), name).toBe(false)
  })
})
