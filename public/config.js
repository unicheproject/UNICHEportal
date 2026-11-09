// DEV runtime config. In a container this file is regenerated from env at startup
// (see docker/docker-entrypoint.sh) so the SAME image works across environments.
// IDP_URL must equal the issuer the Catalogue validates against (issuer-consistency rule).
window.__UNICHE_CONFIG__ = {
  IDP_URL: 'http://uniche-idp.localhost:8081',
  REALM: 'uniche',
  CLIENT_ID: 'portal-web',
  AUDIENCE: 'uniche-platform',
  CATALOGUE_URL: 'http://uniche-catalogue.localhost:8080',
  // Authoring-tool web addresses by Catalogue slug (dev ports from ~/dev/registry.ts).
  TOOL_URLS: {
    iguide: 'http://localhost:12300',
    museotekbox: 'http://localhost:12400',
  },
}
