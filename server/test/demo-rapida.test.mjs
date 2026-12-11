// Demonstração rápida: com simulado=true (simulado_rapido ausente = ligado), a placa que consulta a cada
// proxima_consulta_s vê o ciclo inteiro em menos de 3 minutos, de qualquer instante de ativação.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DEFAULT_CONFIG, validarConfig } from '../src/config';
import { createWorker, pollSeconds } from '../src/index';
import { simulate } from '../src/simulado';
import { fakeKV } from './fake-kv.mjs';

const admin = globalThis.crypto.randomUUID();
const base = 'http://localhost';
const inicio = Math.floor(Date.UTC(2026, 11, 11, 15) / 600_000) * 600_000;

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

const configurar = (worker, env, config) => worker.fetch(new Request(`${base}/config`, {
  method: 'POST', headers: { Authorization: `Bearer ${admin}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(config),
}), env);

async function painel(worker, env, ms, [w, h]) {
  vi.setSystemTime(inicio + ms);
  const resposta = await worker.fetch(new Request(`${base}/painel?w=${w}&h=${h}`), env);
  expect(resposta.status).toBe(200);
  return resposta.json();
}

const textos = (tela) => tela.cmds.filter(cmd => cmd[0] === 'text').map(cmd => cmd[3]);

async function preparar(config) {
  const env = { PANEL_KV: fakeKV(), PAINEL_ADMIN_TOKEN: admin };
  const worker = createWorker(vi.fn());
  expect((await configurar(worker, env, config)).status).toBe(200);
  return { worker, env };
}

// A placa consulta logo após ativar (até 5 s depois, conforme a fase dela) e depois a cada proxima_consulta_s.
async function assistir(worker, env, ativacaoS, resolucao, limiteS = 180) {
  const visto = { gols: [], intervalo: null, fim: null, hoje: false, resultados: false, tabela: false, consulta: new Set() };
  let golAntes = false;
  let ms = ativacaoS * 1000;
  while (ms < (ativacaoS + limiteS) * 1000) {
    const lista = await painel(worker, env, ms, resolucao);
    const decorrido = ms / 1000 - ativacaoS;
    const ids = lista.telas.map(tela => tela.id);
    visto.consulta.add(lista.proxima_consulta_s);
    const gol = ids.includes('gol');
    if (gol && !golAntes) visto.gols.push(decorrido);
    golAntes = gol;
    if (lista.telas.some(tela => tela.id === 'ao_vivo' && textos(tela).includes('INTERVALO'))) visto.intervalo ??= decorrido;
    if (lista.modo === 'pos_jogo') visto.fim ??= decorrido;
    visto.hoje ||= ids.includes('hoje');
    visto.resultados ||= ids.includes('resultados');
    visto.tabela ||= ids.includes('tabela');
    ms += lista.proxima_consulta_s * 1000;
  }
  return visto;
}

test.each([[[128, 64]], [[64, 32]]])('ciclo rápido %j: tudo em menos de 3 min, de qualquer instante', async (resolucao) => {
  const { worker, env } = await preparar({ ...DEFAULT_CONFIG, simulado: true });
  let piorPrimeiroGol = 0;
  for (let ativacao = 0; ativacao < 100; ativacao++) {
    const visto = await assistir(worker, env, ativacao, resolucao);
    expect(visto.consulta).toEqual(new Set([5]));
    expect(visto.gols[0], `ativação no segundo ${ativacao}`).toBeLessThanOrEqual(60);
    piorPrimeiroGol = Math.max(piorPrimeiroGol, visto.gols[0]);
    // Três gols distintos por ciclo: cada um aparece e some antes do próximo.
    expect(visto.gols.filter(segundo => segundo < 100 + 5).length).toBeGreaterThanOrEqual(3);
    expect(visto.intervalo).not.toBeNull();
    expect(visto.intervalo).toBeLessThan(105);
    expect(visto.fim).toBeLessThan(105);
    expect(visto).toMatchObject({ hoje: true, resultados: true, tabela: true });
  }
  expect(piorPrimeiroGol).toBeLessThanOrEqual(55);
});

test('o ciclo rápido tem as fases na ordem e o placar final 2 x 1', () => {
  const fases = [];
  for (let segundo = 0; segundo < 100; segundo++) {
    const jogo = simulate(new Date(inicio + segundo * 1000), undefined, true);
    if (fases.at(-1) !== jogo.status) fases.push(jogo.status);
    if (jogo.status === '1T') expect(jogo.minute).toBeGreaterThanOrEqual(1);
    expect(jogo.minute).toBeLessThanOrEqual(90);
  }
  expect(fases).toEqual(['AGENDADO', '1T', 'INT', '2T', 'ENCERRADO']);
  expect(simulate(new Date(inicio + 99_000), undefined, true)).toMatchObject({ homeScore: 2, awayScore: 1, minute: 90 });
});

test.each([[[128, 64]], [[64, 32]]])('simulado_rapido=false mantém o ciclo de 120 s e a consulta de 20 s %j', async (resolucao) => {
  const { worker, env } = await preparar({ ...DEFAULT_CONFIG, simulado: true, simulado_rapido: false });
  const lista = await painel(worker, env, 20_000, resolucao);
  expect(lista.proxima_consulta_s).toBe(20);
  expect(lista.telas[0]).toMatchObject({ id: 'gol' });
  expect((await painel(worker, env, 23_000, resolucao)).telas.map(tela => tela.id)).not.toContain('gol');
});

test.each([[[128, 64]], [[64, 32]]])('modo real ignora poll_ms e simulado_rapido %j', async (resolucao) => {
  const { worker, env } = await preparar({ ...DEFAULT_CONFIG, simulado_rapido: true, poll_ms: 5000 });
  const lista = await painel(worker, env, 22_000, resolucao);
  expect(lista.proxima_consulta_s).toBe(20);
  expect(lista.modo).not.toBe('ao_vivo');
});

test('poll_ms escolhe a consulta no simulado, com mínimo de 5 s', async () => {
  expect(pollSeconds(DEFAULT_CONFIG, false)).toBe(20);
  expect(pollSeconds({ ...DEFAULT_CONFIG, poll_ms: 5000 }, false)).toBe(20);
  expect(pollSeconds({ ...DEFAULT_CONFIG, simulado: true }, true)).toBe(5);
  expect(pollSeconds({ ...DEFAULT_CONFIG, simulado: true, poll_ms: 12_500 }, true)).toBe(13);
  expect(pollSeconds({ ...DEFAULT_CONFIG, simulado: true, simulado_rapido: false }, true)).toBe(20);
  expect(pollSeconds(DEFAULT_CONFIG, true)).toBe(20);
  for (const poll_ms of [4999, 300_001, 5000.5, '5000', null]) {
    expect(validarConfig({ ...DEFAULT_CONFIG, poll_ms }).ok, String(poll_ms)).toBe(false);
  }
  expect(validarConfig({ ...DEFAULT_CONFIG, simulado_rapido: 'sim' }).ok).toBe(false);
  const config = { ...DEFAULT_CONFIG, simulado: true, simulado_rapido: true, poll_ms: 5000 };
  expect(validarConfig(config)).toEqual({ ok: true, config });
});
