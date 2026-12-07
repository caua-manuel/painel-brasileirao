#!/usr/bin/env bash
# Compila todos os presets publicados e monta a pasta do gravador web.
#
#   bash scripts/build-firmware.sh [pasta-de-saida]
#
# Padrão da saída: _site/gravar/firmware. Requer PlatformIO (pio) e Node no PATH;
# use PIO=/caminho/do/pio para outro executável. FIRMWARE_BUILD define o sufixo da versão
# (padrão: commit atual).
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
out=${1:-"$root/_site/gravar/firmware"}
pio=${PIO:-pio}

# O binário publicado não pode carregar credenciais de quem compilou.
if [[ -e "$root/firmware/include/secrets.h" && "${CI:-}" == "true" ]]; then
  echo 'firmware/include/secrets.h não pode existir na compilação publicada.' >&2
  exit 1
fi
if [[ -e "$root/firmware/include/secrets.h" ]]; then
  echo 'Aviso: firmware/include/secrets.h existe e entra no binário. Não publique este resultado.' >&2
fi

export FIRMWARE_BUILD=${FIRMWARE_BUILD:-$(git -C "$root" rev-parse --short=7 HEAD 2>/dev/null || echo local)}
base=$(sed -n 's/^#define FIRMWARE_VERSION "\(.*\)"$/\1/p' "$root/firmware/include/config.h")
version="$base+$FIRMWARE_BUILD"

envs=$(node "$root/scripts/firmware-site.mjs" envs)
for env in $envs; do
  echo "== Compilando $env ($version)"
  "$pio" run --project-dir "$root/firmware" -e "$env"
done

node "$root/scripts/firmware-site.mjs" build "$root/firmware/.pio/build" "$out" "$version"
node "$root/scripts/firmware-site.mjs" check "$out"
