import { afterEach, expect, test, vi } from 'vitest';
import live from '../../docs/fixtures/api-football-140-1t.json';
import interval from '../../docs/fixtures/api-football-140-intervalo-2t.json';
import agenda from '../../docs/fixtures/football-data-matches.json';
import { DEFAULT_CONFIG } from '../src/config';
import { createWorker } from '../src/index';
import { createApiFootball } from '../src/provedores/apiFootball';
import { competitions } from '../src/competicoes';
import { fakeKV } from './fake-kv.mjs';

const fixture = live.response[0];
const capture = Date.parse(live.capturedAt);
const minute = 60_000;

afterEach(() => vi.useRealTimers());

function harness({ fallback = false, exhausted = false } = {}) {
  const kv = fakeKV();
  const env = { PANEL_KV: kv, FOOTBALL_DATA_TOKEN: 'fixture-fd', API_FOOTBALL_KEY: 'fixture-af' };
  const match = {
    ...agenda.matches[0], utcDate: new Date(fixture.fixture.date).toISOString(),
    homeTeam: fixture.teams.home, awayTeam: fixture.teams.away,
    ...(fallback ? { status: 'IN_PLAY', score: { fullTime: fixture.goals } } : {}),
  };
  let score = Math.max(0, fixture.goals.home - 1);
  const provider = vi.fn(async url => {
    if (url.hostname === 'v3.football.api-sports.io') {
      if (fallback) return new Response(null, { status: 503 });
      return Response.json({ ...live, errors: [], response: [{ ...fixture, goals: { ...fixture.goals, home: score } }] });
    }
    return Response.json({ matches: [match] });
  });
  const worker = createWorker(provider);
  return {
    async init() {
      vi.useFakeTimers({ now: capture });
      await kv.put('panel:config', JSON.stringify({ ...DEFAULT_CONFIG, competicao: 'la-liga' }));
      if (exhausted) await kv.put(`quota:api-football:${live.capturedAt.slice(0, 10)}`, '90');
    },
    async tick(offset) {
      const now = capture + offset * minute;
      vi.setSystemTime(now);
      await worker.scheduled({ scheduledTime: now }, env);
    },
    async panel(width = 128, height = 64) {
      const request = new Request(`http://localhost/painel?w=${width}&h=${height}`);
      return (await worker.fetch(request, env)).json();
    },
    goal() { score = fixture.goals.home; },
    setHomeScore(value) { score = value; },
    provider,
  };
}

test('captura real gera tela ao vivo nas duas resoluções, com gol temporário', async () => {
  const game = harness();
  await game.init();
  await game.tick(-6);
  expect(game.provider.mock.calls.every(([url]) => url.hostname === 'api.football-data.org')).toBe(true);
  await game.tick(-3);
  expect((await game.panel()).telas[0].id).toBe('ao_vivo');
  game.goal();
  await game.tick(0);
  for (const [width, height] of [[128, 64], [64, 32]]) {
    const { telas } = await game.panel(width, height);
    expect(telas.slice(0, 2)).toMatchSnapshot(`${width}x${height}`);
    expect(telas[0]).toMatchObject({ id: 'gol', dur_ms: 3000, piscar: true });
  }
  vi.setSystemTime(capture + minute);
  expect((await game.panel()).telas[0].id).toBe('ao_vivo');
  await game.tick(3);
  expect((await game.panel()).telas[0].id).toBe('ao_vivo');
});

test('placar inicial, repetição e correção para baixo não geram gol', async () => {
  const game = harness();
  await game.init();
  game.setHomeScore(3);
  await game.tick(-6);
  await game.tick(-3);
  const goalShown = async () => (await game.panel()).telas.some(screen => screen.id === 'gol');
  expect(await goalShown()).toBe(false);
  game.setHomeScore(2);
  await game.tick(0);
  expect(await goalShown()).toBe(false);
  await game.tick(3);
  expect(await goalShown()).toBe(false);
  game.setHomeScore(3);
  await game.tick(6);
  expect(await goalShown()).toBe(true);
});

test.each([false, true])('football-data mostra ponto âmbar com falha da API ou cota esgotada (%s)', async exhausted => {
  const game = harness({ fallback: true, exhausted });
  await game.init();
  await game.tick(-3);
  await game.tick(0);
  const screen = (await game.panel()).telas.find(item => item.id === 'ao_vivo');
  expect(screen.cmds).toContainEqual(['rect', 126, 0, 2, 2, '#FFC83C']);
  expect(game.provider.mock.calls.some(([url]) => url.searchParams.get('live') === 'all')).toBe(!exhausted);
});

test('o adaptador aceita a segunda captura e filtra ligas pelo cadastro ativo', async () => {
  const provider = vi.fn(async () => Response.json({ ...interval, errors: [] }));
  expect(await createApiFootball('fixture', competitions['la-liga'], provider).live()).toMatchObject([
    { status: interval.response[0].fixture.status.short === 'HT' ? 'INT' : '2T' },
  ]);
  expect(await createApiFootball('fixture', competitions.brasileirao, provider).live()).toEqual([]);
});
