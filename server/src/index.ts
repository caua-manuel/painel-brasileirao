import { refreshPanel, worldFromCache } from './agendador';
import { compose } from './compositor';
import { competitionFor, type CompetitionId } from './competicoes';
import { validarConfig, type Config } from './config';
import { isPanelAdmin, readConfig, saveConfig } from './config-storage';
import { createQuota, type QuotaEnv } from './cota';
import type { PanelKV } from './kv';
import type { World } from './mundo';
import { createFootballData, type FootballData, type QueryResult } from './provedores/footballData';
import { createApiFootball } from './provedores/apiFootball';
import { FAST_POLL_MS, simulate, type SimulatedMatch } from './simulado';
import { localDateTime } from './tempo';
import type { Resolution } from './types';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
};
const noStore = { ...cors, 'Cache-Control': 'no-store' };

/** O ciclo rápido só vale com config.simulado=true; simulado_rapido ausente conta como ligado. */
export function fastDemo(config: Config): boolean {
  return config.simulado && config.simulado_rapido !== false;
}

/** Segundos até a próxima consulta. Fora do modo simulado é sempre 20, como no contrato. */
export function pollSeconds(config: Config, simulated: boolean): number {
  if (!simulated) return 20;
  const pollMs = config.poll_ms ?? (fastDemo(config) ? FAST_POLL_MS : 20_000);
  return Math.ceil(pollMs / 1000);
}

export function selectMatch(now: Date, config: Config, loadRealMatch?: (now: Date) => SimulatedMatch): SimulatedMatch {
  return config.simulado || !loadRealMatch ? simulate(now, config.competicao, fastDemo(config)) : loadRealMatch(now);
}

interface Env extends QuotaEnv {
  MODO_SIMULADO?: string;
  FOOTBALL_DATA_TOKEN?: string;
  API_FOOTBALL_KEY?: string;
  PAINEL_ADMIN_TOKEN?: string;
  PANEL_KV?: PanelKV;
}

async function postConfig(request: Request, env: Env): Promise<Response> {
  if (!await isPanelAdmin(request.headers.get('Authorization'), env.PAINEL_ADMIN_TOKEN)) {
    return Response.json({ erro: 'Autenticação de administrador necessária.' }, {
      status: 401, headers: { ...noStore, 'WWW-Authenticate': 'Bearer' },
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ erro: 'Envie um JSON válido.' }, { status: 400, headers: noStore });
  }
  const result = validarConfig(body);
  if (!result.ok) return Response.json({ erro: 'Configuração inválida.', erros: result.erros }, { status: 400, headers: noStore });

  try {
    if (env.PANEL_KV) {
      await saveConfig(env.PANEL_KV, result.config);
      return Response.json({ config: result.config }, { headers: noStore });
    }
  } catch {
    // O cliente recebe o mesmo erro para indisponibilidade do KV e ausência do binding.
  }
  return Response.json({ erro: 'Armazenamento da configuração indisponível.' }, { status: 503, headers: noStore });
}

function daily<T>() {
  let record: { day: string; data?: T } | undefined;
  return async (day: string, query: () => Promise<QueryResult<T>>): Promise<T | undefined> => {
    if (record?.day === day) return record.data;
    const entry = { day, data: undefined as T | undefined };
    record = entry;
    const result = await query();
    if (result.ok) entry.data = result.data;
    return entry.data;
  };
}

function realSource(provider: FootballData, timeZone: string) {
  const results = daily<World['results']>();
  const standings = daily<World['standings']>();
  let seasonEnd: string | undefined;
  return async (now: Date): Promise<World> => {
    const today = localDateTime(now, timeZone).slice(0, 10);
    const [agenda, table] = await Promise.all([
      provider.agenda(now), standings(today, async () => {
        const result = await provider.standings();
        if (result.ok && result.seasonEnd) seasonEnd = result.seasonEnd;
        return result;
      }),
    ]);
    const recent = await results(today, () => provider.results(now, seasonEnd));
    return {
      mode: 'sem_jogo', agenda: agenda.ok ? agenda.data.filter(match => match.status === 'AGENDADO') : [],
      results: recent ?? [], standings: table ?? [],
    };
  };
}

