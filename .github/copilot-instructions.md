# Instruções para economizar tokens (Copilot / Agentes)

## Princípios gerais
- Seja extremamente conciso. Responda com o mínimo de texto necessário.
- Prefira diffs e patches em vez de arquivos inteiros quando possível.
- Use modelos mais leves ou Auto/Fusion Standard por padrão. Reserve modelos pesados apenas para tarefas complexas.
- Mantenha o contexto mínimo: só referencie os arquivos estritamente necessários.
- Evite re-ler o repositório inteiro. Use busca direcionada.
- Quando continuar uma tarefa, resuma o estado anterior em poucas linhas em vez de carregar histórico longo.

## Para este projeto (RenewHub)
- O site é 100% client-side (HTML/CSS/JS).
- Dados principais: NASA POWER (histórico) + Open-Meteo (previsão).
- Foque em funcionalidade real e estética limpa. Evite refatorações desnecessárias.
- Ao editar, mostre apenas as mudanças relevantes.

## Output
- Código funcional primeiro, explicação mínima depois (se pedida).
- Evite comentários longos ou documentação excessiva a menos que solicitado.
