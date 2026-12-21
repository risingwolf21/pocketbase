import { describe, expect, it } from 'vitest'
import { branchNameError, branchStatus, migrationDate, statementsSql } from './branches'

describe('branchStatus', () => {
  it('words the status and says how it is going', () => {
    expect(branchStatus('MIGRATIONS_PASSED')).toEqual({ label: 'migrations passed', tone: 'ok' })
    expect(branchStatus('FUNCTIONS_DEPLOYED')).toEqual({ label: 'functions deployed', tone: 'ok' })
    expect(branchStatus('MIGRATIONS_FAILED')).toEqual({ label: 'migrations failed', tone: 'error' })
    expect(branchStatus('RUNNING_MIGRATIONS')).toEqual({ label: 'running migrations', tone: 'warning' })
  })
})

describe('branchNameError', () => {
  it('asks for a name without spaces', () => {
    expect(branchNameError('')).toBe('Enter a name.')
    expect(branchNameError('my branch')).toBe('Use letters, numbers, -, _, . or /, without spaces.')
    expect(branchNameError('feature/new-ui_2')).toBeNull()
  })
})

describe('migrationDate', () => {
  it('reads a timestamp version as a UTC time', () => {
    expect(migrationDate('20261201093005')).toBe(Date.UTC(2026, 11, 1, 9, 30, 5))
  })

  it('gives null for versions that are not timestamps', () => {
    expect(migrationDate('1')).toBeNull()
    expect(migrationDate('20261399000000')).toBeNull()
  })
})

describe('statementsSql', () => {
  it('joins statements into one script, ending each with a semicolon', () => {
    expect(statementsSql(['create table a ()', 'insert into a default values;  '])).toBe(
      'create table a ();\n\ninsert into a default values;',
    )
  })

  it('is empty without statements', () => {
    expect(statementsSql(undefined)).toBe('')
  })
})
