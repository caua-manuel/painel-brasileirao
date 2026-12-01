import type { Match, Standing } from '../match';
import { teamAbbreviation } from '../siglas';
import { footballDataStatus } from '../status';
import { brasiliaDateTime, shiftDate } from '../tempo';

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
  const lastUpdated = typeof match.lastUpdated === 'string' && Number.isFinite(Date.parse(match.lastUpdated))
    ? match.lastUpdated : undefined;

  return {
    id: integer(match.id), utcDate, date: local.slice(0, 10), kickoff: local.slice(11, 16), status,
    home: team(match.homeTeam), away: team(match.awayTeam), homeScore, awayScore, minute, lastUpdated,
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

type QueryError = { ok: false; error: 'rate_limit' | 'http' | 'invalid_body' | 'timeout' | 'network'; status?: number };
export type QueryResult<T> = { ok: true; data: T } | QueryError;
export type FootballData = ReturnType<typeof createFootballData>;

export function createFootballData(auth: string, request: typeof fetch = fetch) {
  const base = 'https://api.football-data.org/v4/competitions/BSA/';
  let starts: number[] = [];
  let retryAt = 0;

  async function query<T>(path: string, params: Record<string, string>, decode: (body: unknown) => T): Promise<QueryResult<T>> {
    const now = Date.now();
    starts = starts.filter(start => now - start < 60_000);
    if (starts.length >= 10 || now < retryAt) return { ok: false, error: 'rate_limit' };
    starts.push(now);

    const url = new URL(path, base);
    url.search = new URLSearchParams(params).toString();
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<QueryError>(resolve => {
      timer = setTimeout(() => {
        resolve({ ok: false, error: 'timeout' });
        controller.abort();
      }, 5000);
    });

    async function read(): Promise<QueryResult<T>> {
      let response: Response;
      try {
        response = await request(url, { headers: { 'X-Auth-Token': auth }, signal: controller.signal, redirect: 'error' });
      } catch {
        return { ok: false, error: 'network' };
      }
      if (response.status === 429) {
        const retryAfter = response.headers.get('Retry-After') ?? response.headers.get('X-RequestCounter-Reset');
        const receivedAt = Date.now();
        retryAt = retryAfter && /^\d+$/.test(retryAfter) ? receivedAt + Number(retryAfter) * 1000
          : Math.max(receivedAt + 60_000, Date.parse(retryAfter ?? '') || 0);
        return { ok: false, error: 'rate_limit', status: 429 };
      }
      if (!response.ok) return { ok: false, error: 'http', status: response.status };
      try {
        return { ok: true, data: decode(await response.json()) };
      } catch {
        return { ok: false, error: 'invalid_body' };
      }
    }

    try {
      return await Promise.race([timeout, read()]);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    agenda(now: Date, today = brasiliaDateTime(now).slice(0, 10)) {
      return query('matches', { dateFrom: today, dateTo: shiftDate(today, 2) }, body => jogosDaAgenda(body, today));
    },
    results(now: Date) {
      const today = brasiliaDateTime(now).slice(0, 10);
      const firstDay = shiftDate(today, -7);
      return query('matches', { dateFrom: firstDay, dateTo: shiftDate(today, 2), status: 'FINISHED' }, body =>
        resultadosRecentes(body).filter(match => match.date >= firstDay && match.date <= today).slice(0, 10));
    },
    standings() {
      return query('standings', {}, tabela);
    },
  };
}
