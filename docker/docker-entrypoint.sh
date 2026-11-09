#!/bin/sh
# Regenerate /config.js from environment at container start, so ONE image works across
# environments without a rebuild. Placed in /docker-entrypoint.d/ — the nginx base image runs
# these scripts and then starts nginx itself (do not exec nginx here).
set -e

# Authoring-tool addresses: every non-empty TOOL_URL_<SLUG> becomes TOOL_URLS["<slug>"]
# (lower-cased, "_" → "-", e.g. TOOL_URL_XR360_COMPOSER → "xr360-composer"). The SPA validates
# the URLs on load; here we only refuse characters that could break out of the JS string.
tool_urls=""
for var in $(env | sed -n 's/^\(TOOL_URL_[A-Z0-9_]*\)=.*/\1/p' | sort); do
  value=$(printenv "$var")
  [ -z "$value" ] && continue
  if printf '%s' "$value" | grep -q '[^A-Za-z0-9:/._~%?&=+#@-]'; then
    echo "[uniche] $var contains characters not allowed in a URL: $value" >&2
    exit 1
  fi
  slug=$(printf '%s' "${var#TOOL_URL_}" | tr 'A-Z_' 'a-z-')
  tool_urls="${tool_urls}    \"${slug}\": \"${value}\",
"
done

cat > /usr/share/nginx/html/config.js <<EOF
window.__UNICHE_CONFIG__ = {
  IDP_URL: "${IDP_URL:-http://uniche-idp.localhost:8081}",
  REALM: "${REALM:-uniche}",
  CLIENT_ID: "${CLIENT_ID:-portal-web}",
  AUDIENCE: "${AUDIENCE:-uniche-platform}",
  CATALOGUE_URL: "${CATALOGUE_URL:-http://uniche-catalogue.localhost:8080}",
  TOOL_URLS: {
${tool_urls}  }
};
EOF

echo "[uniche] wrote runtime config: IDP_URL=${IDP_URL:-http://uniche-idp.localhost:8081} CATALOGUE_URL=${CATALOGUE_URL:-http://uniche-catalogue.localhost:8080}"
echo "[uniche] tool URLs: $(printf '%s' "$tool_urls" | tr -d ' \n' | sed 's/,$//')"
