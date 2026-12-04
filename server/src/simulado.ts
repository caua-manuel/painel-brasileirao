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

const cycleSeconds = 120;
const goals = [{ second: 20, home: true }, { second: 68, home: false }, { second: 82, home: true }];

export function simulate(now: Date, competition = defaultCompetition): SimulatedMatch {
  const [home, away] = competition === defaultCompetition ? ['BOT', 'BAH'] : ['MAN', 'VIS'];
  const second = Math.floor(now.getTime() / 1000) % cycleSeconds;
  const scored = goals.filter(goal => second >= goal.second);
  const recent = scored.find(goal => second < goal.second + 3);
  const status = second < 10 ? 'AGENDADO' : second < 55 ? '1T' : second < 60 ? 'INT' : second < 105 ? '2T' : 'ENCERRADO';
  const minute = status === 'AGENDADO' ? 0 : status === '1T' ? second - 9 : status === 'INT' ? 45 : Math.min(90, second - 14);

  return {
    home, away, kickoff: '21:00',
    homeScore: scored.filter(goal => goal.home).length,
    awayScore: scored.filter(goal => !goal.home).length,
    minute, status,
    mode: status === 'AGENDADO' ? 'pre_jogo' : status === 'ENCERRADO' ? 'pos_jogo' : 'ao_vivo',
    goal: recent && (recent.home ? home : away),
  };
}
