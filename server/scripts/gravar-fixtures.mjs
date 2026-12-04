import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertSafeFixture, UnsafeFixtureError } from './fixture-safety.mjs';

const defaultRecordingsDir = fileURLToPath(new URL('../.gravacoes/', import.meta.url));
const defaultFixturesDir = fileURLToPath(new URL('../../docs/fixtures/', import.meta.url));
const devVars = fileURLToPath(new URL('../.dev.vars', import.meta.url));
const footballDataBase = 'https://api.football-data.org/v4/competitions/BSA/';
const liveUrl = 'https://v3.football.api-sports.io/fixtures?live=all';
const maxLiveRequests = 20;
const preferredLeagues = [71, 39, 140, 2, 13, 11, 73];
const usage = 'Uso: gravar-fixtures.mjs agenda | ao-vivo [--intervalo SEGUNDOS] [--duracao MINUTOS] [--liga ID|auto] | escolher [--liga ID]';

class CaptureError extends Error {}

function readOptions(args) {
  const [command, ...options] = args;
  if (!['agenda', 'ao-vivo', 'escolher'].includes(command) || (command === 'agenda' && options.length)) {
    throw new CaptureError(usage);
  }

  const values = { '--intervalo': 120, '--duracao': 150, '--liga': 71 };
  const seen = new Set();
  for (let index = 0; index < options.length; index += 2) {
    const [flag, value] = [options[index], options[index + 1]];
    if (flag === '--liga' && value === 'auto' && command === 'ao-vivo' && !seen.has(flag)) {
      seen.add(flag);
      values[flag] = 'auto';
      continue;
    }
    if (!Object.hasOwn(values, flag) || seen.has(flag) || !/^\d+$/.test(value ?? '') ||
        (command === 'escolher' && flag !== '--liga') ||
        Number(value) < 1 || Number(value) > Math.floor(2_147_483_647 / 60_000)) {
      throw new CaptureError(usage);
    }
    seen.add(flag);
    values[flag] = Number(value);
  }
  return { command, intervalMs: values['--intervalo'] * 1000, durationMs: values['--duracao'] * 60_000, league: values['--liga'] };
}

function assertShape(condition) {
  if (!condition) throw new CaptureError('Resposta do provedor ou gravação com formato inesperado.');
}

function pick(record, keys) {
  assertShape(record && typeof record === 'object' && !Array.isArray(record));
  const entries = Object.entries(record).filter(([key]) => keys.includes(key));
  assertShape(entries.every(([, value]) => value === null || ['string', 'number', 'boolean'].includes(typeof value)));
  return Object.fromEntries(entries);
}

function pickTeam(team) {
  const data = pick(team, ['id', 'name', 'shortName', 'tla']);
  assertShape(Number.isInteger(data.id) && typeof data.name === 'string' && data.name.trim());
  return data;
}

function pickScore(score) {
  const data = pick(score, ['home', 'away']);
  assertShape(['home', 'away'].every(side => data[side] === null || Number.isInteger(data[side])));
  return data;
}

function sanitizeMatches(body) {
  assertShape(Array.isArray(body?.matches));
  return {
    competition: { code: 'BSA' },
    matches: body.matches.map(match => {
      const data = pick(match, ['id', 'utcDate', 'status', 'minute']);
      assertShape(Number.isInteger(data.id) && typeof data.status === 'string' &&
        typeof data.utcDate === 'string' && Number.isFinite(Date.parse(data.utcDate)));
      return {
        ...data,
        homeTeam: pickTeam(match.homeTeam),
        awayTeam: pickTeam(match.awayTeam),
        score: { fullTime: pickScore(match.score?.fullTime) },
      };
    }),
  };
}

function sanitizeStandings(body) {
  assertShape(Array.isArray(body?.standings));
  const total = body.standings.find(standing => standing?.type === 'TOTAL');
  assertShape(Array.isArray(total?.table));
  const table = total.table.map(row => {
    const data = pick(row, ['position', 'playedGames', 'points']);
    assertShape(['position', 'playedGames', 'points'].every(key => Number.isInteger(data[key])));
    return { ...data, team: pickTeam(row.team) };
  });
  if (table.length !== 20 || new Set(table.map(row => row.team.id)).size !== 20) {
    throw new CaptureError('A classificação TOTAL precisa ter 20 equipes distintas.');
  }
  return {
    competition: { code: 'BSA' },
    season: pick(body.season, ['id', 'startDate', 'endDate']),
    standings: [{ type: 'TOTAL', table }],
  };
}

