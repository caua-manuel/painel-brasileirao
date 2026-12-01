# 0003. Simulador web antes do firmware, hospedado no GitHub Pages

**Status:** aceito

**Contexto.** O hardware (painel físico) só chega depois, e o visual precisa ser decidido antes.

**Decisão.** Um simulador estático (HTML) interpreta a lista de desenho e desenha a matriz de LEDs. Ele consome o endpoint real do servidor ou, sem servidor, uma lista simulada. Publicado no GitHub Pages por GitHub Actions.

**Consequências.** O repositório precisa ser público para usar Pages no plano grátis; por isso nenhum segredo pode existir no histórico do git. O servidor precisa liberar CORS no endpoint do painel. O protótipo atual (`simulator/index.html`) tem layout próprio e é descartável: quando o servidor gerar as telas, o simulador perde a lógica de layout.
