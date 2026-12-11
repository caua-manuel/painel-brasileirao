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
  /** Só vale com simulado=true. Ausente equivale a true: ciclo de 100 s e consulta de 5 s. */
  simulado_rapido?: boolean;
  /** Só vale com simulado=true. Intervalo de consulta da placa em ms, de 5.000 a 300.000. */
  poll_ms?: number;
}

const optionalFields = ['competicao', 'simulado_rapido', 'poll_ms'];
export const POLL_MS_MIN = 5000;
export const POLL_MS_MAX = 300_000;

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
  const { modo, tela_fixa, brilho, rolagem_px_s, simulado, standby, competicao, simulado_rapido, poll_ms } = fields;
  const validMode = isOneOf(modes, modo);
  const validScreen = isOneOf(fixedScreens, tela_fixa);
  const validBrightness = isInRange(brilho, 5, 100);
  const validScrollSpeed = isInRange(rolagem_px_s, 6, 30);
  const validSimulation = typeof simulado === 'boolean';
  const validStandby = typeof standby === 'boolean';
  const erros = Object.keys(fields)
    .filter(field => !optionalFields.includes(field) && !Object.hasOwn(DEFAULT_CONFIG, field))
    .map(field => `Campo desconhecido: ${field}.`);
  if (Object.hasOwn(fields, 'competicao') && !isCompetitionId(competicao)) erros.push('competicao inválida.');
  if (Object.hasOwn(fields, 'simulado_rapido') && typeof simulado_rapido !== 'boolean') erros.push('simulado_rapido deve ser um booleano.');
  const validPoll = Number.isInteger(poll_ms) && isInRange(poll_ms, POLL_MS_MIN, POLL_MS_MAX);
  if (Object.hasOwn(fields, 'poll_ms') && !validPoll) erros.push(`poll_ms deve ser um inteiro entre ${POLL_MS_MIN} e ${POLL_MS_MAX}.`);

  if (validMode && validScreen && validBrightness && validScrollSpeed && validSimulation && validStandby && !erros.length) {
    return { ok: true, config: { modo, tela_fixa, brilho, rolagem_px_s, simulado, standby,
      ...(isCompetitionId(competicao) ? { competicao } : {}),
      ...(typeof simulado_rapido === 'boolean' ? { simulado_rapido } : {}),
      ...(validPoll ? { poll_ms: poll_ms as number } : {}) } };
  }

  if (!validMode) erros.push(`modo deve ser um de: ${modes.join(', ')}.`);
  if (!validScreen) erros.push(`tela_fixa deve ser uma de: ${fixedScreens.join(', ')}.`);
  if (!validBrightness) erros.push('brilho deve ser um número entre 5 e 100.');
  if (!validScrollSpeed) erros.push('rolagem_px_s deve ser um número entre 6 e 30.');
  if (!validSimulation) erros.push('simulado deve ser um booleano.');
  if (!validStandby) erros.push('standby deve ser um booleano.');
  return { ok: false, erros };
}
