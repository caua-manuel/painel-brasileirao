import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const local = file => fileURLToPath(new URL(`../${file}`, import.meta.url));
const dashboardFile = local('.painel-admin-token');
const pendingFile = local('.painel-admin-token.next');

function put(name, value) {
  const result = spawnSync(process.execPath, [local('node_modules/wrangler/bin/wrangler.js'), 'secret', 'put', name], {
    cwd: local('.'), input: `${value}\n`, stdio: ['pipe', 'ignore', 'ignore'], timeout: 120_000,
    env: { ...process.env, WRANGLER_LOG: 'none', WRANGLER_WRITE_LOGS: 'false', WRANGLER_SEND_METRICS: 'false' },
  });
  if (result.status !== 0) throw new Error(`Falha ao cadastrar ${name}. Verifique a sessão e as permissões do Wrangler.`);
  console.log(`${name} cadastrado.`);
}

function makePassword(file) {
  writeFileSync(file, `${randomBytes(32).toString('base64url')}\n`, { flag: 'wx', mode: 0o600 });
}

function passwordFrom(file) {
  const password = readFileSync(file, 'utf8').trim();
  if (password.length < 32 || /\s/.test(password)) throw new Error('A senha local deve ter pelo menos 32 caracteres sem espaços.');
  return password;
}

try {
  const action = process.argv[2] ?? 'all';
  if (action === 'rotate-admin') {
    if (!existsSync(pendingFile)) makePassword(pendingFile);
    put('PAINEL_ADMIN_TOKEN', passwordFrom(pendingFile));
    renameSync(pendingFile, dashboardFile);
  } else if (action === 'all' || action === 'providers') {
    const variables = parseEnv(readFileSync(local('.dev.vars'), 'utf8'));
    const names = ['FOOTBALL_DATA_TOKEN', 'API_FOOTBALL_KEY'];
    for (const name of names) {
      if (!variables[name]?.trim() || /\s/.test(variables[name].trim())) throw new Error(`O arquivo .dev.vars precisa conter ${name}.`);
    }
    if (action === 'all') {
      if (!variables.PAINEL_ADMIN_TOKEN && !existsSync(dashboardFile)) makePassword(dashboardFile);
      const admin = variables.PAINEL_ADMIN_TOKEN?.trim() ?? passwordFrom(dashboardFile);
      if (admin.length < 32 || /\s/.test(admin)) throw new Error('A senha local deve ter pelo menos 32 caracteres sem espaços.');
      put('PAINEL_ADMIN_TOKEN', admin);
    }
    for (const name of names) put(name, variables[name].trim());
  } else {
    throw new Error('Use: put-deploy-secrets.mjs [all|providers|rotate-admin].');
  }
} catch (error) {
  if (error.code) console.error('Falha ao acessar os arquivos locais de segredos.');
  else console.error(error.message);
  process.exitCode = 1;
}
