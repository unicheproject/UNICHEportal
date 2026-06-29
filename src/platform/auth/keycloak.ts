import Keycloak from 'keycloak-js'
import { config } from '@/config'

/**
 * Thin wrapper around keycloak-js implementing the platform login posture:
 * Authorization Code + PKCE, tokens held in memory (never web storage), silent refresh.
 * Authoring tools reuse this module verbatim.
 */
let keycloak: Keycloak | null = null
let initialised = false

export interface UserProfile {
  subject: string
  username?: string
  email?: string
  name?: string
}

export function getKeycloak(): Keycloak {
  if (!keycloak) {
    keycloak = new Keycloak({ url: config.idpUrl, realm: config.realm, clientId: config.clientId })
  }
  return keycloak
}

/** Attempt a silent SSO check once at startup. Returns whether a session exists. */
export async function initAuth(): Promise<boolean> {
  const kc = getKeycloak()
  if (initialised) {
    return kc.authenticated ?? false
  }
  initialised = true
  return kc.init({
    onLoad: 'check-sso',
    pkceMethod: 'S256',
    silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
    checkLoginIframe: false,
  })
}

export function login(redirectPath?: string): void {
  getKeycloak().login({ redirectUri: `${window.location.origin}${redirectPath ?? '/'}` })
}

export function logout(): void {
  getKeycloak().logout({ redirectUri: `${window.location.origin}/login` })
}

/** A valid access token, refreshing it first if it is about to expire. */
export async function getToken(minValiditySeconds = 30): Promise<string | undefined> {
  const kc = getKeycloak()
  if (!kc.authenticated) {
    return undefined
  }
  try {
    await kc.updateToken(minValiditySeconds)
  } catch {
    return undefined
  }
  return kc.token
}

export function profile(): UserProfile | null {
  const parsed = getKeycloak().tokenParsed as Record<string, unknown> | undefined
  if (!parsed) {
    return null
  }
  return {
    subject: String(parsed.sub ?? ''),
    username: parsed.preferred_username as string | undefined,
    email: parsed.email as string | undefined,
    name: parsed.name as string | undefined,
  }
}
