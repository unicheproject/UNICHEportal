/**
 * Dev-server helpers used by vite.config.ts. Pure functions only, and no `@/` imports: Vite bundles
 * its config file without the app's path alias.
 *
 * The dev server builds /config.js from the same variables the container entrypoint uses
 * (docker/docker-entrypoint.sh), so `npm run dev` and the container cannot drift apart.
 */

/** Variables the runtime config cannot start without. */
const REQUIRED_KEYS = ['IDP_URL', 'REALM', 'CLIENT_ID', 'AUDIENCE', 'CATALOGUE_URL'] as const

/** Required variables that must hold an absolute http(s) URL. */
const URL_KEYS = ['IDP_URL', 'CATALOGUE_URL'] as const

const TOOL_URL_PREFIX = 'TOOL_URL_'

/** The object the SPA reads from window.__UNICHE_CONFIG__ (see src/env.d.ts). */
export interface RuntimeConfig {
  IDP_URL: string
  REALM: string
  CLIENT_ID: string
  AUDIENCE: string
  CATALOGUE_URL: string
  TOOL_URLS: Record<string, string>
}

/**
 * Reads a TCP port from an env map.
 *
 * @param env - variables from .env and the shell
 * @param name - the variable to read, e.g. FRONTEND_PORT
 * @param hint - what to do when it is missing, appended to the error
 * @returns the port as a number
 * @throws Error when the variable is missing or not an integer in 1–65535
 */
export function readPort(env: Readonly<Record<string, string | undefined>>, name: string, hint: string): number {
  const raw = env[name]?.trim()
  if (!raw) throw new Error(`${name} is not set. ${hint}`)
  if (!/^\d+$/.test(raw)) throw new Error(`${name} must be a whole number, got "${raw}"`)
  const port = Number(raw)
  if (port < 1 || port > 65535) throw new Error(`${name} must be between 1 and 65535, got ${port}`)
  return port
}

/** Tool slug from a variable name, same rule as the entrypoint: TOOL_URL_XR360_COMPOSER → "xr360-composer". */
function toolSlug(variable: string): string {
  return variable.slice(TOOL_URL_PREFIX.length).toLowerCase().replaceAll('_', '-')
}

/**
 * Builds the runtime config from env variables.
 *
 * @param env - variables from .env (and the process environment)
 * @returns the config object served as /config.js
 * @throws Error naming every missing or invalid variable, so the dev server does not start half-configured
 */
export function buildRuntimeConfig(env: Readonly<Record<string, string | undefined>>): RuntimeConfig {
  const problems: string[] = []
  for (const key of REQUIRED_KEYS) {
    if (!env[key]?.trim()) problems.push(`${key} is not set`)
  }
  for (const key of URL_KEYS) {
    const value = env[key]?.trim()
    if (value && !isHttpUrl(value)) problems.push(`${key} is not an absolute http(s) URL: "${value}"`)
  }
  if (problems.length) {
    throw new Error(`Runtime config is incomplete (check .env, see .env.example):\n  ${problems.join('\n  ')}`)
  }

  // Empty tool URLs are skipped, as in the entrypoint. The SPA validates the URLs themselves (src/config.ts).
  const toolUrls: Record<string, string> = {}
  for (const key of Object.keys(env).filter((k) => k.startsWith(TOOL_URL_PREFIX)).sort()) {
    const value = env[key]?.trim()
    if (value) toolUrls[toolSlug(key)] = value
  }

  const get = (key: (typeof REQUIRED_KEYS)[number]): string => (env[key] ?? '').trim()
  return {
    IDP_URL: get('IDP_URL'),
    REALM: get('REALM'),
    CLIENT_ID: get('CLIENT_ID'),
    AUDIENCE: get('AUDIENCE'),
    CATALOGUE_URL: get('CATALOGUE_URL'),
    TOOL_URLS: toolUrls,
  }
}

/**
 * Renders the config as the /config.js script. JSON.stringify quotes every value, so no env value
 * can break out of its string.
 */
export function renderConfigScript(config: RuntimeConfig): string {
  return `window.__UNICHE_CONFIG__ = ${JSON.stringify(config, null, 2)};\n`
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}
