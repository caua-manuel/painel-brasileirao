import { afterEach, expect, test, vi } from 'vitest';
import final2026 from '../../docs/fixtures/football-data-final-2026.json';
import { createWorker } from '../src/index';
import { createFootballData } from '../src/provedores/footballData';
import { createApiFootball } from '../src/provedores/apiFootball';
import { competitions } from '../src/competicoes';
import { fakeKV } from './fake-kv.mjs';

afterEach(() => vi.useRealTimers());

test('agenda vazia recupera a tabela final e os dez resultados mesmo após virar o ano', async () => {
  const now = new Date('2027-01-10T18:00:00Z');
  vi.useFakeTimers({ now });
  const kv = fakeKV();
  await kv.put('football:schedule', JSON.stringify({
    day: '2027-01-10', agendaSlot: 1, dailyRefresh: '2027-01-10',
    agendaAt: now.getTime() - 60_000, resultsAt: now.getTime() - 60_000, standingsAt: now.getTime() - 60_000,
  }));
  const provider = vi.fn(async (url, options) => {
    expect(new Headers(options.headers).get('X-Auth-Token')).toBe('fixture-key');
    expect(options.redirect).toBe('manual');
    if (url.pathname.endsWith('/standings')) {
      expect(url.searchParams.get('season')).toBe('2026');
      return Response.json(final2026.table);
    }
    if (!url.searchParams.has('status')) return Response.json({ matches: [] });
    expect(Object.fromEntries(url.searchParams)).toEqual({
      season: '2026', status: 'FINISHED', dateFrom: '2026-11-25', dateTo: '2026-12-04',
    });
    return Response.json(final2026.results);
  });
  const worker = createWorker(provider);
  const env = { PANEL_KV: kv, FOOTBALL_DATA_TOKEN: ' fixture-key\r\n' };
  await worker.scheduled({ scheduledTime: now.getTime() }, env);
  const schedule = JSON.parse(await kv.get('football:schedule'));
  expect(schedule).toMatchObject({ agendaFailed: false, resultsFailed: false, standingsFailed: false,
    seasonEnd: '2026-12-02' });
  expect(JSON.parse(await kv.get('football:agenda'))).toEqual([]);
  expect(JSON.parse(await kv.get('football:results'))).toHaveLength(10);
  expect(JSON.parse(await kv.get('football:standings'))).toHaveLength(20);
  for (const [width, height] of [[128, 64], [64, 32]]) {
    const response = await worker.fetch(new Request(`https://local/painel?w=${width}&h=${height}`), env);
    const body = await response.text();
    const { modo, telas } = JSON.parse(body);
    expect(new TextEncoder().encode(body).length).toBeLessThanOrEqual(8192);
    expect(modo).toBe('sem_jogo');
    expect(telas.find(screen => screen.id === 'tabela').cmds.map(command => command[3]))
      .toEqual(expect.arrayContaining(['FLA', width === 128 ? ' 82' : '82']));
    expect(telas.filter(screen => screen.id === 'resultados')).toHaveLength(width === 128 ? 2 : 3);
  }
  await worker.scheduled({ scheduledTime: now.getTime() + 60_000 }, env);
  expect(provider).toHaveBeenCalledTimes(3);
});

test('HTTP 204 é uma agenda vazia válida', async () => {
  const football = createFootballData('fixture-key', async () => new Response(null, { status: 204 }));
  expect(await football.agenda(new Date('2026-12-04T18:00:00Z'))).toEqual({ ok: true, data: [] });
});

test('as duas APIs recebem os cabeçalhos limpos e rejeitam um 302', async () => {
  const response = () => new Response(null, { status: 302, headers: { Location: 'https://example.test/' } });
  const fd = vi.fn(async () => response());
  const af = vi.fn(async () => response());
  const now = new Date('2026-12-04T18:00:00Z');
  expect(await createFootballData(' fd-key\r\n', fd).agenda(now)).toMatchObject({ ok: false, status: 302 });
  expect(await createApiFootball(' af-key\r\n', competitions['la-liga'], af).agenda(now))
    .toMatchObject({ ok: false, status: 302 });
  expect(fd.mock.calls[0][1]).toMatchObject({ redirect: 'manual', headers: { 'X-Auth-Token': 'fd-key' } });
  expect(af.mock.calls[0][1]).toMatchObject({ redirect: 'manual', headers: { 'x-apisports-key': 'af-key' } });
  expect(fd).toHaveBeenCalledTimes(1);
  expect(af).toHaveBeenCalledTimes(1);
});
