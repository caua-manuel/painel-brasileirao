# 0002. O servidor envia a lista de desenho; o ESP32 só executa

**Status:** aceito

**Contexto.** Alternativa (a): servidor manda dados e o firmware tem o layout. Alternativa (b): servidor manda a tela pronta como comandos de desenho.

**Decisão.** (b). O layout vive no servidor, em um único módulo. Firmware e simulador implementam o mesmo interpretador mínimo (retângulo e texto).

**Consequências.** Mudar o visual não exige regravar o ESP32. O simulador mostra exatamente o que o painel mostrará. O firmware fica pequeno e com pouca memória dinâmica. O custo é uma resposta maior (alguns KB) e a necessidade de manter a fonte 5×7 idêntica nos dois interpretadores (coberto por teste de conformidade). O ESP32 informa sua resolução na consulta, e o servidor devolve o layout para 128×64 ou 64×32.
