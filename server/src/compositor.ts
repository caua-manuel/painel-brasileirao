import { DEFAULT_CONFIG, type Config } from './config';
import { competitionFor, defaultCompetition } from './competicoes';
import type { World } from './mundo';
import type { SimulatedMatch } from './simulado';
import { localDateTime } from './tempo';
import type { Color, DrawCommand, DrawList, FontSize, Resolution, Screen } from './types';

const colors = {
  white: '#FFFFFF', gray: '#8C8C8C', green: '#00E050', yellow: '#FFD000',
  gold: '#FFC83C', red: '#FF3030', blue: '#4AA3FF', bar: '#0B2A18',
} as const;
const teams = 'PAL FLA CRU MIR BOT BAH FLU RBB SAO COR CAM GRE INT VAS SAN VIT CEA FOR JUV SPT'.split(' ');
const fixedScreenDurationMs = 60_000;
const textWidth = (value: string, size: FontSize = 1) => (value.length * 6 - 1) * size;
const text = (x: number, y: number, value: string | number, color: Color, size: FontSize = 1): DrawCommand =>
  ['text', x, y, String(value).toUpperCase(), color, size];

const simulatedStandings = teams.map((team, index) => ({
  team, position: index + 1, playedGames: 37, points: 72 - index * 3 - Math.max(0, index - 12),
}));

function simulatedWorld(match: SimulatedMatch, useDefaultTable: boolean): World {
  return {
    mode: match.mode, goal: match.goal,
    live: match.mode === 'ao_vivo' ? [match] : [],
    agenda: match.status === 'AGENDADO' ? [match] : [],
    results: match.status === 'ENCERRADO' ? [match] : [],
    standings: useDefaultTable ? simulatedStandings : [],
  };
}

function pages<T>(rows: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(rows.length / size) }, (_, index) => rows.slice(index * size, (index + 1) * size));
}

