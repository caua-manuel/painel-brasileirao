// Monta a pasta do gravador web a partir das compilações do PlatformIO.
//
//   node scripts/firmware-site.mjs build <pasta-de-build> <pasta-de-saida> <versao>
//   node scripts/firmware-site.mjs check <pasta-de-saida>
//   node scripts/firmware-site.mjs envs       (lista os ambientes publicados)
//
// "build" copia firmware/.pio/build/<ambiente>/firmware-completo.bin para <saida>/<id>.bin e grava
// um manifest-<id>.json por preset (formato do ESP Web Tools) e presets.json para a página /gravar/.
// "check" valida os manifestos e os binários publicados.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Para publicar um preset novo, acrescente o ambiente do platformio.ini aqui.
export const presets = [
  { env: 'esp32dev', id: 'padrao-128x64', name: 'Padrão: ESP32 ligado com fios, 4 painéis (128×64)',
    detail: 'Pinagem padrão da biblioteca HUB75. Escolha este se não souber qual usar.' },
  { env: 'esp32dev_fm6126a', id: 'padrao-128x64-fm6126a', name: 'Padrão com chip FM6126A, 4 painéis (128×64)',
    detail: 'Mesma pinagem do padrão, para módulos com chip FM6126A (tela preta ou com chiado no padrão).' },
  { env: 'esp32dev_64x32', id: 'padrao-64x32', name: 'Padrão: 1 painel só (64×32)',
    detail: 'Mesma pinagem do padrão, para testar com um módulo.' },
  { env: 'adaptador', id: 'adaptador-128x64', name: 'Placa adaptadora esp32-hub75-driver, 4 painéis (128×64)',
    detail: 'Placa que encaixa a ESP32 DevKit V1 e tem o conector HUB75 (pinagem ESP32_FORUM_PINOUT).' },
  { env: 'trinity', id: 'trinity-128x64', name: 'ESP32 Trinity, 4 painéis (128×64)',
    detail: 'Placa ESP32 Trinity (Brian Lough), que encaixa direto no painel.' },
];

const BOOTLOADER_OFFSET = 0x1000;
const PARTITIONS_OFFSET = 0x8000;
const APP_OFFSET = 0x10000;

function checkImage(bytes, label) {
  if (bytes.length < APP_OFFSET + 1024) throw new Error(`${label}: binário curto demais (${bytes.length} bytes)`);
  if (bytes.length > 4 * 1024 * 1024) throw new Error(`${label}: maior que a flash de 4 MB`);
  if (bytes[BOOTLOADER_OFFSET] !== 0xe9) throw new Error(`${label}: sem bootloader em 0x1000`);
  if (bytes[PARTITIONS_OFFSET] !== 0xaa || bytes[PARTITIONS_OFFSET + 1] !== 0x50) throw new Error(`${label}: sem tabela de partições em 0x8000`);
  if (bytes[APP_OFFSET] !== 0xe9) throw new Error(`${label}: sem aplicação em 0x10000`);
}

async function build(buildDir, outDir, version) {
  if (!/^[0-9A-Za-z.+_-]{1,60}$/.test(version ?? '')) throw new Error('Versão inválida');
  await mkdir(outDir, { recursive: true });
  const published = [];
  for (const preset of presets) {
    const source = join(buildDir, preset.env, 'firmware-completo.bin');
    const bytes = await readFile(source);
    checkImage(bytes, preset.env);
    const file = `${preset.id}.bin`;
    await copyFile(source, join(outDir, file));
    const manifest = {
      name: `Painel Brasileirão — ${preset.name}`,
      version,
      new_install_prompt_erase: true,
      builds: [{ chipFamily: 'ESP32', parts: [{ path: file, offset: 0 }] }],
    };
    await writeFile(join(outDir, `manifest-${preset.id}.json`), JSON.stringify(manifest, null, 2) + '\n');
    published.push({
      id: preset.id, env: preset.env, name: preset.name, detail: preset.detail,
      manifest: `manifest-${preset.id}.json`, file, bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    });
  }
  await writeFile(join(outDir, 'presets.json'), JSON.stringify({ version, presets: published }, null, 2) + '\n');
  console.log(`${published.length} presets publicados em ${outDir} (versão ${version})`);
}

async function check(outDir) {
  const index = JSON.parse(await readFile(join(outDir, 'presets.json'), 'utf8'));
  if (!index.version || !Array.isArray(index.presets) || index.presets.length !== presets.length) {
    throw new Error('presets.json incompleto');
  }
  for (const entry of index.presets) {
    const manifest = JSON.parse(await readFile(join(outDir, entry.manifest), 'utf8'));
    if (typeof manifest.name !== 'string' || typeof manifest.version !== 'string') throw new Error(`${entry.manifest}: sem name/version`);
    if (!Array.isArray(manifest.builds) || manifest.builds.length !== 1) throw new Error(`${entry.manifest}: builds inválido`);
    const [buildEntry] = manifest.builds;
    if (buildEntry.chipFamily !== 'ESP32') throw new Error(`${entry.manifest}: chipFamily deve ser ESP32`);
    if (buildEntry.parts.length !== 1 || buildEntry.parts[0].offset !== 0) throw new Error(`${entry.manifest}: parte única em 0x0`);
    const bytes = await readFile(join(outDir, buildEntry.parts[0].path));
    checkImage(bytes, entry.manifest);
    const digest = createHash('sha256').update(bytes).digest('hex');
    if (digest !== entry.sha256 || (await stat(join(outDir, entry.file))).size !== entry.bytes) {
      throw new Error(`${entry.file}: não confere com presets.json`);
    }
  }
  console.log(`${index.presets.length} manifestos válidos (versão ${index.version})`);
}

const [command, ...args] = process.argv.slice(2);
if (command === 'build') await build(args[0], args[1], args[2]);
else if (command === 'check') await check(args[0]);
else if (command === 'envs') console.log(presets.map(preset => preset.env).join(' '));
else {
  console.error('Uso: firmware-site.mjs build <build> <saida> <versao> | check <saida> | envs');
  process.exit(2);
}
