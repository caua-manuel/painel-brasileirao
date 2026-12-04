import { estadoAgora, isTerminal, liveDeadlineMs, minuteMs, postDurationMs, type AgendaState } from './estado';
import { competitionFor, defaultCompetition, type CompetitionId } from './competicoes';
import { parseStored, writeChanged, type PanelKV } from './kv';
import type { Match, Standing } from './match';
import type { World } from './mundo';
import type { FootballData, QueryResult } from './provedores/footballData';
import { nullLiveProvider } from './provedores/live';
import { localDateTime } from './tempo';

function cacheKeys(id = defaultCompetition) {
  const prefix = id === defaultCompetition ? 'football' : `football:${id}`;
  return ['schedule', 'agenda', 'results', 'standings'].map(key => `${prefix}:${key}`);
}
const freshFor = 360 * minuteMs;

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
}

function deadline(match: Match): number {
  return Date.parse(match.utcDate) + liveDeadlineMs;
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

async function cachedQuery<T>(kv: PanelKV, key: string, query: () => Promise<QueryResult<T>>): Promise<boolean> {
  const result = await query();
  if (!result.ok) return false;
  await writeChanged(kv, key, await kv.get(key), result.data);
  return true;
}

export async function refreshPanel(kv: PanelKV, football: FootballData, instant: Date, id?: CompetitionId): Promise<void> {
  const [scheduleKey, agendaKey, resultsKey, standingsKey] = cacheKeys(id);
  const now = instant.getTime();
  const local = localDateTime(instant, competitionFor(id).fuso);
  const day = local.slice(0, 10);
  const slot = Math.floor(Number(local.slice(11, 13)) / 8);
  const [storedSchedule, storedAgenda] = await Promise.all([kv.get(scheduleKey), kv.get(agendaKey)]);
  const previous = parseStored<Schedule>(storedSchedule);
  let schedule: Schedule = previous ?? { day };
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
    };
    matches = [];
  }

  const state = estadoAgora({ matches, completion: schedule.completion }, instant);
  const preGame = state === 'PRE_JOGO' ? matches.find(match => match.status === 'AGENDADO'
    && now >= Date.parse(match.utcDate) - 10 * minuteMs && now < Date.parse(match.utcDate))?.id : undefined;
  const dailyAgenda = state === 'SEM_JOGO' && schedule.day === day && schedule.agendaSlot !== slot;
  const preGameAgenda = preGame !== undefined && schedule.preGame !== preGame;
  const liveDue = state === 'AO_VIVO' && (schedule.livePoll === undefined || now - schedule.livePoll >= 2 * minuteMs);
  const fallback = liveDue && await nullLiveProvider.live() === null;

  const shouldRefreshAgenda = !previous || rollover || dailyAgenda || preGameAgenda || fallback || pastDeadlines.length > 0;
  if (shouldRefreshAgenda) {
    if (schedule.day === day) schedule.agendaSlot = slot;
    if (preGameAgenda) schedule.preGame = preGame;
    if (state === 'AO_VIVO' || pastDeadlines.length) schedule.livePoll = now;
    if (pastDeadlines.length) schedule.checkedDeadlines = [...(schedule.checkedDeadlines ?? []), ...pastDeadlines];
    const agenda = await football.agenda(instant, schedule.day);
    schedule.agendaFailed = !agenda.ok;
    if (agenda.ok) {
      matches = agenda.data;
      schedule.agendaAt = now;
      await writeChanged(kv, agendaKey, storedAgenda, matches);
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
  const dailyRefresh = current === 'SEM_JOGO' && schedule.dailyRefresh !== day;

  if (postRefresh || finalRefresh || dailyRefresh) {
    if (postRefresh) schedule.postSlot = postSlot;
    if (finalRefresh) schedule.finalChecked = true;
    schedule.dailyRefresh = day;
    const [results, standings] = await Promise.all([
      cachedQuery(kv, resultsKey, () => football.results(instant)),
      cachedQuery(kv, standingsKey, football.standings),
    ]);
    schedule.resultsFailed = !results;
    schedule.standingsFailed = !standings;
    if (results) schedule.resultsAt = now;
    if (standings) schedule.standingsAt = now;
  }

  await writeChanged(kv, scheduleKey, storedSchedule, schedule);
}

export async function worldFromCache(kv: PanelKV, instant: Date, id?: CompetitionId): Promise<World> {
  const now = instant.getTime();
  const keys = cacheKeys(id);
  const [rawSchedule, rawAgenda, rawResults, rawStandings] = await Promise.all(keys.map(key => kv.get(key)));
  const schedule = parseStored<Schedule>(rawSchedule);
  const usable = (updatedAt?: number, failed?: boolean) => updatedAt !== undefined && (!failed || now - updatedAt <= freshFor);
  const matches = usable(schedule?.agendaAt, schedule?.agendaFailed)
    ? (parseStored<Match[]>(rawAgenda) ?? []).filter(match => match.date === schedule?.day) : [];
  const state = estadoAgora({ matches, completion: schedule?.completion }, instant);
  const today = localDateTime(instant, competitionFor(id).fuso).slice(0, 10);
  return {
    mode: state.toLowerCase() as World['mode'],
    agenda: matches.filter(match => match.status === 'AGENDADO' && (match.date === today || state === 'AO_VIVO')),
    results: usable(schedule?.resultsAt, schedule?.resultsFailed) ? parseStored<Match[]>(rawResults) ?? [] : [],
    standings: usable(schedule?.standingsAt, schedule?.standingsFailed) ? parseStored<Standing[]>(rawStandings) ?? [] : [],
  };
}
