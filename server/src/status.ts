import type { MatchStatus } from './types';

const footballDataStatuses: ReadonlyMap<string, MatchStatus> = new Map([
  ['SCHEDULED', 'AGENDADO'], ['TIMED', 'AGENDADO'], ['PAUSED', 'INT'],
  ['FINISHED', 'ENCERRADO'], ['AWARDED', 'ENCERRADO'],
  ['POSTPONED', 'ADIADO'], ['SUSPENDED', 'ADIADO'], ['CANCELLED', 'ADIADO'],
]);

const apiFootballStatuses: ReadonlyMap<string, MatchStatus> = new Map([
  ['NS', 'AGENDADO'], ['TBD', 'AGENDADO'], ['1H', '1T'], ['HT', 'INT'], ['2H', '2T'], ['FT', 'ENCERRADO'],
  ['ET', '2T'], ['BT', 'INT'], ['P', '2T'], ['LIVE', '1T'], ['AET', 'ENCERRADO'], ['PEN', 'ENCERRADO'],
  ['AWD', 'ENCERRADO'], ['WO', 'ENCERRADO'], ['INT', 'ADIADO'],
  ['PST', 'ADIADO'], ['SUSP', 'ADIADO'], ['CANC', 'ADIADO'], ['ABD', 'ADIADO'],
]);

export function footballDataStatus(status: string, minute?: number | null): MatchStatus | undefined {
  if (status === 'IN_PLAY') {
    if (minute == null || !Number.isInteger(minute) || minute < 0) return undefined;
    return minute <= 45 ? '1T' : '2T';
  }
  return footballDataStatuses.get(status);
}

export function apiFootballStatus(status: string): MatchStatus | undefined {
  return apiFootballStatuses.get(status);
}
