import { describe, expect, it } from 'vitest'
import { isValidSlug, slugify } from './slug'

describe('slugify', () => {
  it('lowercases and dashes spaces', () => {
    expect(slugify('National Museum of Antiquities')).toBe('national-museum-of-antiquities')
  })

  it('strips diacritics', () => {
    expect(slugify('Musée du Café')).toBe('musee-du-cafe')
  })

  it('collapses runs of separators and trims edges', () => {
    expect(slugify('  Bronze --- Age!! ')).toBe('bronze-age')
  })

  it('drops disallowed characters entirely', () => {
    expect(slugify('A/B & C')).toBe('a-b-c')
  })

  it('caps length at 63 characters', () => {
    expect(slugify('x'.repeat(100))).toHaveLength(63)
  })
})

describe('isValidSlug', () => {
  it('accepts lowercase letters, digits and dashes', () => {
    expect(isValidSlug('bronze-age-2')).toBe(true)
  })

  it('rejects uppercase, spaces, a leading dash and single characters', () => {
    expect(isValidSlug('Bronze')).toBe(false)
    expect(isValidSlug('bronze age')).toBe(false)
    expect(isValidSlug('-bronze')).toBe(false)
    expect(isValidSlug('b')).toBe(false)
  })

  it('rejects slugs longer than 63 characters', () => {
    expect(isValidSlug('a'.repeat(63))).toBe(true)
    expect(isValidSlug('a'.repeat(64))).toBe(false)
  })
})
