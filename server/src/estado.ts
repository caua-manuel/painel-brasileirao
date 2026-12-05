import type { Match } from './match';

export const minuteMs = 60_000;
export const liveDeadlineMs = 210 * minuteMs;
export const postDurationMs = 15 * minuteMs;
export const preGameWindowMs = 120 * minuteMs;
export type State = 'SEM_JOGO' | 'PRE_JOGO' | 'AO_VIVO' | 'POS_JOGO';

export interface AgendaState {
  matches: Match[];
  completion?: { observedAt: number; startAt: number };
}

export function isTerminal(match: Match): boolean {
  return match.status === 'ENCERRADO' || match.status === 'ADIADO';
}

export function estadoAgora(agenda: AgendaState, agora: Date): State {
  const now = agora.getTime();
  const pending = agenda.matches.filter(match => !isTerminal(match));
  if (pending.some(match => {
    const kickoff = Date.parse(match.utcDate);
    return now < kickoff + liveDeadlineMs && (now >= kickoff || match.status !== 'AGENDADO');
  })) return 'AO_VIVO';
  if (pending.some(match => {
    const kickoff = Date.parse(match.utcDate);
    return now > kickoff - preGameWindowMs && now < kickoff;
  })) return 'PRE_JOGO';
  if (!pending.length && agenda.completion && now < agenda.completion.startAt + postDurationMs) return 'POS_JOGO';
  return 'SEM_JOGO';
}

export function intervaloDeConsulta(estado: State, cotaRestante: number, minutosDeJogoRestantes: number): number | null {
  if (estado !== 'AO_VIVO' || cotaRestante <= 0) return null;
  return Math.max(2, Math.ceil(minutosDeJogoRestantes / cotaRestante));
}
