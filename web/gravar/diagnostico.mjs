// Interpreta o texto do comando serial "relatorio" (firmware/lib/bancada/relatorio.cpp) e devolve um
// resumo com semáforo (ok, atencao, erro) e a ação sugerida em português simples.
// Sem dependências: roda no navegador (/gravar/) e no Node (scripts/test/diagnostico.test.mjs).

export const LIMITE_HEAP = 30 * 1024;
const NIVEIS = { ok: 0, info: 0, atencao: 1, erro: 2 };

function numero(texto) {
  const valor = Number(texto);
  return Number.isFinite(valor) ? valor : null;
}

// Lê o último bloco "=== RELATORIO PAINEL === ... === FIM ===" do texto. Devolve null se não houver.
export function parseReport(texto) {
  const inicio = texto.lastIndexOf('=== RELATORIO PAINEL ===');
  if (inicio < 0) return null;
  const fim = texto.indexOf('=== FIM ===', inicio);
  if (fim < 0) return null;
  const bloco = texto.slice(inicio, fim);
  const pegar = (regex) => bloco.match(regex);
  const r = { bruto: texto.slice(inicio, fim + '=== FIM ==='.length) };
  let m;
  if ((m = pegar(/versao: (\S+) \((\S+)\)/))) [r.versao, r.build] = [m[1], m[2]];
  if ((m = pegar(/preset: (\S+) (\d+)x(\d+) driver=(\S+) clock=(\d+)MHz/))) {
    Object.assign(r, { preset: m[1], largura: numero(m[2]), altura: numero(m[3]), driver: m[4], clockMhz: numero(m[5]) });
  }
  if ((m = pegar(/modo: (\S+) ligado_ha=(\d+) s reset=(\S+)/))) {
    Object.assign(r, { modo: m[1], ligadoS: numero(m[2]), reset: m[3] });
  }
  if ((m = pegar(/heap: livre=(\d+) min=(\d+)(.*)/))) {
    Object.assign(r, { heapLivre: numero(m[1]), heapMin: numero(m[2]), alertaHeap: m[3].includes('ALERTA') });
  }
  if ((m = pegar(/wifi: (\S+) rssi=(-?\d+) reconexoes=(\d+)/))) {
    Object.assign(r, { wifi: m[1], rssi: numero(m[2]), reconexoes: numero(m[3]) });
  }
  if ((m = pegar(/url: (\S*)/))) r.url = m[1];
  if ((m = pegar(/http: ultimo=(-?\d+) atualizado=(nunca|ha (\d+) s) falhas=(\d+)/))) {
    Object.assign(r, { http: numero(m[1]), idadeS: m[3] === undefined ? null : numero(m[3]), falhas: numero(m[4]) });
  }
  if ((m = pegar(/listas: recebidas=(\d+) telas=(\d+)/))) Object.assign(r, { listas: numero(m[1]), telas: numero(m[2]) });
  if ((m = pegar(/desenho: laco=(\d+(?:\.\d+)?)\/s quadros=(\d+(?:\.\d+)?)\/s mais_lento=(\d+) ms/))) {
    Object.assign(r, { lacoPorS: numero(m[1]), quadrosPorS: numero(m[2]), maisLentoMs: numero(m[3]) });
  }
  if ((m = pegar(/brilho: (\d+)% \(teto (\d+)%\)/))) Object.assign(r, { brilho: numero(m[1]), brilhoTeto: numero(m[2]) });
  if ((m = pegar(/memoria: variante=(\S+) cor=(\d+)bits listas=(\d+) apos_dma=(\d+)/))) {
    Object.assign(r, { variante: m[1], corBits: numero(m[2]), buffersLista: numero(m[3]), heapAposDma: numero(m[4]) });
  }
  return r;
}

