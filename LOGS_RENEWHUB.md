# LOGS_RENEWHUB.md

## Status do Projeto
✅ TERMINADO — 31/12/2026 08h (horário de Fortaleza)

Status anterior: **Finalizado** em 31/12/2026 (com ajuste de confirmação no mapa)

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

---

## Ciclo 2 — Auditoria, Correções de Runtime e Testes Headless — 31/12/2026 (03:20, horário de Fortaleza / UTC-3)

### Bugs críticos encontrados e corrigidos
1. **Crash silencioso na inicialização do Simulador (`simulador.js`)**:
   - Detectado via teste real em Chrome headless: um `}` prematuro na linha 12501 fechava `initSimulatorPage()` antes das 10 últimas seções de renderização (`renderCommunitySection` até `renderSensitivitySection`), causando `ReferenceError: ppaTariffInput is not defined` / `setTxt is not defined` / `omSlaInsuranceInput is not defined` durante o `DOMContentLoaded`. Isso interrompia a inicialização antes mesmo de registrar os listeners dos botões do simulador.
   - **Correção**: movido o fechamento de `initSimulatorPage()` para depois de `renderSensitivitySection()`, definido o helper `setTxt` no escopo superior e movido o `DOMContentLoaded` para fora da função. Resultado: **0 exceções de runtime** em `simulador.html`.

2. **Propagação de clique dentro do popup do Leaflet (`app.js`)**:
   - Detectado via teste real em Chrome headless: o Leaflet intercepta cliques dentro de `.leaflet-popup` (`disableClickPropagation`), impedindo que os cliques em **Confirmar** / **Cancelar** chegassem ao listener delegado em `#map`.
   - **Correção**: vinculados os listeners diretamente no evento `popupopen` do marcador temporário e garantida a remoção imediata do popup em `clearPendingMapClickMarker()`.

3. **Confirmações de ações destrutivas no Simulador (`simulador.js`)**:
   - Adicionado modal acessível (`showSimulatorConfirm`, com ARIA `role="dialog"` e tecla `Escape`) antes de:
     - **Restaurar padrão** (`#sim-reset-btn`);
     - **Remover Cenário A** (`#sim-clear-a-btn`).

4. **Casos extremos financeiros e de BESS (`simulador.js`)**:
   - `computeCashflow25y` e `computeSustainedPayback`: kit vazio (`CAPEX = 0` e geração/tarifa `= 0`) não retorna mais payback `0,0 anos` (retorna `null`).
   - `runSimulationMath`: consumo diário `0 kWh/dia` não é mais substituído silenciosamente por `12 kWh/dia` e não gera `Infinity` em `autonomyHours` (retorna `0`).
   - `computeBessWhiteTariff`: tarifas explicitamente `0` na Tarifa Branca não são mais sobrescritas pelos valores padrão, e há guarda `rtEff > 0`.

5. **Banner de atualização de PWA conectado ao `SKIP_WAITING` (`index.html`, `simulador.html`, `biblioteca.html`, `sw.js`)**:
   - Registrado tratamento de `updatefound` / `reg.waiting` / `controllerchange` exibindo o banner *"Nova versão disponível — Atualizar"* que dispara `postMessage({ type: 'SKIP_WAITING' })` para atualizar sem recarga manual.
   - Cache do Service Worker atualizado de `renewhub-v4` para `renewhub-v5`.

6. **Indicador de data/hora do cache e atualização manual (`app.js`)**:
   - Adicionada barra discreta abaixo das coordenadas exibindo a data/hora do cache local NASA POWER / Open-Meteo e o botão **↻ Atualizar dados** (`forceRefresh: true`) para forçar nova consulta às APIs sob demanda.

### Ícones PNG (192x192 e 512x512)
- Gerados localmente a partir de `logo.svg` em `/workspace/renewhub-work/icons/icon-192.png` e `icon-512.png`.
- *Observação técnica*: o conector MCP do GitHub aceita apenas conteúdo UTF-8 (corromperia bytes binários de PNG), portanto os arquivos `.png` não foram empurrados por esta via; `manifest.webmanifest` mantém `logo.svg` válido e sem erros.

