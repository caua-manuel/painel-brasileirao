// Monta a pasta do gravador web a partir das compilações do PlatformIO.
//
//   node scripts/firmware-site.mjs build <pasta-de-build> <pasta-de-saida> <versao>
//   node scripts/firmware-site.mjs check <pasta-de-saida>
//   node scripts/firmware-site.mjs envs       (lista os ambientes publicados, normais e leves)
//
// "build" copia firmware/.pio/build/<ambiente>/firmware-completo.bin para <saida>/<id>.bin e grava
// um manifest-<id>.json por binário (formato do ESP Web Tools) e presets.json para a página /gravar/.
// Cada preset sai em duas variantes: a normal e a "leve" (<ambiente>_leve, menos RAM; veja
// firmware/platformio.ini). Se build-firmware.sh deixou ram.txt ao lado do binário, a RAM estática
// medida entra no presets.json, e o "check" exige que a leve use menos que a normal.
// "check" valida os manifestos e os binários publicados.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Para publicar um preset novo, acrescente o ambiente do platformio.ini aqui (e o <ambiente>_leve).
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

export const variants = [
  { key: 'normal', envSuffix: '', idSuffix: '', label: '' },
  { key: 'leve', envSuffix: '_leve', idSuffix: '-leve', label: ' — variante leve' },
];

export const allEnvs = () => presets.flatMap(preset => variants.map(variant => preset.env + variant.envSuffix));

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

async function staticRam(buildDir, env) {
  try {
    const value = Number((await readFile(join(buildDir, env, 'ram.txt'), 'utf8')).trim());
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

async function publish(buildDir, outDir, version, preset, variant) {
  const env = preset.env + variant.envSuffix;
  const id = preset.id + variant.idSuffix;
  const source = join(buildDir, env, 'firmware-completo.bin');
  const bytes = await readFile(source);
  checkImage(bytes, env);
  const file = `${id}.bin`;
  await copyFile(source, join(outDir, file));
  const manifest = {
    name: `Painel Brasileirão — ${preset.name}${variant.label}`,
    version,
    new_install_prompt_erase: true,
    builds: [{ chipFamily: 'ESP32', parts: [{ path: file, offset: 0 }] }],
  };
  await writeFile(join(outDir, `manifest-${id}.json`), JSON.stringify(manifest, null, 2) + '\n');
  return {
    id, env, variante: variant.key, manifest: `manifest-${id}.json`, file, bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'), ram_estatica: await staticRam(buildDir, env),
  };
}

async function build(buildDir, outDir, version) {
  if (!/^[0-9A-Za-z.+_-]{1,60}$/.test(version ?? '')) throw new Error('Versão inválida');
  await mkdir(outDir, { recursive: true });
  const published = [];
  for (const preset of presets) {
    const normal = await publish(buildDir, outDir, version, preset, variants[0]);
    const leve = await publish(buildDir, outDir, version, preset, variants[1]);
    published.push({ ...normal, name: preset.name, detail: preset.detail, leve });
  }
  await writeFile(join(outDir, 'presets.json'), JSON.stringify({ version, presets: published }, null, 2) + '\n');
  console.log(`${published.length} presets (normal e leve) publicados em ${outDir} (versão ${version})`);
  for (const entry of published) {
    console.log(`  ${entry.env}: RAM estática ${entry.ram_estatica ?? '?'} B; leve ${entry.leve.ram_estatica ?? '?'} B`);
  }
}

async function checkEntry(outDir, entry, variant) {
  if (entry.variante !== variant.key) throw new Error(`${entry.id}: variante deveria ser ${variant.key}`);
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

async function check(outDir) {
  const index = JSON.parse(await readFile(join(outDir, 'presets.json'), 'utf8'));
  if (!index.version || !Array.isArray(index.presets) || index.presets.length !== presets.length) {
    throw new Error('presets.json incompleto');
  }
  for (const entry of index.presets) {
    if (!entry.leve) throw new Error(`${entry.id}: falta a variante leve`);
    await checkEntry(outDir, entry, variants[0]);
    await checkEntry(outDir, entry.leve, variants[1]);
    const [normal, leve] = [entry.ram_estatica, entry.leve.ram_estatica];
    if (normal != null && leve != null && !(leve < normal)) {
      throw new Error(`${entry.id}: a variante leve deveria usar menos RAM (${leve} B ≥ ${normal} B)`);
    }
  }
  console.log(`${index.presets.length * 2} manifestos válidos, ${index.presets.length} presets × 2 variantes (versão ${index.version})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'build') await build(args[0], args[1], args[2]);
  else if (command === 'check') await check(args[0]);
  else if (command === 'envs') console.log(allEnvs().join(' '));
  else {
    console.error('Uso: firmware-site.mjs build <build> <saida> <versao> | check <saida> | envs');
    process.exit(2);
  }
}
