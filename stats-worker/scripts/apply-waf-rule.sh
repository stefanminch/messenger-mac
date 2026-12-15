#!/bin/sh
# Burst guard for the stats endpoint: Cloudflare Free plan allows one
# rate-limiting rule per zone, path-only matching, 10 s window and block.
# Replaces the zone's http_ratelimit entrypoint, so the zone must have no
# other rate-limiting rule. Uses CLOUDFLARE_API_TOKEN from the environment.
set -eu

ZONE_NAME="looming.run"
API="https://api.cloudflare.com/client/v4"
AUTH="Authorization: Bearer ${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN is not set}"

ZONE_ID=$(curl -fsS -H "$AUTH" "$API/zones?name=$ZONE_NAME" | jq -er '.result[0].id')

curl -fsS -X PUT -H "$AUTH" -H "Content-Type: application/json" \
  "$API/zones/$ZONE_ID/rulesets/phases/http_ratelimit/entrypoint" \
  --data '{
    "rules": [{
      "description": "Messenger install-stats burst guard",
      "expression": "(http.request.uri.path eq \"/v1/event\")",
      "action": "block",
      "ratelimit": {
        "characteristics": ["cf.colo.id", "ip.src"],
        "period": 10,
        "requests_per_period": 5,
        "mitigation_timeout": 10
      }
    }]
  }' | jq '{success, errors, rules: [.result.rules[] | {description, expression, ratelimit}]}'
