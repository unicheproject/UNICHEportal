import { describe, expect, it } from 'vitest'
import { normaliseToolUrl, parseToolUrls } from './config'

describe('parseToolUrls', () => {
  it('returns an empty map when TOOL_URLS is missing', () => {
    expect(parseToolUrls(undefined)).toEqual({})
  })

  it('keeps valid URLs, strips trailing slashes and skips empty values', () => {
    expect(
      parseToolUrls({
        iguide: 'https://iguide.uniche-eccch.eu/',
        museotekbox: 'http://localhost:12400',
        cospace: '  ',
      }),
    ).toEqual({
      iguide: 'https://iguide.uniche-eccch.eu',
      museotekbox: 'http://localhost:12400',
    })
  })

  it('fails early, naming the slug, when a URL is invalid', () => {
    expect(() => parseToolUrls({ iguide: 'iguide.uniche-eccch.eu' })).toThrow(/TOOL_URLS\["iguide"\]/)
  })
})

describe('normaliseToolUrl', () => {
  it('rejects plain http on a public host', () => {
    expect(() => normaliseToolUrl('iguide', 'http://iguide.uniche-eccch.eu')).toThrow(/https/)
  })

  it('allows plain http on localhost and *.localhost', () => {
    expect(normaliseToolUrl('a', 'http://localhost:12300')).toBe('http://localhost:12300')
    expect(normaliseToolUrl('b', 'http://iguide.localhost:12300/')).toBe('http://iguide.localhost:12300')
  })

  it('rejects non-http protocols', () => {
    expect(() => normaliseToolUrl('iguide', 'javascript:alert(1)')).toThrow(/http or https/)
  })
})
