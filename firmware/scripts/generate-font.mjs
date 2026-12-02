import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const simulator = new URL('../../simulator/index.html', import.meta.url);
const destination = new URL('../lib/desenho/fonte.h', import.meta.url);

export async function simulatorCore() {
  const html = await readFile(simulator, 'utf8');
  const script = html.match(/<script id="core">([\s\S]*?)<\/script>/)?.[1];
  if (!script) throw new Error('Núcleo do simulador não encontrado.');
  return runInNewContext(`${script}\n;({ FONT, renderTela });`, {}, { filename: 'simulator/index.html' });
}

async function generatedHeader() {
  const { FONT } = await simulatorCore();
  const first = 32;
  const last = 126;
  for (const [glyph, rows] of Object.entries(FONT)) {
    const code = glyph.charCodeAt(0);
    if (glyph.length !== 1 || code < first || code > last || rows.length !== 7 ||
        rows.some(row => !Number.isInteger(row) || row < 0 || row > 31)) throw new Error(`Glifo inválido: ${glyph}`);
  }
  const glyphs = Array.from({ length: last - first + 1 }, (_, index) => {
    const glyph = String.fromCharCode(first + index);
    return `  {${(FONT[glyph] ?? FONT[' ']).join(', ')}}, // ${first + index}`;
  });
  return `// Gerado por firmware/scripts/generate-font.mjs a partir de simulator/index.html.\n` +
    `#pragma once\n#include <stdint.h>\n\nnamespace panel {\n` +
    `constexpr unsigned firstGlyph = ${first};\nconstexpr unsigned lastGlyph = ${last};\n` +
    `constexpr uint8_t font[][7] = {\n${glyphs.join('\n')}\n};\n}\n`;
}

export async function verifyFont() {
  const current = await readFile(destination, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  if (current.replaceAll('\r\n', '\n') !== await generatedHeader()) {
    throw new Error('Fonte desatualizada. Rode node firmware/scripts/generate-font.mjs.');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) await verifyFont();
  else await writeFile(destination, await generatedHeader(), 'utf8');
}
