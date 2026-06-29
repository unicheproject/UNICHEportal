#!/bin/sh
# Regenerate /config.js from environment at container start, so ONE image works across
# environments without a rebuild. Placed in /docker-entrypoint.d/ — the nginx base image runs
# these scripts and then starts nginx itself (do not exec nginx here).
set -e

cat > /usr/share/nginx/html/config.js <<EOF
window.__UNICHE_CONFIG__ = {
  IDP_URL: "${IDP_URL:-http://uniche-idp.localhost:8081}",
  REALM: "${REALM:-uniche}",
  CLIENT_ID: "${CLIENT_ID:-portal-web}",
  AUDIENCE: "${AUDIENCE:-uniche-platform}",
  CATALOGUE_URL: "${CATALOGUE_URL:-http://uniche-catalogue.localhost:8080}"
};
EOF

echo "[uniche] wrote runtime config: IDP_URL=${IDP_URL:-http://uniche-idp.localhost:8081} CATALOGUE_URL=${CATALOGUE_URL:-http://uniche-catalogue.localhost:8080}"
