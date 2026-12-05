# Painel LED do Brasileirão

Painel HUB75 com ESP32 para mostrar agenda do dia, resultados e tabela do Brasileirão. O jogo simulado permite testar placares, gols e rotação de telas.

## Rodar localmente

1. Use Node.js 24 para instalar as dependências, rodar as verificações e iniciar o Worker.

   ```sh
   cd server
   npm ci
   npm test
   npm run typecheck
   npm run dev
   ```

   No PowerShell, use `npm.cmd` se a política de execução bloquear `npm.ps1`.

   Para consultar agenda, resultados e classificação reais, configure `FOOTBALL_DATA_TOKEN` no arquivo local ignorado `server/.dev.vars`. Sem o token, o Worker usa o jogo simulado. Defina `MODO_SIMULADO=1` no mesmo arquivo para forçar a simulação.

   Em produção, o cron de 1 minuto atualiza o KV. O `/painel` lê do cache e o `/saude` mostra o estado e a idade dos dados. Localmente, o Wrangler não dispara o cron sozinho. Use o modo simulado para testar sem as APIs. `COTA_API_FOOTBALL` limita as consultas ao vivo e vira à meia-noite UTC.

2. Com o Worker em execução, confirme `200` em [128×64](http://localhost:8787/painel?w=128&h=64) e [64×32](http://localhost:8787/painel?w=64&h=32), e `400` em [96×48](http://localhost:8787/painel?w=96&h=48).
3. Abra `simulator/index.html` no navegador e acrescente `?server=http://localhost:8787` ao endereço. Use também `&w=64&h=32` para abrir na resolução menor. Com o campo de URL vazio, a página roda a simulação local.
4. Com `PANEL_KV` disponível e `PAINEL_ADMIN_TOKEN` configurado como segredo do Worker (ou no `.dev.vars` ignorado durante testes locais), abra `simulator/controle.html`. Informe a URL base do Worker, carregue a configuração atual e salve as alterações com a senha de administrador. O navegador guarda a senha na sessão da aba, vinculada ao endereço do servidor.

## Firmware e publicação

Rode `pio test -e native` em `firmware/` para verificar o parser, a rotação e a renderização pixel a pixel. Consulte o [roteiro de bancada](docs/BANCADA.md) para gravar e testar a placa.

Para publicar o Worker, rode `npm run typecheck` e `npm test` em `server/`. Com acesso à conta de produção e seus segredos já configurados, rode `npx wrangler deploy` e depois:

```sh
node scripts/check-deploy.mjs https://painel-brasileirao.painel-brasileirao.workers.dev
```

Veja o [guia de deploy](docs/DEPLOY.md) e a [troca de temporada](docs/TEMPORADA.md).

## Publicar o simulador no GitHub Pages

1. No repositório, abra **Settings > Pages > Source** e selecione **GitHub Actions**.
2. Em **Actions > GitHub Pages**, execute **Run workflow** na branch `main`. Alterações em `simulator/` na `main` também disparam o deploy.
3. Abra o simulador com o Worker de produção. [Simulador no GitHub Pages](https://caua-manuel.github.io/painel-brasileirao/?server=https://painel-brasileirao.painel-brasileirao.workers.dev)

Veja o [contrato v1](docs/contract.md), a [arquitetura](ARCHITECTURE.md), o [glossário](GLOSSARY.md) e os [tickets](docs/tickets.md).

Football data provided by the Football-Data.org API.
