# Progresso dos tickets

- 02, parte 1 · Verificada. O commit `a773260` contém as fixtures reais de agenda e tabela. A tabela tem 20 equipes distintas. O Git ignora `server/.dev.vars`, e a busca pelos valores das credenciais nos arquivos rastreados não encontrou correspondências. `npm test` passou com 85 testes e `npm run typecheck` passou. Foi reaproveitada a captura existente. O ticket 02 segue aberto pela captura ao vivo.
- 04 · Expressões de status, fuso de Brasília, agenda, resultados e classificação normalizados. Corinthians mantém `COR` e Coritiba usa `CFC`. Em colisões futuras, o time mais conhecido mantém a sigla do provedor e o outro usa a sigla oficial do clube. Os 110 testes e a checagem de tipos passaram, incluindo as 20 siglas, o caso real de 21h30 e os dois casos sintéticos autorizados em `server/test/sinteticos/`. Após a rodada de 02/12, regravar a agenda e substituir os sintéticos pelos casos reais disponíveis.

- 14 · As alterações de configuração já prontas foram registradas no commit separado `b945a25`, com os 110 testes e a checagem de tipos passando.
- 05 · Adaptador football-data e telas reais implementados e verificados com 121 testes e checagem de tipos. Resultados `FINISHED` de hoje menos 7 até hoje em Brasília, consultados com folga para cobrir a virada UTC. Até 10, do mais recente ao mais antigo, em duas páginas de cinco no 128×64. O 05 consulta resultados uma vez por dia por instância do Worker. No 06, o cron com KV assume a frequência diária fora de jogos e a cada 5 minutos no PÓS_JOGO, até três vezes.

