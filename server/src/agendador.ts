import { estadoAgora, intervaloDeConsulta, isTerminal, liveDeadlineMs, minuteMs, postDurationMs, preGameWindowMs, type AgendaState } from './estado';
import { competitionFor, defaultCompetition, type CompetitionId } from './competicoes';
import { parseStored, writeChanged, type PanelKV } from './kv';
import type { Match, Standing } from './match';
import type { World } from './mundo';
import type { FootballData, QueryResult } from './provedores/footballData';
import { nullLiveProvider, type LiveProvider } from './provedores/live';
import { localDateTime } from './tempo';

function cacheKeys(id = defaultCompetition) {
  const prefix = id === defaultCompetition ? 'football' : `football:${id}`;
  return ['schedule', 'agenda', 'results', 'standings'].map(key => `${prefix}:${key}`);
}
const retryAfterFailure = 15 * minuteMs;

interface Schedule {
  day: string;
  agendaSlot?: number;
  preGame?: number;
  livePoll?: number;
  checkedDeadlines?: number[];
  completion?: AgendaState['completion'];
  postSlot?: number;
  finalChecked?: boolean;
  dailyRefresh?: string;
  agendaAt?: number;
  resultsAt?: number;
  standingsAt?: number;
  agendaFailed?: boolean;
  resultsFailed?: boolean;
  standingsFailed?: boolean;
  agendaRetryAt?: number;
  dataRetryAt?: number;
  seasonEnd?: string;
  teamCodesVersion?: number;
  live?: { matches: Match[]; delayed: boolean };
  goal?: { team: string; at: number };
}

interface LiveSource {
  provider: LiveProvider;
  remaining(): Promise<number>;
}

const goalWindowMs = 60_000;

function deadline(match: Match): number {
  return Date.parse(match.utcDate) + liveDeadlineMs;
}

function activeMatches(matches: Match[], now: number): Match[] {
  return matches.filter(match => (match.status === '1T' || match.status === 'INT' || match.status === '2T') && now < deadline(match));
}

function goalIn(previous: Match[], current: Match[]): string | undefined {
  const scores = new Map(previous.map(match => [match.id, match]));
  for (const match of current) {
    const before = scores.get(match.id);
    if (!before || before.homeScore === null || before.awayScore === null ||
        match.homeScore === null || match.awayScore === null) continue;
    if (match.homeScore < before.homeScore || match.awayScore < before.awayScore) continue;
    if (match.homeScore > before.homeScore) return match.home;
    if (match.awayScore > before.awayScore) return match.away;
  }
}

function uncheckedDeadlines(matches: Match[], schedule: Schedule, now: number): number[] {
  return matches.filter(match => !isTerminal(match) && now >= deadline(match) && !schedule.checkedDeadlines?.includes(match.id))
    .map(match => match.id);
}

function completionOf(matches: Match[], observedAt: number): AgendaState['completion'] {
  if (!matches.length || !matches.every(isTerminal)) return undefined;
  const updates = matches.map(match => Date.parse(match.lastUpdated ?? ''));
  const startAt = updates.every(Number.isFinite) ? Math.min(observedAt, Math.max(...updates)) : observedAt;
  return { observedAt, startAt };
}

async function cachedQuery<T>(kv: PanelKV, key: string, query: () => Promise<QueryResult<T>>) {
  const result = await query();
  if (!result.ok) return { result, changed: false };
  const previous = await kv.get(key);
  await writeChanged(kv, key, previous, result.data);
  return { result, changed: JSON.stringify(result.data) !== previous };
}

