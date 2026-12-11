// Testes do diagnóstico guiado do /gravar/. Rode com: node --test scripts/test/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagnose, formatDiagnosis, parseReport } from '../../web/gravar/diagnostico.mjs';

// Mesmo formato de firmware/lib/bancada/relatorio.cpp (valores sintéticos).
function relatorio(campos = {}) {
  const c = {
    modo: 'normal', ligado: 3600, reset: 'energia', livre: 61000, min: 52000, alerta: '',
    wifi: 'conectado', rssi: -58, http: 200, atualizado: 'ha 12 s', laco: '24.6', lento: 18,
    memoria: 'memoria: variante=normal cor=8bits listas=2 apos_dma=150000\n', ...campos,
  };
  return '=== RELATORIO PAINEL ===\n'
    + 'versao: 1.2.0 (abc1234)\n'
    + 'preset: padrao 128x64 driver=SHIFTREG clock=8MHz\n'
    + `modo: ${c.modo} ligado_ha=${c.ligado} s reset=${c.reset}\n`
    + `heap: livre=${c.livre} min=${c.min}${c.alerta}\n`
    + `wifi: ${c.wifi} rssi=${c.rssi} reconexoes=0\n`
    + 'url: https://exemplo.dev\n'
    + `http: ultimo=${c.http} atualizado=${c.atualizado} falhas=0\n`
    + 'listas: recebidas=180 telas=6\n'
    + `desenho: laco=${c.laco}/s quadros=3.1/s mais_lento=${c.lento} ms\n`
    + 'brilho: 55% (teto 80%)\n'
    + c.memoria
    + '=== FIM ===\n';
}

const niveis = (resultado) => Object.fromEntries(resultado.itens.map(item => [item.titulo, item.nivel]));

test('lê todos os campos do relatório', () => {
  const r = parseReport(`lixo antes\n${relatorio()}depois`);
  assert.equal(r.versao, '1.2.0');
  assert.equal(r.preset, 'padrao');
  assert.equal(r.largura, 128);
  assert.equal(r.heapMin, 52000);
  assert.equal(r.rssi, -58);
  assert.equal(r.http, 200);
  assert.equal(r.idadeS, 12);
  assert.equal(r.lacoPorS, 24.6);
  assert.equal(r.variante, 'normal');
  assert.equal(r.corBits, 8);
  assert.equal(r.heapAposDma, 150000);
});

test('relatório saudável fica verde', () => {
  const resultado = diagnose(relatorio());
  assert.equal(resultado.geral, 'ok');
  assert.equal(resultado.sugereLeve, false);
  assert.ok(resultado.itens.every(item => item.nivel === 'ok'));
});

test('sem relatório pede para clicar no botão', () => {
  const resultado = diagnose('Painel Brasileirao ... sem bloco');
  assert.equal(resultado.encontrado, false);
  assert.equal(resultado.geral, 'erro');
  assert.match(resultado.itens[0].acao, /Pedir relatório/);
});

test('heap mínimo abaixo de 30 KB sugere a variante leve', () => {
  const resultado = diagnose(relatorio({ min: 25000, alerta: ' ALERTA: heap abaixo de 30 KB' }));
  assert.equal(niveis(resultado)['Memória baixa'], 'erro');
  assert.equal(resultado.sugereLeve, true);
  assert.match(formatDiagnosis(resultado), /variante leve/);
});

test('heap baixo já na variante leve não sugere a leve de novo', () => {
  const resultado = diagnose(relatorio({ min: 25000, memoria: 'memoria: variante=leve cor=6bits listas=1 apos_dma=180000\n' }));
  assert.equal(resultado.sugereLeve, false);
  assert.match(resultado.itens.find(item => item.titulo === 'Memória baixa').acao, /já usa a variante leve/);
});

