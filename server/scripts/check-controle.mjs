// Teste de integração do POST /config contra o Worker publicado, sem expor a senha de administrador.
//
//   node scripts/check-controle.mjs [url-base] [--demo]
//
// A senha vem só de PAINEL_ADMIN_TOKEN em server/.dev.vars (arquivo ignorado pelo Git). Ela nunca é
// impressa, nem em erros. Sem esse arquivo ou sem a variável, o script valida só o que não exige
// credencial (401 sem senha ou com senha errada, 400 na resolução inválida, preflight CORS).
// Com a senha: confirma 400 para um corpo inválido (nada é gravado). Com --demo, além disso, liga o
// modo simulado, confere que /saude e /painel mudam e, no fim, sempre devolve o Worker ao modo real.
import { existsSync, readFileSync } from 'node:fs';

const PRODUCAO = 'https://painel-brasileirao.painel-brasileirao.workers.dev';
const args = process.argv.slice(2);
const demo = args.includes('--demo');
const base = new URL(args.find(arg => !arg.startsWith('--')) ?? PRODUCAO);
if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash) {
  throw new Error('Informe a URL HTTPS base do Worker.');
}

function lerSenha() {
  const arquivo = new URL('../.dev.vars', import.meta.url);
  if (!existsSync(arquivo)) return undefined;
  for (const linha of readFileSync(arquivo, 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*PAINEL_ADMIN_TOKEN\s*=\s*"?([^"\s]*)"?\s*$/);
    if (m && m[1]) return m[1];
  }
  return undefined;
}
const senha = lerSenha();

const falhas = [];
const conferir = (condicao, mensagem) => { if (!condicao) falhas.push(mensagem); return condicao; };

async function pedir(method, path, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const resposta = await fetch(new URL(path, base), {
    method, headers, body, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  const texto = await resposta.text();
  // Nunca imprime cabeçalhos nem o token: só método, caminho e status.
  const rotulo = !token ? '' : token === senha ? ' (senha do .dev.vars)' : ' (senha aleatória errada)';
  console.log(`${method} ${path}${rotulo} → ${resposta.status}`);
  return { status: resposta.status, texto };
}

const aleatoria = () => globalThis.crypto.randomUUID().replace(/-/g, '');
const esperar = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// --- Sem credencial
conferir((await pedir('POST', '/config', { body: '{}' })).status === 401, 'POST /config sem senha deveria dar 401');
conferir((await pedir('POST', '/config', { token: aleatoria(), body: '{}' })).status === 401, 'POST /config com senha errada deveria dar 401');
conferir((await pedir('POST', '/config', { token: aleatoria(), body: '{' })).status === 401, 'A senha é conferida antes do corpo: deveria dar 401');
conferir((await pedir('GET', '/painel?w=96&h=48')).status === 400, 'GET /painel com resolução inválida deveria dar 400');
conferir((await pedir('OPTIONS', '/config')).status === 204, 'OPTIONS /config deveria dar 204');

async function configAtual() {
  const { texto } = await pedir('GET', '/painel?w=128&h=64');
  return JSON.parse(texto).config;
}

// O KV da Cloudflare pode levar até ~60 s para refletir a gravação em todas as regiões.
async function aguardar(condicao, rotulo) {
  for (let tentativa = 0; tentativa < 18; tentativa++) {
    if (await condicao()) return true;
    await esperar(5000);
  }
  falhas.push(`${rotulo}: não mudou em 90 s`);
  return false;
}

if (!senha) {
  console.log('\nSem PAINEL_ADMIN_TOKEN em server/.dev.vars: só os testes sem credencial (401/400) foram feitos.');
} else {
  // --- Com credencial, sem mudar nada: corpo inválido é recusado antes de gravar.
  conferir((await pedir('POST', '/config', { token: senha, body: '{"brilho":999}' })).status === 400,
    'POST /config com senha e corpo inválido deveria dar 400');

  if (demo) {
    const original = await configAtual();
    const real = { ...original, simulado: false, standby: false };
    try {
      const ligar = await pedir('POST', '/config', { token: senha, body: JSON.stringify({ ...real, simulado: true }) });
      conferir(ligar.status === 200, `ligar o simulado deveria dar 200 (deu ${ligar.status})`);
      await aguardar(async () => (await configAtual()).simulado === true, 'GET /painel com simulado');
      await aguardar(async () => {
        const { texto } = await pedir('GET', '/saude');
        return ['PRE_JOGO', 'AO_VIVO', 'POS_JOGO'].includes(JSON.parse(texto).estado);
      }, 'GET /saude no jogo simulado');
    } finally {
      // Sempre volta ao modo real, mesmo se algo acima falhar.
      const desligar = await pedir('POST', '/config', { token: senha, body: JSON.stringify(real) });
      conferir(desligar.status === 200, `voltar ao modo real deveria dar 200 (deu ${desligar.status})`);
      await aguardar(async () => {
        const config = await configAtual();
        return config.simulado === false && config.standby === false;
      }, 'volta ao modo real');
    }
  } else {
    console.log('\nUse --demo para ligar o simulado, conferir e voltar ao modo real.');
  }
}

if (falhas.length) {
  console.error(`\n${falhas.length} falha(s):\n- ${falhas.join('\n- ')}`);
  process.exit(1);
}
console.log('Controle conferido.');
