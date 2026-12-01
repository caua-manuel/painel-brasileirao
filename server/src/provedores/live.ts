import type { Match } from '../match';

export interface LiveProvider {
  live(): Promise<Match[] | null>;
}

export const nullLiveProvider: LiveProvider = {
  async live() { return null; },
};