### Arquivos modificados
- `simulador.js`
- `app.js`
- `index.html`
- `simulador.html`
- `biblioteca.html`
- `sw.js`
- `LOGS_RENEWHUB.md`

### Validação realizada
- **Testes unitários em Node** (7 casos de borda do motor financeiro/BESS: tarifa zero, consumo zero, CAPEX zero, degradação 5%/ano, TIR extrema, Tarifa Branca zero): **7/7 aprovados**.
- **Testes end-to-end em Google Chrome Headless (CDP)** servindo o site localmente:
  - `index.html`: 0 exceções, clique no mapa abre confirmação e cancelar fecha sem disparar chamadas NASA POWER/Open-Meteo, botão de geolocalização abre modal de confirmação, calculadora valida entrada negativa e exibe ROI anual.
  - `simulador.html`: 0 exceções, botão *Restaurar padrão* abre modal de confirmação.
  - `biblioteca.html`: 0 exceções, busca sem acento (`"eolico"`) retorna 9 itens.
- `node --check` aprovado em todos os `.js` modificados e auditoria HTML (12 arquivos, 15 scripts inline, 0 links quebrados).

---

## Ciclo 3 — PWA Unificado, Proxy IA com Timeout, Acessibilidade e Testes Offline/Mock — 31/12/2026 (05:10, horário de Fortaleza / UTC-3)

### O que mudou
1. **Registro PWA compartilhado em todas as 12 páginas (`pwa-register.js`, `sw.js`, 12 arquivos `.html`)**:
   - Criado o script compartilhado `pwa-register.js` com registro do Service Worker e banner acessível *"Nova versão disponível — Atualizar"* conectado ao `SKIP_WAITING` e `controllerchange`.
   - Substituídos os blocos inline duplicados nas 3 páginas principais (`index.html`, `simulador.html`, `biblioteca.html`) e estendido o banner de atualização para todas as **9 páginas técnicas restantes** (`placas-solares.html`, `baterias.html`, `inversores.html`, `geradores-eolicos.html`, `fios-cabos.html`, `estruturas.html`, `estruturas-protecoes.html`, `inversores-baterias.html`, `materiais.html`).
   - Adicionado `./pwa-register.js` ao `CORE_SHELL` do `sw.js` e atualizado `CACHE_NAME` para `renewhub-v6`.

2. **Timeout de segurança no proxy de IA (`api/ai-chat.js`)**:
   - Adicionado `AbortController` com timeout de 15 segundos na chamada `fetch` para a API Gemini, retornando HTTP `504` com `{ fallback: true }` em caso de travamento upstream para que o cliente caia imediatamente no assistente RAG local.

3. **Acessibilidade por teclado e mobile < 375px (`app.js`, `simulador.html`)**:
   - No popup de confirmação de clique no mapa (`app.js`), o foco de teclado vai automaticamente para o botão **Confirmar** ao abrir e a tecla `Escape` cancela e fecha o popup limpamente.
   - Adicionado `-webkit-overflow-scrolling: touch; max-width: 100%;` em `.sim-table-wrap` (`simulador.html`) para rolagem suave em telas estreitas.

4. **Ícones PNG 192x192 e 512x512**:
   - Mantidos prontos localmente em `/workspace/renewhub-work/icons/` (sem envio via conector MCP, que aceita apenas texto UTF-8).

