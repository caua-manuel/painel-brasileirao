import type { MatchStatus, Mode } from './types';
import { defaultCompetition, type CompetitionId } from './competicoes';

export interface SimulatedMatch {
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  minute: number;
  status: MatchStatus;
  kickoff: string;
  mode: Mode;
  goal?: string;
}

interface Timeline {
  cycle: number;
  /** Início de 1T, INT, 2T e ENCERRADO, em segundos do ciclo. */
  phases: [number, number, number, number];
  goals: { second: number; home: boolean }[];
  goalSeconds: number;
}

// Ciclo normal: 120 s e gol de 3 s. Os snapshots e o MODO_SIMULADO=1 usam este ciclo.
const normal: Timeline = {
  cycle: 120, phases: [10, 55, 60, 105], goalSeconds: 3,
  goals: [{ second: 20, home: true }, { second: 68, home: false }, { second: 82, home: true }],
};

// Ciclo rápido da demonstração (config.simulado_rapido): 100 s. Cada fase dura mais que a consulta de 5 s,
// o gol fica 8 s na resposta e a pausa entre dois gols também passa de 5 s, para a placa ver cada gol.
// De qualquer instante, o próximo gol começa em no máximo 48 s.
export const FAST_POLL_MS = 5000;
const fast: Timeline = {
  cycle: 100, phases: [14, 44, 50, 84], goalSeconds: 8,
  goals: [{ second: 22, home: true }, { second: 58, home: false }, { second: 74, home: true }],
};

function minuteOf(second: number, start: number, end: number, first: number): number {
  return Math.min(first + 44, first + Math.floor((second - start) * 45 / (end - start)));
}

export function simulate(now: Date, competition: CompetitionId = defaultCompetition, rapido = false): SimulatedMatch {
  const timeline = rapido ? fast : normal;
  const [firstHalf, interval, secondHalf, finished] = timeline.phases;
  const [home, away] = competition === defaultCompetition ? ['BOT', 'BAH'] : ['MAN', 'VIS'];
  const second = Math.floor(now.getTime() / 1000) % timeline.cycle;
  const scored = timeline.goals.filter(goal => second >= goal.second);
  const recent = scored.find(goal => second < goal.second + timeline.goalSeconds);
  const status = second < firstHalf ? 'AGENDADO' : second < interval ? '1T' : second < secondHalf ? 'INT'
    : second < finished ? '2T' : 'ENCERRADO';
  const minute = !rapido
    ? (status === 'AGENDADO' ? 0 : status === '1T' ? second - 9 : status === 'INT' ? 45 : Math.min(90, second - 14))
    : status === 'AGENDADO' ? 0 : status === '1T' ? minuteOf(second, firstHalf, interval, 1)
      : status === 'INT' ? 45 : minuteOf(second, secondHalf, finished, 46);
  return {
    home, away, kickoff: '21:00',
    homeScore: scored.filter(goal => goal.home).length,
    awayScore: scored.filter(goal => !goal.home).length,
    minute, status,
    mode: status === 'AGENDADO' ? 'pre_jogo' : status === 'ENCERRADO' ? 'pos_jogo' : 'ao_vivo',
    goal: recent && (recent.home ? home : away),
  };
}
