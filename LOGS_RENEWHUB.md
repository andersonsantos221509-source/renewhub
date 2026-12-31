# LOGS_RENEWHUB.md

## Status do Projeto
**Finalizado** em 31/12/2026 (com ajuste de confirmação no mapa)

## Visão Geral
RenewHub é uma plataforma web 100% client-side para triagem de potencial solar e eólico usando dados de satélite (NASA POWER + Open-Meteo).

## Funcionalidades Principais (Concluídas)
- Mapa interativo global (Leaflet) com busca por cidade/endereço e geolocalização
- **Confirmação antes de carregar dados** (clique no mapa e geolocalização perguntam antes de executar)
- Dados de irradiação solar (GHI) e vento (NASA POWER — últimos 30 dias)
- Previsão horária 24h (Open-Meteo)
- Rosa dos ventos
- Calculadora financeira fotovoltaica (economia, payback, CAPEX)
- Gráfico de irradiação
- Exportação CSV
- Assistente de IA local (RAG) + modo Gemini opcional
- Recomendações automáticas de dimensionamento
- Biblioteca técnica completa (placas, eólicos, cabos, inversores, baterias, estruturas, materiais)
- PWA (manifest + service worker)
- Modo offline
- Relatório para impressão

## Stack
- HTML/CSS/JS puro
- Leaflet + Chart.js
- NASA POWER API + Open-Meteo + Nominatim

## Como rodar
1. Clone o repositório
2. Abra `index.html` no navegador
   ou use GitHub Pages: https://andersonsantos221509-source.github.io/renewhub/

## Observações
- Funciona 100% sem chave de API (modo local)
- Gemini é opcional (chave via /api/ai-chat)
- Dados públicos, sem custo
- Mapa e geolocalização agora pedem confirmação antes de carregar dados

---
*Log gerado para documentação e handoff do projeto.*

---

## Auditoria e Correções — 31/12/2026 (00:40, horário de Fortaleza / UTC-3)

### Problemas encontrados e corrigidos
1. **Erro crítico em produção (`app.js` truncado)**:
   - O commit anterior (`1c7ea66`) sobrescreveu `app.js` com apenas 46 linhas (removendo 15.220 linhas), gerando `SyntaxError` na linha 46 e quebrando toda a página principal (`index.html`).
   - **Correção**: restaurada a versão íntegra anterior (`d372348`, 15.265 linhas) e aplicadas todas as melhorias de forma cirúrgica sobre ela.

2. **Confirmação no mapa e na geolocalização (`app.js`)**:
   - **Clique no mapa**: agora cria um marcador temporário com popup interativo (*"Usar esta localização?"*) exibindo as coordenadas e os botões **Confirmar** e **Cancelar**, sem disparar chamadas às APIs NASA POWER / Open-Meteo antes da confirmação.
   - **Geolocalização**: solicita confirmação em modal acessível (`showRenewHubConfirm`) antes de chamar `navigator.geolocation.getCurrentPosition`. Em caso de negação (`code === 1`), indisponibilidade (`code === 2`) ou timeout (`code === 3`), exibe mensagem específica, libera o estado de carregamento e pergunta se o usuário deseja carregar o fallback de Brasília, DF (sem forçar busca automática).

3. **Confirmações para ações destrutivas (`app.js`)**:
   - Adicionado modal acessível de confirmação (`showRenewHubConfirm`, com suporte a `Escape`, foco e ARIA) para:
     - Limpar ranking comparativo de sítios;
     - Remover um sítio individual do ranking;
     - Remover um local salvo dos favoritos;
     - Limpar polígono de medição de área;
     - Limpar rota de medição de distância.

4. **NASA POWER e Open-Meteo: cache persistente e fallback offline (`app.js`)**:
   - O cache de coordenadas (`coordApiCache`) passou a persistir em `localStorage` (`renewhub_api_cache_v1`, limite LRU de 25 entradas com tratamento de quota).
   - Adicionado cache para a previsão 24h do Open-Meteo (`openmeteo24h`), que antes sempre refazia a requisição.
   - Adicionado **fallback offline/erro** (`allowStale: true`) para NASA POWER Diário 30d, NASA POWER Climatology e Open-Meteo Forecast: quando sem rede ou em falha da API, serve o dado salvo em cache local com aviso claro ao usuário.
   - Padronizado `encodeURIComponent` para latitude/longitude na URL da NASA POWER Diário.

5. **Calculadora financeira fotovoltaica (`app.js`)**:
   - Adicionada validação explícita de faixa para potência (0,1–100.000 kWp), tarifa (R$ 0,05–50/kWh) e CAPEX (R$ 500–50.000/kWp) com alerta visual quando algum valor inválido é ajustado para o padrão.
   - Adicionados **ROI anual estimado (%/ano)** e **economia mensal aproximada (R$/mês)** na interface e no relatório CSV exportado.

6. **Biblioteca técnica (`library.js`)**:
   - Busca textual normalizada sem acentos (`NFD`), permitindo encontrar itens como *"eólico"*, *"híbrido"* ou *"módulo"* mesmo digitando sem acentuação.

7. **PWA e modo offline (`sw.js`, `manifest.webmanifest`)**:
   - Versão do cache do Service Worker atualizada de `renewhub-v3` para `renewhub-v4` para garantir entrega imediata das correções aos clientes já instalados.
   - Adicionado listener `message` (`SKIP_WAITING`) no `sw.js`.
   - Atualizado `purpose` do ícone no `manifest.webmanifest` para `"any maskable"`.

### Arquivos modificados
- `app.js`
- `library.js`
- `sw.js`
- `manifest.webmanifest`
- `LOGS_RENEWHUB.md`

### Validação realizada
- `node --check` aprovado sem erros em todos os arquivos `.js` do projeto.
- Auditoria automática de todos os 12 arquivos `.html`: 15 scripts inline validados sem erro de sintaxe e 0 links internos quebrados.
- Validação de JSON do `manifest.webmanifest` e teste de entrega HTTP local (status 200).

### Pendências para o próximo ciclo
- Revisar e adicionar confirmação de ações destrutivas (reset/limpar) também em `simulador.js` e `simulador.html`.
- Adicionar banner de atualização de PWA quando um novo Service Worker (`waiting`) ficar disponível, enviando `SKIP_WAITING`.
- Adicionar ícones PNG 192x192 e 512x512 gerados a partir de `logo.svg` para compatibilidade máxima com iOS/Safari e instalação Android.
- Revisar fórmulas avançadas de BESS/payback descontado/TIR em `simulador.js` e adicionar testes automatizados de regressão.