### Validação realizada (Google Chrome Headless + Node)
- **Auditoria mobile 360×780 px nas 12 páginas HTML**: **0 exceções de runtime** e **0 overflows horizontais** (`360/360 OK` em todas as 12 páginas).
- **Fluxo completo clique no mapa → Confirmar (com mocks NASA POWER + Open-Meteo via CDP Fetch)**: cards `#ghi-value` (5.60), `#wind-value` (4.80), `#solar-potential` (1784), `#forecast-ghi` (6.24), ROI anual na calculadora, barra de cache e persistência em `localStorage` (`renewhub_api_cache_v1`) validados com 0 erros.
- **Teste real de fallback offline após recarregamento com cache expirado**: com APIs externas bloqueadas (`InternetDisconnected`), os dados de NASA POWER e Open-Meteo foram servidos do `localStorage` com status `Cache offline` e 0 exceções.
- **Assistente de IA local (RAG)**: abertura do drawer e envio de pergunta validados com resposta local e 0 exceções.
- **Testes unitários Node**: 7/7 casos extremos financeiros/BESS aprovados; `node --check` e auditoria de links internos (0 quebrados) aprovados.

---

## Ciclo 4 (Fechamento da Rodada Noturna) — CI, Limpeza de Cache com Confirmação e Regressão Completa — 31/12/2026 (07:08, horário de Fortaleza / UTC-3)

### O que mudou
1. **CI automatizado e proteção contra truncamento (`scripts/ci-check.js`, `.github/workflows/ci.yml`)**:
   - Criado o script de verificação `scripts/ci-check.js` (zero dependências externas) que valida em cada push/PR na `main`:
     - **Guarda contra truncamento** nos 9 arquivos centrais (`app.js`, `simulador.js`, `library.js`, `ai-assistant.js`, `index.html`, `simulador.html`, `biblioteca.html`, `sw.js`, `pwa-register.js`) para impedir regressões como o truncamento anterior de `app.js`;
     - Sintaxe JS (`node --check`) em todos os arquivos `.js`;
     - Auditoria de todos os 12 arquivos `.html` (sintaxe de scripts inline + 0 links internos quebrados);
     - Validação JSON e campos obrigatórios do `manifest.webmanifest`;
     - Os 7 testes unitários de casos extremos financeiros e BESS do `simulador.js`.
   - Adicionado workflow GitHub Actions em `.github/workflows/ci.yml` (preservando `.github/copilot-instructions.md`).

2. **Botão *Limpar cache* com confirmação acessível (`app.js`, `sw.js`)**:
   - Adicionado o botão **🗑️ Limpar cache** na barra de status do cache (ao lado de **↻ Atualizar dados**).
   - Abre o modal acessível `showRenewHubConfirm` explicando que apenas o cache local de clima (`renewhub_api_cache_v1` / NASA POWER + Open-Meteo) será removido, preservando 100% dos locais favoritos, ranking comparativo e demais preferências do usuário.
   - Cache do Service Worker atualizado de `renewhub-v6` para `renewhub-v7`.

3. **Timeout no cliente do Assistente de IA (`ai-assistant.js`)**:
   - Adicionado `AbortController` de 16s em `callServerProxy` (alinhado ao timeout de 15s do proxy `api/ai-chat.js`), garantindo fallback imediato para o modo RAG local se a conexão cair no meio da requisição.

4. **Ícones PNG 192x192 e 512x512**:
   - Confirmado que o conector MCP do GitHub não possui ferramenta de upload binário/base64; os ícones permanecem gerados em `/workspace/renewhub-work/icons/` para envio via `git push` binário quando desejado.

### Validação realizada (Regressão Final Completa)
- **`node scripts/ci-check.js`**: 5/5 suítes aprovadas (proteção contra truncamento em 9 arquivos, sintaxe em 11 `.js`, 12 HTMLs sem links quebrados, manifesto válido, 7/7 testes unitários do simulador).
- **Regressão completa em Google Chrome Headless (CDP)**:
  - **12/12 páginas HTML** em viewport mobile 360×780 px: **0 exceções** e **0 overflows horizontais**.
  - Clique no mapa → **Cancelar**: popup fecha sem chamadas de API.
  - Clique no mapa → **Confirmar** (mocks NASA POWER + Open-Meteo): métricas, ROI e barra de cache exibidos corretamente.
  - Botão **Limpar cache** → modal de confirmação → remove `renewhub_api_cache_v1` mantendo `renewhub_saved_locations` intacto.
  - Botão de geolocalização → modal de confirmação antes de chamar `navigator.geolocation`.
  - `simulador.html` → modal de confirmação em *Restaurar padrão*.
  - `biblioteca.html` → busca sem acento (`"eolico"`) aprovada.

