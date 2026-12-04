# Publicação do Worker

Use uma conta Cloudflare com Workers e Workers KV. Em `server/`, instale as dependências com `npm ci`, rode `npm test` e `npm run typecheck` e autorize a conta com `npx wrangler login`.

1. Rode `npx wrangler kv namespace create CACHE`. Use o ID retornado em `server/wrangler.toml`, em `[[kv_namespaces]]` com `binding = "PANEL_KV"`. O ID do namespace é público. Se estiver recriando uma instalação existente, confira os namespaces com `npx wrangler kv namespace list` antes de criar outro.
2. Ative `[triggers]` com `crons = ["* * * * *"]` e configure `MODO_SIMULADO = "0"` em `[vars]`. Em produção, a página de controle permite acionar a simulação na configuração do painel.
3. Rode `npx wrangler deploy`. Crie um subdomínio `workers.dev` disponível se a conta ainda não tiver um. Grave a URL publicada em `firmware/include/secrets.h` (`SERVER_URL`). Use a URL base no controle e acrescente `/painel` para o simulador.
4. Preencha `FOOTBALL_DATA_TOKEN` e `API_FOOTBALL_KEY` no `.dev.vars` local. Execute `node scripts/put-deploy-secrets.mjs`. O script usa a senha de `.dev.vars` ou, se ela estiver ausente, a de `.painel-admin-token`, gerada caso necessário. A entrada padrão de `wrangler secret put` recebe os três valores. Os dois arquivos ficam ignorados pelo Git.
5. Em `server/`, rode `node scripts/check-deploy.mjs <URL_BASE_HTTPS_DO_WORKER>`. O script usa `curl` para verificar HTTP `200` nas duas resoluções, `400` na resolução inválida e `401` em `POST /config` sem senha. Use `npx wrangler tail --format json` para observar um evento `scheduled` com execução bem-sucedida. A aplicação do cron na rede da Cloudflare pode levar alguns minutos.

## Regenerar segredos

- Gere novas credenciais nas contas dos respectivos provedores e substitua os valores locais em `.dev.vars`. Execute `node scripts/put-deploy-secrets.mjs providers` e verifique o estado da aplicação antes de revogar as credenciais antigas.
- Execute `node scripts/put-deploy-secrets.mjs rotate-admin` para gerar e cadastrar uma senha nova. O script substitui `.painel-admin-token` após o cadastro. No navegador, use a nova senha no formulário de controle.

Referências para [Workers e Wrangler](https://developers.cloudflare.com/workers/get-started/guide/) e [Workers KV](https://developers.cloudflare.com/kv/get-started/).
