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
  ])('flags %j', (sql) => {
    expect(isDangerousSql(sql)).toBe(true)
  })

  it.each([
    'select * from users',
    'insert into notes (body) values (1)',
    'update profiles set name = 1 where id = 2',
    "select 'drop table users' as text",
    'select "delete" from t',
    '-- drop table users\nselect 1',
    '/* truncate everything */ select 1',
    '/* nested /* delete */ still comment */ select 1',
    'select $$ alter table x $$',
    'select $fn$ drop table x $fn$',
    "select E'it\\'s delete'",
    'select deleted_at, dropped, altered_by from t',
    'select * from droplets',
    '',
  ])('does not flag %j', (sql) => {
    expect(isDangerousSql(sql)).toBe(false)
  })
})
