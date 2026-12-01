import { compose } from './compositor';
import { simulate } from './simulado';
import type { Resolution } from './types';

const cors = { 'Access-Control-Allow-Origin': '*' };

export default {
  fetch(request: Request): Response {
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
    return Response.json(compose(simulate(now), resolution, now), {
      headers: { ...cors, 'Cache-Control': 'no-store' },
    });
  },
};