export function compose(input: SimulatedMatch | World, [width, height]: Resolution, now: Date, config: Config = DEFAULT_CONFIG): DrawList {
  const competition = competitionFor(config.competicao);
  const world = 'agenda' in input ? input : simulatedWorld(input, competition.id === defaultCompetition);
  const wide = width === 128;
  const resultsDuration = world.offSeason ? 7000 : 5000;
  const center = (value: string, size: FontSize = 1) => Math.floor((width - textWidth(value, size)) / 2);
  const header = (title: string, color: Color, right?: string): DrawCommand[] => {
    if (!wide) return [];
    const commands: DrawCommand[] = [['rect', 0, 0, width, 9, colors.bar], text(2, 1, title, color)];
    if (right) commands.push(text(width - 2 - textWidth(right), 1, right, colors.gray));
    return commands;
  };
  function goalScreen(team: string): Screen {
    const size = wide ? 3 : 2;
    return { id: 'gol', dur_ms: 3000, piscar: true, cmds: [
      text(center('GOL!', size), wide ? 10 : 2, 'GOL!', colors.yellow, size),
      text(center(team, 2), wide ? 42 : 17, team, colors.white, 2),
    ] };
  }

  const liveIndicator = (): DrawCommand[] => world.liveDelayed ? [['rect', width - 2, 0, 2, 2, colors.gold]] : [];

  function liveScreen(match: NonNullable<World['live']>[number]): Screen {
    const color = match.status === 'INT' ? colors.yellow : colors.green;
    const minute = match.status === 'INT' ? 'INTERVALO' : (match.minute === null ? '-' : `${match.minute}'`);
    const teamSize = wide ? 2 : 1;
    const scoreSize = wide ? 3 : 2;
    const teamY = wide ? 14 : 2;
    const scoreY = wide ? 32 : 9;
    const margin = wide ? 4 : 1;
    const gap = wide ? 12 : 6;
    const homeScore = String(match.homeScore ?? '-');
    return { id: 'ao_vivo', dur_ms: 9000, cmds: [
      ...header('AO VIVO', colors.green, competition.titulo),
      text(margin, teamY, match.home, colors.white, teamSize),
      text(width - margin - textWidth(match.away, teamSize), teamY, match.away, colors.white, teamSize),
      text(width / 2 - gap - textWidth(homeScore, scoreSize), scoreY, homeScore, color, scoreSize),
      text(width / 2 - (wide ? 5 : 2), scoreY + (wide ? 7 : 3), 'X', colors.gray, teamSize),
      text(width / 2 + gap, scoreY, match.awayScore ?? '-', color, scoreSize),
      text(center(minute), wide ? 55 : 24, minute, color),
      ...liveIndicator(),
    ] };
  }

  function livePage(matches: NonNullable<World['live']>): Screen {
    const cmds = matches.flatMap((match, index): DrawCommand[] => {
      const y = 11 + index * 10;
      const status = match.status === 'INT' ? 'INT' : String(match.minute ?? '-');
      const color = match.status === 'INT' ? colors.yellow : colors.green;
      const score = `${match.homeScore ?? '-'}X${match.awayScore ?? '-'}`;
      return [text(2, y, match.home, colors.white), text(32, y, score, color), text(66, y, match.away, colors.white),
        text(104, y, status, color)];
    });
    return { id: 'ao_vivo', dur_ms: 6000, cmds: [...header('AO VIVO', colors.green, competition.titulo), ...cmds, ...liveIndicator()] };
  }

  function compactScores(matches: (World['results'][number] & { status?: string })[], id: 'resultados' | 'ao_vivo'): Screen[] {
    const output: Screen[] = [];
    const teamWidth = textWidth('ABC');
    const live = id === 'ao_vivo';
    let y: number = height;
    let screen: Screen | undefined;
    for (const match of matches) {
      const score = `${match.homeScore ?? '-'}X${match.awayScore ?? '-'}`;
      const separateScore = textWidth(score) > width - 2 * (teamWidth + 2);
      const rowHeight = separateScore ? 16 : 8;
      if (!screen || y + rowHeight > height) {
        screen = { id, dur_ms: live ? 6000 : resultsDuration, cmds: live ? liveIndicator() : [] };
        output.push(screen);
        y = 0;
      }
      const color = live ? (match.status === 'INT' ? colors.yellow : colors.green) : colors.gray;
      screen.cmds.push(text(0, y, match.home, colors.white),
        text(center(score), y + (separateScore ? 8 : 0), score, color),
        text(width - teamWidth, y, match.away, colors.white));
      y += rowHeight;
    }
    return output;
  }

  function todayScreen(matches: World['agenda']): Screen {
    if (!matches.length) {
      return { id: 'hoje', dur_ms: 5000, cmds: [
        ...header('HOJE', colors.gold), text(2, wide ? 11 : 0, 'SEM JOGO', colors.gray),
      ] };
    }
    const cmds = [...header('HOJE', colors.gold), ...matches.flatMap((match, index) => {
      const y = wide ? 11 + index * 10 : index * 16;
      return wide ? [
        text(2, y, match.kickoff, colors.gold), text(34, y, match.home, colors.white),
        text(55, y, 'X', colors.gray), text(64, y, match.away, colors.white),
      ] : [text(1, y, match.kickoff, colors.gold), text(1, y + 8, `${match.home} X ${match.away}`, colors.white)];
    })];
    return { id: 'hoje', dur_ms: 5000, cmds };
  }

  function resultsScreen(matches: World['results']): Screen {
    const cmds = [...header('RESULTADOS', colors.blue), ...matches.flatMap((match, index) => {
      const y = 11 + index * 10;
      return [
        text(2, y, match.home, colors.white), text(26, y, match.homeScore ?? '-', colors.gray),
        text(39, y, 'X', colors.gray), text(48, y, match.awayScore ?? '-', colors.gray),
        text(63, y, match.away, colors.white), text(width - 2 - textWidth('FIM'), y, 'FIM', colors.gray),
      ];
    })];
    return { id: 'resultados', dur_ms: resultsDuration, cmds };
  }

  function tableScreen(rows: World['standings']): Screen {
    const area_y = wide ? 10 : 0;
    const rowHeight = wide ? 10 : 8;
    const altura = rows.length * rowHeight;
    const area_h = Math.min(height - area_y, altura);
    const px_s = world.offSeason ? Math.min(10, config.rolagem_px_s) : config.rolagem_px_s;
    const pausa_ms = 2000;
    const relegation = world.standings.length - competition.rebaixados;
    const cmds = rows.flatMap(({ team, position, points, playedGames }, index) => {
      const y = area_y + index * rowHeight + Math.floor((rowHeight - 7) / 2);
      const color = position <= 4 ? colors.green : competition.rebaixados > 0 && position > relegation ? colors.red : colors.white;
      const label = String(position).padStart(2, ' ');
      return wide ? [
        text(2, y, label, color), text(18, y, team, colors.white),
        text(60, y, String(points).padStart(3, ' '), colors.gold), text(100, y, playedGames, colors.gray),
      ] : [text(1, y, label, color), text(15, y, team, colors.white), text(40, y, points, colors.gold)];
    });
    return {
      id: 'tabela', dur_ms: 2 * pausa_ms + Math.ceil((altura - area_h) * 1000 / px_s),
      rolagem: { area_y, area_h, altura, px_s, pausa_ms }, fixos: header('TABELA', colors.green, 'PTS   J'), cmds,
    };
  }

  function fixedScreen(): Screen | undefined {
    switch (config.tela_fixa) {
      case 'tabela': return undefined;
      case 'hoje': return world.agenda.length ? todayScreen(world.agenda.slice(0, wide ? 5 : 2)) : undefined;
      case 'resultados': return resultScreens()[0];
    }
  }

  function resultScreens(): Screen[] {
    return wide ? pages(world.results, 5).map(resultsScreen) : compactScores(world.results, 'resultados');
  }

  function selectScreens(): Screen[] {
    if (config.standby) return [];
    const table = pages(world.standings, 20).map(tableScreen);
    if (config.modo === 'so_tabela') return table;
    if (config.modo === 'tela_fixa') {
      if (config.tela_fixa === 'tabela' && table.length) {
        return table.map(screen => ({ ...screen, dur_ms: Math.max(fixedScreenDurationMs, screen.dur_ms) }));
      }
      const screen = fixedScreen();
      if (screen) return [{ ...screen, dur_ms: Math.max(fixedScreenDurationMs, screen.dur_ms) }];
    }

    const agenda = pages(world.agenda, wide ? 5 : 2).map(todayScreen);
    const live = world.live ?? [];
    if (config.modo === 'so_ao_vivo' && !live.length) return agenda.length ? agenda : [todayScreen([])];
    const telas = world.goal ? [goalScreen(world.goal)] : [];
    if (live.length) {
      const liveScreens = live.length === 1 ? [liveScreen(live[0])]
        : wide ? pages(live, 5).map(livePage) : compactScores(live, 'ao_vivo');
      return [...telas, ...liveScreens, ...agenda];
    }
    const results = resultScreens();
    if (!agenda.length && !results.length) agenda.push(todayScreen([]));
    return [...telas, ...agenda, ...results, ...table];
  }

  const list: DrawList = {
    schema: 1,
    gerado_em: localDateTime(now, competition.fuso),
    modo: world.mode,
    proxima_consulta_s: 20,
    config,
    telas: selectScreens(),
  };
  if (world.delayed && !config.standby) {
    if (!list.telas.length) list.telas.push(todayScreen([]));
    for (const screen of list.telas) {
      const indicator: DrawCommand = ['rect', width - 1, height - 1, 1, 1, colors.gold];
      if (screen.rolagem) screen.fixos = [...(screen.fixos ?? []), indicator];
      else screen.cmds.push(indicator);
    }
  }
  if (competition.id !== defaultCompetition) {
    while (new TextEncoder().encode(JSON.stringify(list)).length > 8192) {
      const ids = list.telas.map(screen => screen.id);
      const results = ids.lastIndexOf('resultados');
      const agenda = ids.lastIndexOf('hoje');
      list.telas.splice(results >= 0 ? results : agenda >= 0 ? agenda : list.telas.length - 1, 1);
    }
  }
  return list;
}
