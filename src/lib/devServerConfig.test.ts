import { describe, expect, it } from 'vitest'
import { buildRuntimeConfig, readPort, renderConfigScript } from './devServerConfig'

const HINT = 'Set it in .env.'

const complete = {
  IDP_URL: 'http://uniche-idp.localhost:12103',
  REALM: 'uniche',
  CLIENT_ID: 'portal-web',
  AUDIENCE: 'uniche-platform',
  CATALOGUE_URL: 'http://uniche-catalogue.localhost:12201',
}

describe('readPort', () => {
  it('returns a valid port', () => {
    expect(readPort({ FRONTEND_PORT: '12500' }, 'FRONTEND_PORT', HINT)).toBe(12500)
  })

  it('fails with the hint when the variable is missing or empty', () => {
    expect(() => readPort({}, 'FRONTEND_PORT', HINT)).toThrow('FRONTEND_PORT is not set. Set it in .env.')
    expect(() => readPort({ FRONTEND_PORT: '  ' }, 'FRONTEND_PORT', HINT)).toThrow('is not set')
  })

  it('rejects values that are not a port', () => {
    expect(() => readPort({ P: '12.5' }, 'P', HINT)).toThrow('whole number')
    expect(() => readPort({ P: '-1' }, 'P', HINT)).toThrow('whole number')
    expect(() => readPort({ P: '0' }, 'P', HINT)).toThrow('between 1 and 65535')
    expect(() => readPort({ P: '70000' }, 'P', HINT)).toThrow('between 1 and 65535')
  })
})

describe('buildRuntimeConfig', () => {
  it('builds the config and maps TOOL_URL_* to slugs like the container entrypoint', () => {
    const config = buildRuntimeConfig({
      ...complete,
      TOOL_URL_IGUIDE: 'http://localhost:12300',
      TOOL_URL_XR360_COMPOSER: 'https://xr.example.org',
      TOOL_URL_MUSEOTEKBOX: '',
      UNRELATED: 'ignored',
    })
    expect(config).toEqual({
      ...complete,
      TOOL_URLS: { iguide: 'http://localhost:12300', 'xr360-composer': 'https://xr.example.org' },
    })
  })

  it('names every missing variable at once', () => {
    expect(() => buildRuntimeConfig({ REALM: 'uniche' })).toThrow(
      /IDP_URL is not set[\s\S]*CLIENT_ID is not set[\s\S]*AUDIENCE is not set[\s\S]*CATALOGUE_URL is not set/,
    )
  })

  it('rejects a non-http URL for the IdP or the Catalogue', () => {
    expect(() => buildRuntimeConfig({ ...complete, IDP_URL: 'uniche-idp.localhost:12103' })).toThrow(
      'IDP_URL is not an absolute http(s) URL',
    )
    expect(() => buildRuntimeConfig({ ...complete, CATALOGUE_URL: 'ftp://x' })).toThrow('CATALOGUE_URL is not')
  })
})

describe('renderConfigScript', () => {
  it('quotes values so they cannot break out of the script', () => {
    const script = renderConfigScript({ ...complete, REALM: '"; alert(1); "', TOOL_URLS: {} })
    expect(script.startsWith('window.__UNICHE_CONFIG__ = {')).toBe(true)
    expect(script).toContain('"REALM": "\\"; alert(1); \\""')
  })
})
