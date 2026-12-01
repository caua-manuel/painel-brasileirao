import agenda from '../../../docs/fixtures/football-data-matches.json';

// Derivado da partida 555110 em football-data-matches.json. Só mudam o status e o placar.
const partida = agenda.matches.find(match => match.id === 555110);
export default {
  ...partida,
  status: 'FINISHED',
  score: { ...partida.score, fullTime: { home: 2, away: 1 } },
};