function sanitizeLive(body, leagueId) {
  const response = body.response.filter(item => item?.league?.id === leagueId).map(item => {
    const fixture = pick(item.fixture, ['id', 'date']);
    const status = pick(item.fixture?.status, ['short', 'elapsed']);
    assertShape(Number.isInteger(fixture.id) && typeof fixture.date === 'string' &&
      Number.isFinite(Date.parse(fixture.date)) && typeof status.short === 'string' &&
      (status.elapsed === null || Number.isInteger(status.elapsed)));
    return {
      fixture: { ...fixture, status },
      league: pick(item.league, ['id', 'season']),
      teams: { home: pickTeam(item.teams?.home), away: pickTeam(item.teams?.away) },
      goals: pickScore(item.goals),
    };
  });
  return { results: response.length, response };
}

async function readProvider(url, header, secret, provider, timeout = 10_000) {
  let response;
  try {
    response = await fetch(url, { headers: { [header]: secret }, redirect: 'error', signal: AbortSignal.timeout(timeout) });
  } catch {
    throw new CaptureError(`${provider} indisponível ou tempo de consulta esgotado.`);
  }
  if (!response.ok) {
    throw new CaptureError(`${provider} respondeu HTTP ${response.status}. A captura foi interrompida.`);
  }
  const quotaExhausted = ['x-requestsavailable', 'x-ratelimit-requests-remaining', 'x-ratelimit-remaining']
    .some(name => response.headers.get(name)?.trim() === '0');
  try {
    const body = response.status === 204 ? null : await response.json();
    return { body, quotaExhausted, capturedAt: new Date().toISOString() };
  } catch {
    throw new CaptureError(`${provider} não devolveu JSON válido.`);
  }
}

