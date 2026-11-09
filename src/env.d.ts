/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

interface UnicheRuntimeConfig {
  IDP_URL: string
  REALM: string
  CLIENT_ID: string
  AUDIENCE: string
  CATALOGUE_URL: string
  /** Optional: authoring-tool web addresses keyed by Catalogue tool slug. */
  TOOL_URLS?: Readonly<Record<string, string>>
}

interface Window {
  __UNICHE_CONFIG__?: UnicheRuntimeConfig
}
