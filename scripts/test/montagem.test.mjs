// Testes do gerador da tabela de pinos (scripts/montagem.mjs). Rode com: node --test "scripts/test/*.test.mjs"
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { allEnvs, presets } from '../firmware-site.mjs';
import { gerarSvgLigacao, parseEnvs, parseHardware, SINAIS, tabelaAtual } from '../montagem.mjs';

const hardware = parseHardware(await readFile(new URL('../../firmware/include/hardware.h', import.meta.url), 'utf8'));
const ini = await readFile(new URL('../../firmware/platformio.ini', import.meta.url), 'utf8');
const envs = parseEnvs(ini);

test('lê os três presets de hardware com todos os sinais', () => {
  assert.deepEqual(Object.keys(hardware).sort(), ['HW_PRESET_ADAPTADOR', 'HW_PRESET_PADRAO', 'HW_PRESET_TRINITY']);
  assert.equal(hardware.HW_PRESET_PADRAO.pinos.R1, 25);
  assert.equal(hardware.HW_PRESET_PADRAO.pinos.E, -1);
  assert.equal(hardware.HW_PRESET_ADAPTADOR.pinos.CLK, 22);
  assert.equal(hardware.HW_PRESET_TRINITY.pinos.E, 18);
  for (const bloco of Object.values(hardware)) assert.equal(Object.keys(bloco.pinos).length, SINAIS.length);
});

test('cada ambiente publicado e sua variante leve existem e usam a mesma pinagem', () => {
  for (const env of allEnvs()) assert.ok(envs[env], `falta [env:${env}] no platformio.ini`);
  for (const preset of presets) assert.equal(envs[`${preset.env}_leve`].preset, envs[preset.env].preset);
  assert.equal(envs.adaptador_leve.preset, 'HW_PRESET_ADAPTADOR');
  assert.equal(envs.esp32dev_64x32_leve.preset, 'HW_PRESET_PADRAO');
});

test('as variantes leves trazem as três opções de memória', () => {
  const leve = ini.match(/^\[leve\]\s*\r?\nbuild_flags = (.*)$/m)?.[1] ?? '';
  assert.match(leve, /-D PANEL_LIGHT=1/);
  assert.match(leve, /-D PIXEL_COLOR_DEPTH_BITS=6/);
  assert.match(leve, /-D PANEL_SINGLE_LIST=1/);
});

test('a tabela cobre todos os modelos publicados e marca E sem uso', async () => {
  const tabela = await tabelaAtual();
  for (const preset of presets) assert.ok(tabela.includes(`\`${preset.id}\``), preset.id);
  assert.match(tabela, /\| R1 \| 1 \| \*\*25\*\* \| \*\*2\*\* \| \*\*25\*\* \|/);
  assert.match(tabela, /\| E \| 8 \| não ligar \| não ligar \| \*\*18\*\* \|/);
});

test('o diagrama de ligação mostra cada GPIO do preset padrão', () => {
  const svg = gerarSvgLigacao(hardware.HW_PRESET_PADRAO);
  for (const [sinal] of SINAIS) {
    const gpio = hardware.HW_PRESET_PADRAO.pinos[sinal];
    if (gpio >= 0) assert.ok(svg.includes(`← GPIO ${gpio}<`), `${sinal} → GPIO ${gpio}`);
  }
  assert.ok(svg.startsWith('<svg') && svg.trim().endsWith('</svg>'));
});
