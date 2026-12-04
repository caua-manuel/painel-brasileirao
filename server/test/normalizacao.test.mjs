import { expect, test } from 'vitest';
import agenda from '../../docs/fixtures/football-data-matches.json';
import classificacao from '../../docs/fixtures/football-data-standings.json';
import { jogosDaAgenda, resultadosRecentes, tabela } from '../src/provedores/footballData';
import { apiFootballStatus, footballDataStatus } from '../src/status';
import { brasiliaDateTime } from '../src/tempo';
import partida21h from './sinteticos/sintetico-21h.mjs';
import partidaEncerrada from './sinteticos/sintetico-encerrado.mjs';

test.each([
  ['SCHEDULED', undefined, 'AGENDADO'], ['TIMED', undefined, 'AGENDADO'],
  ['IN_PLAY', 45, '1T'], ['PAUSED', undefined, 'INT'], ['IN_PLAY', 46, '2T'],
  ['FINISHED', undefined, 'ENCERRADO'], ['AWARDED', undefined, 'ENCERRADO'],
  ['POSTPONED', undefined, 'ADIADO'], ['SUSPENDED', undefined, 'ADIADO'], ['CANCELLED', undefined, 'ADIADO'],
])('football-data traduz %s (minuto %s) para %s', (status, minute, expected) => {
  expect(footballDataStatus(status, minute)).toBe(expected);
});

test.each([
  ['NS', 'AGENDADO'], ['TBD', 'AGENDADO'], ['1H', '1T'], ['HT', 'INT'], ['2H', '2T'], ['FT', 'ENCERRADO'],
  ['PST', 'ADIADO'], ['SUSP', 'ADIADO'], ['CANC', 'ADIADO'], ['ABD', 'ADIADO'],
])('API-Football traduz %s para %s', (status, expected) => {
  expect(apiFootballStatus(status)).toBe(expected);
});

test('agenda real inclui jogos de 21h30 no dia de Brasília, mesmo após a meia-noite UTC', () => {
  const normalized = jogosDaAgenda(agenda, '2026-12-02');
  expect(normalized).toHaveLength(10);
  expect(normalized.find(match => match.id === 555110)).toMatchObject({
    date: '2026-12-02', kickoff: '21:30', utcDate: '2026-12-03T00:30:00Z', status: 'AGENDADO',
    home: 'CAP', away: 'SAO', homeScore: null, awayScore: null,
  });
  expect(jogosDaAgenda(agenda, '2026-12-03')).toEqual([]);
});

test('jogo às 21h em ponto fica no dia de Brasília anterior à data UTC', () => {
  const source = { matches: [partida21h] };
  expect(jogosDaAgenda(source, '2026-12-02')).toMatchObject([{ kickoff: '21:00', date: '2026-12-02' }]);
  expect(jogosDaAgenda(source, '2026-12-03')).toEqual([]);
  expect(brasiliaDateTime(new Date(partida21h.utcDate))).toBe('2026-12-02T21:00:00-03:00');
});

test('resultados filtram a agenda e preservam o placar final', () => {
  expect(resultadosRecentes(agenda)).toEqual([]);
  const matches = agenda.matches.map(match => match.id === partidaEncerrada.id ? partidaEncerrada : match);
  expect(resultadosRecentes({ matches })).toMatchObject([{ id: 555110, status: 'ENCERRADO', homeScore: 2, awayScore: 1 }]);
});

test('a tabela real tem 20 posições e 20 siglas únicas, com COR e CFC', () => {
  const table = tabela(classificacao);
  expect(table.map(row => row.position)).toEqual(Array.from({ length: 20 }, (_, index) => index + 1));
  expect(new Set(table.map(row => row.team)).size).toBe(20);
  const realRows = classificacao.standings[0].table;
  for (const row of realRows) {
    const corrected = { 1776: 'SAO', 1767: 'GRE', 6684: 'INT', 4287: 'REM', 4241: 'CFC' };
    const expected = corrected[row.team.id] ?? row.team.tla;
    expect(table[row.position - 1]).toEqual({
      position: row.position, team: expected, playedGames: row.playedGames, points: row.points,
    });
  }
});

test('um time sem ID numérico falha mesmo quando o provedor devolve uma sigla', () => {
  const [match] = agenda.matches;
  const [row, ...otherRows] = classificacao.standings[0].table;
  const team = { ...row.team, id: undefined };
  expect(() => jogosDaAgenda({ matches: [{ ...match, homeTeam: team }] }, '2026-12-02')).toThrow('formato inesperado');
  expect(() => tabela({ standings: [{ type: 'TOTAL', table: [{ ...row, team }, ...otherRows] }] })).toThrow('formato inesperado');
});