export function createWorker(requestProvider: typeof fetch = fetch) {
  const sources = new Map<string, { token: string; football: FootballData; load: ReturnType<typeof realSource>; kv?: PanelKV }>();
  function footballSource(env: Env, id?: CompetitionId) {
    const competition = competitionFor(id);
    const apiFootball = competition.provedor === 'api-football';
    const token = (apiFootball ? env.API_FOOTBALL_KEY : env.FOOTBALL_DATA_TOKEN)?.trim();
    if (!token || /\s/.test(token)) return undefined;
    let source = sources.get(competition.id);
    if (source?.token !== token || source.kv !== env.PANEL_KV) {
      const quota = apiFootball && env.PANEL_KV ? createQuota(env.PANEL_KV, env) : undefined;
      const football = apiFootball
        ? createApiFootball(token, competition, requestProvider, quota && (() => quota.registrar('api-football')))
        : createFootballData(token, requestProvider, competition);
      source = { token, football, load: realSource(football, competition.fuso), kv: env.PANEL_KV };
      sources.set(competition.id, source);
    }
    return source;
  }

  async function fetchPanel(request: Request, env: Env = {}): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS' && ['/config', '/painel', '/saude'].includes(url.pathname)) {
      return new Response(null, { status: 204, headers: cors });
    }
    if (url.pathname === '/config') {
      if (request.method === 'POST') return postConfig(request, env);
      return new Response(null, { status: 405, headers: { ...cors, Allow: 'POST, OPTIONS' } });
    }
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...cors, Allow: 'GET' } });
    if (url.pathname === '/') return new Response('Football data provided by the Football-Data.org API.', { headers: cors });
    if (url.pathname === '/saude') {
      const now = new Date();
      const kv = env.PANEL_KV;
      const config = await readConfig(kv);
      const competition = competitionFor(config.competicao);
      const [world, quota] = kv ? await Promise.all([
        worldFromCache(kv, now, config.competicao), createQuota(kv, env, () => now).usedToday('api-football'),
      ]) : [undefined, 0];
      const mode = env.MODO_SIMULADO === '1' || config.simulado ? simulate(now, config.competicao, fastDemo(config)).mode : world?.mode ?? 'sem_jogo';
      return Response.json({
        versao: 1, competicao: competition.id, estado: mode.toUpperCase(),
        idade_ultimo_dado_s: world?.dataAt === undefined ? null : Math.max(0, Math.floor((now.getTime() - world.dataAt) / 1000)),
        cota_api_football_hoje: quota,
      }, { headers: noStore });
    }
    if (url.pathname !== '/painel') return new Response(null, { status: 404, headers: cors });

    const width = url.searchParams.get('w');
    const height = url.searchParams.get('h');
    const resolution: Resolution | undefined = width === '128' && height === '64' ? [128, 64]
      : width === '64' && height === '32' ? [64, 32] : undefined;
    if (!resolution) {
      return Response.json({ erro: 'Resolução inválida. Use 128×64 ou 64×32.' }, { status: 400, headers: cors });
    }

    const now = new Date();
    const config = await readConfig(env.PANEL_KV);
    let world: World | SimulatedMatch;
    let simulated = env.MODO_SIMULADO === '1' || config.simulado;
    if (simulated) {
      world = selectMatch(now, config);
    } else if (env.PANEL_KV) {
      world = await worldFromCache(env.PANEL_KV, now, config.competicao);
    } else {
      const provider = footballSource(env, config.competicao);
      if (provider) world = await provider.load(now);
      else { world = selectMatch(now, config); simulated = true; }
    }
    const list = compose(world, resolution, now, config);
    list.proxima_consulta_s = pollSeconds(config, simulated);
    return Response.json(list, { headers: noStore });
  }

  async function scheduled(event: { scheduledTime: number }, env: Env): Promise<void> {
    const { PANEL_KV: kv } = env;
    if (!kv || env.MODO_SIMULADO === '1') return;
    const config = await readConfig(kv);
    const source = footballSource(env, config.competicao);
    if (config.simulado || !source) return;
    const now = new Date(event.scheduledTime);
    const quota = createQuota(kv, env, () => now);
    const key = env.API_FOOTBALL_KEY?.trim();
    const live = key && !/\s/.test(key) ? {
      provider: createApiFootball(key, competitionFor(config.competicao), requestProvider, () => quota.registrar('api-football')),
      remaining: () => quota.remaining('api-football'),
    } : undefined;
    await refreshPanel(kv, source.football, now, config.competicao, live);
  }

  return { fetch: fetchPanel, scheduled };
}

export default createWorker();
