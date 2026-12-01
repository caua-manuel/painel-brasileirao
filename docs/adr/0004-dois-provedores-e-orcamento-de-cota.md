# 0004. Dois provedores atrás de adaptadores, com orçamento de cota

**Status:** aceito

**Contexto.** football-data.org (grátis) cobre agenda, resultados e tabela, mas o ao vivo é atrasado. API-Football (grátis) entrega o ao vivo de `live=all`, mas com 100 consultas/dia e sem acesso à temporada 2026 para agenda.

**Decisão.** Dois adaptadores para um único modelo interno de jogo. Consultas a `live=all` só no estado AO_VIVO e filtradas pela liga 71. Limite próprio de 90/dia. A frequência é adaptativa: cota restante dividida pelos minutos de jogo restantes do dia, nunca abaixo de 1 consulta a cada 2 minutos (granularidade do cron).

**Consequências.** Trocar ou acrescentar um provedor (inclusive pago) só exige um novo adaptador. Nenhuma fonte não oficial (scraping de portais) entra no projeto: sem contrato, termos de uso desfavoráveis e quebra sem aviso.
