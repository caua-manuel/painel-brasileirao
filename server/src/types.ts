import type { Config } from './config';

export type Resolution = [width: 128, height: 64] | [width: 64, height: 32];
export type Mode = 'sem_jogo' | 'pre_jogo' | 'ao_vivo' | 'pos_jogo';
export type MatchStatus = 'AGENDADO' | '1T' | 'INT' | '2T' | 'ENCERRADO' | 'ADIADO';
export type ScreenId = 'gol' | 'ao_vivo' | 'hoje' | 'resultados' | 'tabela';
export type Color = `#${string}`;
export type FontSize = 1 | 2 | 3;
export type DrawCommand =
  | ['rect', x: number, y: number, width: number, height: number, color: Color]
  | ['text', x: number, y: number, text: string, color: Color, size: FontSize];

export interface Scroll {
  area_y: number;
  area_h: number;
  altura: number;
  px_s: number;
  pausa_ms: number;
}

export interface Screen {
  id: ScreenId;
  dur_ms: number;
  piscar?: boolean;
  cmds: DrawCommand[];
  rolagem?: Scroll;
  fixos?: DrawCommand[];
}

export interface DrawList {
  schema: 1;
  gerado_em: string;
  modo: Mode;
  proxima_consulta_s: number;
  config: Config;
  telas: Screen[];
}
