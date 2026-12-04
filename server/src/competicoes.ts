interface Competition {
  id: string;
  nome: string;
  provedor: 'football-data' | 'api-football';
  codigo_fd: string | null;
  liga_id_af: number;
  temporada: number;
  fuso: string;
  titulo: string;
  tabela: boolean;
  rebaixados: number;
}

export const competitions = {
  brasileirao: { id: 'brasileirao', nome: 'Brasileirão Série A', provedor: 'football-data', codigo_fd: 'BSA', liga_id_af: 71, temporada: 2026, fuso: 'America/Sao_Paulo', titulo: 'BRASILEIRAO', tabela: true, rebaixados: 4 },
  libertadores: { id: 'libertadores', nome: 'Libertadores', provedor: 'football-data', codigo_fd: 'CLI', liga_id_af: 13, temporada: 2026, fuso: 'America/Sao_Paulo', titulo: 'LIBERTADORES', tabela: true, rebaixados: 0 },
  'sul-americana': { id: 'sul-americana', nome: 'Sul-Americana', provedor: 'api-football', codigo_fd: null, liga_id_af: 11, temporada: 2026, fuso: 'America/Sao_Paulo', titulo: 'SUL-AMERICANA', tabela: true, rebaixados: 0 },
  'copa-do-brasil': { id: 'copa-do-brasil', nome: 'Copa do Brasil', provedor: 'api-football', codigo_fd: null, liga_id_af: 73, temporada: 2026, fuso: 'America/Sao_Paulo', titulo: 'COPA DO BRASIL', tabela: false, rebaixados: 0 },
  'premier-league': { id: 'premier-league', nome: 'Premier League', provedor: 'football-data', codigo_fd: 'PL', liga_id_af: 39, temporada: 2026, fuso: 'Europe/London', titulo: 'PREMIER', tabela: true, rebaixados: 3 },
  'la-liga': { id: 'la-liga', nome: 'La Liga', provedor: 'football-data', codigo_fd: 'PD', liga_id_af: 140, temporada: 2026, fuso: 'Europe/Madrid', titulo: 'LA LIGA', tabela: true, rebaixados: 3 },
  champions: { id: 'champions', nome: 'Champions League', provedor: 'football-data', codigo_fd: 'CL', liga_id_af: 2, temporada: 2026, fuso: 'Europe/Paris', titulo: 'CHAMPIONS', tabela: true, rebaixados: 0 },
} as const satisfies Record<string, Competition>;

export type CompetitionId = keyof typeof competitions;
export const defaultCompetition: CompetitionId = 'brasileirao';
export function isCompetitionId(value: unknown): value is CompetitionId {
  return typeof value === 'string' && Object.hasOwn(competitions, value);
}
export function competitionFor(id?: CompetitionId): Competition {
  return competitions[id ?? defaultCompetition];
}
