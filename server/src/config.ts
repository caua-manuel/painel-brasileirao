import { isCompetitionId, type CompetitionId } from './competicoes';

const modes = ['auto', 'so_ao_vivo', 'so_tabela', 'tela_fixa'] as const;
const fixedScreens = ['hoje', 'resultados', 'tabela'] as const;

export interface Config {
  modo: typeof modes[number];
  tela_fixa: typeof fixedScreens[number];
  brilho: number;
  rolagem_px_s: number;
  simulado: boolean;
  standby: boolean;
  competicao?: CompetitionId;
}

export const DEFAULT_CONFIG: Readonly<Config> = Object.freeze({
  modo: 'auto',
  tela_fixa: 'tabela',
  brilho: 55,
  rolagem_px_s: 14,
  simulado: false,
  standby: false,
});

type ValidationResult = { ok: true; config: Config } | { ok: false; erros: string[] };

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return values.some(option => option === value);
}

function isInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max;
}

export function validarConfig(entrada: unknown): ValidationResult {
  if (typeof entrada !== 'object' || entrada === null || Array.isArray(entrada)) {
    return { ok: false, erros: ['A configuração deve ser um objeto.'] };
  }

  const fields: Record<string, unknown> = { ...entrada };
  const { modo, tela_fixa, brilho, rolagem_px_s, simulado, standby, competicao } = fields;
  const validMode = isOneOf(modes, modo);
  const validScreen = isOneOf(fixedScreens, tela_fixa);
  const validBrightness = isInRange(brilho, 5, 100);
  const validScrollSpeed = isInRange(rolagem_px_s, 6, 30);
  const validSimulation = typeof simulado === 'boolean';
  const validStandby = typeof standby === 'boolean';
  const erros = Object.keys(fields)
    .filter(field => field !== 'competicao' && !Object.hasOwn(DEFAULT_CONFIG, field))
    .map(field => `Campo desconhecido: ${field}.`);
  if (Object.hasOwn(fields, 'competicao') && !isCompetitionId(competicao)) erros.push('competicao inválida.');

  if (validMode && validScreen && validBrightness && validScrollSpeed && validSimulation && validStandby && !erros.length) {
    return { ok: true, config: { modo, tela_fixa, brilho, rolagem_px_s, simulado, standby,
      ...(isCompetitionId(competicao) ? { competicao } : {}) } };
  }

  if (!validMode) erros.push(`modo deve ser um de: ${modes.join(', ')}.`);
  if (!validScreen) erros.push(`tela_fixa deve ser uma de: ${fixedScreens.join(', ')}.`);
  if (!validBrightness) erros.push('brilho deve ser um número entre 5 e 100.');
  if (!validScrollSpeed) erros.push('rolagem_px_s deve ser um número entre 6 e 30.');
  if (!validSimulation) erros.push('simulado deve ser um booleano.');
  if (!validStandby) erros.push('standby deve ser um booleano.');
  return { ok: false, erros };
}

