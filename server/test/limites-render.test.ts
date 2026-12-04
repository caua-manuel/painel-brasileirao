import { expect, test } from 'vitest';
import agenda from '../../docs/fixtures/football-data-matches.json';
import final2026 from '../../docs/fixtures/football-data-final-2026.json';
import live2026 from '../../docs/fixtures/api-football-140-1t.json';
import interval2026 from '../../docs/fixtures/api-football-140-intervalo-2t.json';
import { compose } from '../src/compositor';
import { competitions } from '../src/competicoes';
import { DEFAULT_CONFIG } from '../src/config';
import { normalizeFixtures } from '../src/provedores/apiFootball';
import { jogosDaAgenda, resultadosRecentes, tabela } from '../src/provedores/footballData';
import { competitionAbbreviations } from '../src/siglas';
import type { DrawCommand, Resolution, Screen } from '../src/types';
import type { World } from '../src/mundo';

function box(command: DrawCommand) {
  const [, x, y] = command;
  const [width, height] = command[0] === 'text'
    ? [(6 * command[3].length - 1) * command[5], 7 * command[5]] : [command[3], command[4]];
  return { x, y, right: x + width, bottom: y + height };
}

function assertBounds(screen: Screen, [width, height]: Resolution, minGap = 0) {
  const layers = [
    { cmds: screen.cmds, bottom: screen.rolagem ? screen.rolagem.area_y + screen.rolagem.altura : height },
    { cmds: screen.fixos ?? [], bottom: height },
  ];
  for (const { cmds, bottom } of layers) {
    for (const command of cmds) {
      const bounds = box(command);
      const detail = `${screen.id} ${width}×${height} ${JSON.stringify(command)}`;
      expect(bounds.x, detail).toBeGreaterThanOrEqual(0);
      expect(bounds.y, detail).toBeGreaterThanOrEqual(0);
      expect(bounds.right, detail).toBeLessThanOrEqual(width);
      expect(bounds.bottom, detail).toBeLessThanOrEqual(bottom);
    }
    const texts = cmds.filter(command => command[0] === 'text');
    for (const [index, first] of texts.entries()) {
      const a = box(first);
      for (const second of texts.slice(index + 1)) {
        const b = box(second);
        if (a.y >= b.bottom || b.y >= a.bottom) continue;
        const gap = Math.max(a.x, b.x) - Math.min(a.right, b.right);
        expect(gap, `${screen.id} ${JSON.stringify(first)} e ${JSON.stringify(second)}`).toBeGreaterThanOrEqual(minGap);
      }
    }
  }
}

const world: World = {
  mode: 'sem_jogo', agenda: jogosDaAgenda(agenda, '2026-12-02'),
  results: resultadosRecentes(final2026.results), standings: tabela(final2026.table),
};
const resolutions: Resolution[] = [[128, 64], [64, 32]];

test.each(resolutions.map(resolution => ({ resolution })))('limites de todas as telas com fixtures reais em $resolution', ({ resolution }) => {
  const now = new Date('2026-12-04T21:00:00Z');
  const live = normalizeFixtures(live2026.response, competitions['la-liga']);
  const interval = normalizeFixtures(interval2026.response, competitions['la-liga']);
  const spanish = { ...DEFAULT_CONFIG, competicao: 'la-liga' as const };
  const screens = [
    ...compose(world, resolution, now).telas,
    ...compose({ ...world, mode: 'ao_vivo', live, goal: live[0].home }, resolution, now, spanish).telas,
    ...compose({ ...world, mode: 'ao_vivo', live: [...live, ...interval], liveDelayed: true }, resolution, now, spanish).telas,
    ...compose({ ...world, mode: 'ao_vivo', live: interval, liveDelayed: true }, resolution, now, spanish).telas,
  ];
  expect([...new Set(screens.map(screen => screen.id))].sort()).toEqual(['ao_vivo', 'gol', 'hoje', 'resultados', 'tabela']);
  for (const screen of screens) assertBounds(screen, resolution, resolution[0] === 64 ? 2 : 0);

  if (resolution[0] === 64) {
    const results = screens.filter(screen => screen.id === 'resultados');
    expect(results.map(screen => screen.cmds.length)).toEqual([12, 12, 6]);
    expect(results[0].cmds.slice(0, 3).map(cmd => [cmd[3], cmd[5]])).toEqual([['VAS', 1], ['3X0', 1], ['VIT', 1]]);
  }
});

test('placar de dois dígitos dos dois lados usa outra linha sem cortar siglas', () => {
  const sample = world.results[0];
  const { telas } = compose({ ...world, agenda: [], results: [{ ...sample, homeScore: 10, awayScore: 12 }, ...world.results] },
    [64, 32], new Date('2026-12-04T21:00:00Z'));
  const pages = telas.filter(screen => screen.id === 'resultados');
  expect(pages[0].cmds.slice(0, 3).map(command => [command[2], command[3]])).toEqual([
    [0, sample.home], [8, '10X12'], [0, sample.away],
  ]);
  for (const screen of pages) assertBounds(screen, [64, 32], 2);
});

test('as vinte equipes reais têm códigos reconhecíveis e sem colisão', () => {
  const teams = final2026.table.standings[0].table.map(row => row.team);
  const code = competitionAbbreviations('brasileirao', 'fd', teams);
  expect(teams.map(team => code(team.id))).toEqual(
    ['FLA', 'PAL', 'CRU', 'FLU', 'BAH', 'CAP', 'SAN', 'RBB', 'VAS', 'CAM', 'SAO', 'COR', 'CFC', 'GRE', 'MIR', 'VIT', 'BOT', 'INT', 'REM', 'CHA'],
  );
  expect(new Set(teams.map(team => code(team.id))).size).toBe(20);
  expect(Object.fromEntries([1776, 4241, 1779, 1766, 1768].map(id => [id, code(id)])))
    .toEqual({ 1776: 'SAO', 4241: 'CFC', 1779: 'COR', 1766: 'CAM', 1768: 'CAP' });
  expect(competitionAbbreviations('brasileirao', 'fd', [{ id: 9000, name: 'São Paulo Futebol Clube', tla: 'PAU' }])(9000)).toBe('SAO');
});
