# Acrescenta o identificador da compilação (ex.: commit da CI) ao firmware.
# Uso: FIRMWARE_BUILD=abc1234 pio run -e esp32dev. Sem a variável, o firmware mostra "local".
import os
import re

Import("env")

build = os.environ.get("FIRMWARE_BUILD", "").strip()
if build:
    if not re.fullmatch(r"[0-9A-Za-z._+-]{1,40}", build):
        raise ValueError("FIRMWARE_BUILD aceita só letras, números e . _ + -")
    env.Append(CPPDEFINES=[("FIRMWARE_BUILD", env.StringifyMacro(build))])
