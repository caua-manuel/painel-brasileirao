import { afterEach, expect, test, vi } from 'vitest';
import agenda from '../../docs/fixtures/football-data-matches.json';
import standings from '../../docs/fixtures/football-data-standings.json';
import { createWorker } from '../src/index';
import { createQuota } from '../src/cota';
import { estadoAgora, intervaloDeConsulta } from '../src/estado';
import { jogosDaAgenda } from '../src/provedores/footballData';
import { nullLiveProvider } from '../src/provedores/live';
import finalMatch from './sinteticos/sintetico-encerrado.mjs';
import { fakeKV } from './fake-kv.mjs';

const auth = ['fixture', 'auth'].join('-');
const kickoff = Date.parse(finalMatch.utcDate);
const minute = 60_000;
const start = offset => new Date(kickoff + offset * minute);
const pendingMatch = agenda.matches.find(match => match.id === finalMatch.id);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function harness(selectMatch = () => pendingMatch) {
  const kv = fakeKV();
  const env = { PANEL_KV: kv, FOOTBALL_DATA_TOKEN: auth };
  const history = [];
  const fetch = vi.fn(async url => {
    const recent = url.searchParams.has('status');
    const type = recent ? 'results' : url.pathname.endsWith('/standings') ? 'standings' : 'agenda';
    history.push([type, Date.now()]);
    const data = selectMatch((Date.now() - kickoff) / minute);
    return Response.json(type === 'standings' ? standings : { matches: data ? [data] : [] });
  });
  let worker = createWorker(fetch);
  return {
    kv, fetch, history,
    restart() { worker = createWorker(fetch); },
    async tick(offset) {
      vi.setSystemTime(start(offset));
      await worker.scheduled({ scheduledTime: Date.now() }, env);
    },
    async panel() {
      return (await worker.fetch(new Request('http://localhost/painel?w=128&h=64'), env)).json();
    },
  };
}

test('estado puro considera pré-jogo, horário previsto e o teto, sem alterar o status', () => {
  const [match] = jogosDaAgenda({ matches: [pendingMatch] }, '2026-12-02');
  const agenda = { matches: [match] };
  expect([-120, -119, 0, 31, 209, 210].map(offset => estadoAgora(agenda, start(offset)))).toEqual([
    'SEM_JOGO', 'PRE_JOGO', 'AO_VIVO', 'AO_VIVO', 'AO_VIVO', 'SEM_JOGO',
  ]);
  expect(match.status).toBe('AGENDADO');
  expect(intervaloDeConsulta('AO_VIVO', 90, 330)).toBe(4);
  expect(intervaloDeConsulta('AO_VIVO', 90, 110)).toBe(2);
  expect(intervaloDeConsulta('AO_VIVO', 0, 110)).toBeNull();
});

test('recusa a 91ª chamada, persiste a contagem e reinicia a cota à meia-noite UTC', async () => {
  const kv = fakeKV();
  let now = new Date('2026-12-02T23:59:00Z');
  const quota = createQuota(kv, undefined, () => now);
  expect(await quota.podeConsultar('api-football')).toBe(true);
  for (let i = 0; i < 90; i++) expect(await quota.registrar('api-football')).toBe(true);
  const resumed = createQuota(kv, undefined, () => now);
  expect(await resumed.podeConsultar('api-football')).toBe(false);
  expect(await resumed.registrar('api-football')).toBe(false);
  expect(kv.writes).toHaveLength(90);
  now = new Date('2026-12-03T00:00:00Z');
  expect(await resumed.registrar('api-football')).toBe(true);
  expect(await createQuota(kv, { COTA_API_FOOTBALL: '1' }, () => now).podeConsultar('api-football')).toBe(false);
});

