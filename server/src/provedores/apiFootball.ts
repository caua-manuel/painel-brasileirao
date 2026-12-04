import type { competitionFor } from '../competicoes';
import type { Match, Standing } from '../match';
import { competitionAbbreviations } from '../siglas';
import { apiFootballStatus } from '../status';
import { localDateTime, shiftDate } from '../tempo';
import type { FootballData, QueryResult } from './footballData';
import type { LiveProvider } from './live';
import { logProviderFailure } from './diagnostico';

type Competition = ReturnType<typeof competitionFor>;
type Team = { id: number; name: string };
interface Fixture {
  fixture: { id: number; date: string; status: { short: string; elapsed: number | null } };
  league: { id: number; season: number };
  teams: { home: Team; away: Team };
  goals: { home: number | null; away: number | null };
}
interface Row { rank: number; team: Team; all: { played: number }; points: number }

export function normalizeFixtures(body: unknown[], competition: Competition): Match[] {
  const rows = (body as Fixture[]).filter(row => row.league.id === competition.liga_id_af);
  const abbreviate = competitionAbbreviations(competition.id, 'af', rows.flatMap(row => [row.teams.home, row.teams.away]));
  return rows.flatMap(({ fixture, teams, goals }) => {
    const status = apiFootballStatus(fixture.status.short);
    const date = new Date(fixture.date);
    const validScore = (score: number | null) => score === null || (Number.isSafeInteger(score) && score >= 0);
    if (!Number.isSafeInteger(fixture.id) || !Number.isFinite(date.getTime()) || !status ||
        !validScore(fixture.status.elapsed) || !validScore(goals.home) || !validScore(goals.away)) {
      throw new Error('Partida inválida.');
    }
    if (teams.home.id === null || teams.away.id === null) return [];
    const local = localDateTime(date, competition.fuso);
    return [{ id: fixture.id, utcDate: date.toISOString(), date: local.slice(0, 10), kickoff: local.slice(11, 16),
      status, home: abbreviate(teams.home.id), away: abbreviate(teams.away.id),
      homeScore: goals.home, awayScore: goals.away, minute: fixture.status.elapsed }];
  }).sort((a, b) => a.utcDate.localeCompare(b.utcDate) || a.id - b.id);
}

export function createApiFootball(key: string, competition: Competition, request: typeof fetch,
  reserve: () => Promise<boolean> = async () => true): FootballData & LiveProvider {
  const token = key.trim();
  const league = String(competition.liga_id_af);
  function params(day: string) {
    // O ano da temporada é o ano em que ela começa.
    return { league, season: String(Math.max(competition.temporada, Number(day.slice(0, 4)))) };
  }

  async function query<T>(path: string, search: Record<string, string>, decode: (rows: unknown[]) => T): Promise<QueryResult<T>> {
    if (!await reserve()) return { ok: false, error: 'rate_limit' };
    const url = new URL(path, 'https://v3.football.api-sports.io/');
    url.search = new URLSearchParams(search).toString();
    const signal = AbortSignal.timeout(5000);
    const operation = search.live ? 'ao_vivo' : path === 'standings' ? 'tabela' : search.from ? 'resultados' : 'agenda';
    try {
      const response = await request(url, { headers: { 'x-apisports-key': token }, signal, redirect: 'manual' });
      if (!response.ok) {
        const kind = response.status === 429 ? 'rate_limit' : 'http';
        logProviderFailure('api-football', operation, kind, token, undefined, response.status);
        return { ok: false, error: kind, status: response.status };
      }
      try {
        if (response.status === 204) return { ok: true, data: decode([]) };
        const body = await response.json();
        if (!body || !Array.isArray(body.response) || !body.errors || Object.keys(body.errors).length) {
          const detail = Object.values(body?.errors ?? {}).filter(value => typeof value === 'string').join('; ');
          logProviderFailure('api-football', operation, 'invalid_body', token, detail, response.status);
          return { ok: false, error: 'invalid_body' };
        }
        return { ok: true, data: decode(body.response) };
      } catch (error) {
        logProviderFailure('api-football', operation, signal.aborted ? 'timeout' : 'invalid_body', token, error, response.status);
        return { ok: false, error: signal.aborted ? 'timeout' : 'invalid_body' };
      }
    } catch (error) {
      logProviderFailure('api-football', operation, signal.aborted ? 'timeout' : 'network', token, error);
      return { ok: false, error: signal.aborted ? 'timeout' : 'network' };
    }
  }

  return {
    async live() {
      const result = await query('fixtures', { live: 'all' }, rows => normalizeFixtures(rows, competition));
      return result.ok ? result.data : null;
    },
    agenda(now, day = localDateTime(now, competition.fuso).slice(0, 10)) {
      return query('fixtures', { ...params(day), date: day, timezone: competition.fuso },
        rows => normalizeFixtures(rows, competition).filter(match => match.date === day));
    },
    results(now) {
      const day = localDateTime(now, competition.fuso).slice(0, 10);
      return query('fixtures', { ...params(day), from: shiftDate(day, -7), to: day, timezone: competition.fuso },
        rows => normalizeFixtures(rows, competition).filter(match => match.status === 'ENCERRADO').reverse().slice(0, 10));
    },
    standings() {
      if (!competition.tabela) return Promise.resolve({ ok: true, data: [] });
      const day = localDateTime(new Date(), competition.fuso).slice(0, 10);
      return query('standings', params(day), data => {
        const entries = data as { league: { standings: Row[][] } }[];
        const groups = entries.flatMap(entry => entry.league.standings);
        const abbreviate = competitionAbbreviations(competition.id, 'af', groups.flat().map(row => row.team));
        return groups.flatMap(group => group.map((row): Standing => {
          if (![row.rank, row.points, row.all.played].every(Number.isSafeInteger)) throw new Error('Classificação inválida.');
          return { position: row.rank, points: row.points, playedGames: row.all.played, team: abbreviate(row.team.id) };
        }));
      });
    },
  };
}
