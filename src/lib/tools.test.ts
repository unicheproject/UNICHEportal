import { describe, expect, it } from 'vitest'
import { monogram, toolColour } from './tools'

describe('toolColour', () => {
  it('returns the registered colour for a known tool and a neutral fallback otherwise', () => {
    expect(toolColour('iguide')).toBe('#0e7490')
    expect(toolColour('unknown-tool')).toBe('#4b5563')
  })
})

describe('monogram', () => {
  it('uses the initials of the first two words', () => {
    expect(monogram('Roman Mosaics Room')).toBe('RM')
  })

  it('skips a leading "Demo" or "The" on longer names so similar names differ', () => {
    expect(monogram('Demo Bronze Age Collection')).toBe('BA')
    expect(monogram('The National Museum')).toBe('NM')
  })

  it('handles single words and empty names', () => {
    expect(monogram('Kalapodi')).toBe('K')
    expect(monogram('   ')).toBe('·')
  })
})