test('consulta aos 2 minutos durante atraso, exibe o horário e mantém /painel sem rede', async () => {
  vi.useFakeTimers({ now: start(-11) });
  const live = vi.spyOn(nullLiveProvider, 'live');
  const scheduled = harness();
  for (const offset of [-11, -10, -9, -1]) await scheduled.tick(offset);
  expect(live).not.toHaveBeenCalled();
  for (const offset of [0, 1, 2, 30, 31, 32]) await scheduled.tick(offset);
  expect(live).toHaveBeenCalledTimes(4);
  const agendaPolls = scheduled.history.filter(([type]) => type === 'agenda').map(([, time]) => (time - kickoff) / minute);
  expect(agendaPolls).toEqual([-11, -10, 0, 2, 30, 32]);
  const before = scheduled.fetch.mock.calls.length;
  const panel = await scheduled.panel();
  expect(panel.modo).toBe('ao_vivo');
  expect(panel.telas.find(screen => screen.id === 'hoje').cmds.some(cmd => cmd[3] === '21:30')).toBe(true);
  expect(panel.telas.some(screen => screen.id === 'ao_vivo')).toBe(false);
  expect(scheduled.fetch).toHaveBeenCalledTimes(before);
  expect(scheduled.kv.writes.filter(([key]) => key === 'football:agenda')).toHaveLength(1);
  expect(scheduled.fetch.mock.calls.every(([url]) => url.hostname === 'api.football-data.org')).toBe(true);
});

test('o teto força uma nova leitura mesmo após a meia-noite de Brasília e sai do AO_VIVO', async () => {
  vi.useFakeTimers({ now: start(0) });
  const scheduled = harness();
  for (const offset of [0, 209, 210, 211]) {
    await scheduled.tick(offset);
    expect((await scheduled.panel()).modo).toBe(offset < 210 ? 'ao_vivo' : 'sem_jogo');
  }
  const callsAtDeadline = scheduled.fetch.mock.calls.filter(([url]) =>
    url.pathname.endsWith('/matches') && !url.searchParams.has('status') && url.searchParams.get('dateFrom') === '2026-12-02');
  expect(callsAtDeadline).toHaveLength(3);
  expect(scheduled.history.filter(([type, time]) => type === 'agenda' && time === +start(210))).toHaveLength(1);
});

test.each([[-2, 105], [2, 107]])('usa a primeira observação ou lastUpdated (%i min da observação)', async (relative, postThreshold) => {
  vi.useFakeTimers({ now: start(0) });
  const observed = 92;
  const scheduled = harness(offset => offset < observed ? pendingMatch : { ...finalMatch, lastUpdated: start(observed + relative).toISOString() });
  await scheduled.tick(0);
  await scheduled.tick(observed);
  expect((await scheduled.panel()).modo).toBe('pos_jogo');
  const { completion } = JSON.parse(await scheduled.kv.get('football:schedule'));
  expect(completion).toEqual({ observedAt: +start(observed), startAt: +start(observed + Math.min(relative, 0)) });
  scheduled.restart();
  for (let offset = observed + 1; offset < postThreshold; offset++) await scheduled.tick(offset);
  expect((await scheduled.panel()).modo).toBe('pos_jogo');
  await scheduled.tick(postThreshold);
  expect((await scheduled.panel()).modo).toBe('sem_jogo');
  await scheduled.tick(postThreshold + 1);
  const expected = relative < 0 ? [observed, 95, 100, postThreshold] : [observed, 97, 102, postThreshold];
  for (const endpoint of ['results', 'standings']) {
    expect(scheduled.history.filter(([type]) => type === endpoint).map(([, time]) => (time - kickoff) / minute)).toEqual(expected);
  }
});

test('fora de jogo, atualiza a agenda três vezes e resultados e tabela só uma vez', async () => {
  vi.useFakeTimers({ now: start(-1200) });
  const scheduled = harness(() => undefined);
  for (const offset of [-1200, -1199, -800, -799, -320, -319]) await scheduled.tick(offset);
  expect(scheduled.history.filter(([type]) => type === 'agenda')).toHaveLength(3);
  expect(scheduled.history.filter(([type]) => type === 'results')).toHaveLength(1);
  expect(scheduled.history.filter(([type]) => type === 'standings')).toHaveLength(1);
  expect(scheduled.kv.writes.filter(([key]) => key === 'football:agenda')).toHaveLength(1);
});
