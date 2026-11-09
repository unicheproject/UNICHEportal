import { describe, expect, it } from 'vitest'
import { isEmail } from './email'

describe('isEmail', () => {
  it('accepts a normal address, ignoring surrounding spaces', () => {
    expect(isEmail('curator@museum.org')).toBe(true)
    expect(isEmail('  curator@museum.org ')).toBe(true)
  })

  it('rejects addresses without @, without a domain dot, or with inner spaces', () => {
    expect(isEmail('not-an-email')).toBe(false)
    expect(isEmail('curator@museum')).toBe(false)
    expect(isEmail('cur ator@museum.org')).toBe(false)
  })
})
