import { expect, test } from 'vitest';
import { estadoAgora } from '../src/estado';
import { brasiliaDateTime } from '../src/tempo';

// Agenda sintética com uma partida que atravessa 00h em Brasília e outra mais tarde.
const kickoff = Date.parse('2027-02-07T02:40:00Z');
const later = Date.parse('2027-02-07T21:00:00Z');
const min = 60_000;
const first = { id: 1, home: 'SAO', away: 'FLA', utcDate: new Date(kickoff).toISOString(), status: 'AGENDADO' };
const second = { id: 2, home: 'PAL', away: 'CFC', utcDate: new Date(later).toISOString(), status: 'AGENDADO' };

test('pré-jogo, intervalo e virada de dia de Brasília', () => {
  expect(brasiliaDateTime(new Date(kickoff))).toBe('2027-02-06T23:40:00-03:00');
  expect(brasiliaDateTime(new Date(kickoff + 45 * min))).toBe('2027-02-07T00:25:00-03:00');
  for (const [offset, status, expected] of [
    [-120, 'AGENDADO', 'SEM_JOGO'], [-119, 'AGENDADO', 'PRE_JOGO'],
    [0, '1T', 'AO_VIVO'], [45, 'INT', 'AO_VIVO'], [65, '2T', 'AO_VIVO'],
  ]) {
    expect(estadoAgora({ matches: [{ ...first, status }] }, new Date(kickoff + offset * min))).toBe(expected);
  }
});

test('rodada com horários distintos, adiamento e janela de pós-jogo', () => {
  const done = { ...first, status: 'ENCERRADO' };
  expect(estadoAgora({ matches: [done, second] }, new Date(kickoff + 95 * min))).toBe('SEM_JOGO');
  expect(estadoAgora({ matches: [done, second] }, new Date(later - 45 * min))).toBe('PRE_JOGO');
  expect(estadoAgora({ matches: [done, { ...second, status: 'ADIADO' }] }, new Date(later))).toBe('SEM_JOGO');
  const agenda = { matches: [done], completion: { observedAt: kickoff + 95 * min, startAt: kickoff + 95 * min } };
  expect(estadoAgora(agenda, new Date(kickoff + 109 * min))).toBe('POS_JOGO');
  expect(estadoAgora(agenda, new Date(kickoff + 110 * min))).toBe('SEM_JOGO');
});
