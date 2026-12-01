import type { SimulatedMatch } from './simulado';
import type { Color, DrawCommand, DrawList, FontSize, Resolution, Screen } from './types';

const colors = {
  white: '#FFFFFF', gray: '#8C8C8C', green: '#00E050', yellow: '#FFD000',
  gold: '#FFC83C', red: '#FF3030', blue: '#4AA3FF', bar: '#0B2A18',
} as const;
const teams = 'PAL FLA CRU MIR BOT BAH FLU RBB SAO COR CAM GRE INT VAS SAN VIT CEA FOR JUV SPT'.split(' ');
const textWidth = (value: string, size: FontSize = 1) => (value.length * 6 - 1) * size;
const text = (x: number, y: number, value: string | number, color: Color, size: FontSize = 1): DrawCommand =>
  ['text', x, y, String(value).toUpperCase(), color, size];

const brasiliaTime = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset',
});

export function compose(match: SimulatedMatch, [width, height]: Resolution, now: Date): DrawList {
  const wide = width === 128;
  const center = (value: string, size: FontSize = 1) => Math.floor((width - textWidth(value, size)) / 2);
  const header = (title: string, color: Color, right?: string): DrawCommand[] => {
    if (!wide) return [];
    const commands: DrawCommand[] = [['rect', 0, 0, width, 9, colors.bar], text(2, 1, title, color)];
    if (right) commands.push(text(width - 2 - textWidth(right), 1, right, colors.gray));
    return commands;
  };
  const telas: Screen[] = [];

  if (match.goal) {
    const size = wide ? 3 : 2;
    telas.push({ id: 'gol', dur_ms: 3000, piscar: true, cmds: [
      text(center('GOL!', size), wide ? 10 : 2, 'GOL!', colors.yellow, size),
      text(center(match.goal, 2), wide ? 42 : 17, match.goal, colors.white, 2),
    ] });
  }

  if (match.mode === 'ao_vivo') {
    const color = match.status === 'INT' ? colors.yellow : colors.green;
    const minute = match.status === 'INT' ? 'INTERVALO' : `${match.minute}'`;
    const teamSize = wide ? 2 : 1;
    const scoreSize = wide ? 3 : 2;
    const teamY = wide ? 14 : 2;
    const scoreY = wide ? 32 : 9;
    const margin = wide ? 4 : 1;
    const gap = wide ? 12 : 6;
    const homeScore = String(match.homeScore);
    telas.push({ id: 'ao_vivo', dur_ms: 9000, cmds: [
      ...header('AO VIVO', colors.green, 'BRASILEIRAO'),
      text(margin, teamY, match.home, colors.white, teamSize),
      text(width - margin - textWidth(match.away, teamSize), teamY, match.away, colors.white, teamSize),
      text(width / 2 - gap - textWidth(homeScore, scoreSize), scoreY, homeScore, color, scoreSize),
      text(width / 2 - (wide ? 5 : 2), scoreY + (wide ? 7 : 3), 'X', colors.gray, teamSize),
      text(width / 2 + gap, scoreY, match.awayScore, color, scoreSize),
      text(center(minute), wide ? 55 : 24, minute, color),
    ] });
  } else {
    if (match.status === 'AGENDADO') {
      const cmds = wide ? [
        ...header('HOJE', colors.gold), text(2, 11, match.kickoff, colors.gold),
        text(34, 11, match.home, colors.white), text(55, 11, 'X', colors.gray), text(64, 11, match.away, colors.white),
      ] : [text(1, 0, match.kickoff, colors.gold), text(1, 8, `${match.home} X ${match.away}`, colors.white)];
      telas.push({ id: 'hoje', dur_ms: 5000, cmds });
    } else {
      const y = wide ? 11 : 0;
      const cmds = [
        ...header('RESULTADOS', colors.blue),
        text(wide ? 2 : 1, y, match.home, colors.white), text(wide ? 26 : 22, y, match.homeScore, colors.gray),
        text(wide ? 36 : 28, y, 'X', colors.gray), text(wide ? 46 : 34, y, match.awayScore, colors.gray),
        text(wide ? 58 : 41, y, match.away, colors.white),
      ];
      if (wide) cmds.push(text(width - 2 - textWidth('FIM'), y, 'FIM', colors.gray));
      telas.push({ id: 'resultados', dur_ms: 5000, cmds });
    }

    const area_y = wide ? 10 : 0;
    const area_h = height - area_y;
    const rowHeight = wide ? 10 : 8;
    const altura = teams.length * rowHeight;
    const px_s = 14;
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
    telas.push({
      id: 'tabela', dur_ms: 2 * pausa_ms + Math.ceil((altura - area_h) * 1000 / px_s),
      rolagem: { area_y, area_h, altura, px_s, pausa_ms }, fixos: header('TABELA', colors.green, 'PTS   J'), cmds,
    });
  }

  const date = Object.fromEntries(brasiliaTime.formatToParts(now).map(part => [part.type, part.value]));
  return {
    schema: 1,
    gerado_em: `${date.year}-${date.month}-${date.day}T${date.hour}:${date.minute}:${date.second}${date.timeZoneName.slice(3) || '+00:00'}`,
    modo: match.mode,
    proxima_consulta_s: 20,
    telas,
  };
}