test('brownout aponta a fonte e o GND', () => {
  const resultado = diagnose(relatorio({ reset: 'queda_de_tensao' }));
  const item = resultado.itens.find(i => /brownout/.test(i.titulo));
  assert.equal(item.nivel, 'erro');
  assert.match(item.acao, /fonte de 5 V/);
  assert.match(item.acao, /GND/);
  assert.equal(resultado.sugereLeve, true);
});

test('watchdog visto numa partida anterior no texto sugere a leve', () => {
  const texto = 'Painel Brasileirao 1.2.0 (abc1234) preset=padrao 128x64 driver=SHIFTREG clock=8MHz scan=1/16 variante=normal cor=8bits reset=watchdog\n'
    + relatorio({ reset: 'software' });
  const resultado = diagnose(texto);
  assert.equal(niveis(resultado)['Reinício por travamento (watchdog)'], 'erro');
  assert.equal(resultado.sugereLeve, true);
});

test('Wi-Fi: sinal fraco, muito fraco e sem conexão', () => {
  assert.equal(niveis(diagnose(relatorio({ rssi: -74 })))['Wi-Fi com sinal fraco'], 'atencao');
  assert.equal(niveis(diagnose(relatorio({ rssi: -85 })))['Wi-Fi com sinal muito fraco'], 'erro');
  const sem = diagnose(relatorio({ wifi: 'sem_conexao', rssi: 0, http: 0 }));
  assert.equal(niveis(sem)['Wi-Fi sem conexão'], 'erro');
  assert.match(sem.itens.find(i => i.titulo === 'Wi-Fi sem conexão').acao, /2,4 GHz/);
});

test('HTTP diferente de 200', () => {
  assert.equal(niveis(diagnose(relatorio({ http: 0 })))['Servidor sem resposta'], 'erro');
  assert.equal(niveis(diagnose(relatorio({ http: 404 })))['Endereço do servidor errado (HTTP 404)'], 'erro');
  assert.equal(niveis(diagnose(relatorio({ http: 503 })))['Servidor com problema (HTTP 503)'], 'atencao');
  assert.equal(niveis(diagnose(relatorio({ atualizado: 'ha 300 s' })))['Dados atrasados'], 'atencao');
});

test('taxa de quadros baixa e medida ainda vazia', () => {
  assert.equal(niveis(diagnose(relatorio({ laco: '5.0' })))['Taxa de quadros baixa'], 'erro');
  assert.equal(niveis(diagnose(relatorio({ laco: '12.0' })))['Taxa de quadros abaixo do esperado'], 'atencao');
  assert.equal(niveis(diagnose(relatorio({ ligado: 5, laco: '0.0' })))['Taxa de quadros ainda sem medida'], 'info');
});

test('modo de teste e portal não acusam erro de servidor', () => {
  const teste = diagnose(relatorio({ modo: 'teste', wifi: 'desligado', rssi: 0, http: 0 }));
  assert.ok(!teste.itens.some(i => /Servidor|Wi-Fi sem/.test(i.titulo)));
  const portal = diagnose(relatorio({ modo: 'portal', wifi: 'portal_Painel-Setup', rssi: 0, http: 0 }));
  assert.equal(niveis(portal)['Esperando a configuração do Wi-Fi'], 'atencao');
});

test('firmware antigo sem a linha memoria ainda é lido', () => {
  const resultado = diagnose(relatorio({ memoria: '' }));
  assert.equal(resultado.geral, 'ok');
  assert.match(formatDiagnosis(resultado), /firmware antigo/);
});

test('texto para colar traz o diagnóstico e o relatório bruto', () => {
  const texto = formatDiagnosis(diagnose(relatorio({ rssi: -74 })));
  assert.match(texto, /^=== DIAGNOSTICO \(ATENÇÃO/);
  assert.match(texto, /\[ATENÇÃO\] Wi-Fi com sinal fraco/);
  assert.match(texto, /=== RELATORIO PAINEL ===[\s\S]*=== FIM ===$/);
});