---

## Fechamento 31/12/2026 08h

### Resumo do trabalho noturno
- **Ciclo 1**: restaurado o `app.js`, que havia sido truncado, e adicionadas confirmações no clique do mapa, na geolocalização e nas ações destrutivas; cache persistente e fallback offline para NASA POWER e Open-Meteo; validação e ROI na calculadora; busca sem acentos na biblioteca.
- **Ciclo 2**: corrigido erro de inicialização do simulador e a resposta dos botões Confirmar/Cancelar do mapa; melhorias nos casos extremos do simulador; banner de atualização do PWA e atualização manual dos dados.
- **Ciclo 3**: registro PWA compartilhado (`pwa-register.js`) nas 12 páginas; timeout no proxy de IA; melhorias de teclado e tabelas no celular.
- **Ciclo 4**: criado o CI com proteção contra truncamento, adicionado o botão para limpar apenas o cache de dados e adicionado timeout ao assistente de IA.
- **Verificação final**: `node scripts/ci-check.js` e regressão em Chrome Headless aprovados nas 12 páginas, em tela de 360 px. Confirmado que nenhuma consulta à NASA POWER/Open-Meteo ocorre antes da confirmação do clique no mapa ou da geolocalização; testados também cancelamento, permissão negada, calculadora, simulador, biblioteca, limpeza de cache e modo offline. Nenhum erro restante encontrado; não houve alteração de código nesta verificação.

### Publicação
- Site publicado no GitHub Pages: https://andersonsantos221509-source.github.io/renewhub/ — verificado antes deste registro, servindo o código do commit `0b58d6f` (`renewhub-v7`, `app.js` completo e `pwa-register.js` presente).
- CI `RenewHub CI`: aprovado no commit `0b58d6f`.

### Pendência
- Ícones PNG 192x192 e 512x512: precisam ser enviados como arquivos binários após reconectar o GitHub, e então referenciados no manifesto, no service worker e no apple-touch-icon. Até lá, o ícone SVG continua funcionando.

**Status final: TERMINADO.** A última verificação local e no navegador passou, e o site publicado no GitHub Pages serve a mesma versão da `main` (commit `481365c`). Única pendência: enviar os ícones PNG 192x192 e 512x512 após reconectar o GitHub; enquanto isso, o ícone SVG continua funcionando.

---

## Ícones PNG do PWA — 31/12/2026 (08:17, horário de Fortaleza / UTC-3)

Os ícones `icons/icon-192.png` (192×192) e `icons/icon-512.png` (512×512) foram commitados como arquivos binários. O `manifest.webmanifest` mantém o ícone SVG e passa a referenciar os dois PNGs com `purpose: any`. As 12 páginas HTML receberam `<link rel="apple-touch-icon" href="icons/icon-192.png">`. O service worker inclui os PNGs no precache e o `CACHE_NAME` passou de `renewhub-v7` para `renewhub-v8`. A pendência anterior de envio dos ícones PNG fica resolvida.

**Status: TERMINADO.**

---

## Layout mobile e mapa sem chave — 31/12/2026 (08:25, horário de Fortaleza / UTC-3)

A regra dos pontos de digitação em `animations.css` aplicava `width/height: 6px` também a `.showcase-card`, `.workflow-card` e outros blocos, o que encolhia os cards da biblioteca na home, desorganizava “Como funciona em 3 etapas” e fazia o texto vazar sobre o rodapé no celular. A regra ficou restrita a `.rh-typing-dots span`. A camada Escuro do mapa deixou o CARTO (marca d’água “API KEY REQUIRED”) e passou a usar o basemap escuro da Esri, sem chave; Ruas continua no OpenStreetMap com atribuição. `CACHE_NAME` do service worker: `renewhub-v9`.

**Status: TERMINADO.**

---

## Assistente especialista em solar e eólica — 31/12/2026 (09:17, horário de Fortaleza / UTC-3)

