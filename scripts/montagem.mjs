// Gera a tabela de pinos HUB75 -> GPIO de docs/MONTAGEM.md a partir de firmware/include/hardware.h,
// firmware/platformio.ini e da lista de presets publicados (scripts/firmware-site.mjs). Uma fonte só.
//
//   node scripts/montagem.mjs write   (reescreve o trecho entre os marcadores do MONTAGEM.md)
//   node scripts/montagem.mjs check   (falha se o MONTAGEM.md estiver desatualizado; roda na CI)
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { presets } from './firmware-site.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const INICIO = '<!-- pinos:inicio (gerado por scripts/montagem.mjs; não edite à mão) -->';
export const FIM = '<!-- pinos:fim -->';

// Sinais na ordem pedida para a bancada e posição no conector HUB75 de 16 pinos (2×8).
export const SINAIS = [
  ['R1', 1], ['G1', 2], ['B1', 3], ['R2', 5], ['G2', 6], ['B2', 7],
  ['A', 9], ['B', 10], ['C', 11], ['D', 12], ['E', 8], ['LAT', 14], ['OE', 15], ['CLK', 13],
];

// Lê os blocos "#if/#elif HW_PRESET == HW_PRESET_X" do hardware.h.
export function parseHardware(texto) {
  texto = texto.replace(/\r\n/g, '\n');
  const blocos = {};
  const partes = texto.split(/^#(?:el)?if HW_PRESET == (HW_PRESET_\w+)\s*$/m);
  for (let i = 1; i < partes.length; i += 2) {
    const corpo = partes[i + 1].split(/^#(?:else|endif|elif)/m)[0];
    const pinos = {};
    for (const [, sinal, valor] of corpo.matchAll(/^#define PRESET_(\w+) (-?\d+)\s*$/gm)) pinos[sinal] = Number(valor);
    const nome = corpo.match(/^#define PRESET_NAME "(\w+)"/m)?.[1];
    if (!nome) throw new Error(`hardware.h: ${partes[i]} sem PRESET_NAME`);
    for (const [sinal] of SINAIS) {
      if (!(sinal in pinos)) throw new Error(`hardware.h: ${partes[i]} sem PRESET_${sinal}`);
    }
    blocos[partes[i]] = { nome, pinos };
  }
  return blocos;
}

// Lê de cada [env:x] o preset de hardware (-D HW_PRESET=...), resolvendo "${env:y.build_flags}".
export function parseEnvs(texto) {
  const envs = {};
  let atual = null;
  for (const linha of texto.split(/\r?\n/)) {
    const cabecalho = linha.match(/^\[env:(\w+)\]/);
    if (cabecalho) { atual = cabecalho[1]; envs[atual] = ''; continue; }
    if (/^\[/.test(linha)) { atual = null; continue; }
    const flags = linha.match(/^build_flags\s*=\s*(.*)$/);
    if (atual && flags) envs[atual] = flags[1];
  }
  const resolver = (env, profundidade = 0) => {
    if (profundidade > 5) throw new Error(`platformio.ini: referência circular em ${env}`);
    return (envs[env] ?? '').replace(/\$\{env:(\w+)\.build_flags\}/g, (_, outro) => resolver(outro, profundidade + 1));
  };
  return Object.fromEntries(Object.keys(envs).map(env => {
    const flags = resolver(env);
    if (/-D HW_(R1|G1|B1|R2|G2|B2|A|B|C|D|E|LAT|OE|CLK)=/.test(flags)) {
      throw new Error(`platformio.ini: ${env} sobrescreve um pino; a tabela do MONTAGEM.md não cobre esse caso`);
    }
    return [env, { preset: flags.match(/-D HW_PRESET=(HW_PRESET_\w+)/)?.[1] ?? 'HW_PRESET_PADRAO' }];
  }));
}

const TITULOS = {
  HW_PRESET_PADRAO: 'ESP32 DevKit ligada com fios (pinagem padrão da biblioteca)',
  HW_PRESET_ADAPTADOR: 'placa adaptadora esp32-hub75-driver (a placa já faz as ligações)',
  HW_PRESET_TRINITY: 'ESP32 Trinity (encaixa direto no painel; a placa já faz as ligações)',
};

export function gerarTabela(hardware, envs) {
  const colunas = [];
  for (const preset of presets) {
    const env = envs[preset.env];
    if (!env) throw new Error(`platformio.ini sem [env:${preset.env}]`);
    const leve = envs[`${preset.env}_leve`];
    if (!leve) throw new Error(`platformio.ini sem [env:${preset.env}_leve]`);
    if (leve.preset !== env.preset) throw new Error(`${preset.env}_leve usa outra pinagem que ${preset.env}`);
    const bloco = hardware[env.preset];
    if (!bloco) throw new Error(`${preset.env}: preset ${env.preset} não existe no hardware.h`);
    let coluna = colunas.find(c => c.chave === env.preset);
    if (!coluna) colunas.push((coluna = { chave: env.preset, bloco, modelos: [] }));
    coluna.modelos.push(preset);
  }
  const linhas = [INICIO, ''];
  linhas.push('| Sinal HUB75 | Pino do conector | ' + colunas.map(c => `GPIO (${c.bloco.nome})`).join(' | ') + ' |');
  linhas.push('|---|---|' + colunas.map(() => '---').join('|') + '|');
  for (const [sinal, posicao] of SINAIS) {
    const celulas = colunas.map(c => (c.bloco.pinos[sinal] < 0 ? 'não ligar' : `**${c.bloco.pinos[sinal]}**`));
    linhas.push(`| ${sinal} | ${posicao} | ${celulas.join(' | ')} |`);
  }
  linhas.push(`| GND | 4, 8\\*, 16 | ${colunas.map(() => 'GND').join(' | ')} |`);
  linhas.push('');
  linhas.push('\\* O pino 8 é o **E** só em módulos de 64 linhas. Nos módulos 64×32 (varredura 1/16) deste projeto ele é GND ou fica sem uso: não ligue nada da ESP32 nele.');
  linhas.push('');
  for (const coluna of colunas) {
    const modelos = coluna.modelos.map(m => `\`${m.id}\``).join(', ');
    linhas.push(`- **${coluna.bloco.nome}**: ${TITULOS[coluna.chave] ?? coluna.chave}. Modelos do gravador: ${modelos} (e a variante leve de cada um, com a mesma pinagem).`);
  }
  linhas.push('', FIM);
  return linhas.join('\n');
}

const escapar = (texto) => String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Diagrama (a): conector HUB75 IN do painel 1, pino a pino, com o GPIO da ESP32 (preset ligado com fios).
export function gerarSvgLigacao(bloco) {
  const porPosicao = Object.fromEntries(SINAIS.map(([sinal, posicao]) => [posicao, sinal]));
  const cores = { R: '#ffd9d9', G: '#d6f5dd', B: '#d9e8ff' };
  const cor = (sinal) => (/^[RGB][12]$/.test(sinal) ? cores[sinal[0]] : '#f1f1f1');
  const largura = 360;
  const topoGrade = 150;
  const alturaLinha = 44;
  const partes = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${largura} ${topoGrade + 8 * alturaLinha + 70}" width="100%" role="img" aria-labelledby="t d" font-family="system-ui, sans-serif">`,
    '<title id="t">Ligação da ESP32 ao primeiro painel</title>',
    `<desc id="d">Conector HUB75 de entrada (IN) do painel 1 com o GPIO da ESP32 em cada pino, preset ${escapar(bloco.nome)}.</desc>`,
    `<rect width="${largura}" height="${topoGrade + 8 * alturaLinha + 70}" fill="#fff"/>`,
    '<rect x="100" y="12" width="160" height="56" rx="8" fill="#1f2a36"/>',
    '<text x="180" y="38" fill="#fff" font-size="17" font-weight="700" text-anchor="middle">ESP32 DevKit</text>',
    `<text x="180" y="58" fill="#cfd8e3" font-size="12" text-anchor="middle">preset ${escapar(bloco.nome)}</text>`,
    '<path d="M180 68 V100" stroke="#1f2a36" stroke-width="3" marker-end="url(#seta)"/>',
    '<defs><marker id="seta" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#1f2a36"/></marker></defs>',
    '<text x="180" y="122" font-size="14" font-weight="700" text-anchor="middle">Conector IN do painel 1 (16 pinos)</text>',
    '<text x="180" y="140" font-size="11.5" fill="#555" text-anchor="middle">Pino 1 é o marcado com seta ou ▲ no conector. Cada fio: GPIO → sinal.</text>',
  ];
  for (let linha = 0; linha < 8; linha++) {
    for (let coluna = 0; coluna < 2; coluna++) {
      const posicao = linha * 2 + coluna + 1;
      const sinal = porPosicao[posicao] ?? 'GND';
      const gpio = bloco.pinos[sinal];
      const gnd = sinal === 'GND' || (sinal === 'E' && gpio < 0);
      const x = 12 + coluna * 172;
      const y = topoGrade + linha * alturaLinha;
      const rotulo = sinal === 'E' && gpio < 0 ? 'E / GND' : sinal;
      const destino = gnd ? 'GND' : `GPIO ${gpio}`;
      partes.push(
        `<rect x="${x}" y="${y}" width="164" height="${alturaLinha - 6}" rx="6" fill="${gnd ? '#e4e4e4' : cor(sinal)}" stroke="#888"/>`,
        `<text x="${x + 10}" y="${y + 24}" font-size="12" fill="#555">${posicao}</text>`,
        `<text x="${x + 32}" y="${y + 25}" font-size="16" font-weight="700">${escapar(rotulo)}</text>`,
        `<text x="${x + 156}" y="${y + 25}" font-size="15" text-anchor="end">${gnd ? (sinal === 'E' ? 'não ligar' : 'GND') : '← ' + escapar(destino)}</text>`,
      );
    }
  }
  const rodape = topoGrade + 8 * alturaLinha + 18;
  partes.push(
    `<text x="180" y="${rodape}" font-size="12.5" text-anchor="middle">Ligue pelo menos um GND do conector ao GND da ESP32.</text>`,
    `<text x="180" y="${rodape + 20}" font-size="12.5" text-anchor="middle">Gerado de firmware/include/hardware.h.</text>`,
    '</svg>',
  );
  return partes.join('\n') + '\n';
}

async function fontes() {
  const [hardware, ini] = await Promise.all([
    readFile(join(root, 'firmware/include/hardware.h'), 'utf8'),
    readFile(join(root, 'firmware/platformio.ini'), 'utf8'),
  ]);
  return { hardware: parseHardware(hardware), envs: parseEnvs(ini) };
}

export async function tabelaAtual() {
  const { hardware, envs } = await fontes();
  return gerarTabela(hardware, envs);
}

export async function svgAtual() {
  const { hardware } = await fontes();
  return gerarSvgLigacao(hardware.HW_PRESET_PADRAO);
}

export function substituir(documento, tabela) {
  const inicio = documento.indexOf(INICIO);
  const fim = documento.indexOf(FIM);
  if (inicio < 0 || fim < inicio) throw new Error('MONTAGEM.md sem os marcadores da tabela de pinos');
  return documento.slice(0, inicio) + tabela + documento.slice(fim + FIM.length);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const caminho = join(root, 'docs/MONTAGEM.md');
  const caminhoSvg = join(root, 'docs/montagem/ligacao-esp32.svg');
  const documento = (await readFile(caminho, 'utf8')).replace(/\r\n/g, '\n');
  const svgAntigo = await readFile(caminhoSvg, 'utf8').then(t => t.replace(/\r\n/g, '\n'), () => '');
  const novo = substituir(documento, await tabelaAtual());
  const svg = await svgAtual();
  const comando = process.argv[2];
  if (comando === 'write') {
    await writeFile(caminho, novo);
    await writeFile(caminhoSvg, svg);
    console.log('docs/MONTAGEM.md e docs/montagem/ligacao-esp32.svg atualizados a partir do hardware.h');
  } else if (comando === 'check') {
    if (novo !== documento || svg !== svgAntigo) {
      console.error('docs/MONTAGEM.md ou ligacao-esp32.svg estão desatualizados em relação ao hardware.h. Rode: node scripts/montagem.mjs write');
      process.exit(1);
    }
    console.log('Tabela de pinos e diagrama de ligação conferem com o hardware.h');
  } else {
    console.error('Uso: montagem.mjs write | check');
    process.exit(2);
  }
}
