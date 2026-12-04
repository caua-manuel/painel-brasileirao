import type { Match, Standing } from '../match';
import { competitionFor } from '../competicoes';
import { competitionAbbreviations, teamAbbreviation } from '../siglas';
import { footballDataStatus } from '../status';
import { brasiliaDateTime, localDateTime, shiftDate } from '../tempo';
import { logProviderFailure, providerErrorMessage } from './diagnostico';

type Competition = ReturnType<typeof competitionFor>;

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

function score(value: unknown): number | null {
  if (value === null) return null;
  const goals = integer(value);
  return goals >= 0 ? goals : unexpected();
}

function normalizeMatch(value: unknown, abbreviate: (id: number) => string, competition?: Competition): Match {
  const match = record(value);
  const { utcDate } = match;
  if (typeof utcDate !== 'string' || !utcDate.endsWith('Z') || !Number.isFinite(Date.parse(utcDate))) return unexpected();
  const minute = match.minute == null ? null : integer(match.minute);
  const status = match.status === 'IN_PLAY' && minute === null ? '1T'
    : typeof match.status === 'string' && footballDataStatus(match.status, minute);
  if (!status || (minute !== null && minute < 0)) return unexpected();

  const local = competition ? localDateTime(new Date(utcDate), competition.fuso) : brasiliaDateTime(new Date(utcDate));
  const fullTime = record(record(match.score).fullTime);
  const homeScore = score(fullTime.home);
  const awayScore = score(fullTime.away);
  if (status === 'ENCERRADO' && (homeScore === null || awayScore === null)) return unexpected();
  const lastUpdated = typeof match.lastUpdated === 'string' && Number.isFinite(Date.parse(match.lastUpdated))
    ? match.lastUpdated : undefined;

  return {
    id: integer(match.id), utcDate, date: local.slice(0, 10), kickoff: local.slice(11, 16), status,
    home: abbreviate(integer(record(match.homeTeam).id)), away: abbreviate(integer(record(match.awayTeam).id)),
    homeScore, awayScore, minute, lastUpdated,
  };
}

function matchesFrom(body: unknown, competition?: Competition): Match[] {
  const { matches } = record(body);
  if (!Array.isArray(matches)) return unexpected();
  const rows = matches.map(record).filter(match => !competition ||
    (record(match.homeTeam).id !== null && record(match.awayTeam).id !== null));
  const abbreviate = competition ? competitionAbbreviations(competition.id, 'fd', rows.flatMap(row => [row.homeTeam, row.awayTeam]))
    : teamAbbreviation;
  return rows.map(row => normalizeMatch(row, abbreviate, competition));
}

function kickoffOrder(a: Match, b: Match): number {
  return Date.parse(a.utcDate) - Date.parse(b.utcDate) || a.id - b.id;
}

export function jogosDaAgenda(body: unknown, date: string, competition?: Competition): Match[] {
  return matchesFrom(body, competition).filter(match => match.date === date).sort(kickoffOrder);
}

export function resultadosRecentes(body: unknown, competition?: Competition): Match[] {
  return matchesFrom(body, competition).filter(match => match.status === 'ENCERRADO').sort((a, b) => kickoffOrder(b, a));
}

export function tabela(body: unknown, competition?: Competition): Standing[] {
  const { standings } = record(body);
  if (!Array.isArray(standings)) return unexpected();
  if (!standings.length) return [];
  const tables = standings.map(record).filter(value => value.type === 'TOTAL')
    .map(value => value.table).filter(Array.isArray);
  if (!competition && tables[0]?.length !== 20) return unexpected();
  const abbreviate = competition ? competitionAbbreviations(competition.id, 'fd', tables.flat().map(row => record(row).team))
    : teamAbbreviation;
  return tables.flatMap(table => {
    const rows = table.map(value => {
    const row = record(value);
      return { position: integer(row.position), team: abbreviate(integer(record(row.team).id)),
        playedGames: integer(row.playedGames), points: integer(row.points) };
    }).sort((a, b) => a.position - b.position);
    if (rows.some((row, index) => row.position !== index + 1) || new Set(rows.map(row => row.team)).size !== rows.length) {
      return unexpected();
    }
    return rows;
  });
}

type QueryError = { ok: false; error: 'rate_limit' | 'http' | 'invalid_body' | 'timeout' | 'network'; status?: number };
export type QueryResult<T> = { ok: true; data: T; seasonEnd?: string } | QueryError;
export interface FootballData {
  agenda(now: Date, today?: string): Promise<QueryResult<Match[]>>;
  results(now: Date, seasonEnd?: string): Promise<QueryResult<Match[]>>;
  standings(): Promise<QueryResult<Standing[]>>;
}

