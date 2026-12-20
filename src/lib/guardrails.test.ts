import { describe, expect, it } from 'vitest'
import { isDangerousSql, nameConfirmed } from './guardrails'

describe('nameConfirmed', () => {
  it('accepts the exact project name', () => {
    expect(nameConfirmed('billing-prod', 'billing-prod')).toBe(true)
  })

  it('ignores surrounding whitespace from phone keyboards', () => {
    expect(nameConfirmed(' billing-prod ', 'billing-prod')).toBe(true)
  })

  it('rejects a partial, differently cased or empty entry', () => {
    expect(nameConfirmed('billing', 'billing-prod')).toBe(false)
    expect(nameConfirmed('Billing-Prod', 'billing-prod')).toBe(false)
    expect(nameConfirmed('', '')).toBe(false)
  })
})

describe('isDangerousSql', () => {
  it.each([
    'drop table users',
    'DELETE FROM orders WHERE id = 1',
    'truncate audit_log',
    'ALTER TABLE users ADD COLUMN age int',
    'select 1; drop schema public cascade;',
    'with gone as (delete from t returning *) select * from gone',
    'Drop\ntable x',
    // Function bodies, DO blocks and EXECUTE strings run, so their contents count.
    'do $$ begin delete from orders; end $$',
    'create function f() returns void language sql as $fn$ truncate t $fn$',
    "do $$ begin execute 'drop table t'; end $$",
    // Identifiers that a comment-skipping lexer could misread as opening a dollar quote or a string.
    'select 1 as a$$b$$; drop table t; select 1 as c$$b$$',
    'select 1 as é$a$; drop table t; select 1 as é$a$',
    "select '--'; drop table t",
    'select 1 /* a */ ; alter table t add c int',
    'select 1;drop table t',
    // Comments count too: a lexer that skips them can be fooled into skipping real code.
    '-- delete old rows\nselect 1',
  ])('flags %j', (sql) => {
    expect(isDangerousSql(sql)).toBe(true)
  })

  it.each([
    'select * from users',
    'insert into notes (body) values (1)',
    'update profiles set name = 1 where id = 2',
    'select deleted_at, dropped, altered_by from t',
    'select * from droplets',
    'select _drop, drop_reason, dropé from t',
    '',
  ])('does not flag %j', (sql) => {
    expect(isDangerousSql(sql)).toBe(false)
  })
})
