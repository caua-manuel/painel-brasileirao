import { describe, expect, it, vi } from 'vitest';
import { compose } from './compositor';
import worker from './index';
import { simulate } from './simulado';
import type { Resolution } from './types';

const resolutions = [{ resolution: [128, 64] }, { resolution: [64, 32] }] satisfies { resolution: Resolution }[];
const request = (query: string) => new Request(`http://localhost/painel${query}`);

describe('jogo simulado', () => {
  it.each([
    [0, 'AGENDADO', 0, 0, undefined],
    [10, '1T', 0, 0, undefined],
    [20, '1T', 1, 0, 'BOT'],
    [55, 'INT', 1, 0, undefined],
    [68, '2T', 1, 1, 'BAH'],
    [105, 'ENCERRADO', 2, 1, undefined],
  ])('segundo %i: %s', (second, status, homeScore, awayScore, goal) => {
    const now = new Date(second * 1000);
    expect(simulate(now)).toMatchObject({ status, homeScore, awayScore, goal });
    expect(simulate(new Date(now.getTime() + 120_000))).toEqual(simulate(now));
  });
});

describe('compositor', () => {
  it.each(resolutions)('snapshot de gol e ao vivo em $resolution', ({ resolution }) => {
    const now = new Date('2026-12-02T00:00:20Z');
    const list = compose(simulate(now), resolution, now);
    expect(list.gerado_em).toBe('2026-12-01T21:00:20-03:00');
    expect(list.telas.map(screen => screen.id)).toEqual(['gol', 'ao_vivo']);
    expect(list).toMatchSnapshot();
  });

  it.each(resolutions)('limites e rolagem em $resolution', ({ resolution }) => {
    for (let second = 0; second < 120; second++) {
      const now = new Date(second * 1000);
      const list = compose(simulate(now), resolution, now);
      expect(new TextEncoder().encode(JSON.stringify(list)).length).toBeLessThanOrEqual(8 * 1024);
      for (const screen of list.telas) {
        expect(screen.cmds.length + (screen.fixos?.length ?? 0)).toBeLessThanOrEqual(120);
        if (screen.rolagem) {
          const { area_y, area_h, altura, px_s, pausa_ms } = screen.rolagem;
          expect(area_y + area_h).toBe(resolution[1]);
          expect(screen.dur_ms).toBe(2 * pausa_ms + Math.ceil((altura - area_h) * 1000 / px_s));
        }
      }
    }
  });
});

describe('GET /painel', () => {
  it.each(resolutions)('responde 200 com CORS em $resolution', async ({ resolution }) => {
    const [width, height] = resolution;
    const now = new Date('2026-12-02T00:00:20Z');
    vi.useFakeTimers({ now });
    try {
      const response = await worker.fetch(request(`?w=${width}&h=${height}`));
      expect(response.status).toBe(200);
      expect(response.headers.get('access-control-allow-origin')).toBe('*');
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toEqual(compose(simulate(now), resolution, now));
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(['', '?w=96&h=48', '?w=128&h=32', '?w=128.0&h=64'])('responde 400 para %s', async query => {
    const response = await worker.fetch(request(query));
    expect(response.status).toBe(400);
    expect(await response.json()).toHaveProperty('erro');
  });
});
