import { spawnSync } from 'node:child_process';

const base = new URL(process.argv[2]);
if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash) {
  throw new Error('Informe a URL HTTPS base do Worker.');
}

const checks = [
  ['GET', '/painel?w=128&h=64', 200],
  ['GET', '/painel?w=64&h=32', 200],
  ['GET', '/painel?w=96&h=48', 400],
  ['POST', '/config', 401],
];

for (const [method, path, expected] of checks) {
  const url = new URL(path, base);
  const curl = spawnSync(process.platform === 'win32' ? 'curl.exe' : 'curl', [
    '--silent', '--show-error', '--max-time', '15', '--http1.0', '--request', method,
    '--output', process.platform === 'win32' ? 'NUL' : '/dev/null', '--write-out', '%{http_code}', url.href,
  ], { encoding: 'utf8' });
  const status = Number(curl.stdout);
  if (curl.status !== 0 || status !== expected) {
    throw new Error(`${method} ${path}: esperado HTTP ${expected}, recebido ${status || 'erro de conexão'}.`);
  }
  console.log(`${method} ${path} → ${status}`);
}
