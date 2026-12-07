# Depois de gerar firmware.bin, mescla bootloader, tabela de partições, boot_app0 e aplicação em
# .pio/build/<ambiente>/firmware-completo.bin, para gravar de uma vez a partir do endereço 0x0
# (ESP Web Tools ou esptool.py write_flash 0x0 firmware-completo.bin).
import os

Import("env")


def merge_firmware(source, target, env):
    build_dir = env.subst("$BUILD_DIR")
    output = os.path.join(build_dir, "firmware-completo.bin")
    command = [
        env.subst("$PYTHONEXE"), env.subst("$OBJCOPY"),
        "--chip", env.BoardConfig().get("build.mcu", "esp32"),
        "merge_bin", "-o", output,
        "--flash_mode", env.subst("${__get_board_flash_mode(__env__)}"),
        "--flash_freq", env.subst("${__get_board_f_image(__env__)}"),
        "--flash_size", env.BoardConfig().get("upload.flash_size", "4MB"),
    ]
    for offset, image in env.get("FLASH_EXTRA_IMAGES", []):
        command += [offset, env.subst(image)]
    command += [env.subst("$ESP32_APP_OFFSET"), str(target[0])]
    if env.Execute(" ".join('"%s"' % part for part in command)):
        env.Exit(1)
    print("Binario completo: %s (%d bytes)" % (output, os.path.getsize(output)))


env.AddPostAction("$BUILD_DIR/${PROGNAME}.bin", merge_firmware)
