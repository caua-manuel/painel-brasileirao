# 0001. Servidor em Cloudflare Workers (plano grátis)

**Status:** aceito

**Contexto.** O servidor precisa de agendador, contador de cota que sobreviva entre execuções, custo zero e deploy simples para quem tem pouca experiência de programação.

**Decisão.** Cloudflare Workers (TypeScript) com Cron Trigger de 1 minuto e KV para cache e contador de cota. Plano grátis.

**Por que cabe no grátis** (limites da documentação da Cloudflare): 100.000 requisições/dia por conta, 10 ms de CPU por invocação (esperas de rede não contam), 5 Cron Triggers, KV com 100.000 leituras/dia e 1.000 escritas/dia. Uso previsto: painel consultando a cada 20 s = 4.320 req/dia; cron de 1 min = 1.440 invocações/dia; escritas no KV só quando o dado muda, mantidas abaixo de ~600/dia.

**Consequências.** O ESP32 fala HTTPS (workers.dev não aceita HTTP puro); isso pesa na memória do ESP32 e tem ticket de medição. Se o limite de escritas apertar, o contador de cota migra para Durable Objects. Alternativa descartada por ora: Raspberry Pi em casa (depende de energia e internet de casa).
