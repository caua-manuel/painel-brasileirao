import { afterEach, expect, test, vi } from 'vitest';
import matches from '../../docs/fixtures/football-data-matches.json';
import standings from '../../docs/fixtures/football-data-standings.json';
import { DEFAULT_CONFIG, validarConfig } from '../src/config';
import { createWorker } from '../src/index';
import { competitionAbbreviations } from '../src/siglas';
import { fakeKV } from './fake-kv.mjs';

afterEach(() => vi.useRealTimers());

test('siglas de um lote são únicas e independentes da ordem, com exceção local do Coritiba', () => {
  const teams = [{ id: 1779, name: 'SC Corinthians Paulista', tla: 'COR' }, { id: 4241, name: 'Coritiba FBC', tla: 'COR' }, { id: 999, tla: 'COR' }];
  const resolve = competitionAbbreviations('brasileirao', 'fd', teams);
  const reverse = competitionAbbreviations('brasileirao', 'fd', teams.toReversed());
  expect([resolve(1779), resolve(4241)]).toEqual(['COR', 'CFC']);
  expect(new Set(teams.map(team => resolve(team.id))).size).toBe(3);
  expect(teams.map(team => resolve(team.id))).toEqual(teams.map(team => reverse(team.id)));
  expect(competitionAbbreviations('premier-league', 'fd', [teams[1]])(4241)).toBe('COR');
});

test('POST seleciona a competição, separa o cache e converte o horário no fuso ativo', async () => {
  const now = new Date('2026-12-03T00:01:00Z');
  vi.useFakeTimers({ now });
  const env = { PANEL_KV: fakeKV(), PAINEL_ADMIN_TOKEN: 'fixture-admin', FOOTBALL_DATA_TOKEN: 'fixture' };
  const fixture = matches.matches[0];
  const provider = vi.fn(async url => Response.json(url.pathname.endsWith('/standings') ? standings
    : { matches: [{ ...fixture, utcDate: '2026-12-03T00:30:00Z' }] }));
  const worker = createWorker(provider);
  const panel = () => worker.fetch(new Request('http://local/painel?w=128&h=64'), env).then(response => response.json());
  const tick = () => worker.scheduled({ scheduledTime: now.getTime() }, env);
  await tick();
  expect((await panel()).gerado_em).toBe('2026-12-02T21:01:00-03:00');
  const response = await worker.fetch(new Request('http://local/config', {
    method: 'POST', headers: { Authorization: 'Bearer fixture-admin' },
    body: JSON.stringify({ ...DEFAULT_CONFIG, competicao: 'premier-league' }),
  }), env);
  expect(response.status).toBe(200);
  expect((await panel()).telas.flatMap(screen => screen.cmds).map(command => command[3])).not.toContain('21:30');
  await tick();
  const current = await panel();
  expect(current.config.competicao).toBe('premier-league');
  expect(current.gerado_em).toBe('2026-12-03T00:01:00+00:00');
  expect(current.telas.flatMap(screen => screen.cmds).map(command => command[3])).toContain('00:30');
  expect(provider.mock.calls.some(([url]) => url.pathname.includes('/PL/'))).toBe(true);
  expect(validarConfig({ ...DEFAULT_CONFIG, competicao: 'inexistente' }).ok).toBe(false);
});
