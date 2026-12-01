import agenda from '../../../docs/fixtures/football-data-matches.json';

// Derivado da partida 555110 em football-data-matches.json. Só muda o horário de início.
const partida = agenda.matches.find(match => match.id === 555110);
export default { ...partida, utcDate: '2026-12-03T00:00:00Z' };
