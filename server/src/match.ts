import type { MatchStatus } from './types';

export interface Match {
  id: number;
  utcDate: string;
  date: string;
  kickoff: string;
  status: MatchStatus;
  home: string;
  away: string;
  homeScore: number | null;
  awayScore: number | null;
  minute: number | null;
  lastUpdated?: string;
}

export interface Standing {
  position: number;
  team: string;
  playedGames: number;
  points: number;
}