export async function refreshPanel(kv: PanelKV, football: FootballData, instant: Date, id?: CompetitionId, live?: LiveSource): Promise<void> {
  const [scheduleKey, agendaKey, resultsKey, standingsKey] = cacheKeys(id);
  const now = instant.getTime();
  const competition = competitionFor(id);
  const local = localDateTime(instant, competition.fuso);
  const day = local.slice(0, 10);
  const hour = Number(local.slice(11, 13));
  const slot = Math.floor(hour / 8);
  const [storedSchedule, storedAgenda] = await Promise.all([kv.get(scheduleKey), kv.get(agendaKey)]);
  const previous = parseStored<Schedule>(storedSchedule);
  const teamCodesVersion = (id ?? defaultCompetition) === defaultCompetition ? 1 : undefined;
  const refreshTeamCodes = teamCodesVersion !== undefined && previous !== undefined
    && previous.teamCodesVersion !== teamCodesVersion
    && (previous.agendaAt !== undefined || previous.resultsAt !== undefined || previous.standingsAt !== undefined);
  let schedule: Schedule = previous ?? { day };
  const refreshed: Record<string, number> = {};
  let matches = (parseStored<Match[]>(storedAgenda) ?? []).filter(match => match.date === schedule.day);
  const stateBefore = estadoAgora({ matches, completion: schedule.completion }, instant);

  const pastDeadlines = uncheckedDeadlines(matches, schedule, now);
  const awaitingFinalRefresh = schedule.completion && !schedule.finalChecked;
  const rollover = schedule.day !== day && stateBefore !== 'AO_VIVO' && !pastDeadlines.length && !awaitingFinalRefresh;
  if (rollover) {
    schedule = {
      day, dailyRefresh: schedule.dailyRefresh,
      resultsAt: schedule.resultsAt, standingsAt: schedule.standingsAt,
      resultsFailed: schedule.resultsFailed, standingsFailed: schedule.standingsFailed,
      dataRetryAt: schedule.dataRetryAt, seasonEnd: schedule.seasonEnd,
    };
    matches = [];
  }
  if (teamCodesVersion !== undefined) schedule.teamCodesVersion = teamCodesVersion;
  const seasonChanged = schedule.seasonEnd !== undefined && !schedule.seasonEnd.startsWith(`${competition.temporada}-`);
  if (seasonChanged) delete schedule.seasonEnd;

  const state = estadoAgora({ matches, completion: schedule.completion }, instant);
  const preGame = state === 'PRE_JOGO' ? matches.find(match => match.status === 'AGENDADO'
    && now > Date.parse(match.utcDate) - preGameWindowMs && now < Date.parse(match.utcDate))?.id : undefined;
  const agendaRetry = schedule.agendaFailed && now >= (schedule.agendaRetryAt ?? 0);
  const dailyAgenda = state === 'SEM_JOGO' && schedule.day === day && (schedule.agendaSlot !== slot || agendaRetry);
  const preGameAgenda = preGame !== undefined && schedule.preGame !== preGame;
  let fallback = false;
  if (state === 'AO_VIVO') {
    const minutesLeft = Math.ceil((Math.max(now, ...matches.filter(match => !isTerminal(match)).map(deadline)) - now) / minuteMs);
    const remaining = live ? await live.remaining() : 0;
    const interval = intervaloDeConsulta(state, remaining, minutesLeft) ?? 2;
    if (schedule.livePoll === undefined || now - schedule.livePoll >= interval * minuteMs) {
      const response = live && remaining === 0 ? null : await (live?.provider ?? nullLiveProvider).live();
      const active = activeMatches((response ?? []).filter(match => match.date === schedule.day), now);
      fallback = active.length === 0;
      schedule.livePoll = now;
      if (!fallback) {
        const goal = goalIn(schedule.live?.delayed ? [] : schedule.live?.matches ?? [], active);
        if (goal) schedule.goal = { team: goal, at: now };
        schedule.live = { matches: active, delayed: false };
      }
    }
  }

  const shouldRefreshAgenda = !previous || seasonChanged || refreshTeamCodes || rollover || dailyAgenda || preGameAgenda || fallback || pastDeadlines.length > 0;
  if (shouldRefreshAgenda) {
    if (schedule.day === day) schedule.agendaSlot = slot;
    if (preGameAgenda) schedule.preGame = preGame;
    if (state === 'AO_VIVO' || pastDeadlines.length) schedule.livePoll = now;
    if (pastDeadlines.length) schedule.checkedDeadlines = [...(schedule.checkedDeadlines ?? []), ...pastDeadlines];
    const agenda = await football.agenda(instant, schedule.day);
    schedule.agendaFailed = !agenda.ok;
    if (agenda.ok) {
      delete schedule.agendaRetryAt;
      matches = agenda.data;
      refreshed.agenda = matches.length;
      schedule.agendaAt = now;
      await writeChanged(kv, agendaKey, storedAgenda, matches);
    } else schedule.agendaRetryAt = now + retryAfterFailure;
    if (fallback || (!schedule.live && activeMatches(matches, now).length > 0) ||
        (pastDeadlines.length > 0 && schedule.live?.delayed)) {
      const active = activeMatches(matches, now);
      const baseline = schedule.live?.delayed ? schedule.live.matches : [];
      const goal = goalIn(baseline, active);
      if (goal) schedule.goal = { team: goal, at: now };
      if (!agenda.ok && schedule.live) schedule.live.delayed = true;
      else if (active.length) schedule.live = { matches: active, delayed: true };
      else delete schedule.live;
    }
  }

  if (matches.length && matches.every(isTerminal)) {
    schedule.completion ??= completionOf(matches, now);
  } else if (schedule.completion) {
    delete schedule.completion;
    delete schedule.postSlot;
    delete schedule.finalChecked;
  }

  const current = estadoAgora({ matches, completion: schedule.completion }, instant);
  if (shouldRefreshAgenda && current === 'AO_VIVO') schedule.livePoll = now;
  const completion = schedule.completion;
  const postSlot = completion ? Math.floor((now - completion.startAt) / (5 * minuteMs)) : undefined;
  const postRefresh = current === 'POS_JOGO' && postSlot !== schedule.postSlot;
  const finalRefresh = completion && now >= completion.startAt + postDurationMs && !schedule.finalChecked;
  const dataRetry = (schedule.resultsFailed || schedule.standingsFailed) && now >= (schedule.dataRetryAt ?? 0);
  const offSeason = current === 'SEM_JOGO' && schedule.seasonEnd !== undefined && day > schedule.seasonEnd;
  const onTheHour = local.slice(14, 16) === '00';
  const sixHourSlot = onTheHour && hour % 6 === 0;
  const sharedRefresh = refreshTeamCodes || seasonChanged || postRefresh || finalRefresh || (!offSeason && current === 'SEM_JOGO'
    && (schedule.dailyRefresh !== day || dataRetry));
  const tableDue = sharedRefresh || (offSeason && (onTheHour || schedule.standingsAt === undefined && dataRetry));
  const resultsDue = sharedRefresh || (offSeason && (sixHourSlot || schedule.resultsAt === undefined && dataRetry));

  if (tableDue || resultsDue) {
    if (postRefresh) schedule.postSlot = postSlot;
    if (finalRefresh) schedule.finalChecked = true;
    schedule.dailyRefresh = day;
    if (tableDue) {
      const { result, changed } = await cachedQuery(kv, standingsKey, football.standings);
      if (result.ok) {
        if (result.seasonEnd) schedule.seasonEnd = result.seasonEnd;
        // Confirma a tabela no KV a cada 6 h. As demais leituras só gravam mudanças.
        if (!offSeason || sixHourSlot || changed || schedule.standingsFailed || schedule.standingsAt === undefined) {
          schedule.standingsAt = now;
          refreshed.tabela = result.data.length;
        }
      }
      schedule.standingsFailed = !result.ok;
    }
    if (resultsDue) {
      const { result } = await cachedQuery(kv, resultsKey, () => football.results(instant, schedule.seasonEnd));
      if (result.ok) {
        schedule.resultsAt = now;
        refreshed.resultados = result.data.length;
      }
      schedule.resultsFailed = !result.ok;
    }
    if (schedule.resultsFailed || schedule.standingsFailed) schedule.dataRetryAt ??= now + retryAfterFailure;
    else delete schedule.dataRetryAt;
    if (dataRetry && schedule.dataRetryAt) schedule.dataRetryAt = now + retryAfterFailure;
  }

  await writeChanged(kv, scheduleKey, storedSchedule, schedule);
  if (Object.keys(refreshed).length) {
    console.info(JSON.stringify({ event: 'atualizacao_painel', competition: competitionFor(id).id, state: current, ...refreshed }));
  }
}

