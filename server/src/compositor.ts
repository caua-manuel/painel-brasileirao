import { DEFAULT_CONFIG, type Config } from './config';
import type { SimulatedMatch } from './simulado';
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

const brasiliaTime = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset',
});

export function compose(match: SimulatedMatch, [width, height]: Resolution, now: Date, config: Config = DEFAULT_CONFIG): DrawList {
  const wide = width === 128;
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

  function liveScreen(): Screen {
    const color = match.status === 'INT' ? colors.yellow : colors.green;
    const minute = match.status === 'INT' ? 'INTERVALO' : `${match.minute}'`;
    const teamSize = wide ? 2 : 1;
    const scoreSize = wide ? 3 : 2;
    const teamY = wide ? 14 : 2;
    const scoreY = wide ? 32 : 9;
    const margin = wide ? 4 : 1;
    const gap = wide ? 12 : 6;
    const homeScore = String(match.homeScore);
    return { id: 'ao_vivo', dur_ms: 9000, cmds: [
      ...header('AO VIVO', colors.green, 'BRASILEIRAO'),
      text(margin, teamY, match.home, colors.white, teamSize),
      text(width - margin - textWidth(match.away, teamSize), teamY, match.away, colors.white, teamSize),
      text(width / 2 - gap - textWidth(homeScore, scoreSize), scoreY, homeScore, color, scoreSize),
      text(width / 2 - (wide ? 5 : 2), scoreY + (wide ? 7 : 3), 'X', colors.gray, teamSize),
      text(width / 2 + gap, scoreY, match.awayScore, color, scoreSize),
      text(center(minute), wide ? 55 : 24, minute, color),
    ] };
  }

  function todayScreen(): Screen {
    if (match.status !== 'AGENDADO') {
      return { id: 'hoje', dur_ms: 5000, cmds: [
        ...header('HOJE', colors.gold), text(2, wide ? 11 : 0, 'SEM JOGO', colors.gray),
      ] };
    }
    const cmds = wide ? [
      ...header('HOJE', colors.gold), text(2, 11, match.kickoff, colors.gold),
      text(34, 11, match.home, colors.white), text(55, 11, 'X', colors.gray), text(64, 11, match.away, colors.white),
    ] : [text(1, 0, match.kickoff, colors.gold), text(1, 8, `${match.home} X ${match.away}`, colors.white)];
    return { id: 'hoje', dur_ms: 5000, cmds };
  }

  function resultsScreen(): Screen {
    const y = wide ? 11 : 0;
    const cmds = [
      ...header('RESULTADOS', colors.blue),
      text(wide ? 2 : 1, y, match.home, colors.white), text(wide ? 26 : 22, y, match.homeScore, colors.gray),
      text(wide ? 36 : 28, y, 'X', colors.gray), text(wide ? 46 : 34, y, match.awayScore, colors.gray),
      text(wide ? 58 : 41, y, match.away, colors.white),
    ];
    if (wide) cmds.push(text(width - 2 - textWidth('FIM'), y, 'FIM', colors.gray));
    return { id: 'resultados', dur_ms: 5000, cmds };
  }

  function tableScreen(): Screen {
    const area_y = wide ? 10 : 0;
    const area_h = height - area_y;
    const rowHeight = wide ? 10 : 8;
    const altura = teams.length * rowHeight;
    const px_s = config.rolagem_px_s;
    const pausa_ms = 2000;
    const cmds = teams.flatMap((team, index) => {
      const y = area_y + index * rowHeight + Math.floor((rowHeight - 7) / 2);
      const color = index < 4 ? colors.green : index >= 16 ? colors.red : colors.white;
      const position = String(index + 1).padStart(2, ' ');
      const points = 72 - index * 3 - Math.max(0, index - 12);
      return wide ? [
        text(2, y, position, color), text(18, y, team, colors.white),
        text(60, y, String(points).padStart(3, ' '), colors.gold), text(100, y, 37, colors.gray),
      ] : [text(1, y, position, color), text(15, y, team, colors.white), text(40, y, points, colors.gold)];
    });
    return {
      id: 'tabela', dur_ms: 2 * pausa_ms + Math.ceil((altura - area_h) * 1000 / px_s),
      rolagem: { area_y, area_h, altura, px_s, pausa_ms }, fixos: header('TABELA', colors.green, 'PTS   J'), cmds,
    };
  }

  function fixedScreen(): Screen | undefined {
    switch (config.tela_fixa) {
      case 'tabela': return tableScreen();
      case 'hoje': return match.status === 'AGENDADO' ? todayScreen() : undefined;
      case 'resultados': return match.status === 'ENCERRADO' ? resultsScreen() : undefined;
    }
  }

  function selectScreens(): Screen[] {
    if (config.standby) return [];
    if (config.modo === 'so_tabela') return [tableScreen()];
    if (config.modo === 'tela_fixa') {
      const screen = fixedScreen();
      if (screen) return [{ ...screen, dur_ms: Math.max(fixedScreenDurationMs, screen.dur_ms) }];
    }

    if (config.modo === 'so_ao_vivo' && match.mode !== 'ao_vivo') return [todayScreen()];
    const telas = match.goal ? [goalScreen(match.goal)] : [];
    if (match.mode === 'ao_vivo') return [...telas, liveScreen()];
    const overview = match.status === 'AGENDADO' ? todayScreen() : resultsScreen();
    return [...telas, overview, tableScreen()];
  }

  const date = Object.fromEntries(brasiliaTime.formatToParts(now).map(part => [part.type, part.value]));
  return {
    schema: 1,
    gerado_em: `${date.year}-${date.month}-${date.day}T${date.hour}:${date.minute}:${date.second}${date.timeZoneName.slice(3) || '+00:00'}`,
    modo: match.mode,
    proxima_consulta_s: 20,
    config,
    telas: selectScreens(),
  };
}
