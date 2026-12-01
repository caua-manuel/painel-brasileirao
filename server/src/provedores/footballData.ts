import type { Match, Standing } from '../match';
import { teamAbbreviation } from '../siglas';
import { footballDataStatus } from '../status';
import { brasiliaDateTime } from '../tempo';

function unexpected(): never {
  throw new Error('Resposta da football-data com formato inesperado.');
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return unexpected();
  return value as Record<string, unknown>;
}

function integer(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) return unexpected();
  return value;
}

function team(value: unknown): string {
  return teamAbbreviation(integer(record(value).id));
}

function score(value: unknown): number | null {
  if (value === null) return null;
  const goals = integer(value);
  return goals >= 0 ? goals : unexpected();
}

function normalizeMatch(value: unknown): Match {
  const match = record(value);
  const { utcDate } = match;
  if (typeof utcDate !== 'string' || !utcDate.endsWith('Z') || !Number.isFinite(Date.parse(utcDate))) return unexpected();
  const minute = match.minute == null ? null : integer(match.minute);
  const status = typeof match.status === 'string' && footballDataStatus(match.status, minute);
  if (!status || (minute !== null && minute < 0)) return unexpected();

  const local = brasiliaDateTime(new Date(utcDate));
  const fullTime = record(record(match.score).fullTime);
  const homeScore = score(fullTime.home);
  const awayScore = score(fullTime.away);
  if (status === 'ENCERRADO' && (homeScore === null || awayScore === null)) return unexpected();

  return {
    id: integer(match.id), utcDate, date: local.slice(0, 10), kickoff: local.slice(11, 16), status,
    home: team(match.homeTeam), away: team(match.awayTeam), homeScore, awayScore, minute,
  };
}

function matchesFrom(body: unknown): Match[] {
  const { matches } = record(body);
  if (!Array.isArray(matches)) return unexpected();
  return matches.map(normalizeMatch);
}

function kickoffOrder(a: Match, b: Match): number {
  return Date.parse(a.utcDate) - Date.parse(b.utcDate) || a.id - b.id;
}

export function jogosDaAgenda(body: unknown, date: string): Match[] {
  return matchesFrom(body).filter(match => match.date === date).sort(kickoffOrder);
}

export function resultadosRecentes(body: unknown): Match[] {
  return matchesFrom(body).filter(match => match.status === 'ENCERRADO').sort((a, b) => kickoffOrder(b, a));
}

export function tabela(body: unknown): Standing[] {
  const { standings } = record(body);
  if (!Array.isArray(standings)) return unexpected();
  const { table } = record(standings.find(value => record(value).type === 'TOTAL'));
  if (!Array.isArray(table) || table.length !== 20) return unexpected();

  const rows = table.map(value => {
    const row = record(value);
    return { position: integer(row.position), team: team(row.team), playedGames: integer(row.playedGames), points: integer(row.points) };
  }).sort((a, b) => a.position - b.position);

  if (rows.some((row, index) => row.position !== index + 1) || new Set(rows.map(row => row.team)).size !== rows.length) {
    return unexpected();
  }
  return rows;
}
