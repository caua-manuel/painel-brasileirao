import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { simulatorCore, verifyFont } from '../scripts/generate-font.mjs';

const require = createRequire(new URL('../../server/package.json', import.meta.url));
const { build } = require('esbuild');
const entry = `export { compose } from './compositor.ts'; export { simulate } from './simulado.ts';`;
const { outputFiles } = await build({
  stdin: { contents: entry, resolveDir: fileURLToPath(new URL('../../server/src/', import.meta.url)) },
  bundle: true, format: 'esm', write: false,
});
const { compose, simulate } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
const { renderTela, FONT } = await simulatorCore();
await verifyFont();

function command(cmd) {
  const [kind, x, y, ...args] = cmd;
  if (kind === 'rect') return `Command::rectangle(${x}, ${y}, ${args[0]}, ${args[1]}, 0x${args[2].slice(1)})`;
  if (kind === 'text') return `Command::text(${x}, ${y}, ${JSON.stringify(args[0])}, 0x${args[1].slice(1)}, ${args[2]})`;
  throw new Error(`Comando inesperado: ${kind}`);
}

const frames = [];
for (const [w, h] of [[128, 64], [64, 32]]) {
  for (const seconds of [0, 20, 105]) {
    const now = new Date(seconds * 1000);
    for (const screen of compose(simulate(now), [w, h], now).telas) {
      const times = screen.rolagem ? [0, screen.rolagem.pausa_ms + 450, screen.dur_ms - 1] : [0];
      for (const time of times) frames.push({ w, h, screen, time });
    }
  }
  const glyphs = Object.keys(FONT).join('');
  const cmds = [['rect', -2, -4, w + 4, h + 8, '#122334']];
  for (let i = 0; i < glyphs.length; i += 10) cmds.push(['text', -2, i / 10 * 7, glyphs.slice(i, i + 10), '#ABCDEF', 1]);
  cmds.push(['text', w - 16, h - 11, 'XO?', '#123456', 2], ['text', -3, h - 10, 'A', '#FEDCBA', 3]);
  frames.push({ w, h, time: 0, screen: { id: 'glifos', cmds } });
}

const declarations = [];
const cases = [];
for (const [i, { w, h, screen, time }] of frames.entries()) {
  for (const [label, commands] of [['commands', screen.cmds], ['fixed', screen.fixos]]) {
    if (commands?.length) declarations.push(`static const Command ${label}${i}[] = {\n  ${commands.map(command).join(',\n  ')}\n};`);
  }
  const pixels = Array.from(renderTela(screen, w, h, time), color => `0x${color.toString(16).padStart(6, '0')}`);
  const rows = Array.from({ length: h }, (_, y) => pixels.slice(y * w, (y + 1) * w).join(','));
  declarations.push(`static const uint32_t pixels${i}[] = {\n  ${rows.join(',\n  ')}\n};`);
  const scroll = screen.rolagem;
  cases.push(`{ "${screen.id} ${w}x${h} t=${time}", ${w}, ${h}, ${time}, { ` +
    `${screen.cmds.length ? `commands${i}` : 'nullptr'}, ${screen.cmds.length}, ` +
    `${screen.fixos?.length ? `fixed${i}` : 'nullptr'}, ${screen.fixos?.length ?? 0}, ` +
    (scroll ? `true, { ${scroll.area_y}, ${scroll.area_h}, ${scroll.altura}, ${scroll.px_s}, ${scroll.pausa_ms} }` : 'false, {}') +
    ` }, pixels${i} }`);
}

const header = declarations.join('\n') + `\nstatic const Frame frames[] = {\n  ${cases.join(',\n  ')}\n};\n`;
await writeFile(process.argv[2], header, 'utf8');
