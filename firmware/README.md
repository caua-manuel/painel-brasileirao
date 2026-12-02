# Firmware do Painel Brasileirão

## Conformidade do interpretador

Instale o PlatformIO e disponibilize o GCC nativo no `PATH`. No Windows, use MinGW-w64 em um diretório sem espaços. Instale as dependências do servidor com `npm ci` em `server/`. Em `firmware/`, execute `pio test -e native`.

O teste gera listas de desenho com o compositor do servidor e executa o interpretador do simulador em Node. Ele compara a saída RGB pixel a pixel em 64×32 e 128×64, incluindo três instantes da tabela, glifos, recorte e escalas.

O `FONT` de `simulator/index.html` é a fonte de verdade. Após editar a fonte, execute `node firmware/scripts/generate-font.mjs` na raiz para atualizar `lib/desenho/fonte.h`. O teste nativo verifica se o cabeçalho corresponde ao simulador.