async function writeJson(directory, name, data) {
  await mkdir(directory, { recursive: true });
  const temp = join(directory, `.${randomUUID()}.tmp`);
  try {
    await writeFile(temp, `${JSON.stringify(data, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    await rename(temp, join(directory, name));
  } finally {
    await rm(temp, { force: true });
  }
}

function saveRaw(directory, kind, capturedAt, body) {
  const stamp = capturedAt.replace(/[:.]/g, '-');
  return writeJson(directory, `${kind}-${stamp}-${randomUUID()}.json`, { capturedAt, body });
}

async function recordAgenda({ recordingsDir, fixturesDir, env, secrets }) {
  const key = env.FOOTBALL_DATA_TOKEN?.trim();
  if (!key) throw new CaptureError('Configure FOOTBALL_DATA_TOKEN no ambiente ou em server/.dev.vars.');

  const date = new Date();
  const dateFrom = date.toISOString().slice(0, 10);
  date.setUTCDate(date.getUTCDate() + 8);
  const dateTo = date.toISOString().slice(0, 10);
  const matchesUrl = new URL(`matches?${new URLSearchParams({ dateFrom, dateTo })}`, footballDataBase);
  const standingsUrl = new URL('standings', footballDataBase);

  // Duas chamadas sem paginação, redirecionamento ou repetição automática.
  const matches = await readProvider(matchesUrl, 'X-Auth-Token', key, 'football-data.org');
  if (matches.quotaExhausted) throw new CaptureError('Cota por minuto da football-data.org esgotada.');
  const standings = await readProvider(standingsUrl, 'X-Auth-Token', key, 'football-data.org');
  const fixtures = [
    ['football-data-matches', matches, sanitizeMatches(matches.body), { dateFrom, dateTo }],
    ['football-data-standings', standings, sanitizeStandings(standings.body), {}],
  ];
  for (const [, source, clean] of fixtures) {
    assertSafeFixture(source.body, secrets);
    assertSafeFixture(clean, secrets);
  }
  for (const [name, { capturedAt, body }, clean, metadata] of fixtures) {
    await saveRaw(recordingsDir, name, capturedAt, body);
    await writeJson(fixturesDir, `${name}.json`, { capturedAt, ...metadata, ...clean });
    console.log(`${name}.json gravado.`);
  }
}

async function recordLive({ recordingsDir, env, secrets }, intervalMs, durationMs, leagueId) {
  const key = env.API_FOOTBALL_KEY?.trim();
  if (!key) throw new CaptureError('Configure API_FOOTBALL_KEY no ambiente ou em server/.dev.vars.');

  const deadline = performance.now() + durationMs;
  let calls = 0;
  let captures = 0;
  while (calls < maxLiveRequests && deadline - performance.now() >= 1) {
    const startedAt = performance.now();
    const timeout = Math.max(1, Math.min(10_000, Math.floor(deadline - startedAt)));
    calls++;
    const { body, quotaExhausted, capturedAt } = await readProvider(liveUrl, 'x-apisports-key', key, 'API-Football', timeout);
    if (body !== null) {
      assertShape(body && typeof body.errors === 'object' && body.errors !== null);
      if (Object.keys(body.errors).length) throw new CaptureError('A API-Football informou um erro. A captura foi interrompida.');
      assertShape(Array.isArray(body.response));
    }

    const items = body?.response ?? [];
    if (leagueId === 'auto') {
      const active = items.filter(item => ['1H', 'HT', '2H', 'ET'].includes(item?.fixture?.status?.short));
      const ids = new Set(active.map(item => item?.league?.id).filter(Number.isSafeInteger));
      const selected = preferredLeagues.find(id => ids.has(id)) ?? [...ids][0];
      if (selected !== undefined) {
        leagueId = selected;
        console.log(`Liga selecionada: ${leagueId}.`);
      }
    }
    const response = items.filter(item => item?.league?.id === leagueId);
    if (response.length) {
      const raw = { ...body, results: response.length, response };
      assertSafeFixture(raw, secrets);
      await saveRaw(recordingsDir, 'api-football-live', capturedAt, raw);
      captures++;
      console.log(`Gravação ${captures} salva às ${capturedAt}.`);
    } else {
      console.log(`Nenhum jogo elegível às ${capturedAt}.`);
    }

    const next = startedAt + intervalMs;
    if (quotaExhausted || calls === maxLiveRequests || next >= deadline) break;
    const delay = next - performance.now();
    if (delay > 0) await new Promise(done => setTimeout(done, Math.ceil(delay)));
  }
  console.log(`${calls} consulta(s) à API-Football, ${captures} gravação(ões).`);
}

async function chooseSnapshots({ recordingsDir, fixturesDir, secrets }, leagueId) {
  const phases = new Map([
    ['1t', ['1H']],
    ['intervalo-2t', ['HT', '2H']],
    ['encerrado', ['FT']],
  ]);
  let names;
  try {
    names = await readdir(recordingsDir);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    names = [];
  }

  const snapshots = new Map();
  for (const name of names.filter(name => /^api-football-live-.*\.json$/.test(name)).sort().reverse()) {
    const { capturedAt, body } = JSON.parse(await readFile(join(recordingsDir, name), 'utf8'));
    assertShape(typeof capturedAt === 'string' && Number.isFinite(Date.parse(capturedAt)) && Array.isArray(body?.response));
    const clean = sanitizeLive(body, leagueId);
    for (const [phase, statuses] of phases) {
      if (!snapshots.has(phase) && clean.response.some(item => statuses.includes(item.fixture.status.short))) {
        const snapshot = { capturedAt, ...clean };
        assertSafeFixture(snapshot, secrets);
        snapshots.set(phase, snapshot);
      }
    }
    if (snapshots.size === phases.size) break;
  }

  for (const phase of phases.keys()) {
    if (!snapshots.has(phase)) {
      console.log(`Nenhuma gravação para ${phase}.`);
      continue;
    }
    const prefix = leagueId === 71 ? 'api-football' : `api-football-${leagueId}`;
    const name = `${prefix}-${phase}.json`;
    await writeJson(fixturesDir, name, snapshots.get(phase));
    console.log(`${name} gravado.`);
  }
}

export async function run(args, { recordingsDir = defaultRecordingsDir, fixturesDir = defaultFixturesDir, env = process.env } = {}) {
  const { command, intervalMs, durationMs, league } = readOptions(args);
  const secrets = [env.FOOTBALL_DATA_TOKEN?.trim(), env.API_FOOTBALL_KEY?.trim()].filter(Boolean);
  const context = { recordingsDir, fixturesDir, env, secrets };
  if (command === 'agenda') await recordAgenda(context);
  else if (command === 'ao-vivo') await recordLive(context, intervalMs, durationMs, league);
  else await chooseSnapshots(context, league);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (readOptions(args).command !== 'escolher') {
      try {
        process.loadEnvFile(devVars);
      } catch (error) {
        if (error.code !== 'ENOENT') throw new CaptureError('Não foi possível carregar a configuração local do servidor.');
      }
    }
    await run(args);
  } catch (error) {
    console.error(error instanceof CaptureError || error instanceof UnsafeFixtureError ? error.message : 'Falha ao processar as gravações ou fixtures.');
    process.exitCode = 1;
  }
}
