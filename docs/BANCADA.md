# Guia da bancada do Painel Brasileirão

Este guia é para montar e testar o painel **sem programar nada**. Você vai: gravar a placa pelo navegador, configurar o Wi-Fi pelo celular, rodar um teste de cores e mandar um relatório.

Versão para o celular: <https://caua-manuel.github.io/painel-brasileirao/bancada/>

---

## Passo 0 — O que você precisa ter

- **ESP32 WROOM-32** (placa "ESP32 DevKit", com dois botões: `EN` e `BOOT`) ou a placa adaptadora / ESP32 Trinity.
- **Cabo USB de dados.** Muitos cabos só carregam: se o computador não "ver" a placa, troque o cabo.
- **4 painéis 64×32** (P3 ou parecidos), com os cabos flat HUB75 e os cabos de energia.
- **Fonte de 5 V e 10 A** para 4 painéis P3 (dimensionamento, fusível, fios e capacitores na [montagem](MONTAGEM.md)).
- A **lista de compras completa**, a **tabela de pinos** de cada modelo e os **diagramas** estão no [guia de montagem](MONTAGEM.md) ([versão para celular](https://caua-manuel.github.io/painel-brasileirao/montagem/)).
- Um computador com **Chrome** ou **Edge** e um celular.

**Regras de segurança da energia**

1. **Nunca** alimente os painéis pela USB da ESP32. A USB só alimenta a placa.
2. O **GND (negativo) tem de ser comum**: fonte, painéis e ESP32 ligados no mesmo negativo.
3. Monte tudo **desligado**. Confira o + e o − da fonte antes de ligar.
4. O firmware começa com brilho baixo (30%) e nunca passa de 80%, para não sobrecarregar a fonte.

```text
   Fonte 5 V                                  Computador
   +    -                                         |
   |    |                                         | USB (dados)
   |    +------------+-----------------+          |
   |                 |                 |      +---+-----+
   +---------+       |  GND comum      +------| GND     |
             |       |                        |  ESP32  |
        +----+-------+----+    cabo HUB75     |         |
        |  painéis (5 V)  |<------------------| pinos   |
        +-----------------+                   +---------+
```

### Ordem dos painéis (vista pela frente)

O cabo que sai da ESP32 entra no painel **1**. Cada painel tem uma seta e as palavras `IN` (entrada) e `OUT` (saída): o cabo sempre sai do `OUT` de um e entra no `IN` do próximo.

```text
   Montagem "serpentina" (padrão do firmware)

   +---------+---------+
   |    2    |    1    |  <-- cabo da ESP32 entra no 1 (canto superior direito)
   +---------+---------+
   |    3    |    4    |  fileira de baixo virada de cabeça para baixo
   +---------+---------+
```

Não se preocupe em acertar de primeira: o **modo de teste** (Passo 3) mostra os números 1-2-3-4 e diz se precisa trocar algo.

---

## Passo 1 — Gravar a placa pelo navegador

1. Abra <https://caua-manuel.github.io/painel-brasileirao/gravar/> no **Chrome** ou **Edge** do computador.
2. Ligue a ESP32 no computador pelo cabo USB (os painéis podem ficar desligados nesta etapa).
3. Escolha o modelo:
   - **Padrão** — ESP32 DevKit ligada com fios nos painéis. *Na dúvida, use este.*
   - **Padrão com FM6126A** — se no Passo 3 a tela ficar preta ou cheia de pontos no Padrão.
   - **1 painel só (64×32)** — para testar com um painel.
   - **Placa adaptadora esp32-hub75-driver** ou **ESP32 Trinity** — se você usa uma dessas placas.
4. Clique em **Instalar**, escolha a porta (`CP2102`, `CH340` ou `USB Serial`) e confirme. Na primeira vez, marque **Apagar**.
5. Espere chegar a 100%.

**Nenhuma porta aparece?** Instale o driver do chip USB da placa (o nome está escrito perto do conector USB):

- CP210x: <https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers>
- CH340/CH341: <https://www.wch-ic.com/downloads/CH341SER_EXE.html>

Se travar em "Connecting", segure o botão **BOOT** até a gravação começar.

---

## Passo 2 — Configurar o Wi-Fi pelo celular

1. Desligue a USB, ligue a fonte dos painéis e depois a ESP32 (pode ser pela USB de novo).
2. O painel mostra **CONECTE NO WI-FI PAINEL-SETUP**.
3. No celular, entre na rede Wi-Fi **Painel-Setup** (não tem senha).
4. A página de configuração abre sozinha. Se não abrir, abra o navegador e digite `192.168.4.1`.
5. Escolha a sua rede, digite a senha e toque em **Salvar e reiniciar**.
6. O painel mostra **CONECTANDO...**, depois **WI-FI OK / BUSCANDO DADOS...** e então os jogos e a tabela.

Dicas:

- A ESP32 só funciona em Wi-Fi de **2,4 GHz** (redes "5G" não aparecem).
- Para trocar de rede depois: **segure BOOT por 5 segundos** com o painel ligado.
- O campo **Avançado** (endereço do servidor) não precisa ser mexido.

O que o painel pode mostrar antes dos jogos:

| No painel | Significa |
|---|---|
| `CONECTE NO WI-FI PAINEL-SETUP` | Falta configurar o Wi-Fi (Passo 2). |
| `CONECTANDO...` | Tentando entrar no Wi-Fi salvo. |
| `SEM WI-FI` | Não conseguiu entrar. Confira a senha ou segure BOOT 5 s para configurar de novo. |
| `WI-FI OK / BUSCANDO DADOS...` | Conectado, esperando o servidor. |
| `SERVIDOR FALHOU / HTTP ...` | Conectou, mas o servidor não respondeu direito. Mande o relatório. |
| Ponto vermelho no canto superior direito | Sem atualização há mais de 2 minutos. A última tela continua; volta sozinho. |

---

## Passo 3 — Modo de teste (sem internet)

Serve para conferir a ordem dos painéis e as cores.

**Como entrar:** ligue a placa e, **logo depois**, enquanto o painel mostra `APERTE BOOT AGORA`, aperte o botão **BOOT** (você tem 3 segundos).
*Não segure o BOOT no instante de ligar: aí a placa entra em modo de gravação e o painel fica apagado. Se acontecer, aperte `EN` e tente de novo.*

Também dá para entrar pela página `/gravar/`, na seção 3, com o botão **Modo de teste**.

O teste mostra 9 telas, 3 segundos cada, e repete:

1. Tudo **vermelho**
2. Tudo **verde**
3. Tudo **azul**
4. Tudo **branco** (meia força)
5. **Barras** de cor: branco, amarelo, ciano, verde, rosa, vermelho, azul, preto
6. **Grade** de linhas a cada 8 pixels, com borda vermelha à direita e embaixo
7. **Números 1-2-3-4**, um grande em cada painel, com moldura colorida
8. **Gradiente**: faixas branca, vermelha, verde e azul indo do escuro (esquerda) ao claro (direita)
9. **Cantos**: `SE` `SD` `IE` `ID` encostados nos quatro cantos e o tamanho no meio

**Para sair:** aperte BOOT de novo (a placa reinicia) ou desligue e ligue.

O certo, olhando de frente:

```text
   +---------+---------+
   |    1    |    2    |
   +---------+---------+
   |    3    |    4    |
   +---------+---------+
```

### Se vir X, o problema é Y

| Se você vir… | Provável causa | O que fazer |
|---|---|---|
| Números trocados de lugar (ex.: 2 1 / 4 3) | Ordem dos cabos diferente da esperada | Foto da tela 7 e da traseira. Não precisa mudar nada ainda. |
| Números 3 e 4 de cabeça para baixo | Fileira de baixo montada sem virar (ou virada sem precisar) | Foto da tela 7. Ajustamos no firmware. |
| Vermelho aparece azul (ou outra troca de cor) | Ordem das cores do painel (RGB/BGR) | Foto das telas 1, 2 e 3. Ajustamos no firmware. |
| Linhas repetidas, imagem "dobrada" ou só metade do painel acesa | Tipo de varredura do painel (1/16 x 1/8) ou fio `E` | Foto da tela 6 (grade) e da etiqueta atrás do painel. |
| Tela preta ou cheia de pontos coloridos aleatórios | Chip do painel (FM6126A) | Grave o modelo **Padrão com FM6126A** e teste de novo. |
| Brilho fraco, branco puxando para o vermelho/amarelo | Fonte fraca ou fio de energia fino/longo | Confira a fonte (≥ 4 A) e os cabos de energia. O teste usa só 30% de brilho. |
| Tremido (flicker) ou chuviscos | Cabo flat longo/mal encaixado, falta de GND comum | Reencaixe os cabos, encurte, confira o GND comum. |
| Um painel apagado e os outros normais | Energia ou cabo daquele painel | Confira o cabo de energia e o flat que chega nele (`OUT` → `IN`). |
| Todos apagados | Fonte desligada, cabo da ESP32 no `OUT` em vez do `IN`, ou modelo errado | Confira a seta/`IN` do painel 1 e o modelo gravado. |
| Placa reinicia sozinha | Queda de tensão (o relatório mostra `reset=queda_de_tensao`) | Use outra fonte/cabo USB; nunca alimente painéis pela USB. |

---

## Passo 4 — Ver o painel de verdade

Saia do teste (BOOT ou reinício). Com Wi-Fi configurado, em menos de 1 minuto devem aparecer os jogos do dia ou, sem jogos, os resultados e a **tabela rolando**.

Anote:

- se o texto está nítido e no lugar certo;
- se a tabela rola suave;
- se as cores batem com o [simulador](https://caua-manuel.github.io/painel-brasileirao/?server=https://painel-brasileirao.painel-brasileirao.workers.dev) aberto no computador;
- se alguma vez o painel apagou ou reiniciou.

Teste de queda: desligue o roteador por **3 minutos**. O painel deve continuar mostrando a última tela e, depois de 2 minutos, acender um **ponto vermelho** no canto superior direito. Religue o roteador: o ponto some sozinho em até 1 minuto.

---

## Passo 4b — Modo demonstração (jogo simulado)

Serve para ver todas as telas sem esperar um jogo de verdade. Quem tem a senha de administrador liga e desliga; o painel não precisa ser regravado.

1. Abra o [controle](https://caua-manuel.github.io/painel-brasileirao/controle.html), informe o endereço do servidor (`https://painel-brasileirao.painel-brasileirao.workers.dev`), clique em carregar, marque **Usar jogo simulado** e salve com a senha.
2. O painel entra no jogo simulado **BOT × BAH** na consulta seguinte (até 20 s; se o servidor ainda não espalhou a mudança, até 1 minuto). A partir daí ele consulta o servidor **a cada 5 s** e o jogo se repete a cada **100 s** (demonstração rápida):

| Segundos do ciclo | O que aparece |
|---|---|
| 0–14 | **Hoje** (jogo das 21:00) e a **tabela rolando** |
| 14–44 | **Ao vivo**, 1º tempo, com o minuto andando |
| 22, 58 e 74 | **GOL!** piscando (BOT, BAH, BOT); cada gol fica 8 s no servidor, e o painel pisca 3 s |
| 44–50 | **INTERVALO** |
| 50–84 | **Ao vivo**, 2º tempo |
| 84–100 | **Fim**: **resultados** com o placar final (2 × 1) e a tabela |

3. Tempo esperado olhando a placa: o **primeiro gol aparece em até 1 minuto** depois que o painel entrou no simulado (no pior caso, 40 s de espera pelo gol mais até 20 s da última consulta lenta). **Em até 2 minutos** aparecem os três gols, o intervalo, o fim e as telas de hoje, resultados e tabela. Anote o que viu. Quem programa pode voltar ao ciclo antigo de 120 s com consulta a cada 20 s mandando `"simulado_rapido": false` no `POST /config`, ou escolher a consulta com `"poll_ms"` (de 5.000 a 300.000; só vale no simulado).
4. **Para desligar**, volte ao controle, desmarque **Usar jogo simulado** (e **Apagar o painel**, se tiver marcado) e salve. Em até 1 minuto o painel volta aos jogos reais e à consulta a cada 20 s. Confira em <https://painel-brasileirao.painel-brasileirao.workers.dev/saude>: o `estado` deve voltar ao do dia (por exemplo `SEM_JOGO`) e a competição deve ser `brasileirao`.

> O jogo simulado **nunca** é o padrão: se a configuração salva sumir ou estiver corrompida, o servidor volta sozinho ao modo real. Quem programa confere com `node scripts/check-deploy.mjs <url>` (falha se o simulado ou o standby estiverem ligados em produção) e com `node scripts/check-controle.mjs --demo` (liga, confere e desliga; usa a senha só do `server/.dev.vars` e nunca a imprime).

---

## Passo 5 — Mandar o relatório e as fotos

**Relatório (pelo navegador):**

1. Ligue a placa no computador pela USB.
2. Abra <https://caua-manuel.github.io/painel-brasileirao/gravar/>, vá até a seção **4** e clique em **Conectar**. Escolha a porta.
3. Espere uns 30 segundos com o painel funcionando e clique em **Pedir relatório**.
4. A página mostra o **diagnóstico** com semáforo (verde = OK, amarelo = atenção, vermelho = erro) e o que fazer em cada caso: Wi-Fi fraco, memória baixa, servidor sem resposta, reinício por queda de tensão (fonte) ou por travamento, taxa de quadros baixa.
5. Clique em **Copiar relatório + diagnóstico** e cole na conversa.

**Variante leve:** se o diagnóstico mostrar **heap mínimo menor que 30 KB** ou **reinícios** (`reset=watchdog` ou `reset=queda_de_tensao`), grave de novo pelo `/gravar/` escolhendo a **variante leve** do mesmo modelo. Ela usa cerca de 18 KB a menos de RAM fixa e cerca de 16 KB a menos de memória de tela, com as mesmas telas. Queda de tensão é quase sempre a fonte: confira a [montagem](MONTAGEM.md) antes.

*Outra forma:* qualquer monitor serial a **115200**; digite `relatorio` e Enter. Outros comandos: `teste`, `sair`, `portal`, `esquecer` (apaga o Wi-Fi salvo), `reiniciar`, `ajuda`.

O relatório parece com isto (não tem senha):

```text
=== RELATORIO PAINEL ===
versao: 1.2.0 (abc1234)
preset: padrao 128x64 driver=SHIFTREG clock=8MHz
modo: normal ligado_ha=312 s reset=energia
heap: livre=61234 min=48120
wifi: conectado rssi=-58 reconexoes=0
url: https://painel-brasileirao.painel-brasileirao.workers.dev
http: ultimo=200 atualizado=ha 7 s falhas=0
listas: recebidas=15 telas=6
desenho: laco=24.6/s quadros=11.2/s mais_lento=19 ms
brilho: 55% (teto 80%)
memoria: variante=normal cor=8bits listas=2 apos_dma=152340
=== FIM ===
```

(Os números acima são só um exemplo.)

**Fotos (com o celular, de frente e sem flash):**

1. Tela 7 do teste (números 1-2-3-4).
2. Telas 1, 2 e 3 (vermelho, verde, azul).
3. Tela 9 (cantos) e tela 6 (grade).
4. O painel funcionando com a tabela.
5. A traseira: cabos flat, cabos de energia e a ESP32.
6. A etiqueta de um painel (traseira) e a etiqueta da fonte.

---

## Checklist

- [ ] Fonte 5 V 10 A com fusível, GND comum entre fonte, painéis e ESP32 ([montagem](MONTAGEM.md))
- [ ] Cabos flat no sentido certo: ESP32 → IN do 1, OUT → IN do próximo
- [ ] Painéis **não** alimentados pela USB
- [ ] Placa gravada pela página `/gravar/` (anotar o modelo escolhido)
- [ ] Wi-Fi configurado pelo celular (rede Painel-Setup)
- [ ] Modo de teste: cores certas (vermelho, verde, azul, branco)
- [ ] Modo de teste: números 1-2-3-4 no lugar certo
- [ ] Modo de teste: texto nos quatro cantos, sem cortes
- [ ] Modo de teste: sem linhas repetidas nem flicker
- [ ] Painel real mostrando jogos/tabela
- [ ] Teste de queda do roteador: ponto vermelho após 2 min e volta sozinho
- [ ] Modo demonstração: ao vivo, gol piscando, intervalo, fim, hoje, resultados e tabela rolando
- [ ] Modo demonstração desligado no fim (`/saude` com o estado real e `brasileirao`)
- [ ] Diagnóstico do `/gravar/` todo verde (ou variante leve gravada, se ele pedir)
- [ ] Relatório + diagnóstico copiados e enviados
- [ ] Fotos enviadas

---

## Para quem programa

- Compilar localmente: `pio run -e esp32dev` em `firmware/` (ambientes: `esp32dev`, `esp32dev_fm6126a`, `esp32dev_64x32`, `adaptador`, `trinity` e a variante leve de cada um, com o sufixo `_leve`). O binário completo fica em `firmware/.pio/build/<ambiente>/firmware-completo.bin` e grava em `0x0` com `esptool.py --chip esp32 write_flash 0x0 firmware-completo.bin`.
- Todos de uma vez, com os manifestos do gravador: `bash scripts/build-firmware.sh`.
- Pinos, ordem dos painéis, varredura, chip, clock e cores ficam em [firmware/include/hardware.h](../firmware/include/hardware.h).
- `secrets.h` é opcional (só para quem compila e não quer usar o portal); veja [firmware/README.md](../firmware/README.md).
