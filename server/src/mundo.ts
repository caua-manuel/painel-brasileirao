import type { Match, Standing } from './match';
import type { Mode } from './types';
import type { SimulatedMatch } from './simulado';

export interface World {
  mode: Mode;
  agenda: Pick<Match, 'kickoff' | 'home' | 'away'>[];
  results: Pick<Match, 'home' | 'away' | 'homeScore' | 'awayScore'>[];
  standings: Standing[];
  live?: SimulatedMatch;
  goal?: string;
}
