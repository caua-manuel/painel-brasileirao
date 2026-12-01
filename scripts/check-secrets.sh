#!/usr/bin/env bash
set -euo pipefail

# Exibe somente os caminhos para evitar imprimir segredos no log do CI.
if git grep --cached -IlE \
    -e '[[:xdigit:]]{32}' \
    -e '(gh[pousr]_|github_pat_|AKIA|ASIA)[[:alnum:]_]{16,}' \
    -e 'BEGIN (RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY' \
    -e '^[[:space:]]*(export[[:space:]]+)?(FOOTBALL_DATA_TOKEN|API_FOOTBALL_KEY|API_FOOTBALL_TOKEN|WIFI_PASSWORD)[[:space:]]*=[[:space:]]*[^<[:space:]]' \
    -- . ':(exclude,glob)**/package-lock.json'; then
  echo 'Possível segredo em arquivo versionado.' >&2
  exit 1
else
  status=$?
  if [[ $status -ne 1 ]]; then exit "$status"; fi
fi