- Adicionados 10 trechos técnicos com fontes à base RAG local: dimensionamento kWp/HSP/PR, strings e temperatura, payback/ROI, fontes de dados solares, potência eólica e Betz, Weibull, baterias, cabos, Lei 14.300/Fio B e normas ABNT.
- Prompt idêntico no navegador e no proxy, com perfil de técnico especialista em português do Brasil. O proxy passou a respeitar o tom didático.
- Filtro RAG com sinônimos, limiar mínimo de 0,45, corte relativo acima de 0,7, remoção de duplicatas e máximo de 3 trechos. O modo local também exibe as novas referências.
- Adicionado teste offline `scripts/ai-rag-check.js` ao CI. `CACHE_NAME` do service worker: `renewhub-v11`.
- Verificação: `node scripts/ci-check.js` aprovado e respostas locais verificadas no Chrome headless.

**Status: TERMINADO.**

## 31/12/2026 — Estimativa pela foto da conta de luz

- Nova seção na página inicial para estimar geração e economia a partir de foto JPEG/PNG da conta (arquivo ou câmera), com recorte por arraste no canvas.
- OCR local com Tesseract.js (`por`), carregado só no uso. Campos extraídos ficam editáveis.
- Pré-dimensionamento: kWp = consumo compensável / (HSP × 30 × 0,85), módulos de 550 Wp, geração anual, economia com custo de disponibilidade e Fio B da Lei 14.300, payback e nota de vento.
- Privacidade: foto só em memória, sem armazenamento nem envio; descarte dos canvas e object URLs; redação de nome, CPF/CNPJ, endereço e UC/instalação/cliente no texto e nas caixas do OCR; Gemini apenas com opt-in e somente texto redigido. Aviso visível na interface.
- Resumo compacto pode entrar no contexto do assistente, já redigido, quando a pergunta for pertinente.
- Cache do service worker: `renewhub-v12`, com `bill-estimator.js` no precache.
- Testes offline em `scripts/bill-estimator-check.js`.

## 31/12/2026 — Integração com a página de conta de energia (PR #5)

- O PR #5 foi incorporado à `main` e trouxe `conta-energia.html`, com recorte e modo demonstração.
- A interface duplicada na calculadora deixou de ser injetada. `bill-estimator.js` registra `window.RenewHubBillExtractor` para a página existente.
- O extrator faz OCR local, redige dados pessoais, descarta a imagem da memória e devolve o contrato esperado (`source: "ocr"`). `BILL_ENDPOINT` permanece nulo: nenhuma imagem é enviada.
- A página ganhou aviso de processamento local, preenchimento manual se o OCR falhar, estimativa com NASA POWER/Open-Meteo (kWp, Fio B, payback, vento) e revisão Gemini opcional, desmarcada, só com texto redigido.
- Cache do service worker: `renewhub-v13`.
---

## Catálogo de recursos e dados brasileiros — 31/12/2026

- Adicionado docs/RESOURCES.md com recursos verificados para Design, Aesthetic, AI Tech e Tester.
- Adicionado ao simulador painel sob demanda com tarifas residenciais da ANEEL, fatores de capacidade do ONS em gráfico uPlot, busca MiniSearch e ícones Lucide.
- Atualização manual dos dados: node scripts/update-brazil-data.js. Cache PWA atualizado para renewhub-v12.

---

## Correção do cache PWA após os PRs #5 e #6 — 31/12/2026 (09:31, horário de Fortaleza / UTC-3)

Os PRs #5 e #6 atualizaram o service worker para o mesmo `CACHE_NAME` (`renewhub-v12`), então clientes que já tinham instalado qualquer uma dessas versões não recebiam a atualização. O cache passou para `renewhub-v13`. Removida a entrada duplicada `./data/brazil-energy.js` da lista de precache; as demais entradas foram conferidas e não havia outras duplicatas. Todos os arquivos da lista de precache existem no repositório.

**Status: TERMINADO.**

---