- 06 · Máquina de estados, cota diária e cron com KV implementados. Desde o início previsto, o cron consulta a football-data a cada 2 min e mantém partidas ainda agendadas na tela `hoje`, inclusive após 30 min. O teto de 3h30 força uma consulta à agenda. O KV guarda a primeira observação do término do dia, com preferência por um `lastUpdated` anterior do último término quando todos os horários estão disponíveis. O pós-jogo dura 15 min, com uma consulta final a resultados e tabela ao sair. A agenda fora de jogos usa três blocos de oito horas. O cache só escreve os dados quando mudam e guarda a cadência em uma chave separada. O provedor ao vivo continua nulo e as ligações de implantação estão comentadas. Os 128 testes e a checagem de tipos passaram.
- 15 · `POST /config` autentica por Bearer e valida os seis campos antes de gravar no KV. `GET /painel` usa a configuração persistida ou o padrão. A página `simulator/controle.html` carrega e salva os valores, com senha guardada na sessão do navegador por endereço do Worker. Os 138 testes, a checagem de tipos, o fluxo do formulário com `fetch` injetado e a verificação de WebCrypto e KV no Miniflare passaram. Edge e Chrome em modo headless não completaram a verificação local de ponta a ponta.
- 08 · Renderizador portátil em C++ e gerador da fonte 5×7 a partir do simulador. `pio test -e native` passou com pixels RGB idênticos em 22 quadros nas duas resoluções, incluindo recorte, três escalas de texto e três posições de rolagem. O GCC nativo precisou de um diretório sem espaços para o linker no Windows.
- 10 · Firmware com consulta HTTPS ao Worker, reconexão com espera crescente, GPIO e driver configuráveis e parser ArduinoJson em fluxo. Os quatro testes nativos passaram. Compilação 128×64 com 112.208 bytes de RAM e 946.225 de flash. Compilação 64×32 com 112.176 bytes de RAM e 945.997 de flash. A correspondência visual e a memória disponível com TLS e DMA em execução dependem da placa.
- 11 · Rotação local com atualização sem reiniciar a página, prioridade ao gol, brilho de 25% a cada meio ciclo de 250 ms, standby e indicador atrasado após 90 s. Os oito testes nativos passaram. `pio run -e esp32dev` passou com 112.272 bytes de RAM estática (34,3%) e 947.385 bytes de flash (72,3%). Teste com wi-fi desligado, luminosidade e exibição do gol seguem pendentes na placa.
- Base de referência · Tag `brasileirao-v1` publicada no commit `352ba1c`. O commit `f20cd2a` adicionou à main o teste de ouro de `GET /painel` com as fixtures de agenda e tabela. Os dois snapshots permaneceram intactos e continuam passando.
- Firmware 08, 10 e 11 · Nove testes nativos passaram, incluindo a comparação RGB pixel a pixel com o simulador. Os alvos `esp32dev` (128×64) e `esp32dev_64x32` compilaram. O endereço do Worker e o Wi-Fi ficam em `secrets.h`. Uma lista vazia apaga a matriz imediatamente, inclusive durante o efeito de gol. A placa ainda precisa validar montagem e cores HUB75, heap livre com TLS e DMA, reconexão e aviso de atraso, brilho e efeito de gol.
- Ligas · PR #3 mesclado após a CI. Os IDs foram conferidos nos catálogos dos provedores. O plano atual da API-Football recusa a temporada 2026 nas consultas verificadas de Copa do Brasil e Sul-Americana. A football-data.org respondeu HTTP 404 para a classificação atual da Libertadores.
- 02 e 07 · PR #4 mesclado após a CI. A captura usou 18 consultas e salvou duas fases de Alavés × Espanyol pela La Liga em 04/12/2026. O feed observado mostrou primeiro tempo e intervalo. Os testes simulam uma mudança de placar a partir da fixture real e verificam o gol, a tela nas duas resoluções e o ponto âmbar em caso de falha ou cota esgotada.
- 12 · Worker publicado em [painel-brasileirao.painel-brasileirao.workers.dev](https://painel-brasileirao.painel-brasileirao.workers.dev) com os três segredos confirmados pelo nome. O `check-deploy.mjs` confirmou HTTP 200 nas duas resoluções, 400 em resolução inválida e 401 em `POST /config` sem credencial. O `wrangler tail` registrou dois disparos bem-sucedidos do cron de um minuto, às 18h18min07s e 18h19min07s de 04/12/2026, no horário de Brasília. Na primeira atualização, o KV registrou falha nas consultas de agenda, resultados e tabela. A checagem de tipos, os 146 testes de servidor e a varredura de segredos passaram.
- 12 · Correção do cron verificada em produção em 04/12/2026. O runtime da Cloudflare lançava `TypeError: Invalid redirect value` antes de enviar as três requisições. Os adaptadores usam `redirect: 'manual'` e rejeitam respostas 3xx. O cron executou às 18h45min07s no horário de Brasília com 6 ms de CPU e confirmou `SEM_JOGO`, zero jogos na agenda, 20 equipes na tabela e 10 resultados. As respostas públicas de 128×64 e 64×32 corresponderam à fixture final de 2026. A checagem de tipos e os 149 testes, incluindo o teste de ouro, passaram.

## Relatório da noite

- Layout e siglas conferidos no deploy existente. O Worker público retornou os 10 placares e `SAO` nas duas resoluções. A rodada tem duas páginas de resultados no 128×64 e três no 64×32. As 20 siglas são distintas e as exceções estão testadas. Os snapshots originais e a tag `brasileirao-v1` permanecem no estado inicial.
- O servidor preserva o KV em falhas e sinaliza dados atrasados com um pixel âmbar. Na entressafra, consulta a tabela de hora em hora e os resultados a cada seis horas. O teste simula 1.440 ciclos idênticos e confirma até 24 escritas, incluindo o arranque. A rota `/saude` divulga estado, idade e cota da API-Football, usando apenas o cache.
- A janela de pré-jogo foi definida como menos de duas horas. Os testes incluem a virada de dia no fuso de Brasília, rodada com horários distintos, adiamento, intervalo e pós-jogo. O efeito de gol exige aumento em relação a um placar conhecido e ignora correções para baixo. A temporada principal permanece fixada em 2026 até a publicação dos dados de 2027. O procedimento está em [TEMPORADA.md](TEMPORADA.md).
- Os nove testes nativos e os builds ESP32 de 64×32 e 128×64 passaram. O firmware mantém a renderização com buffers estáticos, usa timeout e backoff na rede e tem watchdog no loop de desenho. O Serial informa HTTP, heap livre, mínimo e tempo desde a última resposta aceita. A primeira compilação em paralelo aos testes nativos encontrou concorrência no diretório do PlatformIO. A execução sequencial corrigiu essa falha.
- A bancada ainda precisa conferir os cabos, a imagem, as cores, o brilho e a memória com Wi-Fi, TLS e DMA ativos, além da recuperação após queda de rede. O roteiro está em [BANCADA.md](BANCADA.md). A primeira rodada real de 2027 ainda precisa de validação.
- A sessão não fez chamadas diretas às APIs de futebol. Os testes ficaram restritos a fixtures e as verificações remotas consultaram apenas o Worker público.
- O typecheck, os 159 testes de servidor e a CI passaram. O GitHub Pages está verde e o HTML publicado está atualizado. O Worker foi publicado após a CI, na versão `851384bd-79fd-48a7-aaee-0043a89185a1`. O `check-deploy.mjs` passou nos quatro checks. `GET /saude` retornou `SEM_JOGO` e cota zero no dia UTC. Em ambas as resoluções, o painel público mostrou a tabela completa com `SAO`, rolagem a 10 px/s e páginas de resultados de sete segundos.

### Siglas verificadas na classificação de 2026

```text
Clube de Regatas do Flamengo -> FLA
Sociedade Esportiva Palmeiras -> PAL
Cruzeiro Esporte Clube -> CRU
Fluminense Football Club -> FLU
Esporte Clube Bahia -> BAH
Club Athletico Paranaense -> CAP
Santos Futebol Clube -> SAN
Red Bull Bragantino -> RBB
Clube de Regatas Vasco da Gama -> VAS
Clube Atlético Mineiro -> CAM
São Paulo Futebol Clube -> SAO
Sport Club Corinthians Paulista -> COR
Coritiba Foot Ball Club -> CFC
Grêmio Foot-Ball Porto Alegrense -> GRE
Mirassol Futebol Clube -> MIR
Esporte Clube Vitória -> VIT
Botafogo de Futebol e Regatas -> BOT
Sport Club Internacional -> INT
Clube do Remo -> REM
Associação Chapecoense de Futebol -> CHA
```

## Pronto para bancada (07/12/2026)

Objetivo: o amigo com a placa grava a ESP32 pelo navegador, configura o Wi-Fi pelo celular e vê o painel, sem PlatformIO nem código. Sessão autônoma; as decisões abaixo foram tomadas sem consulta.

### Decisões

- **Binário completo na CI.** `scripts/firmware_bin.py` (pós-compilação do PlatformIO) usa o `esptool.py` da própria plataforma para mesclar bootloader, partições, `boot_app0` e aplicação em `firmware-completo.bin`, gravável em `0x0`. `scripts/build-firmware.sh` compila os presets e `scripts/firmware-site.mjs` gera um `manifest-<id>.json` por preset (ESP Web Tools 10.5.2, `chipFamily: ESP32`, parte única em 0x0, `new_install_prompt_erase`) e valida bootloader em 0x1000, partições em 0x8000 e aplicação em 0x10000. A CI publica os binários como artefato `firmware-bancada`; o workflow do Pages publica em `/gravar/firmware/`. Não foi preciso plano B local.
- **Gravador em `/gravar/`** com `<esp-web-install-button>`, um botão de rádio por preset, aviso de driver CP210x (Silicon Labs) e CH340 (WCH) e um console Web Serial mínimo (botões `relatorio`, `teste`, `sair`, `portal` e "Copiar tudo"), para o amigo não precisar de monitor serial. **`/bancada/`** renderiza o próprio `docs/BANCADA.md` (marked 18.4.0 via jsDelivr, com texto puro de reserva), com checklist marcável no celular. Uma fonte só para o guia; o PDF sai por "Imprimir › Salvar como PDF".
- **Wi-Fi: portal próprio mínimo**, em vez de Improv Serial ou WiFiManager. Motivo: funciona só com o celular, sem dependência nova, e o WebServer/DNSServer só existem no modo portal, quando não há TLS nem lista em uso. Ponto de acesso aberto `Painel-Setup`, DNS cativo, lista de redes, senha e campo Avançado com o endereço do servidor (padrão embutido: Worker público). NVS `painel`: `ssid`, `senha`, `url`, `portal`. Abre sem rede salva, segurando BOOT 5 s ou com `portal`/`esquecer`; aberto pelo botão com rede salva, volta ao normal após 10 min sem conexões. Improv Serial fica como melhoria possível.
- **Modo de teste por janela de 3 s após o boot**, não "BOOT segurado ao ligar": o GPIO 0 segurado no reset põe o ESP32 em modo de gravação. O painel mostra `APERTE BOOT AGORA` nessa janela; o comando `teste` também entra. Sai com BOOT (reinicia), `sair` ou reinício.
- **Presets** em `firmware/include/hardware.h`: (a) `padrao`, pinagem padrão da biblioteca 3.1.0 (`esp32-default-pins.hpp`); (b) `adaptador`, placa esp32-hub75-driver (rorosaurus) com `ESP32_FORUM_PINOUT` da SmartMatrix (`MatrixHardware_ESP32_V0.h`), E desligado em módulos de 32 linhas para não acionar o GPIO 12 (pino de inicialização); (c) `trinity`, ESP32 Trinity, padrão com E=18 (`examples/BoardTest/BoardTest.ino`). Publicados: padrão 128×64, padrão FM6126A 128×64, padrão 64×32, adaptador 128×64 e Trinity 128×64. Os nomes `esp32dev` e `esp32dev_64x32` foram mantidos.
- **Clock:** a biblioteca 3.1.0 define `HZ_10M = 8 MHz` e `HZ_15M = 16 MHz`; o preset aceita 8/10/15/20 e o README avisa a equivalência.
- **Varredura 1/8** usa `FOUR_SCAN_32PX_HIGH` com DMA de largura dupla e meia altura, como no exemplo `VirtualMatrixPanel` da biblioteca. Compila; não validada em placa, por isso nenhum binário 1/8 foi publicado.
- **Brilho:** 30% na partida, nos avisos locais e no modo de teste; `config.brilho` limitado a `HW_BRIGHTNESS_MAX` (80%) na tarefa de rede antes de publicar a lista. Sem `config.brilho` válido, o parser usa 30% (antes 55%). O branco do teste usa meia intensidade para poupar a fonte.
- **Aviso de queda** passou de 90 s para 2 min (pixel vermelho, a última tela continua). Espera mínima do Wi-Fi subiu de 2 s para 10 s, para não reiniciar a associação antes de ela terminar.
- `main.cpp` foi dividido em `main.cpp` (painel, modos, botão, serial), `rede.cpp` (consulta, sem mudança de protocolo) e `portal.cpp`, com o estado compartilhado em `estado.h`. Telas locais, relatório e validação de URL ficam em `lib/bancada`, portátil e testada em native.

### Memória (RAM estática do `pio run`, ESP32 128×64)

| Item | Bytes |
|---|---|
| Antes | 112.280 |
| Depois | 113.160 (+880: ajustes da NVS 220, contadores, modos) |
| Portal | 0 estático; WebServer, DNSServer e a pilha de 8 KB da tarefa só existem no modo portal, no lugar da tarefa de rede |
| Modo de teste, avisos e relatório | 0 estático; até ~0,8 KB (comandos) e 900 B (relatório) na pilha do laço, só durante o uso |

Flash: 76,6% (+54 KB). Os cinco presets têm a mesma RAM estática.

### Verificação local

- `pio test -e native`: 19 testes (os 9 anteriores e 10 novos em `test_bancada` e `test_config`).
- `pio run` nos cinco ambientes publicados e numa variante com 1/8, BGR, 20 MHz, encadeamento normal, latch 2 e fase invertida.
- `firmware-site.mjs check` validou os cinco manifestos e binários (1.075.632 a 1.075.648 bytes).

### Ainda depende da placa

Ordem dos módulos, cores, varredura e chip reais; heap livre com TLS e DMA ativos (tickets 09 e 10); recuperação após queda de Wi-Fi; efeito de gol; comportamento do portal cativo em Android e iPhone; consumo da fonte; varredura 1/8. O roteiro está em [BANCADA.md](BANCADA.md).

### Verificação remota

- PR #8 mesclado em `118235a` depois da CI verde: 19 testes nativos, cinco presets compilados com binário completo, 159 testes do servidor, typecheck e varredura de segredos.
- O workflow do Pages publicou o simulador, o gravador e o guia. Os endereços [/gravar/](https://caua-manuel.github.io/painel-brasileirao/gravar/), [/bancada/](https://caua-manuel.github.io/painel-brasileirao/bancada/), a raiz, o `presets.json`, os cinco manifestos e os cinco binários responderam HTTP 200. O `firmware-site.mjs check` validou a cópia baixada do Pages (versão `1.1.0+118235a`).
- Não foi feito: gravação real pelo navegador e teste do portal cativo, que dependem da placa. A tag `brasileirao-v1`, os snapshots de ouro, o Worker e o KV não foram alterados.

## Bancada sem surpresas (11/12/2026)

Objetivo: o amigo que não programa monta, grava, testa e diagnostica o painel sozinho. Sessão autônoma; as decisões abaixo foram tomadas sem consulta.

### Decisões

- **Montagem com uma fonte só.** `scripts/montagem.mjs` lê `firmware/include/hardware.h`, `firmware/platformio.ini` e a lista de presets publicados e gera a tabela HUB75 → GPIO de [MONTAGEM.md](MONTAGEM.md) (entre marcadores) e o diagrama `docs/montagem/ligacao-esp32.svg`. A CI roda `montagem.mjs check` e falha se algum dos dois divergir. Uma tabela com uma coluna por pinagem (padrão, adaptador, Trinity) cobre os cinco modelos publicados, que só usam essas três pinagens; a variante leve tem de usar a mesma pinagem da normal (o gerador confere). A tabela manual do `firmware/README.md` foi trocada por um link.
- **Diagramas** em SVG de 360 px de largura (legíveis no celular): (a) gerado; (b) encadeamento visto de trás e de frente, seguindo `CHAIN_TOP_RIGHT_DOWN` do `hardware.h` (fileira de baixo girada 180°); (c) alimentação com fusível, capacitor por painel, GND comum e o fio VIN "solte para gravar". A `/montagem/` renderiza o próprio MONTAGEM.md, como a `/bancada/`.
- **Energia, tudo marcado como estimativa:** ~4 A por painel P3 64×32 todo branco a 100%; 4 painéis: típico ≈ 1,2 / 1,7 / 2,4 A e pico teórico ≈ 4,8 / 8 / 12,8 A a 30 / 50 / 80% (80% é o teto do firmware). Recomendação: fonte 5 V 10 A, fusível de 10 A no positivo, 1,5 mm² até a distribuição, 1000 µF 16 V por painel. Dois lados de energia: escolher entre VIN pela fonte (soltar o VIN para gravar) ou USB permanente sem VIN, sempre com GND comum. O checklist da bancada passou de "fonte de 4 A" para 10 A.
- **Variante leve = cor de 6 bits + lista única.** A biblioteca 3.1.0 não compila com 5 bits (sem tabela CIE de 5 bits; `lumConvTab_12bit` indefinido) e, com 4 bits, o fundo `#0B2A18` das barras some (G=42 → 0). 6 bits tem tabela nativa. O buffer duplo do DMA já estava desligado nas duas variantes, então "sem buffer duplo" foi aplicado ao outro buffer duplo do firmware, o das listas de desenho (2 × 27 KB): na leve, a rede baixa o corpo para 8 KB brutos e decodifica sobre a lista única com a trava e sem gol na tela. Contrato, servidor e telas não mudam. `static_assert` em `config.h` impede combinações parciais. Tamanho da pilha da tarefa de rede (8 KB, TLS) e o limite de 8 KB da resposta (contrato) ficaram como estavam.
- **Relatório:** linha nova `memoria: variante=… cor=…bits listas=… apos_dma=…` (heap logo após o DMA) e `variante=… cor=…bits` na linha de partida. Versão do firmware 1.2.0.
- **Diagnóstico** em `web/gravar/diagnostico.mjs`, sem dependências, testado com `node --test`: reset por brownout → erro com ação "fonte, GND, brilho" (e leve se persistir); WDT/panic → leve; heap mínimo < 30 KB → erro e leve (se já for a leve, mandar o relatório); 30–40 KB → atenção; RSSI < −70 atenção, < −80 erro; HTTP 0, 401/403/404, 5xx e dados com mais de 120 s; laço < 8/s erro, < 15/s ou desenho > 200 ms atenção (os "quadros" só contam quando a tela muda, por isso o laço é a medida). Modo de teste e portal não acusam servidor. O texto copiado traz o diagnóstico e o relatório bruto.
- **Demonstração:** o jogo simulado tem ciclo de 120 s e gol de 3 s, e o firmware consulta a cada 20 s (`proxima_consulta_s`). Mudar esse valor no simulado mexeria no contrato e nos snapshots de ouro, então ficou como está; o guia pede 10–15 minutos de observação para pegar gol e intervalo.
- **Produção em modo real:** `/saude` em 11/12 mostrou `competicao=brasileirao`, `estado=SEM_JOGO`, e `/painel` com `simulado=false` e `standby=false`. Nada foi alterado no Worker nem no KV. Teste novo garante `DEFAULT_CONFIG` real, `MODO_SIMULADO = "0"` no `wrangler.toml` e volta ao real com KV vazio ou corrompido. O `check-deploy.mjs` agora falha se a produção estiver com simulado ou standby.
- **`check-controle.mjs`:** lê `PAINEL_ADMIN_TOKEN` só do `server/.dev.vars` e nunca o imprime (nem em erros). Neste computador o `.dev.vars` não tem essa variável, então rodaram só os testes sem credencial. O modo `--demo` (liga, confere `/saude` e `/painel`, e no `finally` sempre volta ao real) fica para quem tem a senha.

### RAM por variante (ESP32, PlatformIO, versão 1.2.0)

| Variante | RAM estática (medida no `pio run`) | Framebuffer DMA 128×64 (calculado) | Framebuffer DMA 64×32 (calculado) |
|---|---|---|---|
| Normal (8 bits, 2 listas) | 113.168 B | 65.536 B | 16.384 B |
| Leve (6 bits, 1 lista) | 94.320 B (−18.848 B) | 49.152 B (−16.384 B) | 12.288 B (−4.096 B) |

Os cinco presets têm a mesma RAM estática em cada variante. O DMA é heap alocado em `display.begin()`, por isso não aparece no `pio run`; os valores saem da fórmula da biblioteca 3.1.0 (16 linhas × pixels da cadeia × bits × 2 B) e a placa confirma pelo `apos_dma` do relatório. Os descritores de DMA (~3 KB) mudam pouco. Na leve, a taxa de atualização calculada sobe de 84 Hz (8 bits, `lsbMsbTransitionBit` 3) para 93 Hz (6 bits, 1).

### Verificação local

- `pio test -e native`: 19 testes. `pio run` nos 10 ambientes (5 presets × normal/leve) e `firmware-site.mjs check`: 10 manifestos válidos, leve < normal em todos.
- Servidor: typecheck e 163 testes (4 novos do modo demonstração). Scripts: 18 testes (`node --test "scripts/test/*.test.mjs"`), `montagem.mjs check` e varredura de segredos.
- Produção (só leitura): `check-deploy.mjs` passou em todos os itens; `check-controle.mjs` passou nos testes sem credencial (401 sem senha, 401 com senha errada, 401 antes de ler o corpo, 400 na resolução inválida, 204 no preflight).

### Ainda só a placa valida

Heap mínimo real das duas variantes com TLS e DMA; se a cor de 6 bits é indistinguível no painel; a lista única sem tremidas na troca de tela; consumo real da fonte (os números acima são estimativas); ordem e rotação dos painéis no 2×2; o ciclo do modo demonstração no painel (gol piscando, intervalo, fim); o diagnóstico com um relatório real; o portal cativo em Android e iPhone.

### Verificação remota

- PR #10 mesclado depois da CI verde (checks: typecheck, 163 testes do servidor, 18 testes dos scripts, `montagem.mjs check` e varredura de segredos; firmware: 19 testes nativos e os 10 ambientes compilados). CI e GitHub Pages verdes na `main` (`b4bcac4`).
- Na CI (Linux) a RAM estática medida é 113.144 B na normal e 94.296 B na leve, a mesma economia de 18.848 B medida no Windows (113.168 → 94.320 B); a diferença de 24 B vem do toolchain.
- Responderam HTTP 200: a raiz, `/gravar/`, `/gravar/diagnostico.mjs`, `/bancada/`, `/montagem/`, o `MONTAGEM.md`, os três SVGs, `/controle.html` e o `presets.json`. O `firmware-site.mjs check` validou a cópia baixada do Pages: 10 manifestos e binários, versão `1.2.0+b4bcac4`.
- `check-deploy.mjs` passou de novo depois do merge: produção em modo real, Brasileirão, sem standby. Worker, KV, segredos, tag `brasileirao-v1` e snapshots de ouro não foram alterados.

## Senha de controle e demonstração rápida (11/12/2026)

### Senha de controle

- `npx wrangler secret list` respondeu "Worker painel-brasileirao not found": o wrangler desta máquina está logado em outra conta Cloudflare, que não é a dona do Worker nem do KV de produção. Por isso não dá para listar, cadastrar ou trocar segredos daqui, e o repositório não tem segredos de deploy no GitHub Actions.
- Decisão: a senha que já estava em `server/.painel-admin-token` (fora do git) foi testada no Worker. Um `POST /config` com corpo inválido respondeu 400, ou seja, a senha passou e nada foi gravado. Ela foi copiada para `server/.dev.vars` (no `.gitignore`) sem ser impressa. Gerar uma senha nova sem poder cadastrá-la deixaria o controle quebrado, então não foi gerada.
- `node scripts/check-controle.mjs --demo` com a senha real: sem senha 401; senha aleatória 401; corpo inválido 400; ligar o simulado 200, e `/painel` mostrou o jogo simulado; a restauração respondeu 200 com `modo auto`, Brasileirão, `simulado false` e `standby false`. `/saude` ao final: `competicao brasileirao`, `estado SEM_JOGO`.

### Demonstração rápida

- Causa: com o ciclo de 120 s, o gol de 3 s e o intervalo de 5 s, a placa que consulta a cada 20 s só via o gol por sorte (o guia pedia 10–15 minutos).
- Decisão: o campo opcional `simulado_rapido` (ausente equivale a ligado quando `simulado: true`) troca para um ciclo de 100 s: gols aos 22, 58 e 74 s, cada um por 8 s na resposta; intervalo de 44 a 50 s; fim de 84 a 100 s. Junto, `proxima_consulta_s` passa a 5. Cada fase e cada pausa entre gols dura mais que 5 s, então a placa vê todas.
- A frequência usa o campo `proxima_consulta_s`, que já existe no contrato e que o firmware já obedece. Por isso o firmware não muda e não precisa ser regravado. O campo opcional `poll_ms` (de 5.000 a 300.000) escolhe a consulta só no modo simulado; ausente, fica 5 s na demonstração rápida e 20 s em todo o resto.
- Não mudam: o modo real (sempre 20 s), `DEFAULT_CONFIG`, os snapshots de ouro e o ciclo de 120 s do `MODO_SIMULADO=1`, que segue nos snapshots. O `controle.html` manda só os seis campos, então liga a demonstração rápida sem mudança.
- Tempo esperado na placa: primeiro gol em até 60 s depois de entrar no simulado (até 40 s de espera pelo gol mais até 20 s da última consulta lenta). Os três gols, o intervalo, o fim e as telas de hoje, resultados e tabela aparecem em até cerca de 2 minutos. Um teste novo (`server/test/demo-rapida.test.mjs`) imita a placa nas duas resoluções, em todos os 100 instantes de ativação, e confere tudo em menos de 3 minutos.
- Deploy do Worker: **pendente**. O wrangler daqui está na conta errada (ver acima). Quem tem acesso à conta dona do Worker roda `cd server && npx wrangler deploy`; depois, `node scripts/check-deploy.mjs` e `node scripts/check-controle.mjs --demo`. Até lá, a produção continua com o ciclo de 120 s e a consulta de 20 s.