export async function worldFromCache(kv: PanelKV, instant: Date, id?: CompetitionId): Promise<World> {
  const now = instant.getTime();
  const keys = cacheKeys(id);
  const [rawSchedule, rawAgenda, rawResults, rawStandings] = await Promise.all(keys.map(key => kv.get(key)));
  const schedule = parseStored<Schedule>(rawSchedule);
  const matches = (parseStored<Match[]>(rawAgenda) ?? []).filter(match => match.date === schedule?.day);
  const state = estadoAgora({ matches, completion: schedule?.completion }, instant);
  const today = localDateTime(instant, competitionFor(id).fuso).slice(0, 10);
  const live = state === 'AO_VIVO' ? activeMatches(schedule?.live?.matches ?? [], now) : [];
  const goal = schedule?.goal;
  const dataAt = Math.max(schedule?.agendaAt ?? 0, schedule?.resultsAt ?? 0, schedule?.standingsAt ?? 0);
  return {
    mode: state.toLowerCase() as World['mode'],
    agenda: matches.filter(match => match.status === 'AGENDADO' && (match.date === today || state === 'AO_VIVO')
      && !live.some(active => active.utcDate === match.utcDate && active.home === match.home && active.away === match.away)),
    results: parseStored<Match[]>(rawResults) ?? [],
    standings: parseStored<Standing[]>(rawStandings) ?? [],
    dataAt: dataAt || undefined,
    delayed: Boolean(schedule?.agendaFailed || schedule?.resultsFailed || schedule?.standingsFailed),
    offSeason: state === 'SEM_JOGO' && schedule?.seasonEnd !== undefined && today > schedule.seasonEnd,
    live,
    liveDelayed: schedule?.live?.delayed,
    goal: live.length && goal && now >= goal.at && now - goal.at < goalWindowMs ? goal.team : undefined,
  };
}
