// Confere o Worker publicado sem credenciais:
//   node scripts/check-deploy.mjs https://painel-brasileirao.painel-brasileirao.workers.dev
// Cobre /, /saude, /painel nas duas resoluções (e 400 na inválida), CORS e POST /config sem credencial.
// Também exige o modo real em produção: config.simulado e config.standby desligados e Brasileirão padrão.

const base = new URL(process.argv[2] ?? '');
if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash) {
  throw new Error('Informe a URL HTTPS base do Worker.');
}

const falhas = [];
function conferir(condicao, mensagem) {
  if (!condicao) falhas.push(mensagem);
  return condicao;
}

async function pedir(method, path, init = {}) {
  const resposta = await fetch(new URL(path, base), { method, redirect: 'manual', signal: AbortSignal.timeout(15000), ...init });
  const texto = await resposta.text();
  console.log(`${method} ${path} → ${resposta.status}`);
  return { resposta, texto };
}

function json(texto, rotulo) {
  try {
    return JSON.parse(texto);
  } catch {
    falhas.push(`${rotulo}: resposta não é JSON`);
    return {};
  }
}

const cors = (resposta, rotulo) => conferir(resposta.headers.get('access-control-allow-origin') === '*', `${rotulo}: sem Access-Control-Allow-Origin: *`);

{
  const { resposta, texto } = await pedir('GET', '/');
  conferir(resposta.status === 200, `GET /: esperado 200, recebido ${resposta.status}`);
  conferir(texto.includes('Football data provided by the Football-Data.org API'), 'GET /: falta a atribuição do football-data.org');
}

{
  const { resposta, texto } = await pedir('GET', '/saude');
  conferir(resposta.status === 200, `GET /saude: esperado 200, recebido ${resposta.status}`);
  cors(resposta, 'GET /saude');
  const saude = json(texto, 'GET /saude');
  conferir(saude.versao === 1, 'GET /saude: versao deveria ser 1');
  conferir(saude.competicao === 'brasileirao', `GET /saude: competição deveria ser brasileirao (está ${saude.competicao})`);
  conferir(['SEM_JOGO', 'PRE_JOGO', 'AO_VIVO', 'POS_JOGO'].includes(saude.estado), `GET /saude: estado inesperado ${saude.estado}`);
  conferir(Number.isInteger(saude.cota_api_football_hoje), 'GET /saude: sem cota_api_football_hoje');
  console.log(`  estado=${saude.estado} competicao=${saude.competicao} idade_ultimo_dado_s=${saude.idade_ultimo_dado_s} cota=${saude.cota_api_football_hoje}`);
}

for (const [w, h] of [[128, 64], [64, 32]]) {
  const rotulo = `GET /painel?w=${w}&h=${h}`;
  const { resposta, texto } = await pedir('GET', `/painel?w=${w}&h=${h}`);
  conferir(resposta.status === 200, `${rotulo}: esperado 200, recebido ${resposta.status}`);
  cors(resposta, rotulo);
  const lista = json(texto, rotulo);
  conferir(lista.schema === 1, `${rotulo}: schema deveria ser 1`);
  conferir(Array.isArray(lista.telas) && lista.telas.length > 0, `${rotulo}: sem telas`);
  conferir(texto.length < 8192, `${rotulo}: resposta com ${texto.length} bytes passa do limite do firmware (8192)`);
  conferir(lista.config?.simulado === false, `${rotulo}: produção com simulado ligado; desligue no controle.html`);
  conferir(lista.config?.standby === false, `${rotulo}: produção em standby; desligue no controle.html`);
  conferir(lista.config?.competicao === undefined || lista.config.competicao === 'brasileirao', `${rotulo}: competição diferente do Brasileirão`);
  console.log(`  modo=${lista.modo} telas=${lista.telas?.map(t => t.id).join(',')} simulado=${lista.config?.simulado} standby=${lista.config?.standby}`);
}

{
  const { resposta } = await pedir('GET', '/painel?w=96&h=48');
  conferir(resposta.status === 400, `GET /painel?w=96&h=48: esperado 400, recebido ${resposta.status}`);
}

for (const path of ['/painel', '/saude', '/config']) {
  const { resposta } = await pedir('OPTIONS', path, { headers: {
    Origin: 'https://caua-manuel.github.io', 'Access-Control-Request-Method': 'POST',
    'Access-Control-Request-Headers': 'authorization,content-type',
  } });
  conferir(resposta.status === 204, `OPTIONS ${path}: esperado 204, recebido ${resposta.status}`);
  cors(resposta, `OPTIONS ${path}`);
  conferir(/POST/.test(resposta.headers.get('access-control-allow-methods') ?? ''), `OPTIONS ${path}: POST fora de Allow-Methods`);
  conferir(/authorization/i.test(resposta.headers.get('access-control-allow-headers') ?? ''), `OPTIONS ${path}: Authorization fora de Allow-Headers`);
}

{
  const { resposta } = await pedir('POST', '/config', { headers: { 'Content-Type': 'application/json' }, body: '{}' });
  conferir(resposta.status === 401, `POST /config sem credencial: esperado 401, recebido ${resposta.status}`);
  conferir(/bearer/i.test(resposta.headers.get('www-authenticate') ?? ''), 'POST /config sem credencial: falta WWW-Authenticate: Bearer');
  cors(resposta, 'POST /config');
}

{
  const { resposta } = await pedir('GET', '/config');
  conferir(resposta.status === 405, `GET /config: esperado 405, recebido ${resposta.status}`);
}

if (falhas.length) {
  console.error(`\n${falhas.length} falha(s):\n- ${falhas.join('\n- ')}`);
  process.exit(1);
}
console.log('\nDeploy conferido: saúde, painel nas duas resoluções, CORS, autenticação e modo real.');
