# Teste de bancada do painel

1. Com a alimentação desligada, confira o modelo do ESP32, os cabos HUB75, a orientação e o terra comum. Use a fonte de 5 V adequada para os painéis. Confira os pinos e a ordem da cadeia no [guia do firmware](../firmware/README.md).
2. Instale o PlatformIO e abra a pasta `firmware/`. Copie `include/secrets.example.h` para `include/secrets.h`. Preencha o Wi-Fi local e mantenha a URL do Worker de produção. Guarde o arquivo na máquina.
3. Conecte o ESP32 via USB. Para um painel, grave com `pio run -e esp32dev_64x32 -t upload`. Para quatro painéis em grade 2×2, use `pio run -e esp32dev -t upload`.
4. Abra o Serial com `pio device monitor -b 115200`. No início, `painel ntp` indica que o relógio ainda está sincronizando. Depois espere `painel ok http=200`. Na entressafra, o painel deve mostrar os placares finais e a tabela rolante.
5. Anote `heap` (bytes livres), `min` (menor valor desde o boot), `idade_s` (segundos desde a última resposta aceita) e `http`. Idade `-1` significa que ainda não chegou uma resposta válida. HTTP `0` indica que a consulta HTTP não começou. Se aparecer `falha http=200`, a resposta chegou e o firmware a rejeitou.
6. Desligue o Wi-Fi por mais de 90 s. A última tela deve continuar visível, com um pixel vermelho no canto após o prazo. Religue o Wi-Fi e confirme novo `http=200` e retorno da idade para perto de zero.
7. Registre a versão do firmware, a resolução, a ordem dos cabos, os valores da memória, a linha Serial da falha e o que apareceu na matriz. Se houver reinício, inclua a mensagem de boot. Envie os registros sem senha nem conteúdo de `secrets.h`.

O teste físico também deve conferir as cores, o brilho, o efeito de gol e a folga de memória com Wi-Fi, TLS e DMA ativos.