export function createFootballData(auth: string, request: typeof fetch = fetch, competition = competitionFor()): FootballData {
  const token = auth.trim();
  const base = `https://api.football-data.org/v4/competitions/${competition.codigo_fd}/`;
  const season = competition.id === competitionFor().id ? String(competition.temporada) : undefined;
  let starts: number[] = [];
  let retryAt = 0;

  async function query<T>(path: string, params: Record<string, string>, decode: (body: unknown) => T): Promise<QueryResult<T>> {
    const now = Date.now();
    starts = starts.filter(start => now - start < 60_000);
    if (starts.length >= 10 || now < retryAt) return { ok: false, error: 'rate_limit' };
    starts.push(now);

    const url = new URL(path, base);
    url.search = new URLSearchParams(params).toString();
    const operation = path === 'standings' ? 'tabela' : params.status ? 'resultados' : 'agenda';
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<QueryError>(resolve => {
      timer = setTimeout(() => {
        logProviderFailure('football-data', operation, 'timeout', token);
        resolve({ ok: false, error: 'timeout' });
        controller.abort();
      }, 5000);
    });

    async function read(): Promise<QueryResult<T>> {
      let response: Response;
      try {
        // Workers aceita manual e follow. O status 3xx é rejeitado abaixo sem encaminhar o token.
        response = await request(url, { headers: { 'X-Auth-Token': token }, signal: controller.signal, redirect: 'manual' });
      } catch (error) {
        if (!controller.signal.aborted) logProviderFailure('football-data', operation, 'network', token, error);
        return { ok: false, error: 'network' };
      }
      if (response.status === 429) {
        const retryAfter = response.headers.get('Retry-After') ?? response.headers.get('X-RequestCounter-Reset');
        const receivedAt = Date.now();
        retryAt = retryAfter && /^\d+$/.test(retryAfter) ? receivedAt + Number(retryAfter) * 1000
          : Math.max(receivedAt + 60_000, Date.parse(retryAfter ?? '') || 0);
        logProviderFailure('football-data', operation, 'rate_limit', token, await providerErrorMessage(response), 429);
        return { ok: false, error: 'rate_limit', status: 429 };
      }
      if (!response.ok) {
        logProviderFailure('football-data', operation, 'http', token, await providerErrorMessage(response), response.status);
        return { ok: false, error: 'http', status: response.status };
      }
      try {
        if (response.status === 204) return { ok: true, data: decode(path === 'standings' ? { standings: [] } : { matches: [] }) };
        return { ok: true, data: decode(await response.json()) };
      } catch (error) {
        if (!controller.signal.aborted) logProviderFailure('football-data', operation, 'invalid_body', token, error, response.status);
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
    agenda(now: Date, today = localDateTime(now, competition.fuso).slice(0, 10)) {
      const dateFrom = competition.fuso.startsWith('Europe/') ? shiftDate(today, -1) : today;
      return query('matches', { dateFrom, dateTo: shiftDate(today, 2) }, body => jogosDaAgenda(body, today, competition));
    },
    results(now: Date, seasonEnd?: string) {
      const today = localDateTime(now, competition.fuso).slice(0, 10);
      const historical = season !== undefined && seasonEnd !== undefined && today > seasonEnd;
      const lastDay = historical ? seasonEnd : today;
      const firstDay = shiftDate(lastDay, -7);
      const dateFrom = competition.fuso.startsWith('Europe/') ? shiftDate(firstDay, -1) : firstDay;
      const queryParams = { dateFrom, dateTo: shiftDate(lastDay, 2), status: 'FINISHED', ...(historical ? { season } : {}) };
      return query('matches', queryParams, body =>
        resultadosRecentes(body, competition).filter(match => match.date >= firstDay && match.date <= lastDay).slice(0, 10));
    },
    async standings() {
      const result = await query('standings', season ? { season } : {}, body => {
        const rows = tabela(body, competition);
        const metadata = record(body).season;
        const end = metadata && record(metadata).endDate;
        const seasonEnd = typeof end === 'string' && end.startsWith(`${season}-`) && /^\d{4}-\d{2}-\d{2}$/.test(end)
          && Number.isFinite(Date.parse(end)) ? end : undefined;
        return { rows, seasonEnd };
      });
      return result.ok ? { ok: true, data: result.data.rows, seasonEnd: result.data.seasonEnd } : result;
    },
  };
}
