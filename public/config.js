// DEV runtime config. In a container this file is regenerated from env at startup
// (see docker/docker-entrypoint.sh) so the SAME image works across environments.
// IDP_URL must equal the issuer the Catalogue validates against (issuer-consistency rule).
window.__UNICHE_CONFIG__ = {
  IDP_URL: 'http://host.docker.internal:8081',
  REALM: 'uniche',
  CLIENT_ID: 'portal-web',
  AUDIENCE: 'uniche-platform',
  CATALOGUE_URL: 'http://localhost:8080',
}
