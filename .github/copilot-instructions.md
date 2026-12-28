# RenewHub — Instruções (Economia de Tokens)

## Regras Always-On (<600 tokens)
- Seja conciso. Retorne apenas diffs ou código alterado; sem explicações a menos que pedido.
- Contexto mínimo: leia e referencie apenas os arquivos estritamente necessários; prefira diffs/#file a arquivos inteiros.
- Evite re-ler o repositório inteiro; use buscas direcionadas.
- Mantenha prefixo estável (system prompt e tools fixos) para prompt caching.
- Em RAG/buscas, filtre chunks com relevância >0.7; descarte contexto irrelevante.
- Separe instruções always-on curtas de detalhes on-demand (AGENTS.md ou skills).
- Resuma o estado anterior em poucas linhas ao retomar tarefas.

## Projeto RenewHub
- 100% client-side (HTML/CSS/JS puro).
- Dados: NASA POWER (histórico) + Open-Meteo (previsão 24h).
- Priorize funcionalidade real e estética limpa (dark theme + ciano/verde); evite refatorações desnecessárias.