## Polish estético — tema escuro ciano/verde — 31/12/2026 (09:30, horário de Fortaleza / UTC-3)

Melhorias visuais focadas, sem alterar hooks de JS:

1. **Paleta (`styles.css`, `library.css`)**: tokens consolidados de fundo, superfície, borda, texto e acentos ciano/verde, com glows, gradiente do hero e contraste WCAG AA mantido. Após o merge com a `main`, os aliases `--rh-*` da rodada de design foram preservados.
2. **Tipografia**: IBM Plex no simulador; `line-height` 1.55 no `body`; hierarquia de títulos com tracking negativo.
3. **Animações (`animations.css`)**: entrada suave do hero/cards, microinterações de hover/focus, glows ciano/verde e `prefers-reduced-motion` cobrindo as novas animações. A regra `.rh-typing-dots span` permanece isolada.
4. **Responsividade**: overflow da biblioteca em 768 px corrigido (`item-grid`/`item-actions`); folga inferior no mobile para o botão Consultor.
5. **Polish**: seleção, scrollbar, `:focus-visible`, raios e sombras. `CACHE_NAME`: `renewhub-v14`.

Validação: `node scripts/ci-check.js` aprovado; overflow horizontal 0 em index/simulador/biblioteca/placas/materiais (desktop, tablet, mobile).

**Status: TERMINADO.**

---

## Ajustes visuais pedidos pelo Design — 31/12/2026 (09:40, horário de Fortaleza / UTC-3)

1. Fundo da biblioteca e da página principal unificado em `#080c14` (`--bg` / `--bg-base`). Sobras `#0b0f14`/`#080c14` passaram a usar o token. Em `animations.css`, os néons `#00d4ff`/`#00ff88` e `--rh-neon-*` foram trocados pelos acentos `--rh-cyan-light` e `--rh-green-light`.
2. Animações do mascote ficaram mais curtas e sutis (2–3 ciclos, menor deslocamento). Durações e easing passaram a `--t-fast`, `--t-med` e `--ease`. `prefers-reduced-motion` permanece.
3. Botões e cards compartilham raio, borda, hover com `--rh-cyan` e foco com `--rh-focus` em `styles.css`, `library.css`, `conta-energia.css` e `brazil-resources.css`.
4. `CACHE_NAME`: `renewhub-v16`, depois do merge com a `main` (`renewhub-v14` e `./bill-estimator.js` no precache).

**Status: TERMINADO.**

---

## Mapa Leaflet: desempenho, visual e camada vetorial opcional — 31/12/2026 (10:05, horário de Fortaleza / UTC-3)

O mapa iniciava no `DOMContentLoaded` com CSS do Leaflet bloqueando o render, scripts sem `defer` e tiles mesmo com o mapa fora da tela no celular (~1429 px do topo em 390 px). CARTO `dark_all` foi conferido e continua com marca d’água “API KEY REQUIRED”; a camada Escuro permanece na Esri `World_Dark_Gray_Base`, com atribuição visível.

### O que mudou
- `index.html`: preconnect para unpkg, jsDelivr e Esri; Leaflet e Chart.js saíram do carregamento inicial; `benchmarks.js`, `app.js` e `ai-assistant.js` passaram a `defer`.
- `app.js`: IntersectionObserver em `.map-stage` (`rootMargin` 200 px); Leaflet só entra quando o mapa se aproxima, há deep link ou o usuário foca busca/geolocalização. Chart.js carrega sob demanda. `preferCanvas: true`, `zoomSnap`/`zoomDelta` 0.5; tiles com `keepBuffer: 2`, `detectRetina: false` e `updateWhenIdle` só até 760 px. Renderer canvas compartilhado na rede elétrica e nas áreas ambientais do Overpass. Camada opcional **Vetorial escuro** (OpenFreeMap + MapLibre) só baixa MapLibre quando o usuário a escolhe; falha ou falta de WebGL volta para Esri. Sem agrupamento: só 10 polos.
- `map.css`: tema ciano/verde, skeleton, marcadores, popups, controles, fade e `prefers-reduced-motion`. OSM (`Ruas`) recebe filtro escuro só com `rh-dark-raster-tiles`. No celular, escala, coordenadas e atribuição ficam empilhadas.
- CSS duplicado dos polos em `injectMapCoreStyles()` foi removido.
- `sw.js`: `renewhub-v17`, `map.css` no precache, `bill-estimator.js` mantido. Tiles externos **não** entram em precache nem em cache runtime.

