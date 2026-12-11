# Montagem do painel (fios, encadeamento e fonte)

Guia para montar 4 painéis HUB75 P3 de 64×32 em 2×2 (128×64) com uma ESP32, sem precisar programar.
Leia tudo antes de ligar a fonte na tomada. Depois de montar, siga para o [gravador](https://caua-manuel.github.io/painel-brasileirao/gravar/) e o [guia da bancada](BANCADA.md).

> **Segurança:** a fonte de 5 V é ligada na tomada (127/220 V). Faça as ligações do lado da tomada com tudo **desligado**, com a tampa da fonte fechada e, se não tiver experiência, peça ajuda a quem tenha. Nada neste guia exige abrir a fonte.

## 1. Antes de começar: lista de compras e checagem

- [ ] 4 painéis HUB75 **P3 64×32** (todos do mesmo modelo), cada um com seu **cabo flat de 16 vias** e seu **cabo de força** (vermelho e preto).
- [ ] 1 **ESP32 DevKit** (ESP32-WROOM-32, 30 ou 38 pinos), ou a placa adaptadora esp32-hub75-driver, ou a ESP32 Trinity.
- [ ] Para a DevKit ligada com fios: **16 jumpers fêmea-fêmea** (ou fêmea-macho, conforme a placa). Uma placa adaptadora dispensa os jumpers.
- [ ] 1 **fonte chaveada de 5 V e 10 A** (50 W) ou mais. Ver o dimensionamento abaixo.
- [ ] 1 **porta-fusível com fusível de 10 A** (tipo lâmina automotiva serve) para o fio positivo da saída da fonte.
- [ ] **Fio de 1,5 mm²** (16 AWG), vermelho e preto, da fonte até o ponto de distribuição; ou 2,5 mm² se a fonte for de 20 A.
- [ ] Bornes ou conectores tipo Wago para distribuir o +5 V e o GND.
- [ ] 4 **capacitores eletrolíticos de 1000 µF, 16 V ou mais** (um por painel; respeite o + e o −).
- [ ] 1 **cabo USB de dados** (o de carregar celular nem sempre tem os fios de dados: teste se o computador "enxerga" a placa).
- [ ] Um computador com **Chrome ou Edge**, e um celular para configurar o Wi-Fi.
- [ ] Wi-Fi de **2,4 GHz** no local (a ESP32 não usa 5 GHz).

## 2. Tabela de pinos (HUB75 → GPIO da ESP32)

A tabela é gerada automaticamente a partir do [firmware/include/hardware.h](../firmware/include/hardware.h), a mesma fonte usada para compilar cada modelo do gravador. Se você usa a placa adaptadora ou a Trinity, a placa já faz essas ligações: a tabela serve só para conferência.

<!-- pinos:inicio (gerado por scripts/montagem.mjs; não edite à mão) -->

| Sinal HUB75 | Pino do conector | GPIO (padrao) | GPIO (adaptador) | GPIO (trinity) |
|---|---|---|---|---|
| R1 | 1 | **25** | **2** | **25** |
| G1 | 2 | **26** | **15** | **26** |
| B1 | 3 | **27** | **4** | **27** |
| R2 | 5 | **14** | **16** | **14** |
| G2 | 6 | **12** | **27** | **12** |
| B2 | 7 | **13** | **17** | **13** |
| A | 9 | **23** | **5** | **23** |
| B | 10 | **19** | **18** | **19** |
| C | 11 | **5** | **19** | **5** |
| D | 12 | **17** | **21** | **17** |
| E | 8 | não ligar | não ligar | **18** |
| LAT | 14 | **4** | **26** | **4** |
| OE | 15 | **15** | **25** | **15** |
| CLK | 13 | **16** | **22** | **16** |
| GND | 4, 8\*, 16 | GND | GND | GND |

\* O pino 8 é o **E** só em módulos de 64 linhas. Nos módulos 64×32 (varredura 1/16) deste projeto ele é GND ou fica sem uso: não ligue nada da ESP32 nele.

- **padrao**: ESP32 DevKit ligada com fios (pinagem padrão da biblioteca). Modelos do gravador: `padrao-128x64`, `padrao-128x64-fm6126a`, `padrao-64x32` (e a variante leve de cada um, com a mesma pinagem).
- **adaptador**: placa adaptadora esp32-hub75-driver (a placa já faz as ligações). Modelos do gravador: `adaptador-128x64` (e a variante leve de cada um, com a mesma pinagem).
- **trinity**: ESP32 Trinity (encaixa direto no painel; a placa já faz as ligações). Modelos do gravador: `trinity-128x64` (e a variante leve de cada um, com a mesma pinagem).

<!-- pinos:fim -->

O conector HUB75 tem 16 pinos em duas fileiras. O **pino 1** costuma ter uma seta ou um ▲ marcado no plástico ou na placa; a ranhura (chanfro) do conector ajuda a não inverter o cabo.

> **Pinos de partida:** os GPIO 2, 5, 12 e 15 também participam da partida da ESP32. Se a placa não gravar ou não ligar com o cabo HUB75 conectado, solte o cabo do painel, grave, e ligue de novo.

## 3. Diagramas

### (a) ESP32 → primeiro painel (modelo padrão, com fios)

![Ligação da ESP32 no conector IN do painel 1](montagem/ligacao-esp32.svg)

Use sempre o conector **IN** (entrada) do painel 1. O painel tem dois conectores iguais; uma seta impressa na placa mostra o sentido dos dados, do IN para o OUT.

### (b) Encadeamento 2×2: ordem 1-2-3-4 e sentido dos cabos

![Encadeamento dos 4 painéis visto de trás e de frente](montagem/encadeamento-2x2.svg)

- Visto **de trás**: ESP32 → IN do 1 (alto à esquerda); OUT do 1 → IN do 2 (alto à direita); OUT do 2 → IN do 3 (baixo à direita); OUT do 3 → IN do 4 (baixo à esquerda). O OUT do 4 fica livre.
- A fileira de baixo fica **girada 180°** (de cabeça para baixo) em relação à de cima. É assim que o firmware espera (`CHAIN_TOP_RIGHT_DOWN`, "serpentina"), e os cabos ficam curtos.
- Visto **de frente**: o painel 1 fica no alto à direita.
- Se a imagem aparecer com pedaços trocados, use o modo de teste do [guia da bancada](BANCADA.md) (tela com os números 1 a 4) para descobrir qual módulo está fora do lugar.

### (c) Alimentação

![Fonte de 5 V para cada painel, GND comum e ESP32](montagem/alimentacao.svg)

- Cada painel recebe **seu próprio par de fios** (vermelho no +5 V, preto no GND) vindo do ponto de distribuição. Não alimente um painel "pelo outro".
- O **GND é comum**: o negativo da fonte, o GND de todos os painéis e o GND da ESP32 precisam estar ligados entre si. Sem isso a imagem fica com lixo ou não aparece.
- A ESP32 pode ser alimentada de duas formas. Escolha **uma**:
  1. **Pela fonte**: fio do +5 V da fonte no pino **5V/VIN** da ESP32, e GND no GND. Para gravar pelo USB, **solte antes o fio do VIN** (o GND fica).
  2. **Pelo USB** o tempo todo (carregador de celular), **sem** o fio do VIN; o GND da ESP32 continua ligado ao GND da fonte.
- **Risco de energizar por dois lados:** com o USB do computador e o VIN da fonte ligados ao mesmo tempo, a corrente pode voltar pela placa para a porta USB do computador (nem toda placa tem um diodo de proteção). Por isso a regra acima: nunca os dois juntos.
- Os painéis **nunca** são alimentados pela ESP32 nem pelo USB.

## 4. Dimensionamento da fonte (em linguagem simples)

> **Tudo nesta seção é estimativa** feita com dados típicos de painéis P3 64×32 (cerca de 4 A por painel com tela toda branca e brilho máximo). O consumo real depende do modelo do painel. Confirme com um alicate amperímetro ou com o amperímetro da fonte de bancada, se tiver.

O brilho que importa é o que o painel recebe. O firmware nunca passa de **80%** (teto do modelo), mesmo que o servidor peça mais, e usa **30%** na partida, nos avisos e no modo de teste. As telas do placar são quase todas fundo preto com texto, então o consumo típico fica bem abaixo do pico.

| Brilho | Típico (telas do placar) | Pico teórico (4 painéis todo brancos) |
|---|---|---|
| 30% | ≈ 1,2 A | ≈ 4,8 A |
| 50% | ≈ 1,7 A | ≈ 8 A |
| 80% (teto do firmware) | ≈ 2,4 A | ≈ 12,8 A |

*Estimativa:* "típico" supõe cerca de 15% dos LEDs acesos mais ≈ 0,5 A da ESP32 e dos chips dos painéis; "pico teórico" é a tela toda branca, que as telas do placar não mostram. O modo de teste chega perto de 2,5 A (branco a meia intensidade com brilho de 30%).

Recomendações:

- **Fonte:** 5 V e **10 A** (50 W) atende com folga o uso normal até 80%. Para quem quer margem para imagens com muito branco, 5 V 20 A (100 W).
- **Fusível:** **10 A** no fio positivo, logo na saída da fonte (com fonte de 20 A e fio de 2,5 mm², use 20 A). O fusível protege os fios em caso de curto.
- **Bitola:** da fonte até a distribuição, **1,5 mm²** (16 AWG) para até 10 A em trechos de até 1 m; **2,5 mm²** (14 AWG) para 20 A ou trechos mais longos. Da distribuição até cada painel, o cabo de força que vem com o painel serve (≈ 4 A cada).
- **Capacitor de desacoplamento:** um eletrolítico de **1000 µF, 16 V ou mais**, na entrada de 5 V de cada painel (perna mais longa / lado sem a faixa no +5 V). Ele segura os picos rápidos de corrente e evita a queda de tensão que reinicia a ESP32 (brownout).
- **Ajuste fino:** a maioria das fontes tem um trimpot "V ADJ". Deixe entre 5,0 e 5,2 V medidos no painel mais longe. Não passe de 5,3 V.

## 5. Erros comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| O computador não mostra nenhuma porta | Cabo USB só de carga, ou falta o driver | Troque o cabo; instale o driver indicado no [gravador](https://caua-manuel.github.io/painel-brasileirao/gravar/) |
| Painel reinicia ao mostrar muito branco; relatório com `reset=queda_de_tensao` | Fonte fraca, fio fino ou longo, falta de capacitor | Fonte de 10 A, fios de 1,5 mm², capacitores, brilho menor |
| Imagem com lixo, piscando ou sem nada | **GND faltando** entre ESP32 e painéis | Ligue o GND da ESP32 ao GND da fonte e confira o GND no cabo HUB75 |
| Só o primeiro painel acende, ou os outros mostram lixo | **Cabo no OUT em vez do IN** (fita IN/OUT invertida) | A ESP32 vai no IN do 1; cada OUT vai no IN do próximo, seguindo a seta do painel |
| Metades trocadas ou de cabeça para baixo | Ordem dos painéis diferente da serpentina | Monte como no diagrama (b); confira com o modo de teste |
| Cores trocadas (vermelho aparece azul) | Fios R/B trocados ou painel com outra ordem de cores | Confira R1/B1/R2/B2 na tabela; se estiverem certos, mande o relatório |
| Tela preta ou com chiado no modelo padrão | Painel com chip FM6126A | Grave o modelo "Padrão com chip FM6126A" |
| A placa não grava com o painel ligado | Pinos de partida (2, 5, 12, 15) puxados pelo painel | Solte o cabo HUB75 para gravar |
| ESP32 esquenta ou o computador avisa sobrecarga no USB | USB e VIN da fonte ligados ao mesmo tempo | Solte o fio do VIN sempre que usar o USB do computador |
