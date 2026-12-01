import { refreshPanel, worldFromCache } from './agendador';
import { compose } from './compositor';
import { DEFAULT_CONFIG, type Config } from './config';
import type { QuotaEnv } from './cota';
import type { PanelKV } from './kv';
import type { World } from './mundo';
import { createFootballData, type FootballData, type QueryResult } from './provedores/footballData';
import { simulate, type SimulatedMatch } from './simulado';
import { brasiliaDateTime } from './tempo';
import type { Resolution } from './types';

const cors = { 'Access-Control-Allow-Origin': '*' };

export function selectMatch(now: Date, config: Config, loadRealMatch?: (now: Date) => SimulatedMatch): SimulatedMatch {
  return config.simulado || !loadRealMatch ? simulate(now) : loadRealMatch(now);
}

interface Env extends QuotaEnv {
  MODO_SIMULADO?: string;
  FOOTBALL_DATA_TOKEN?: string;
  PANEL_KV?: PanelKV;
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

function realSource(provider: FootballData) {
  const results = daily<World['results']>();
  const standings = daily<World['standings']>();
  return async (now: Date): Promise<World> => {
    const today = brasiliaDateTime(now).slice(0, 10);
    const [agenda, recent, table] = await Promise.all([
      provider.agenda(now), results(today, () => provider.results(now)), standings(today, provider.standings),
    ]);
    return {
      mode: 'sem_jogo', agenda: agenda.ok ? agenda.data.filter(match => match.status === 'AGENDADO') : [],
      results: recent ?? [], standings: table ?? [],
    };
  };
}

export function createWorker(requestProvider: typeof fetch = fetch) {
  let real: { token: string; football: FootballData; load: ReturnType<typeof realSource> } | undefined;
  function footballSource(token: string) {
    if (real?.token !== token) {
      const football = createFootballData(token, requestProvider);
      real = { token, football, load: realSource(football) };
    }
    return real;
  }

  async function fetchPanel(request: Request, env: Env = {}): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...cors, Allow: 'GET' } });
    if (url.pathname === '/') return new Response('Football data provided by the Football-Data.org API.');
    if (url.pathname !== '/painel') return new Response(null, { status: 404, headers: cors });

    const width = url.searchParams.get('w');
    const height = url.searchParams.get('h');
    const resolution: Resolution | undefined = width === '128' && height === '64' ? [128, 64]
      : width === '64' && height === '32' ? [64, 32] : undefined;
    if (!resolution) {
      return Response.json({ erro: 'Resolução inválida. Use 128×64 ou 64×32.' }, { status: 400, headers: cors });
    }

    const now = new Date();
    const config = DEFAULT_CONFIG;
    const token = env.FOOTBALL_DATA_TOKEN;
    let world: World | SimulatedMatch;
    if (env.MODO_SIMULADO === '1' || config.simulado) {
      world = selectMatch(now, config);
    } else if (env.PANEL_KV) {
      world = await worldFromCache(env.PANEL_KV, now);
    } else {
      world = token ? await footballSource(token).load(now) : selectMatch(now, config);
    }
    return Response.json(compose(world, resolution, now, config), {
      headers: { ...cors, 'Cache-Control': 'no-store' },
    });
  }

  async function scheduled(event: { scheduledTime: number }, env: Env): Promise<void> {
    const { PANEL_KV: kv, FOOTBALL_DATA_TOKEN: token } = env;
    if (!kv || !token || env.MODO_SIMULADO === '1') return;
    await refreshPanel(kv, footballSource(token).football, new Date(event.scheduledTime));
  }

  return { fetch: fetchPanel, scheduled };
}

export default createWorker();
