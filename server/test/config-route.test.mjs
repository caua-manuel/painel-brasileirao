import { expect, test, vi } from 'vitest';
import { DEFAULT_CONFIG } from '../src/config';
import { createWorker } from '../src/index';
import { fakeKV } from './fake-kv.mjs';

const admin = globalThis.crypto.randomUUID();
const wrong = `${admin.slice(0, -1)}${admin.endsWith('a') ? 'b' : 'a'}`;
const base = 'http://localhost';
const post = (token, body = JSON.stringify(DEFAULT_CONFIG)) => new Request(`${base}/config`, {
  method: 'POST', headers: { ...(token && { Authorization: `Bearer ${token}` }), 'Content-Type': 'application/json' }, body,
});
const panel = () => new Request(`${base}/painel?w=128&h=64`);

test.each([[undefined, undefined], [undefined, admin], [wrong, admin], [admin, undefined]])(
  'POST sem autenticação válida retorna 401 e não grava nada', async (provided, configured) => {
    const kv = fakeKV();
    const worker = createWorker(vi.fn());
    const response = await worker.fetch(post(provided, '{'), { PANEL_KV: kv, PAINEL_ADMIN_TOKEN: configured });
    expect(response.status).toBe(401);
    expect(kv.writes).toHaveLength(0);
  },
);

test.each(['{', JSON.stringify({ ...DEFAULT_CONFIG, brilho: 101 }), JSON.stringify({ ...DEFAULT_CONFIG, extra: true })])(
  'POST autenticado com JSON ou configuração inválida retorna 400', async body => {
    const kv = fakeKV();
    const response = await createWorker(vi.fn()).fetch(post(admin, body), { PANEL_KV: kv, PAINEL_ADMIN_TOKEN: admin });
    expect(response.status).toBe(400);
    expect(kv.writes).toHaveLength(0);
  },
);

test('aplica a configuração persistida no GET seguinte mesmo em outro Worker', async () => {
  const kv = fakeKV();
  const fetch = vi.fn();
  const env = { PANEL_KV: kv, PAINEL_ADMIN_TOKEN: admin };
  const worker = createWorker(fetch);
  const config = { ...DEFAULT_CONFIG, modo: 'so_tabela', brilho: 72, rolagem_px_s: 18, simulado: true };
  expect(await (await worker.fetch(panel(), env)).json()).toMatchObject({ config: DEFAULT_CONFIG });
  const saved = await worker.fetch(post(admin, JSON.stringify(config)), env);
  expect(saved.status).toBe(200);
  expect(await saved.json()).toEqual({ config });
  const shown = await (await createWorker(fetch).fetch(panel(), env)).json();
  expect(shown.config).toEqual(config);
  expect(shown.telas.map(({ id, rolagem }) => [id, rolagem?.px_s])).toEqual([['tabela', 18]]);
  expect(fetch).not.toHaveBeenCalled();
});

test('CORS atende preflight de POST com Authorization e Content-Type', async () => {
  const init = { method: 'OPTIONS', headers: {
    Origin: 'https://example.org', 'Access-Control-Request-Method': 'POST',
    'Access-Control-Request-Headers': 'authorization,content-type',
  } };
  const response = await createWorker(vi.fn()).fetch(new Request(`${base}/config`, init));
  expect(response.status).toBe(204);
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST');
  expect(response.headers.get('Access-Control-Allow-Headers')).toMatch(/Authorization, Content-Type/i);
});

test('rejeita gravação quando o Worker ainda não tem binding KV', async () => {
  const response = await createWorker(vi.fn()).fetch(post(admin), { PAINEL_ADMIN_TOKEN: admin });
  expect(response.status).toBe(503);
});
