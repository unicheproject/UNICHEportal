import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Keys the e2e test needs; documented in .env.e2e.example. */
const REQUIRED = [
  'E2E_ADMIN_USER', 'E2E_ADMIN_PASSWORD',
  'E2E_MANAGER_USER', 'E2E_MANAGER_PASSWORD',
  'E2E_MEMBER_USER', 'E2E_MEMBER_PASSWORD',
  'E2E_CURATOR_USER', 'E2E_CURATOR_PASSWORD',
  'E2E_PORTAL_URL', 'E2E_CATALOGUE_URL', 'E2E_TOOL_URL', 'E2E_TOOL_API_URL', 'E2E_EXPERIENCE_URL',
  'E2E_TOOL_SLUG',
] as const

export type E2eEnv = Record<(typeof REQUIRED)[number], string> & { E2E_BROWSER_PATH?: string }

/** Reads .env.e2e.local (repo root), letting real environment variables override it. */
export function loadE2eEnv(): E2eEnv {
  const file = fileURLToPath(new URL('../.env.e2e.local', import.meta.url))
  const values: Record<string, string> = {}
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
      if (match) values[match[1]] = match[2]
    }
  }
  for (const key of Object.keys(values)) if (process.env[key]) values[key] = process.env[key] as string
  const missing = REQUIRED.filter((key) => !values[key])
  if (missing.length) {
    throw new Error(`e2e: missing ${missing.join(', ')}; copy .env.e2e.example to .env.e2e.local and fill it in`)
  }
  return values as E2eEnv
}
