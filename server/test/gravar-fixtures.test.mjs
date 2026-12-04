import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { run } from '../scripts/gravar-fixtures.mjs';

let directory;
let context;
const testValue = ['local', 'test', 'auth'].join('-');

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'painel-fixtures-'));
  context = {
    recordingsDir: join(directory, 'raw'), fixturesDir: join(directory, 'fixtures'),
    env: { FOOTBALL_DATA_TOKEN: testValue, API_FOOTBALL_KEY: testValue },
  };
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await rm(directory, { recursive: true, force: true });
});

function team(id) {
  return { id, name: `Equipe ${id}`, crest: 'https://example.org/escudo.png' };
}

function liveItem(id, short, leagueId = 71) {
  return {
    fixture: { id, date: '2026-12-02T00:00:00Z', status: { short, elapsed: 45 }, referee: 'Árbitro' },
    league: { id: leagueId, season: 2026, logo: 'https://example.org/liga.png' },
    teams: { home: team(1), away: team(2) }, goals: { home: 2, away: 1 },
  };
}

async function readJson(directory, name) {
  return JSON.parse(await readFile(join(directory, name), 'utf8'));
}

test('agenda usa a data UTC, duas chamadas e uma tabela com 20 equipes', async () => {
  vi.useFakeTimers({ now: new Date('2026-12-02T00:30:00Z'), toFake: ['Date'] });
  const match = {
    id: 1, utcDate: '2026-12-02T00:00:00Z', status: 'FINISHED', minute: 90,
    homeTeam: team(1), awayTeam: team(2), score: { fullTime: { home: 2, away: 1 } },
    referees: [{ name: 'Árbitro' }],
  };
  const table = Array.from({ length: 20 }, (_, i) => ({ position: i + 1, team: team(i + 1), playedGames: 37, points: 73 - i }));
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ matches: [match] }))
    .mockResolvedValueOnce(Response.json({ season: { id: 1 }, standings: [{ type: 'TOTAL', table }] }));
  vi.stubGlobal('fetch', fetchMock);
  await run(['agenda'], context);

  expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
    'https://api.football-data.org/v4/competitions/BSA/matches?dateFrom=2026-12-02&dateTo=2026-12-10',
    'https://api.football-data.org/v4/competitions/BSA/standings',
  ]);
  const agenda = await readJson(context.fixturesDir, 'football-data-matches.json');
  expect(agenda.matches[0]).toMatchObject({ status: 'FINISHED', score: { fullTime: { home: 2, away: 1 } } });
  expect(agenda.matches[0]).not.toHaveProperty('referees');
  expect(agenda.matches[0].homeTeam).not.toHaveProperty('crest');
  const standings = await readJson(context.fixturesDir, 'football-data-standings.json');
  expect(standings.standings[0].table).toHaveLength(20);
  expect(await readdir(context.recordingsDir)).toHaveLength(2);
});

test('agenda para antes da segunda consulta quando a cota acaba', async () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ matches: [] }, { headers: { 'X-RequestsAvailable': '0' } }));
  vi.stubGlobal('fetch', fetchMock);
  await expect(run(['agenda'], context)).rejects.toThrow('Cota por minuto');
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(await readdir(directory)).toEqual([]);
});

test('ao vivo filtra a liga antes de gravar e escolher preserva três fases anonimizadas', async () => {
  const items = [liveItem(1, '1H'), liveItem(2, 'HT'), liveItem(3, 'FT'), liveItem(4, '2H', 72)];
  const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ errors: [], results: 4, response: items }));
  vi.stubGlobal('fetch', fetchMock);
  await run(['ao-vivo', '--intervalo', '60', '--duracao', '1'], context);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][0]).toBe('https://v3.football.api-sports.io/fixtures?live=all');
  const [rawName] = await readdir(context.recordingsDir);
  const raw = await readJson(context.recordingsDir, rawName);
  expect(raw.body.results).toBe(3);
  expect(raw.body.response.every(item => item.league.id === 71)).toBe(true);
  await run(['escolher'], { ...context, env: {} });
  expect((await readdir(context.fixturesDir)).sort()).toEqual([
    'api-football-1t.json', 'api-football-encerrado.json', 'api-football-intervalo-2t.json',
  ]);
  const snapshot = await readJson(context.fixturesDir, 'api-football-encerrado.json');
  expect(snapshot.capturedAt).toBe(raw.capturedAt);
  expect(snapshot.response[2].fixture.status.short).toBe('FT');
  expect(snapshot.response[2].fixture).not.toHaveProperty('referee');
  expect(snapshot.response[2].league).not.toHaveProperty('logo');
});

test('ao vivo conta consultas vazias, respeita o intervalo e para na 20ª', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  const starts = [];
  const fetchMock = vi.fn(async () => {
    starts.push(performance.now());
    return Response.json({ errors: [], response: [] });
  });
  vi.stubGlobal('fetch', fetchMock);
  const recording = run(['ao-vivo', '--intervalo', '1', '--duracao', '2'], context);
  await vi.runAllTimersAsync();
  await recording;
  expect(fetchMock).toHaveBeenCalledTimes(20);
  expect(starts.every((start, index) => start - starts[0] === index * 1000)).toBe(true);
  expect(await readdir(directory)).toEqual([]);
});

test('ao vivo encerra a captura quando o provedor informa cota diária zero', async () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ errors: [], response: [] }, {
    headers: { 'x-ratelimit-requests-remaining': '0' },
  }));
  vi.stubGlobal('fetch', fetchMock);
  await run(['ao-vivo'], context);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(await readdir(directory)).toEqual([]);
});

test('ao vivo não grava um corpo que devolva uma credencial conhecida', async () => {
  const item = { ...liveItem(1, '1H'), notes: testValue };
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ errors: [], response: [item] })));
  await expect(run(['ao-vivo', '--intervalo', '60', '--duracao', '1'], context)).rejects.toThrow('Possível credencial');
  expect(await readdir(directory)).toEqual([]);
});
