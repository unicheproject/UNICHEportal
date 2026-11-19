/**
 * Runtime configuration, read from the injected window.__UNICHE_CONFIG__. /config.js is served by
 * the Vite dev server from .env (src/lib/devServerConfig.ts) and written by the container entrypoint
 * (docker/docker-entrypoint.sh) in production.
 */
export interface UnicheConfig {
  idpUrl: string
  realm: string
  clientId: string
  audience: string
  catalogueUrl: string
  /**
   * Web address of each authoring tool in this environment, keyed by Catalogue tool slug.
   * The Catalogue says which tools exist; the Portal says where they live.
   */
  toolUrls: Readonly<Record<string, string>>
}

/** Hosts allowed to use plain http (local development only). */
function isLocalHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.localhost')
}

/**
 * Validates one tool URL and returns it without a trailing slash.
 *
 * @param slug - the tool slug the URL belongs to; named in the error message
 * @param value - the raw value from the runtime config
 * @returns the normalised absolute URL
 * @throws Error when the value is not an absolute http(s) URL, or uses http on a non-local host
 */
export function normaliseToolUrl(slug: string, value: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`TOOL_URLS["${slug}"] is not an absolute URL: "${value}"`)
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`TOOL_URLS["${slug}"] must use http or https: "${value}"`)
  }
  if (url.protocol === 'http:' && !isLocalHost(url.hostname)) {
    throw new Error(`TOOL_URLS["${slug}"] must use https outside localhost: "${value}"`)
  }
  return value.replace(/\/+$/, '')
}

/**
 * Validates the injected TOOL_URLS map. Missing map → no tools linked. Empty values are skipped,
 * so an environment can leave a tool out without removing its key.
 *
 * @param raw - the TOOL_URLS object from window.__UNICHE_CONFIG__, if any
 * @returns a frozen slug → URL map
 * @throws Error when any provided URL is invalid (fail early: the Portal does not start half-configured)
 */
export function parseToolUrls(raw: Readonly<Record<string, string>> | undefined): Readonly<Record<string, string>> {
  const urls: Record<string, string> = {}
  for (const [slug, value] of Object.entries(raw ?? {})) {
    const trimmed = value.trim()
    if (trimmed === '') continue
    urls[slug] = normaliseToolUrl(slug, trimmed)
  }
  return Object.freeze(urls)
}

const injected = window.__UNICHE_CONFIG__

export const config: UnicheConfig = {
  idpUrl: injected?.IDP_URL ?? 'http://uniche-idp.localhost:8081',
  realm: injected?.REALM ?? 'uniche',
  clientId: injected?.CLIENT_ID ?? 'portal-web',
  audience: injected?.AUDIENCE ?? 'uniche-platform',
  catalogueUrl: injected?.CATALOGUE_URL ?? 'http://uniche-catalogue.localhost:8080',
  toolUrls: parseToolUrls(injected?.TOOL_URLS),
}