### Medição (Chrome headless, cache desligado, Fast 3G: 150 ms RTT / 1,6 Mbps)
| Superfície | Antes | Depois |
|---|---|---|
| Desktop DCL | 1141 ms | 225 ms |
| Desktop mapa/tiles no load | Leaflet + 12 tiles (~1735 ms) | igual no desktop, porque o mapa já aparece na viewport de 768 px |
| Mobile DCL | 1136 ms | 199 ms |
| Mobile load | 1430 ms, Leaflet + 4 tiles com mapa fora da tela | 784 ms, 0 Leaflet e 0 tiles antes de rolar |
| Mobile após rolar até o mapa | já carregado | mapa pronto em ~2,2 s, confirmação de clique preservada |

`node scripts/ci-check.js` aprovado.

**Status: TERMINADO.**

---

## Hotfix: controles do mapa no celular/tablet — 31/12/2026 (11:00, horário de Fortaleza / UTC-3)

Em ≤1080 px a busca cobria o mapa junto com “Comparar 2 locais”, “Medir área”, “Medir distância”, “Favoritos” e “Ranking”. Regras em `map-mobile.css` + `map-mobile.js`: busca no topo, zoom/camadas à direita, ferramentas num botão único com bottom sheet, chip para sair da medição. O FAB Consultor vira ícone circular e o rodapé ganha folga (`consultor-mobile.css/js`); o layout do drawer mobile permanece no PR #15. Desktop >1080 px inalterado. `CACHE_NAME`: `renewhub-v19`.

**Status: TERMINADO.**

---

## Mapa: camadas, seletor e correções do #14 — 31/12/2026 (10:55, horário de Fortaleza / UTC-3)

Correções verificadas: Escuro/Satélite/Hillshade passam a usar `maxNativeZoom` 16/17/13 com `maxZoom` 19; Escuro ganha `World_Dark_Gray_Reference` a partir de z14; nomes dos polos a partir de z6; CSS de cluster removido; Nominatim limitado a 1 req/s, com atribuição OSM e `fitBounds` pelo `boundingbox`. O service worker continua sem cachear tiles externos. `CACHE_NAME` previsto: `renewhub-v18`.

Camadas sob demanda: Híbrido (satélite + hillshade + rótulos), Topo Esri, irradiação CERES GIBS (2018-03-01) e vento MERRA-2 GIBS (2024-01-01), com legenda da escala visual do próprio tile e rótulo Demonstrativo. Seletor com miniaturas no desktop e bottom sheet no celular. Gráfico mensal de geração estimada com Chart.js sob demanda, a partir da climatologia NASA POWER do ponto.

O PR fica para depois do hotfix mobile dos controles, para rebase na `main` e encaixe do botão Camadas sem reorganizar busca/Comparar.

Complemento do guia `docs/MAP_LAYERS.md`: satélite aberto EOX 2016 e híbrido EOX + relevo ASTER + malha IBGE; relevo NASA em pane próprio com `soft-light`; irradiação `MERRA2_Incident_Shortwave_Over_Land_Monthly` e vento MERRA-2 com legendas oficiais GIBS, mostrando só o tema ativo. Grupos do seletor: mapa base, relevo e rótulos, tema de energia. Atalho “Ir para região” com regiões do Brasil e polos. Setas de vento atual via Open-Meteo só quando ativadas.

Após o merge do hotfix #18, o branch foi rebaseado na `main`. O botão Camadas ficou na pilha direita do layout ≤1080 px e abre o mesmo estilo de bottom sheet das Ferramentas, sem cobrir a busca. Em paisagem baixa o Consultor vai para a esquerda para não cruzar o zoom. Testes de retângulo em 360, 390, 768, 1080 e paisagem passaram. `CACHE_NAME`: `renewhub-v20`.

