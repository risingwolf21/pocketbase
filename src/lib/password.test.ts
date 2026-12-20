import { describe, expect, it } from 'vitest'
import { generatePassword } from './password'

describe('generatePassword', () => {
  it('makes a 24 character password from letters and digits', () => {
    const value = generatePassword()
    expect(value).toMatch(/^[A-Za-z0-9]{24}$/)
  })

  it('makes a different password each time', () => {
    expect(generatePassword()).not.toBe(generatePassword())
  })
})
