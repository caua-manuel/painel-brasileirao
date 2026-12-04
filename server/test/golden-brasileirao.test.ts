import { readFile } from 'node:fs/promises';
import { afterEach, expect, test, vi } from 'vitest';
import matches from '../../docs/fixtures/football-data-matches.json';
import standings from '../../docs/fixtures/football-data-standings.json';
import { createWorker } from '../src/index';

afterEach(() => vi.useRealTimers());

test.each([[128, 64], [64, 32]])('Brasileirão padrão em %i×%i', async (width, height) => {
  vi.useFakeTimers({ now: new Date('2026-12-03T01:00:00Z') });
  const provider: typeof fetch = async input => {
    const url = new URL(String(input));
    if (url.pathname === '/v4/competitions/BSA/standings') return Response.json(standings);
    if (url.pathname === '/v4/competitions/BSA/matches') return Response.json(matches);
    throw new Error(`Consulta sem fixture: ${url.pathname}`);
  };
  const worker = createWorker(provider);
  const response = await worker.fetch(new Request(`http://localhost/painel?w=${width}&h=${height}`), {
    FOOTBALL_DATA_TOKEN: 'fixture',
  });
  expect(response.status).toBe(200);
  const body = await response.text();
  expect(JSON.parse(body).telas.map(({ id }: { id: string }) => id)).toEqual(
    expect.arrayContaining(['hoje', 'tabela']),
  );
  const golden = new URL(`../../docs/fixtures/golden/brasileirao-${width}x${height}.json`, import.meta.url);
  expect(JSON.parse(body)).toEqual(JSON.parse(await readFile(golden, 'utf8')));
});
