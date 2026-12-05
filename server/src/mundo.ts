import type { Match, Standing } from './match';
import type { Mode } from './types';

export interface World {
  mode: Mode;
  agenda: Pick<Match, 'kickoff' | 'home' | 'away'>[];
  results: Pick<Match, 'home' | 'away' | 'homeScore' | 'awayScore'>[];
  standings: Standing[];
  live?: Pick<Match, 'home' | 'away' | 'homeScore' | 'awayScore' | 'minute' | 'status'>[];
  liveDelayed?: boolean;
  delayed?: boolean;
  offSeason?: boolean;
  dataAt?: number;
  goal?: string;
}
