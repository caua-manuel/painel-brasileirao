# Firmware do Painel Brasileirão

Quem só quer gravar a placa não precisa deste arquivo: use a página [/gravar/](https://caua-manuel.github.io/painel-brasileirao/gravar/) e o [guia da bancada](../docs/BANCADA.md).

## Conformidade do interpretador

Instale o PlatformIO e disponibilize o GCC nativo no `PATH`. No Windows, use MinGW-w64 em um diretório sem espaços. Instale as dependências do servidor com `npm ci` em `server/`. Em `firmware/`, execute `pio test -e native`.

O teste de pixels gera listas de desenho com o compositor do servidor e executa o interpretador do simulador em Node. Ele compara a saída RGB pixel a pixel em 64×32 e 128×64, incluindo três instantes da tabela, glifos, recorte e escalas. Os testes `test_bancada` e `test_config` cobrem as telas do modo de teste, os avisos locais, a ordem de cores, o teto de brilho, o `config` da resposta, a validação do endereço do servidor e o relatório serial.

O `FONT` de `simulator/index.html` é a fonte de verdade. Após editar a fonte, execute `node firmware/scripts/generate-font.mjs` na raiz para atualizar `lib/desenho/fonte.h`. O teste nativo verifica se o cabeçalho corresponde ao simulador.

## Presets de hardware

Pinos, geometria e parâmetros do HUB75 ficam só em [include/hardware.h](include/hardware.h). Cada ambiente do `platformio.ini` escolhe um preset e pode sobrescrever qualquer campo com `-D HW_<CAMPO>=valor`.

| Ambiente | Preset | Montagem |
|---|---|---|
| `esp32dev` | `padrao` | Pinagem padrão da biblioteca ESP32-HUB75-MatrixPanel-DMA 3.1.0, 2×2 módulos 64×32 (128×64) |
| `esp32dev_fm6126a` | `padrao` + `HW_DRIVER=FM6126A` | Idem, módulos com chip FM6126A |
| `esp32dev_64x32` | `padrao` + `PANEL_2X2=0` | Um módulo 64×32 |
| `adaptador` | `adaptador` | Placa [esp32-hub75-driver](https://github.com/rorosaurus/esp32-hub75-driver) para ESP32-DEVKIT-V1, pinagem `ESP32_FORUM_PINOUT` da [SmartMatrix](https://github.com/pixelmatix/SmartMatrix/blob/master/src/MatrixHardware_ESP32_V0.h) |
| `trinity` | `trinity` | [ESP32 Trinity](https://github.com/witnessmenow/ESP32-Trinity): pinagem padrão com E no GPIO 18 |

Cada ambiente acima tem uma variante `<ambiente>_leve` com a mesma pinagem (veja "Variantes de memória").

A tabela de pinos HUB75 → GPIO de cada preset fica no [guia de montagem](../docs/MONTAGEM.md), gerada a partir do `hardware.h` por `node scripts/montagem.mjs write`; a CI (`montagem.mjs check`) falha se ela divergir.

Parâmetros por preset: tamanho do módulo, grade (`HW_ROWS`/`HW_COLS`), ordem do encadeamento (`HW_CHAIN`, serpentina `CHAIN_TOP_RIGHT_DOWN` por padrão ou normal `CHAIN_TOP_LEFT_DOWN_ZZ`), varredura (`HW_SCAN` 16 ou 8; 1/8 usa o mapeamento `FOUR_SCAN_32PX_HIGH` da biblioteca e ainda não foi validado em placa), chip (`HW_DRIVER`), clock (`HW_CLOCK_MHZ` 8, 10, 15 ou 20; a biblioteca 3.1.0 trata 10 como 8 e 15 como 16), latch blanking, fase do clock, ordem de cores (`HW_COLOR_ORDER`: RGB, RBG, GRB, GBR, BRG ou BGR), teto de brilho (`HW_BRIGHTNESS_MAX`, padrão 80%) e brilho de partida (`HW_BRIGHTNESS_BOOT`, padrão 30%).

**Criar um preset novo:** copie um bloco `#elif HW_PRESET == ...` em `hardware.h`, crie um ambiente com `extends = esp32_base` e `-D HW_PRESET=<número>` e, para publicá-lo no gravador web, acrescente o ambiente à lista `presets` de [scripts/firmware-site.mjs](../scripts/firmware-site.mjs). Uma variante simples (outro chip, outra ordem de cores) não precisa de preset: basta um ambiente com o `-D` correspondente.

## Compilação e binário completo

Em `firmware/`, `pio run -e <ambiente>` compila. O script `scripts/firmware_bin.py` mescla bootloader (0x1000), partições (0x8000), `boot_app0` (0xE000) e aplicação (0x10000) em `.pio/build/<ambiente>/firmware-completo.bin`, gravável de uma vez em `0x0`:

```sh
esptool.py --chip esp32 --baud 460800 write_flash 0x0 .pio/build/esp32dev/firmware-completo.bin
```

Na raiz, `bash scripts/build-firmware.sh [saída]` compila todos os presets publicados, gera os manifestos do ESP Web Tools e os valida. A CI faz o mesmo a cada push (artefato `firmware-bancada`) e o workflow do Pages publica o resultado em `/gravar/firmware/`. `FIRMWARE_BUILD` acrescenta o commit à versão exibida no relatório.

## Wi-Fi, servidor e `secrets.h`

O binário publicado não tem credenciais. Sem rede salva na NVS, o firmware abre o ponto de acesso aberto `Painel-Setup` com um portal cativo (DNS para `192.168.4.1`) que lista as redes, recebe a senha e, no campo Avançado, o endereço do servidor. O padrão embutido é o Worker público `https://painel-brasileirao.painel-brasileirao.workers.dev`. Os valores ficam na NVS (namespace `painel`: `ssid`, `senha`, `url`). O portal também abre segurando BOOT por 5 s ou com os comandos seriais `portal` e `esquecer`; aberto pelo botão com uma rede já salva, volta ao uso normal após 10 min sem ninguém conectado.

`include/secrets.example.h` serve só para quem compila localmente e prefere não usar o portal: copie para `include/secrets.h` (ignorado pelo git). Esses valores viram o padrão quando a NVS está vazia; o que for salvo pelo portal tem prioridade. Nunca publique um binário compilado com `secrets.h` — `scripts/build-firmware.sh` recusa esse arquivo na CI.

A consulta é HTTPS com validação do nome do servidor e raízes públicas Google Trust Services R1/R4 e ISRG Root X1/X2. O firmware sincroniza o relógio por NTP para verificar a validade dos certificados. `DEV_INSECURE=1` permite HTTP e desliga a verificação TLS durante o desenvolvimento. O parser usa ArduinoJson 6 em fluxo, com filtro para metadados e documento estático abaixo de 12 KiB, e descarta respostas acima de 8 KiB. Só publica uma lista depois de validá-la completamente.

## Exibição, modos e diagnóstico

- **Partida:** brilho de 30% e o aviso `APERTE BOOT AGORA` por 3 s. Apertar BOOT nessa janela (ou digitar `teste`) abre o modo de teste. Segurar BOOT no instante do reset põe o ESP32 em modo de gravação, por isso a janela.
- **Avisos locais** enquanto não chega a primeira lista: `CONECTE NO WI-FI PAINEL-SETUP`, `CONECTANDO...`, `SEM WI-FI`, `WI-FI OK / BUSCANDO DADOS...` e `SERVIDOR FALHOU / HTTP n`.
- **Rotação:** segue `dur_ms` e mantém a posição ao atualizar a lista. A tela de gol tem prioridade e alterna entre 100% e 25% do brilho configurado a cada 250 ms. Em standby ou com uma lista vazia, a matriz fica apagada e a tarefa de rede continua.
- **Brilho:** `config.brilho` da resposta, limitado ao teto do preset (80%). Sem `config.brilho` válido, 30%.
- **Quedas:** sem resposta válida há mais de 2 minutos, a última lista continua com um pixel vermelho no canto superior direito. O Wi-Fi reconecta com espera crescente de 10 s a 60 s e a consulta retoma sozinha.
- **Modo de teste:** 9 telas de 3 s (vermelho, verde, azul, branco a meia intensidade, barras, grade de 8 px, números 1-4 por módulo, gradiente, texto nos cantos). Sai com BOOT, `sair` ou reinício. Não usa Wi-Fi.
- **Serial (115200):** uma linha por ciclo de consulta (`painel ok http=200 telas=6 heap=… min=… idade_s=… rssi=…`). Comandos: `relatorio`, `teste`, `sair`, `portal`, `esquecer`, `reiniciar`, `ajuda`. Se o menor heap livre desde o boot cair abaixo de 30 KB, o log mostra `ALERTA heap baixo` uma vez e o relatório marca o alerta.

## Memória

Valores do `pio run` (RAM estática). O heap livre em execução, com TLS e DMA ativos, só a placa mede: o boot imprime `heap livre=… apos o DMA do painel` e o relatório traz o mínimo desde o boot.

| Recurso | RAM estática | Observação |
|---|---|---|
| Base anterior (consulta, parser, rotação) | 112.280 B | medida antes desta versão |
| Versão 1.1.0 completa | 113.160 B (+880 B) | ajustes da NVS (220 B), contadores e estado dos modos |
| Versão 1.2.0, variante normal | 113.168 B (+8 B) | heap após o DMA guardado para o relatório |
| Versão 1.2.0, variante leve | 94.320 B (−18.848 B) | lista de desenho única; o DMA também encolhe (heap, ver abaixo) |
| Portal Wi-Fi (WebServer + DNSServer) | 0 B estático | criado só no modo portal, sem TLS nem lista em uso; estimativa de poucos KB de heap, mais a pilha de 8 KB da tarefa, que substitui a da tarefa de rede |
| Modo de teste e avisos locais | 0 B estático | até 48 comandos (~0,8 KB) na pilha do laço durante o desenho |
| Relatório serial | 0 B estático | 900 B na pilha do laço só durante o comando |

Flash: 76,6% (1.003.529 B de 1.310.720 B), +54 KB pelo portal e pela NVS.

### Variantes de memória (normal e leve)

Plano B para o risco de heap: cada preset é publicado também como `<ambiente>_leve` (bloco `[leve]` do `platformio.ini`). O contrato, as telas e o servidor são os mesmos.

| Diferença | Normal | Leve | Economia |
|---|---|---|---|
| Profundidade de cor do DMA (`PIXEL_COLOR_DEPTH_BITS`) | 8 bits | 6 bits | framebuffer 128×64: 65.536 → 49.152 B de heap (−16.384 B); 64×32: 16.384 → 12.288 B (−4.096 B). Calculado pela fórmula da biblioteca 3.1.0 (linhas × pixels da cadeia × bits × 2 B) |
| Listas de desenho (`PANEL_SINGLE_LIST`) | 2 (a rede preenche uma enquanto a outra é desenhada) | 1 + 8 KB brutos para o corpo da resposta | −18.848 B de RAM estática, medido pelo `pio run` (113.168 → 94.320 B) |
| Buffer duplo do DMA | desligado | desligado | já não gastava nada |

- **6 e não 4 ou 5 bits:** a biblioteca 3.1.0 só tem tabela CIE nativa para 4, 6, 7 e 8 bits (5 não compila), e com 4 bits o fundo `#0B2A18` das barras viraria preto (o verde 42 cai para 0). Com 8 bits a biblioteca já sobe o `lsbMsbTransitionBit` para 3 para atingir 60 Hz, então a diferença visível entre 8 e 6 bits é pequena.
- **Lista única:** a tarefa de rede baixa o corpo inteiro para 8 KB brutos sem trava e só então decodifica sobre a lista em uso, com a trava e sem gol na tela; a decodificação parte da memória (milissegundos), então o laço perde no máximo um quadro. Se o corpo vier inválido depois de baixado, a lista é esvaziada e o painel fica apagado até a próxima resposta válida (na normal, a lista anterior continuaria). Gol em andamento: a nova lista espera o gol terminar, como na normal.
- O boot e o relatório mostram `variante=… cor=…bits`, e o relatório traz `memoria: … apos_dma=…`, o heap livre logo após alocar o DMA. A CI publica a RAM estática medida de cada binário no `presets.json` e falha se a leve não for menor que a normal.
