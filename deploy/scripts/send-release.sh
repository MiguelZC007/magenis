#!/usr/bin/env bash
set -euo pipefail

current=$(git ls-remote "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY.git" refs/heads/develop | cut -f1)
if [[ "$current" != "$GITHUB_SHA" ]]; then
  echo "Develop avanzó. Se omitió el despliegue de este commit."
  exit 0
fi

[[ "$DEPLOY_HOST" =~ ^[a-zA-Z0-9.-]+$ && "$DEPLOY_PORT" =~ ^[0-9]+$ && "$DEPLOY_USER" =~ ^[a-z_][a-z0-9_-]+$ ]]
[[ -n "$DEPLOY_SSH_KEY" && -n "$DEPLOY_KNOWN_HOSTS" && -n "$PROD_API_ENV" ]]

umask 077
work=$(mktemp -d)
trap 'rm -r -- "$work"' EXIT
printf '%s\n' "$DEPLOY_SSH_KEY" > "$work/key"
printf '%s\n' "$DEPLOY_KNOWN_HOSTS" > "$work/known_hosts"
connection=(
  ssh -T -i "$work/key" -p "$DEPLOY_PORT"
  -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes
  -o "UserKnownHostsFile=$work/known_hosts" -o "GlobalKnownHostsFile=/dev/null"
  -o ConnectTimeout=15 -o ServerAliveInterval=15 -o ServerAliveCountMax=4
  "$DEPLOY_USER@$DEPLOY_HOST"
)

printf '{"mode":"check"}\n' | "${connection[@]}"

# The first line is JSON. The remaining bytes carry the two compressed Docker images.
{
  python3 - <<'PY'
import json
import os

keys = ('API_ORIGIN', 'SITE_ORIGIN', 'FACEBOOK_URL', 'WHATSAPP_URL', 'TIKTOK_URL')
print(json.dumps({
    'mode': 'release',
    'sha': os.environ['GITHUB_SHA'],
    'api_env': os.environ['PROD_API_ENV'],
    'web_env': {key: os.environ.get(key, '') for key in keys},
}))
PY
  docker image save "magenis-api:$GITHUB_SHA" "magenis-web:$GITHUB_SHA" | gzip -1
} | "${connection[@]}"
