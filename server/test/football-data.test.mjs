import { afterEach, expect, test, vi } from 'vitest';
import agenda from '../../docs/fixtures/football-data-matches.json';
import standings from '../../docs/fixtures/football-data-standings.json';
import { createFootballData } from '../src/provedores/footballData';
import { createWorker } from '../src/index';
import finalMatch from './sinteticos/sintetico-encerrado.mjs';

const now = new Date('2026-12-03T01:00:00Z');
const auth = ['fixture', 'auth'].join('-');
const env = { FOOTBALL_DATA_TOKEN: auth };
const request = (w, h) => new Request(`http://localhost/painel?w=${w}&h=${h}`);

afterEach(() => vi.useRealTimers());

test('consulta agenda e resultados nas janelas certas, incluindo a virada UTC', async () => {
  const fetch = vi.fn(async url => Response.json(url.searchParams.has('status') ? { matches: [finalMatch] } : agenda));
  const provider = createFootballData(auth, fetch);
  expect(await provider.agenda(now)).toMatchObject({ ok: true, data: expect.arrayContaining([expect.objectContaining({ kickoff: '21:30' })]) });
  expect(await provider.results(now)).toMatchObject({ ok: true, data: [{ homeScore: 2, awayScore: 1 }] });
  expect(fetch.mock.calls.map(([url]) => Object.fromEntries(url.searchParams))).toEqual([
    { dateFrom: '2026-12-02', dateTo: '2026-12-04' },
    { dateFrom: '2026-11-25', dateTo: '2026-12-04', status: 'FINISHED' },
  ]);
});

test.each([[429, null, 'rate_limit'], [503, null, 'http'], [200, '{', 'invalid_body'], [200, '{"matches":[{}]}', 'invalid_body']])(
  'traduz HTTP %i com corpo %s em %s', async (status, body, kind) => {
    const provider = createFootballData(auth, async () => new Response(body, { status }));
    expect(await provider.agenda(now)).toMatchObject({ ok: false, error: kind });
  },
);

test('o prazo de 5 s inclui a leitura do corpo e aborta a consulta', async () => {
  vi.useFakeTimers({ now });
  let signal;
  const provider = createFootballData(auth, async (_url, options) => {
    signal = options.signal;
    return new Response(new ReadableStream());
  });
  const query = provider.agenda(now);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(await query).toEqual({ ok: false, error: 'timeout' });
  expect(signal.aborted).toBe(true);
});

test('a 11ª chamada concorrente é recusada e a janela libera novas chamadas após um minuto', async () => {
  vi.useFakeTimers({ now });
  const fetch = vi.fn(async () => Response.json(agenda));
  const provider = createFootballData(auth, fetch);
  const replies = await Promise.all(Array.from({ length: 11 }, () => provider.agenda(now)));
  expect(fetch).toHaveBeenCalledTimes(10);
  expect(replies[10]).toEqual({ ok: false, error: 'rate_limit' });
  await vi.advanceTimersByTimeAsync(60_000);
  expect((await provider.agenda(now)).ok).toBe(true);
});

test.each([[128, 64], [64, 32]])('painel real em %i×%i exibe agenda, resultado e 20 times com rolagem', async (w, h) => {
  vi.useFakeTimers({ now });
  const fetch = vi.fn(async url => Response.json(url.pathname.endsWith('/standings') ? standings
    : url.searchParams.has('status') ? { matches: [finalMatch] } : agenda));
  const worker = createWorker(fetch);
  const response = await worker.fetch(request(w, h), env);
  const body = await response.text();
  expect(response.status).toBe(200);
  expect(new TextEncoder().encode(body).length).toBeLessThanOrEqual(8192);
  const { telas } = JSON.parse(body);
  expect(telas.filter(screen => screen.id === 'hoje').flatMap(screen => screen.cmds).filter(cmd => cmd[3] === '21:30')).toHaveLength(10);
  const results = telas.find(screen => screen.id === 'resultados').cmds.map(cmd => cmd[3]);
  expect(results).toEqual(expect.arrayContaining(w === 128 ? ['CAP', '2', 'X', '1', 'SAO'] : ['CAP', '2X1', 'SAO']));
  const table = telas.find(screen => screen.id === 'tabela');
  const teams = table.cmds.filter(cmd => cmd[1] === (w === 128 ? 18 : 15)).map(cmd => cmd[3]);
  const corrected = { 1776: 'SAO', 1767: 'GRE', 6684: 'INT', 4287: 'REM', 4241: 'CFC' };
  expect(teams).toEqual(standings.standings[0].table.map(row => corrected[row.team.id] ?? row.team.tla));
  const { area_y, area_h, altura, px_s, pausa_ms } = table.rolagem;
  expect(area_y + area_h).toBe(h);
  expect(table.dur_ms).toBe(2 * pausa_ms + Math.ceil((altura - area_h) * 1000 / px_s));
  await worker.fetch(request(w, h), env);
  expect(fetch.mock.calls.filter(([url]) => url.searchParams.has('status'))).toHaveLength(1);
});

test('resultado exclui o que ficou fora da janela local, ordena e limita a duas páginas em 128×64', async () => {
  vi.useFakeTimers({ now });
  const matches = Array.from({ length: 12 }, (_, index) => ({
    ...finalMatch, id: index + 1, utcDate: `2026-12-02T${String(index + 1).padStart(2, '0')}:00:00Z`,
    score: { fullTime: { home: index, away: 0 } },
  }));
  const fetch = vi.fn(async url => Response.json(url.pathname.endsWith('/standings') ? standings
    : url.searchParams.has('status') ? { matches: [...matches, { ...matches[0], id: 100, utcDate: '2026-11-25T02:59:00Z' }] } : agenda));
  const provider = createFootballData(auth, fetch);
  const results = await provider.results(now);
  expect(results.data.map(match => match.id)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
  const body = await (await createWorker(fetch).fetch(request(128, 64), env)).text();
  expect(new TextEncoder().encode(body).length).toBeLessThanOrEqual(8192);
  const { telas } = JSON.parse(body);
  const pages = telas.filter(screen => screen.id === 'resultados');
  expect(pages).toHaveLength(2);
  expect(pages.map(page => page.cmds.filter(cmd => cmd[0] === 'text' && cmd[1] === 26).map(cmd => cmd[3]))).toEqual([
    ['11', '10', '9', '8', '7'], ['6', '5', '4', '3', '2'],
  ]);
});

test('força simulação quando MODO_SIMULADO=1 e mantém atribuição na raiz', async () => {
  const fetch = vi.fn();
  const worker = createWorker(fetch);
  const response = await worker.fetch(request(128, 64), { ...env, MODO_SIMULADO: '1' });
  expect(response.status).toBe(200);
  expect(fetch).not.toHaveBeenCalled();
  expect(await (await worker.fetch(new Request('http://localhost/'), env)).text()).toContain('Football data provided by the Football-Data.org API');
});
