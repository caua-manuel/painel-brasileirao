import { afterEach, expect, test, vi } from 'vitest';
import fixture from '../../docs/fixtures/football-data-final-2026.json';
import { createWorker } from '../src/index';
import { fakeKV } from './fake-kv.mjs';

const first = Date.parse('2026-12-07T03:00:00Z');
const minute = 60_000;
const panel = new Request('https://local/painel?w=128&h=64');
const health = new Request('https://local/saude');
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

function harness() {
  vi.useFakeTimers({ now: first });
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const kv = fakeKV();
  const env = { PANEL_KV: kv, FOOTBALL_DATA_TOKEN: 'fixture-fd' };
  let failed = false;
  const provider = vi.fn(async url => failed ? new Response(null, { status: 503 })
    : Response.json(url.pathname.endsWith('/standings') ? fixture.table
      : url.searchParams.has('status') ? fixture.results : { matches: [] }));
  const worker = createWorker(provider);
  return { kv, provider, fail() { failed = true; }, async tick(offset) {
    vi.setSystemTime(first + offset * minute);
    await worker.scheduled({ scheduledTime: Date.now() }, env);
  }, async get(request) { return (await worker.fetch(request, env)).json(); } };
}

test('1.440 disparos iguais respeitam cadência e teto de escritas inclusive no arranque', async () => {
  const run = harness();
  for (let offset = 0; offset < 1440; offset++) await run.tick(offset);
  const calls = run.provider.mock.calls.map(([url]) => url);
  expect(calls.filter(url => url.pathname.endsWith('/standings'))).toHaveLength(24);
  expect(calls.filter(url => url.searchParams.has('status'))).toHaveLength(4);
  expect(run.kv.writes.length).toBeLessThanOrEqual(24);
  for (const key of ['agenda', 'standings', 'results']) {
    expect(run.kv.writes.filter(([stored]) => stored === `football:${key}`)).toHaveLength(1);
  }
  const screens = (await run.get(panel)).telas;
  expect(screens.find(screen => screen.id === 'tabela').rolagem.px_s).toBe(10);
  expect(screens.find(screen => screen.id === 'resultados').dur_ms).toBe(7000);
});

test('falha superior a seis horas conserva tabela e resultados com ponto âmbar', async () => {
  const run = harness();
  await run.tick(0);
  run.fail();
  await run.tick(360);
  await run.tick(780);
  const { telas } = await run.get(panel);
  const amber = ['rect', 127, 63, 1, 1, '#FFC83C'];
  expect(telas.find(screen => screen.id === 'resultados').cmds).toContainEqual(amber);
  expect(telas.find(screen => screen.id === 'tabela').fixos).toContainEqual(amber);
  expect(telas.find(screen => screen.id === 'tabela').cmds.some(command => command[3] === 'SAO')).toBe(true);
});

test('/saude informa versão, estado, última atualização e uso da cota UTC sem consultar fornecedores', async () => {
  const run = harness();
  expect(await run.get(health)).toEqual({ versao: 1, competicao: 'brasileirao', estado: 'SEM_JOGO',
    idade_ultimo_dado_s: null, cota_api_football_hoje: 0 });
  await run.tick(0);
  await run.kv.put('quota:api-football:2026-12-07', '7');
  vi.setSystemTime(first + minute);
  expect(await run.get(health)).toEqual({ versao: 1, competicao: 'brasileirao', estado: 'SEM_JOGO',
    idade_ultimo_dado_s: 60, cota_api_football_hoje: 7 });
  expect(run.provider).toHaveBeenCalledTimes(3);
});
