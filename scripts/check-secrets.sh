#!/usr/bin/env bash
set -euo pipefail

# Exibe somente os caminhos para evitar imprimir segredos no log do CI.
patterns=(
    -e '[[:xdigit:]]{32}' \
    -e '(gh[pousr]_|github_pat_|AKIA|ASIA)[[:alnum:]_]{16,}' \
    -e 'BEGIN (RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY' \
    -e '^[[:space:]]*(export[[:space:]]+)?(FOOTBALL_DATA_TOKEN|API_FOOTBALL_KEY|API_FOOTBALL_TOKEN|WIFI_PASSWORD)[[:space:]]*=[[:space:]]*[^<[:space:]]'
)
if git grep --cached -IlE "${patterns[@]}" \
    -- . ':(exclude,glob)**/package-lock.json' ':(exclude)server/wrangler.toml'; then
  echo 'Possível segredo em arquivo versionado.' >&2
  exit 1
else
  status=$?
  if [[ $status -ne 1 ]]; then exit "$status"; fi
fi

# O campo id do namespace KV é um identificador público no formato hexadecimal.
if matched=$(git grep --cached -IE "${patterns[@]}" -- server/wrangler.toml); then
  if grep -qvE '^server/wrangler\.toml:id[[:space:]]*=[[:space:]]*"[[:xdigit:]]{32}"[[:space:]]*$' <<< "$matched"; then
    echo 'Possível segredo em server/wrangler.toml.' >&2
    exit 1
  fi
else
  status=$?
  if [[ $status -ne 1 ]]; then exit "$status"; fi
fi
