# Firmware do Painel Brasileirão

## Conformidade do interpretador

Instale o PlatformIO e disponibilize o GCC nativo no `PATH`. No Windows, use MinGW-w64 em um diretório sem espaços. Instale as dependências do servidor com `npm ci` em `server/`. Em `firmware/`, execute `pio test -e native`.

O teste gera listas de desenho com o compositor do servidor e executa o interpretador do simulador em Node. Ele compara a saída RGB pixel a pixel em 64×32 e 128×64, incluindo três instantes da tabela, glifos, recorte e escalas.

O `FONT` de `simulator/index.html` é a fonte de verdade. Após editar a fonte, execute `node firmware/scripts/generate-font.mjs` na raiz para atualizar `lib/desenho/fonte.h`. O teste nativo verifica se o cabeçalho corresponde ao simulador.

## Compilação e ligação

Em `firmware/`, `pio run -e esp32dev` compila para quatro módulos 64×32 de varredura 1/16 numa grade 2×2. `pio run -e esp32dev_64x32` define `PANEL_2X2=0` e compila para um módulo. O alvo é o ESP32 clássico (`esp32dev`). `include/config.h` define os pinos e a cadeia. Para gravar na placa, copie `include/secrets.example.h` para `include/secrets.h` e preencha o endereço do Worker e as credenciais Wi-Fi. Sem esse arquivo, o firmware compila com a consulta desativada.

Os GPIO padrão da biblioteca são R1/G1/B1 = 25/26/27, R2/G2/B2 = 14/12/13, A/B/C/D = 23/19/5/17, LAT/OE/CLK = 4/15/16. E fica desconectado (`-1`). Para a grade 2×2, `HUB75_CHAIN` usa `CHAIN_TOP_RIGHT_DOWN`. `HUB75_DRIVER` começa como `SHIFTREG` e pode ser trocado por `FM6126A` para o chip correspondente. A montagem e a profundidade de cor dependem da validação na placa.

A consulta é HTTPS com validação do nome do servidor e raízes públicas Google Trust Services R1/R4 e ISRG Root X1/X2. O firmware sincroniza o relógio por NTP para verificar a validade dos certificados. `DEV_INSECURE=1` permite HTTP e desliga a verificação TLS durante o desenvolvimento. O parser usa ArduinoJson 6 em fluxo, com filtro para metadados e documento estático abaixo de 12 KiB, e descarta respostas acima de 8 KiB. Só publica uma lista depois de validá-la completamente.

## Exibição

A rotação segue `dur_ms` e mantém a posição ao atualizar a lista. A tela de gol tem prioridade e alterna entre 100% e 25% do brilho configurado a cada 250 ms. Em standby ou com uma lista de telas vazia, a matriz fica apagada e a tarefa de rede continua. Se a última resposta aceita tiver mais de 90 segundos, a rotação continua com a lista anterior e um pixel vermelho aparece no canto superior direito.
