// Modo demonstração: ligar "simulado" pelo POST /config (como o controle.html faz), ver o ciclo
// completo e voltar ao modo real. E garantir que simulado e standby nunca são o padrão em produção.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DEFAULT_CONFIG } from '../src/config';
import { readConfig } from '../src/config-storage';
import { createWorker } from '../src/index';
import { fakeKV } from './fake-kv.mjs';

const admin = globalThis.crypto.randomUUID();
const base = 'http://localhost';
// Início de um ciclo de 120 s do jogo simulado.
const inicio = Math.floor(Date.UTC(2026, 11, 11, 15) / 120000) * 120000;

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

const configurar = (worker, env, config) => worker.fetch(new Request(`${base}/config`, {
  method: 'POST', headers: { Authorization: `Bearer ${admin}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(config),
}), env);

async function painel(worker, env, segundo, [w, h] = [128, 64]) {
  vi.setSystemTime(inicio + segundo * 1000);
  const resposta = await worker.fetch(new Request(`${base}/painel?w=${w}&h=${h}`), env);
  expect(resposta.status).toBe(200);
  return resposta.json();
}

async function saude(worker, env, segundo) {
  vi.setSystemTime(inicio + segundo * 1000);
  return (await worker.fetch(new Request(`${base}/saude`), env)).json();
}

const textos = (tela) => tela.cmds.filter(cmd => cmd[0] === 'text').map(cmd => cmd[3]);

test('simulado e standby nunca são o padrão em produção', () => {
  expect(DEFAULT_CONFIG.simulado).toBe(false);
  expect(DEFAULT_CONFIG.standby).toBe(false);
  expect(DEFAULT_CONFIG.modo).toBe('auto');
  expect(DEFAULT_CONFIG).not.toHaveProperty('competicao');
  const wrangler = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
  expect(wrangler).toMatch(/^MODO_SIMULADO = "0"\r?$/m);
});

test('configuração ausente ou corrompida no KV cai no modo real', async () => {
  expect(await readConfig(undefined)).toEqual(DEFAULT_CONFIG);
  expect(await readConfig(fakeKV())).toEqual(DEFAULT_CONFIG);
  const kv = fakeKV();
  await kv.put('panel:config', '{"simulado": true, "standby": "sim"');
  expect(await readConfig(kv)).toEqual(DEFAULT_CONFIG);
});

test.each([[[128, 64]], [[64, 32]]])('demonstração %j: liga, mostra o ciclo completo e volta ao real', async (resolucao) => {
  const kv = fakeKV();
  const env = { PANEL_KV: kv, PAINEL_ADMIN_TOKEN: admin };
  const provedor = vi.fn();
  const worker = createWorker(provedor);

  // Antes: modo real (sem dados no cache), sem jogo simulado.
  const antes = await painel(worker, env, 30, resolucao);
  expect(antes.config.simulado).toBe(false);
  expect(antes.modo).not.toBe('ao_vivo');
  expect((await saude(worker, env, 30)).estado).toBe('SEM_JOGO');

  // Liga o simulado como o controle.html faz.
  expect((await configurar(worker, env, { ...DEFAULT_CONFIG, simulado: true })).status).toBe(200);
  const vistos = { modos: new Set(), ids: new Set(), piscar: false, intervalo: false, rolagem: false, fim: false };
  for (let segundo = 0; segundo < 120; segundo++) {
    const lista = await painel(worker, env, segundo, resolucao);
    expect(lista.config.simulado).toBe(true);
    vistos.modos.add(lista.modo);
    for (const tela of lista.telas) {
      vistos.ids.add(tela.id);
      if (tela.id === 'gol' && tela.piscar) vistos.piscar = true;
      if (tela.id === 'ao_vivo' && textos(tela).includes('INTERVALO')) vistos.intervalo = true;
      if (tela.id === 'tabela' && tela.rolagem) vistos.rolagem = true;
      if (lista.modo === 'pos_jogo' && tela.id === 'resultados') vistos.fim = true;
    }
  }
  expect([...vistos.modos].sort()).toEqual(['ao_vivo', 'pos_jogo', 'pre_jogo']);
  for (const id of ['hoje', 'ao_vivo', 'gol', 'resultados', 'tabela']) expect(vistos.ids, id).toContain(id);
  expect(vistos).toMatchObject({ piscar: true, intervalo: true, rolagem: true, fim: true });
  expect((await saude(worker, env, 30)).estado).toBe('AO_VIVO');

  // Desliga: volta ao modo real na resposta seguinte.
  expect((await configurar(worker, env, { ...DEFAULT_CONFIG, simulado: false })).status).toBe(200);
  const depois = await painel(worker, env, 30, resolucao);
  expect(depois.config.simulado).toBe(false);
  expect(depois.modo).not.toBe('ao_vivo');
  expect(depois.telas.map(tela => tela.id)).not.toContain('gol');
  expect((await saude(worker, env, 30)).estado).toBe('SEM_JOGO');
  // O modo demonstração não consulta as APIs de futebol.
  expect(provedor).not.toHaveBeenCalled();
});