// Linhas de partida do firmware ("Painel Brasileirao 1.2.0 (...) ... reset=watchdog") no texto todo.
export function bootsNoTexto(texto) {
  return [...texto.matchAll(/^Painel Brasileirao \S+ .*reset=(\S+)/gm)].map(m => m[1]);
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;

export function diagnose(texto) {
  const r = parseReport(texto ?? '');
  const itens = [];
  const add = (nivel, titulo, detalhe, acao = '') => itens.push({ nivel, titulo, detalhe, acao });
  if (!r) {
    add('erro', 'Relatório não encontrado',
      'O texto não tem o bloco "=== RELATORIO PAINEL ===" até "=== FIM ===".',
      'Clique em Conectar, depois em Pedir relatório, e espere o texto aparecer.');
    return resumo(null, itens, false);
  }
  const leve = r.variante === 'leve';
  let sugereLeve = false;

  // Reinícios: o motivo do último e as partidas vistas no texto desde que a página conectou.
  const motivos = [r.reset, ...bootsNoTexto(texto)].filter(Boolean);
  const brownout = motivos.includes('queda_de_tensao');
  const wdt = motivos.includes('watchdog');
  const panic = motivos.includes('erro_panic');
  if (brownout) {
    add('erro', 'Reinício por queda de tensão (brownout)',
      'A tensão da placa caiu e ela reiniciou. Quase sempre é fonte fraca, cabo fino ou GND faltando.',
      'Ligue os painéis na fonte de 5 V (não no USB), confira o GND comum e baixe o brilho. Veja a página Montagem. Se continuar, grave a variante leve.');
    sugereLeve = !leve;
  }
  if (wdt || panic) {
    add('erro', wdt ? 'Reinício por travamento (watchdog)' : 'Reinício por erro do programa (panic)',
      'A placa travou e reiniciou sozinha.',
      leve ? 'Você já usa a variante leve: copie o relatório e mande na conversa.' : 'Grave a variante leve do mesmo modelo e teste de novo.');
    sugereLeve = sugereLeve || !leve;
  }
  const partidas = bootsNoTexto(texto).length;
  if (partidas > 1 && !brownout && !wdt && !panic) {
    add('atencao', `A placa reiniciou ${partidas - 1} vez(es) enquanto estava conectada`,
      `Motivos vistos: ${motivos.join(', ')}.`, 'Se você não apertou nenhum botão, confira a fonte e o cabo USB.');
  }
  if (!brownout && !wdt && !panic && partidas <= 1 && r.reset) {
    add('ok', 'Sem reinícios estranhos', `Último motivo de partida: ${r.reset}.`);
  }

  // Memória.
  if (r.heapMin != null) {
    const texto = `Mínimo desde que ligou: ${kb(r.heapMin)} (livre agora ${kb(r.heapLivre ?? 0)}).`;
    if (r.heapMin < LIMITE_HEAP || r.alertaHeap) {
      add('erro', 'Memória baixa', texto,
        leve ? 'Você já usa a variante leve: copie o relatório e mande na conversa.' : 'Grave a variante leve do mesmo modelo.');
      sugereLeve = sugereLeve || !leve;
    } else if (r.heapMin < 40 * 1024) {
      add('atencao', 'Memória no limite', texto, leve ? 'Acompanhe: rode por algumas horas e peça o relatório de novo.' : 'Se aparecer reinício, grave a variante leve.');
    } else {
      add('ok', 'Memória suficiente', texto);
    }
  }

  // Wi-Fi.
  if (r.modo === 'portal' || r.wifi === 'portal_Painel-Setup') {
    add('atencao', 'Esperando a configuração do Wi-Fi',
      'A placa abriu a rede Painel-Setup.', 'No celular, entre na rede Painel-Setup e escolha a sua rede.');
  } else if (r.modo === 'teste') {
    add('info', 'Modo de teste ligado', 'No modo de teste a placa não usa a rede.', 'Aperte BOOT (ou Sair do teste) para voltar ao normal.');
  } else if (r.wifi === 'sem_rede_salva') {
    add('erro', 'Nenhuma rede Wi-Fi salva', '', 'Clique em Abrir portal Wi-Fi e configure pelo celular.');
  } else if (r.wifi === 'sem_conexao' || r.wifi === 'conectando' || r.wifi === 'desligado') {
    add('erro', 'Wi-Fi sem conexão',
      'A placa não conseguiu entrar na rede.',
      'Confira a senha e use uma rede de 2,4 GHz (a ESP32 não enxerga 5 GHz). Para trocar, segure BOOT 5 s.');
  } else if (r.wifi === 'conectado' && r.rssi != null) {
    const detalhe = `Sinal ${r.rssi} dBm (quanto mais perto de zero, melhor).`;
    if (r.rssi < -80) add('erro', 'Wi-Fi com sinal muito fraco', detalhe, 'Aproxime o painel do roteador ou use um repetidor.');
    else if (r.rssi < -70) add('atencao', 'Wi-Fi com sinal fraco', detalhe, 'Funciona, mas pode cair. Se possível, aproxime do roteador.');
    else add('ok', 'Wi-Fi bom', detalhe);
  }

  // Servidor.
  if (r.modo === 'normal' && r.wifi === 'conectado' && r.http != null) {
    if (r.http === 200) {
      const velho = r.idadeS != null && r.idadeS > 120;
      if (velho) add('atencao', 'Dados atrasados', `A última lista chegou há ${r.idadeS} s.`, 'Aguarde 1 minuto e peça o relatório de novo.');
      else add('ok', 'Servidor respondendo (HTTP 200)', r.idadeS != null ? `Última lista há ${r.idadeS} s, ${r.telas ?? '?'} telas.` : '');
    } else if (r.http === 0) {
      add('erro', 'Servidor sem resposta',
        'A placa tem Wi-Fi mas não recebeu resposta (relógio, DNS ou bloqueio da rede).',
        'Espere 1 minuto. Se continuar, teste outra rede (por exemplo, o roteador do celular).');
    } else if ([401, 403, 404].includes(r.http)) {
      add('erro', `Endereço do servidor errado (HTTP ${r.http})`, `URL: ${r.url ?? '?'}`,
        'Abra o portal Wi-Fi e deixe o campo Avançado em branco para usar o servidor padrão.');
    } else if (r.http >= 500) {
      add('atencao', `Servidor com problema (HTTP ${r.http})`, 'O painel continua com a última tela.', 'Aguarde alguns minutos e peça o relatório de novo.');
    } else {
      add('erro', `Resposta inesperada do servidor (HTTP ${r.http})`, `URL: ${r.url ?? '?'}`, 'Copie o relatório e mande na conversa.');
    }
  }

  // Velocidade do laço de desenho (o contador cobre os últimos 10 s; quadros só contam quando a tela muda).
  if (r.lacoPorS != null) {
    if ((r.ligadoS ?? 0) < 15 || r.lacoPorS === 0) {
      add('info', 'Taxa de quadros ainda sem medida', 'A medição leva 10 s depois de ligar.', 'Peça o relatório de novo daqui a pouco.');
    } else if (r.lacoPorS < 8) {
      add('erro', 'Taxa de quadros baixa', `Laço a ${r.lacoPorS}/s (o normal é perto de 24/s); o mais lento levou ${r.maisLentoMs} ms.`,
        leve ? 'Copie o relatório e mande na conversa.' : 'Grave a variante leve e compare.');
      sugereLeve = sugereLeve || !leve;
    } else if (r.lacoPorS < 15 || (r.maisLentoMs ?? 0) > 200) {
      add('atencao', 'Taxa de quadros abaixo do esperado', `Laço a ${r.lacoPorS}/s; o desenho mais lento levou ${r.maisLentoMs} ms.`,
        'Pode deixar a rolagem menos suave. Se piorar, grave a variante leve.');
    } else {
      add('ok', 'Taxa de quadros boa', `Laço a ${r.lacoPorS}/s; desenho mais lento ${r.maisLentoMs} ms.`);
    }
  }
  return resumo(r, itens, sugereLeve);
}

function resumo(relatorio, itens, sugereLeve) {
  const pior = itens.reduce((nivel, item) => (NIVEIS[item.nivel] > NIVEIS[nivel] ? item.nivel : nivel), 'ok');
  const titulo = pior === 'erro' ? 'Tem problema para resolver' : pior === 'atencao' ? 'Funciona, com pontos de atenção' : 'Tudo certo';
  return { encontrado: Boolean(relatorio), relatorio, itens, geral: pior, titulo, sugereLeve };
}

const ROTULO = { ok: 'OK', info: 'INFO', atencao: 'ATENÇÃO', erro: 'ERRO' };

// Texto único para colar na conversa: diagnóstico primeiro, relatório bruto depois.
export function formatDiagnosis(resultado) {
  const linhas = [`=== DIAGNOSTICO (${ROTULO[resultado.geral]}: ${resultado.titulo}) ===`];
  for (const item of resultado.itens) {
    linhas.push(`[${ROTULO[item.nivel]}] ${item.titulo}${item.detalhe ? ` — ${item.detalhe}` : ''}`);
    if (item.acao) linhas.push(`    o que fazer: ${item.acao}`);
  }
  if (resultado.sugereLeve) linhas.push('Sugestão: gravar a variante leve do mesmo modelo.');
  if (resultado.relatorio) {
    const r = resultado.relatorio;
    linhas.push(`modelo: ${r.preset ?? '?'} ${r.largura ?? '?'}x${r.altura ?? '?'} variante=${r.variante ?? 'normal (firmware antigo)'}`);
    linhas.push('', r.bruto);
  }
  return linhas.join('\n');
}
