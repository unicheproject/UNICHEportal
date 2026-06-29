/** Runtime configuration, read from the injected window.__UNICHE_CONFIG__ (see public/config.js). */
export interface UnicheConfig {
  idpUrl: string
  realm: string
  clientId: string
  audience: string
  catalogueUrl: string
}

const injected = window.__UNICHE_CONFIG__

export const config: UnicheConfig = {
  idpUrl: injected?.IDP_URL ?? 'http://uniche-idp.localhost:8081',
  realm: injected?.REALM ?? 'uniche',
  clientId: injected?.CLIENT_ID ?? 'portal-web',
  audience: injected?.AUDIENCE ?? 'uniche-platform',
  catalogueUrl: injected?.CATALOGUE_URL ?? 'http://uniche-catalogue.localhost:8080',
}