**Status: TERMINADO.**

---

## Correção da revisão mobile do mapa e do Consultor — 31/12/2026 (11:40, horário de Fortaleza / UTC-3)

Painéis de área/distância deixam de subir para `bottom: 148px` e passam a caber abaixo da busca. Camadas abertas não empurram zoom nem o controle de visão global para fora do mapa. O Consultor desvia de busca e controles, ou some se não houver folga; volta a aparecer depois de fechar o chat com Esc. O sheet de Ferramentas fecha ao tocar fora, prende o Tab e devolve o foco. Botão Ferramentas com ícone e rótulo. `viewport-fit=cover` no `index.html`. `CACHE_NAME`: `renewhub-v21`. O PR #15 também altera `sw.js` e o fim deste log.

**Status: TERMINADO.**

---

## Correção da revisão das camadas do mapa — 31/12/2026 (11:50, horário de Fortaleza / UTC-3)

Eventos do painel deixam de disparar duas vezes. Híbrido e Limites UF usam malhas IBGE separadas. A troca para o vetorial cancela o fade pendente e a volta restaura rótulos e atribuição. No celular, Camadas abre dentro do sheet de Ferramentas, com área de opções rolável. Legenda fica no mapa com o período. Temas de energia são exclusivos, inclusive vento atual. Nominatim entra numa fila de 1 req/s. O gráfico mensal ganha fechar e some sem dados. Rodovias a partir de z11, estados em Ir para, hillshade também no satélite, nomes Esri no híbrido. Busca desktop deixa de cobrir Comparar e Medir área. `CACHE_NAME`: `renewhub-v22`.

**Status: TERMINADO.**

---

## Reteste mobile das camadas e ferramentas — 31/12/2026 (11:55, horário de Fortaleza / UTC-3)

O sheet de Ferramentas e o de Camadas voltam a ter altura útil e rolagem, com cabeçalho e fechar visíveis. Toque fora fecha Camadas e Ferramentas no mesmo estado. A legenda móvel mostra a paleta GIBS e o período, sem cobrir medição. O botão do gráfico mensal fecha o painel. A atribuição OpenFreeMap sai com o vetorial. O Consultor desvia do painel de comparação e dos controles. Painéis desktop ficam acima da atribuição e o de distância não cobre os controles. `CACHE_NAME`: `renewhub-v23`.

**Status: TERMINADO.**

---

## Revisão do Design no PR 22 — 31/12/2026 (12:15, horário de Fortaleza / UTC-3)

Com medição ativa, a legenda recolhe e os painéis de área, distância e comparação voltam a ter 140 px de altura até 1080 px. No desktop, Esc no chat devolve o foco ao Consultor porque o FAB deixa de usar `display: none`. O mapa não baixa mais o GetCapabilities do GIBS na inicialização; a legenda usa o período mensal conhecido `2026-10-01`. `CACHE_NAME`: `renewhub-v24`.

**Status: TERMINADO.**

---

## Ajustes menores após o PR 22 — 31/12/2026 (12:25, horário de Fortaleza / UTC-3)

Falha do vento atual mostra aviso e esconde a legenda. A atribuição permanece visível durante a medição no celular. O Consultor zera `style.right` antes de reposicionar o FAB. Esc no chat mobile devolve o foco ao FAB. A data GIBS `2026-10-01` ficou marcada para atualização. `CACHE_NAME`: `renewhub-v25`.

**Status: TERMINADO.**

---

## Aviso de vento visível — 31/12/2026 (12:35, horário de Fortaleza / UTC-3)

O aviso de falha do vento atual aparece dentro do painel de Camadas, abaixo da opção de vento. Com o painel fechado, fica acima dos controles. Permanece cerca de 8 s ou até um toque. O comentário da data GIBS passou a citar só a constante. `CACHE_NAME`: `renewhub-v26`.

**Status: TERMINADO.**
