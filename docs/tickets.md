# Tickets (fatias verticais)

Cada item vira uma Issue do GitHub no repositório do projeto, com o rótulo `ready-for-agent`. "Bloqueado por" usa o número do item.
Cada fatia é verificável sozinha. O Codex pega qualquer ticket cujos bloqueios estejam concluídos.

## 01 — Repositório, CI e simulador no ar
[Issue #1 concluída](https://github.com/caua-manuel/painel-brasileirao/issues/1)

**O que entrega:** repositório com a estrutura de `ARCHITECTURE.md`, `.gitignore` (inclui `.env` e `secrets.h`), varredura de chaves no CI e o simulador publicado no GitHub Pages.
**Bloqueado por:** nenhum.
- [x] Abrir a URL do Pages mostra o simulador funcionando
- [x] CI falha se um arquivo contém algo parecido com chave de API

## 02 — Fixtures reais
**O que entrega:** respostas reais gravadas (football-data matches e standings; API-Football `live=all` filtrado pela liga 71), anonimizadas, em `docs/fixtures/`, mais o script que as grava.
**Bloqueado por:** nenhum (usa as chaves regeneradas, fora do repositório).
- [x] A varredura de fixtures passa sem chaves ou cabeçalhos de autenticação
- [x] Fixtures da rodada 38 encerrada e de uma partida ao vivo da La Liga

## 03 — Servidor mínimo com jogo simulado alimentando o simulador
[Issue #2 concluída](https://github.com/caua-manuel/painel-brasileirao/issues/2)

**O que entrega:** `GET /painel?w=&h=` devolve a lista de desenho de um jogo simulado, com CORS; o simulador lê dessa URL.
**Bloqueado por:** 01.
- [x] `docs/contract.md` descreve o contrato v1
- [x] Snapshot do compositor para 128×64 e 64×32
- [x] Simulador no Pages mostra a resposta do servidor publicado ou local

## 04 — Siglas, status e fuso
**O que entrega:** modelo interno de jogo; tabela de siglas dos 20 times; mapeamento de status; conversão UTC → America/Sao_Paulo.
**Bloqueado por:** 02.
- [x] Testes verificam as 20 siglas, as exceções e a ausência de colisões
- [x] Jogo das 21h (00:00Z do dia seguinte) cai no dia certo

## 05 — Agenda, resultados e tabela reais nas telas
**O que entrega:** adaptador football-data; telas hoje, resultados e tabela (os 20 times, com rolagem) com dados das fixtures.
**Bloqueado por:** 03, 04.
- [x] Tratamento de timeout, `429` e corpo inesperado, com teste
- [x] A tabela mostra todos os times e a lista de desenho respeita o contrato de rolagem
- [x] Atribuição "Football data provided by the Football-Data.org API" na página raiz e no README

## 06 — Estados, agendador e cota
**O que entrega:** máquina de estados, cron de 1 min e contador de cota (KV), com limite configurável (padrão 90).
**Bloqueado por:** 05.
- [x] Teste que recusa a chamada 91
- [x] Teste de que o agendador aciona o provedor de ao vivo apenas em AO_VIVO, usando a implementação nula até o ticket 07
- [x] Escritas dos dados no KV só quando o conteúdo muda, com teste de 1.440 ciclos
- [x] Testes de entressafra, pré-jogo, intervalo, pós-jogo, adiamento e virada de dia

## 07 — Ao vivo real e efeito de gol
**O que entrega:** adaptador API-Football `live=all` filtrado pela competição ativa, tela ao vivo, efeito de gol e fallback para football-data.
**Bloqueado por:** 06.
- [x] Fixture ao vivo gera a tela esperada (snapshot)
- [x] Cota esgotada ativa o fallback e o ponto âmbar

## 08 — Conformidade da fonte
**O que entrega:** o interpretador do simulador e o do firmware (teste nativo) geram os mesmos pixels.
**Bloqueado por:** 03.
- [x] Teste compara os dois para um conjunto de textos e tamanhos, inclusive com recorte e deslocamento da rolagem

## 09 — Medição de memória do ESP32 (hardware)
**O que entrega:** programa de teste com 1 painel: HTTPS ao servidor + DMA da matriz; relatório de heap livre.
**Bloqueado por:** nenhum (precisa do painel físico).
**Estado:** pronto para bancada (07/12/2026). O firmware publicado em `/gravar/` imprime o heap após o DMA no boot e o comando `relatorio` traz heap livre, mínimo desde o boot e alerta abaixo de 30 KB. Falta a medição na placa. Desde 11/12/2026 há o plano B pronto: cada preset tem a variante leve (cor de 6 bits e lista única; −18.848 B de RAM estática e −16.384 B de DMA em 128×64), e o relatório traz `memoria: variante=… cor=…bits apos_dma=…`. A decisão sobre a profundidade de cor sai do relatório da placa: se a normal ficar acima de 30 KB de heap mínimo, ela continua o padrão.
- [ ] Relatório com heap livre em 64×32 e a projeção para 128×64
- [ ] Decisão registrada sobre a profundidade de cor

## 10 — Firmware: consulta e desenho
**O que entrega:** Wi-Fi, consulta ao servidor, leitura da lista de desenho e desenho no painel.
**Bloqueado por:** 03, 08, 09.
- [ ] A tela do servidor aparece no painel igual ao simulador — pendente de validação na placa
- [x] Nenhuma chamada às APIs de futebol no firmware

## 11 — Firmware: rotação, offline e gol
**O que entrega:** rotação por `dur_ms`, indicador de dado velho, reconexão e efeito de gol piscante.
**Bloqueado por:** 10.
- [ ] Desligar o Wi-Fi mantém a última lista com o ponto vermelho — pendente de validação na placa
- [ ] Gol simulado interrompe a rotação e pisca por 3 s no painel — pendente de validação na placa
- [x] Teste nativo confirma rotação, prioridade do gol, piscar, standby e indicação de atraso

## 12 — Deploy em produção
**O que entrega:** passo a passo e pipeline do deploy no Cloudflare Workers, com segredos via `wrangler secret`.
**Bloqueado por:** 07.
- [x] Servidor público responde `/painel` nas duas resoluções
- [x] Nenhum segredo no repositório ou nos logs de publicação

## 13 — Teste de campo e atraso
**O que entrega:** painel funcionando durante um jogo real; relatório comparando com a TV e medindo o atraso das duas fontes.
**Bloqueado por:** 11, 12.
**Estado:** pronto para bancada (07/12/2026). Gravação pelo navegador, Wi-Fi pelo celular, modo de teste e relatório serial prontos; roteiro em [BANCADA.md](BANCADA.md). Falta montar o painel e acompanhar um jogo real.
- [ ] Tabela de atraso por fonte preenchida
- [ ] Decisão registrada: manter grátis ou avaliar plano pago

## 14 — Config no contrato

**O que entrega.** O `GET /painel` inclui `config` com valores padrão no schema 1. O compositor aplica o modo de exibição, a velocidade da rolagem e o standby. A seleção dos dados respeita `simulado` e `validarConfig` valida a configuração completa.

**Bloqueado por** 03 (concluído).

- [x] Os quatro modos têm testes de seleção de telas em 128×64 e 64×32.
- [x] `validarConfig` aceita o padrão e rejeita valores fora da faixa e campos desconhecidos.
- [x] A resposta mantém até 120 comandos por tela e tem menos de 8.000 bytes sem rolagem.
- [x] `docs/contract.md`, tipos e snapshots descrevem a resposta com `config` no schema 1.

## 15 — POST /config + KV + página de controle

**O que entrega.** Atualização da configuração via `POST /config`, persistência no KV e página de controle do painel. O `GET /painel` passa a usar a configuração persistida.

**Bloqueado por** 06.

- [x] `POST /config` exige autenticação de administrador e valida o corpo.
- [x] O servidor grava a configuração no KV e a aplica à próxima resposta de `GET /painel`.
- [x] A página de controle exibe e permite alterar a configuração do painel.

## 16 — Bancada sem surpresas

**O que entrega.** Pacote para um amigo que não programa montar, gravar, testar e diagnosticar o painel: guia de montagem com tabela de pinos gerada do `hardware.h`, variantes leves de memória publicadas, modo demonstração documentado e testado, e diagnóstico guiado no `/gravar/`.

**Bloqueado por** 13 (pronto para bancada).

- [x] `docs/MONTAGEM.md` e `/montagem/`: tabela HUB75 → GPIO de cada preset publicado, gerada por `scripts/montagem.mjs` e conferida na CI; diagramas SVG de ligação (gerado), encadeamento 2×2 e alimentação; fonte, fusível, bitola e capacitor (estimativas marcadas); lista de compras e erros comuns.
- [x] Variante leve por preset (`<ambiente>_leve`) publicada pela CI, com a RAM medida no `presets.json` e o check exigindo leve < normal; `/gravar/` explica quando usar.
- [x] Modo demonstração documentado no guia da bancada e coberto por teste de integração (liga pelo `POST /config`, ciclo completo nas duas resoluções, volta ao real); simulado e standby nunca são o padrão.
- [x] `check-deploy.mjs` ampliado (saúde, painel nas duas resoluções, CORS, `POST /config` sem credencial, modo real) e `check-controle.mjs` (senha só do `.dev.vars`, nunca impressa).
- [x] Diagnóstico com semáforo e ação sugerida no `/gravar/` (RSSI, heap, HTTP, brownout, WDT, taxa de quadros) e botão "Copiar relatório + diagnóstico", com testes.
- [ ] Na placa: conferir a montagem pelos diagramas, a variante leve, o ciclo de demonstração e o diagnóstico com um relatório real.
