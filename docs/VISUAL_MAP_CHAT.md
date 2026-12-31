# RenewHub — Recomendações visuais para mapa e chat

Análise da main em bb3c584. Este documento não altera a interface. Os tamanhos são aproximados, calculados sobre arquivos publicados; "gzip local" indica recompressão usada apenas para comparação, e a transferência real pode variar.

## Estado atual

- **Mapa:** somente index.html carrega Leaflet 1.9.4. Em app.js, createBaseLayers() define Esri World Dark Gray Base (padrão, maxZoom 16), Esri World Imagery, OpenStreetMap e OpenTopoMap. initMap() é chamado em DOMContentLoaded. O mapa usa zoomControl:false, worldCopyJump e limites mundiais. O código anterior abandonou CARTO após aparecer marca d'água exigindo chave. A CI exige que as camadas Esri escura e OpenStreetMap continuem presentes.
- **Marcadores:** app.js contém alguns pontos de criação com L.marker, L.divIcon, L.circleMarker e polígonos. A quantidade efetiva na tela deve ser medida antes de adicionar agrupamento.
- **PWA:** sw.js ignora requisições de outras origens, portanto não armazena tiles externos.
- **Chat:** ai-assistant.js cria o drawer .rh-ai-drawer também em outras páginas. Estilos em styles.css, no CSS injetado pelo próprio ai-assistant.js e em animations.css (.rh-typing-dots). #ai-messages tem aria-live="polite". appendMessage() sempre rola até o final. formatSafeMarkdown() escapa HTML e renderiza parágrafos, listas simples, negrito e código inline. api/ai-chat.js usa generateContent, sem streaming.
- **Consultor:** #ai-fab. O CSS já reserva 4,25rem no final do body em telas de até 600 px, mas um botão fixo ainda pode cobrir conteúdo durante a rolagem.

## 1. Mapa: provedores

| Opção | Custo e acesso | Avaliação |
|---|---|---|
| [OpenFreeMap](https://openfreemap.org/quick_start/) + [MapLibre GL](https://github.com/maplibre/maplibre-gl-leaflet) | Serviço público gratuito, sem registro ou chave, fornecido como está e sujeito aos termos. Mapa com dados OpenStreetMap; preservar atribuição a OpenFreeMap, OpenMapTiles e OpenStreetMap. | **Primeira escolha para testar como camada opcional.** Estilos verificados: [Dark](https://tiles.openfreemap.org/styles/dark) e [Positron](https://tiles.openfreemap.org/styles/positron). MapLibre GL 5.24.0: cerca de 1,06 MB, 275 KB gzip local, BSD-3-Clause. [Ponte MapLibre/Leaflet](https://github.com/maplibre/maplibre-gl-leaflet): cerca de 3 KB gzip local, ISC. A versão mais recente do MapLibre consultada foi 6.23.1, distribuída em módulo; o exemplo abaixo usa a distribuição global da série 5. |
| [Stadia Maps — Alidade Smooth Dark](https://docs.stadiamaps.com/map-styles/alidade-smooth-dark/) | [Grátis](https://stadiamaps.com/pricing): 200.000 créditos/mês, sem uso comercial. Starter: US$ 20/mês. [Autenticação](https://docs.stadiamaps.com/authentication/) por domínio autorizado ou chave de API. | Melhor alternativa raster escura pronta para Leaflet, sem carregar MapLibre. Manter atribuição exigida pelo Stadia. |
| [MapTiler](https://www.maptiler.com/cloud/pricing/) | Plano gratuito para testes, protótipos e uso pessoal ou não comercial; mapas raster e vetoriais; plano gratuito exibe logo MapTiler. Flex: US$ 30/mês. Serviço em nuvem com conta. | Útil se for necessário editar bastante o estilo; menos atraente para o objetivo atual de funcionar sem cadastro. |
| [Protomaps PMTiles](https://docs.protomaps.com/pmtiles/leaflet) | [PMTiles](https://github.com/protomaps/PMTiles) é um formato aberto para hospedagem própria; custo depende da hospedagem. Não exige chave ao usar arquivo próprio. Dados derivados de OpenStreetMap continuam exigindo atribuição. | pmtiles 4.5.0: cerca de 7,9 KB gzip local; JS BSD-3-Clause. Protomaps alerta que protomaps-leaflet (5.1.0, BSD-3-Clause, cerca de 37,6 KB gzip local) está em modo de manutenção para vetores e recomenda MapLibre. Indicado se o RenewHub precisar de controle total ou offline. |

Manter Esri e as demais camadas como fallback. A camada Esri atual não envia chave no código; isso não dispensa conferir os [termos da Esri](https://www.esri.com/en-us/legal/terms/full-master-agreement) e suas [atribuições de dados](https://www.esri.com/en-us/legal/terms/data-attributions). Licença de biblioteca e licença dos dados cartográficos são coisas diferentes.

Opções adicionais: se o domínio estiver autorizado no Stadia, a camada raster pode ser usada diretamente:

~~~javascript
const stadiaDark = L.tileLayer(
  'https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png',
  {
    maxZoom: 20,
    attribution: '&copy; <a href="https://stadiamaps.com/attribution/">Stadia Maps</a> &copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }
);
~~~

### Adicionar OpenFreeMap como camada opt-in

Carregar sob demanda, nesta ordem, após o Leaflet existente:

~~~html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.css">
~~~

~~~javascript
// Função auxiliar para carregar scripts somente após escolha do usuário.
function loadMapScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => { s.remove(); reject(new Error('Falha ao carregar ' + src)); };
    document.head.appendChild(s);
  });
}

// Executar uma vez e reutilizar a camada criada.
async function addOptionalVectorLayer(map, layerControl, previousLayer) {
  try {
    await loadMapScript('https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.js');
    await loadMapScript('https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.1.4/dist/leaflet-maplibre-gl.js');
    const vector = L.maplibreGL({
      style: 'https://tiles.openfreemap.org/styles/dark',
      attribution: '<a href="https://openfreemap.org/">OpenFreeMap</a> &copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    });
    layerControl.addBaseLayer(vector, 'Vetorial escuro');
    vector.on('add', () => {
      const gl = vector.getMaplibreMap();
      gl.once('error', () => {
        if (!map.hasLayer(vector)) return;
        map.removeLayer(vector);
        previousLayer.addTo(map);
      });
    });
    map.removeLayer(previousLayer);
    vector.addTo(map);
    return vector;
  } catch (err) {
    if (!map.hasLayer(previousLayer)) previousLayer.addTo(map);
    throw err;
  }
}
~~~

O link CSS também deve ser inserido somente no primeiro uso. Ao integrar em app.js, adaptar o controle de camadas e a persistência da camada escolhida. WebGL pode estar indisponível; nesse caso, manter Esri.

## 2. Configuração e desempenho do Leaflet

Referência: [Leaflet API](https://leafletjs.com/reference.html).

~~~javascript
// Acrescentar às opções existentes de L.map('map', { ... }).
const mapPerformance = {
  preferCanvas: true,     // círculos e polígonos Leaflet; não transforma L.marker em canvas
  zoomSnap: 0.5,
  zoomDelta: 0.5,
  fadeAnimation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  zoomAnimation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches
};

// Acrescentar às opções de cada L.tileLayer().
const tilePerformance = {
  updateWhenIdle: true,   // carrega ao terminar de arrastar; pode aumentar áreas vazias durante o arraste
  keepBuffer: 2,          // padrão atual; reduzir para 1 em celulares com pouca memória
  detectRetina: false     // true pode solicitar cerca de 4 vezes mais tiles
};
~~~

- **Ativar updateWhenIdle principalmente no celular.** Se o resultado visual ficar ruim durante o arraste, manter false no desktop.
- **Retina:** preferir tiles @2x quando o provedor oferecer, como o Stadia. Retina aumenta download.
- **Filtro CSS:** alternativa sem biblioteca para escurecer somente a camada de ruas. Não aplicar ao contêiner inteiro, para não inverter marcadores e controles.

~~~css
#map .rh-dark-raster-tiles {
  filter: invert(1) hue-rotate(180deg) brightness(.88) contrast(.9) saturate(.65);
}
~~~

Definir className: 'rh-dark-raster-tiles' numa camada OSM adicional e testar contraste e cores. Não aplicar à camada de satélite.

### Carregamento tardio e agrupamento

~~~javascript
// Substituir a chamada inicial initMap() somente depois de revisar
// os outros trechos que pressupõem a existência imediata do mapa.
const mapEl = document.getElementById('map');
let started = false;
function startMapOnce() {
  if (started) return;
  started = true;
  observer?.disconnect();
  initMap();
  requestAnimationFrame(() => map.invalidateSize());
}
const observer = 'IntersectionObserver' in window
  ? new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) startMapOnce();
    }, { rootMargin: '200px' })
  : null;
if (observer && mapEl) observer.observe(mapEl);
else startMapOnce();

// Com Leaflet e Leaflet.markercluster carregados:
// const clusters = L.markerClusterGroup({ chunkedLoading: true });
// clusters.addLayers(hubMarkers);
// map.addLayer(clusters);
~~~

- [Leaflet.markercluster 2.0.0](https://cdn.jsdelivr.net/npm/leaflet.markercluster@2.0.0/dist/leaflet.markercluster.js): MIT, cerca de 10,3 KB gzip local, sem contar CSS. Compatível com Leaflet 1.9. Usar somente se houver muitos marcadores sobrepostos; não agrupar o marcador principal de seleção.
- [supercluster 9.1.0](https://cdn.jsdelivr.net/npm/supercluster@9.1.0/dist/supercluster.min.js): ISC, cerca de 4,1 KB gzip local. Adequado para grandes conjuntos de pontos, mas exige renderização própria.

### Cache e service worker

| Provedor | Política para pré-download |
|---|---|
| [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) | Proíbe download em massa, prefetch e oferta de mapas offline em tile.openstreetmap.org. Respeitar os cabeçalhos HTTP de cache; se não for possível lê-los, a política indica armazenar cada tile por pelo menos 7 dias. Não enviar cabeçalhos que desativem cache por padrão. |
| [OpenFreeMap](https://openfreemap.org/tos/) | Permite downloads offline iniciados para usuários com limites: até 3.000 tiles e 50 MB por download, no máximo 4 requisições paralelas, além das demais condições dos termos. Não fazer pré-download automático na instalação do PWA. |
| [Stadia Maps](https://stadiamaps.com/terms-of-service/) | Restringe download em massa e cache adicional; prevê exceção limitada para até 100 MB em aplicativo móvel. Não adicionar tiles ao precache do PWA sem confirmar que o uso específico é permitido. |
| Esri, MapTiler | Não foi verificada autorização geral para precache. Manter apenas o cache HTTP normal, salvo confirmação nos termos de cada serviço. |
| PMTiles próprio | Permite definir a própria política, respeitando a licença dos dados; melhor escolha se o modo offline for requisito. |

Manter sw.js como está para tiles externos. Pré-armazenar apenas arquivos próprios da interface. Tiles vetoriais permitem reutilizar os mesmos dados em estilos diferentes, mas o custo inicial de MapLibre é relevante; medir com Lighthouse antes e depois.

## 3. Animações leves

| Recurso | Licença e tamanho | Uso recomendado |
|---|---|---|
| CSS e [View Transitions API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API) | Nativos, sem download | **Primeira escolha.** View Transitions como melhoria progressiva. |
| [@formkit/auto-animate 0.11.0](https://auto-animate.formkit.com/) | MIT; módulo index.mjs com cerca de 9,8 KB gzip local | Animar entrada e saída de itens de listas. |
| [Open Props 1.7.23](https://open-props.style/) | MIT; arquivo completo cerca de 7,7 KB gzip local | Reaproveitar apenas alguns tokens; o site já possui tokens próprios. |
| [Motion 15.1.0](https://motion.dev/) | Núcleo MIT; distribuição completa dist/motion.js cerca de 71,9 KB gzip local; Motion+ separado | Usar somente se houver animações coordenadas que CSS não resolva. |

~~~css
@media (prefers-reduced-motion: no-preference) {
  .ai-msg-enter {
    animation: rh-message-in 160ms ease-out both;
  }
  @keyframes rh-message-in {
    from { opacity: 0; transform: translateY(4px); }
    to   { opacity: 1; transform: none; }
  }
}
@media (prefers-reduced-motion: reduce) {
  .ai-msg-enter, .rh-typing-dots span {
    animation: none !important;
    transition: none !important;
  }
}
~~~

~~~javascript
function updateWithTransition(update) {
  if (document.startViewTransition &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.startViewTransition(update);
  } else {
    update();
  }
}
~~~

Escopo da animação: aplicar .ai-msg-enter uma vez à mensagem nova, nunca reiniciar a animação a cada trecho recebido.

## 4. Botão flutuante Consultor no celular

Uma margem inferior ajuda apenas no fim da página. Para eliminar a sobreposição, colocar o botão no fluxo do cabeçalho em telas pequenas. O exemplo move o mesmo botão, preservando seus eventos e o aria-label.

~~~html
<style id="rh-consultor-dock-style">
  @media (max-width: 760px) {
    #ai-fab.rh-fab-docked {
      position: relative;
      inset: auto;
      z-index: auto;
      flex: 0 0 auto;
      min-width: 44px;
      min-height: 44px;
      margin: .25rem;
      padding: .4rem;
      box-shadow: none;
    }
    #ai-fab.rh-fab-docked > span:not(.sr-only) { display: none; }
  }
</style>
~~~

~~~javascript
// Executar depois que o assistente tiver criado o botão,
// ou observar a criação de #ai-fab nas páginas que o injetam depois.
function dockConsultorOnMobile() {
  const fab = document.getElementById('ai-fab');
  const header = document.querySelector('header.site-header') || document.querySelector('header');
  if (!fab || !header || fab.dataset.dockReady) return;
  fab.dataset.dockReady = 'true';
  const anchor = document.createComment('posição original do Consultor');
  fab.before(anchor);
  if (!fab.hasAttribute('aria-label')) fab.setAttribute('aria-label', 'Abrir consultor técnico');
  const mq = matchMedia('(max-width: 760px)');
  function sync() {
    if (mq.matches) {
      header.appendChild(fab);
      fab.classList.add('rh-fab-docked');
    } else {
      fab.classList.remove('rh-fab-docked');
      anchor.after(fab);
    }
  }
  mq.addEventListener('change', sync);
  sync();
}
~~~

Testar o cabeçalho em 320–360 px e nas demais páginas, pois os layouts diferem. Se o cabeçalho não comportar o botão, inserir o botão como elemento normal imediatamente antes do conteúdo principal. Esconder o botão enquanto o drawer estiver aberto também evita duplicação.

## 5. Chat

### Markdown e segurança

Manter formatSafeMarkdown() enquanto bastar: ele já escapa o conteúdo antes de criar HTML. Se forem necessárias tabelas, títulos e blocos de código, carregar estas bibliotecas sob demanda:

- [marked 18.4.5](https://cdn.jsdelivr.net/npm/marked@18.4.5/lib/marked.umd.js): MIT, cerca de 25 KB gzip local.
- [markdown-it 15.3.0](https://cdn.jsdelivr.net/npm/markdown-it@15.3.0/dist/markdown-it.cjs.js): MIT, cerca de 49,8 KB gzip local no arquivo consultado; alternativa com opção html:false.
- [DOMPurify 3.5.3](https://cdn.jsdelivr.net/npm/dompurify@3.5.3/dist/purify.min.js): MPL-2.0 ou Apache-2.0, cerca de 13,4 KB gzip local.
- [highlight.js 11.13.0](https://cdn.jsdelivr.net/npm/highlight.js@11.13.0/lib/core.js): BSD-3-Clause; núcleo sem minificação consultado tem cerca de 22,5 KB gzip local. Dispensável para o chat atual; começar com blocos de código simples.

~~~javascript
function renderChatMarkdown(target, text) {
  if (!window.marked || !window.DOMPurify) {
    target.textContent = String(text || '');
    return;
  }
  const raw = window.marked.parse(String(text || ''), {
    async: false,
    gfm: true,
    breaks: true
  });
  target.innerHTML = window.DOMPurify.sanitize(raw, {
    ALLOWED_TAGS: ['p','br','strong','em','ul','ol','li','code','pre',
      'blockquote','h3','h4','table','thead','tbody','tr','th','td','a'],
    ALLOWED_ATTR: ['href','title'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false
  });
  target.querySelectorAll('a').forEach(a => {
    const href = a.getAttribute('href') || '';
    try {
      const url = new URL(href, location.href);
      if (!['https:', 'http:'].includes(url.protocol)) a.removeAttribute('href');
    } catch (_) { a.removeAttribute('href'); }
    a.rel = 'noopener noreferrer';
    a.target = '_blank';
  });
}
~~~

Usar um elemento interno para o conteúdo da mensagem, para não apagar o rodapé e o botão de copiar que appendMessage() adiciona. Nunca sanitizar apenas antes de concatenar novo HTML. Formatar números com new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 2}) e usar font-variant-numeric: tabular-nums.

### Streaming

[Gemini streaming](https://aistudio.google.com/docs/text-generation): o endpoint é models/{model}:streamGenerateContent. Manter a chave no servidor, autenticação/limites existentes, timeout e fallback local. Proposta: criar um modo opt-in no proxy que leia o SSE do Gemini (?alt=sse) e repasse eventos próprios ao navegador.

No lado do consumidor abaixo, o proxy deve emitir eventos no formato data: {"delta":"texto"}\n\n e encerrar a resposta. O proxy ainda não implementa esse protocolo.

~~~javascript
async function consumeChatStream(response, target, list) {
  if (!response.ok || !response.body) throw new Error('Streaming indisponível');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '', text = '', frame = 0;
  let follow = list.scrollHeight - list.scrollTop - list.clientHeight < 80;

  const onScroll = () => {
    follow = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  };
  list.addEventListener('scroll', onScroll, { passive: true });

  function paint() {
    frame = 0;
    target.textContent = text; // atualização barata durante o streaming
    if (follow) list.scrollTop = list.scrollHeight;
  }
  function accept(block) {
    const data = block.split('\n')
      .filter(line => line.startsWith('data:'))
      .map(line => line.slice(5).trimStart())
      .join('\n');
    if (!data || data === '[DONE]') return;
    const event = JSON.parse(data);
    if (event.error) throw new Error('Falha no streaming');
    if (typeof event.delta === 'string') text += event.delta;
    if (!frame) frame = requestAnimationFrame(paint);
  }

  target.setAttribute('aria-busy', 'true');
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
      buffer = buffer.replace(/\r\n/g, '\n');
      let end;
      while ((end = buffer.indexOf('\n\n')) !== -1) {
        accept(buffer.slice(0, end));
        buffer = buffer.slice(end + 2);
      }
      if (done) break;
    }
    if (buffer.trim()) accept(buffer);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    renderChatMarkdown(target, text);
    if (follow) list.scrollTop = list.scrollHeight;
    return text;
  } finally {
    if (frame) cancelAnimationFrame(frame);
    target.removeAttribute('aria-busy');
    list.removeEventListener('scroll', onScroll);
    await reader.cancel().catch(() => {});
  }
}
~~~

Adicionar botão **Parar**, ligado a AbortController. Se ocorrer erro depois de uma resposta parcial, manter o texto recebido e oferecer nova tentativa, sem anexar automaticamente uma segunda resposta duplicada. Se o usuário subir para ler mensagens antigas, mostrar um botão **Ir para o final**. Aplicar a mesma regra de rolagem em appendMessage().

### Acessibilidade e layout

- Durante streaming, definir aria-busy="true" no histórico não garante que todos os leitores de tela agrupem as mudanças. Usar uma região separada role="status" para anunciar apenas "Gerando resposta" e "Resposta concluída", e desativar temporariamente os anúncios do histórico durante a geração; restaurar depois de inserir a resposta final, verificando no leitor de tela.
- Ocultar pontos decorativos do indicador de digitação com aria-hidden="true" e oferecer texto equivalente.
- Preservar botões de envio e cópia com pelo menos 44 × 44 px no toque.
- No mobile, ajustar a altura ao teclado por [visualViewport](https://developer.mozilla.org/en-US/docs/Web/API/Window/visualViewport), com fallback em dvh.

~~~css
.ai-messages {
  overflow-y: auto;
  overscroll-behavior: contain;
  overflow-anchor: none;
  min-height: 0;
  scrollbar-gutter: stable;
}
.ai-msg {
  max-width: min(100%, 68ch);
  overflow-wrap: anywhere;
  word-break: normal;
  border-radius: 12px;
  font-variant-numeric: tabular-nums;
}
.ai-msg table {
  display: block;
  max-width: 100%;
  overflow-x: auto;
}
.ai-msg pre {
  max-width: 100%;
  overflow-x: auto;
}

@media (max-width: 760px) {
  .rh-ai-drawer {
    left: 0;
    right: 0;
    bottom: auto;
    top: var(--rh-visible-top, 0px);
    width: 100%;
    height: var(--rh-visible-height, 100dvh);
    max-height: none;
    border-radius: 0;
    padding-top: env(safe-area-inset-top);
    padding-bottom: env(safe-area-inset-bottom);
    box-sizing: border-box;
  }
  .rh-ai-drawer .rh-ai-drawer-panel {
    height: 100%;
    max-height: none;
    min-height: 0;
  }
  .rh-ai-drawer .ai-messages {
    flex: 1 1 auto;
    max-height: none;
    min-height: 0;
  }
  #ai-chat-input { font-size: 16px; } /* evita zoom automático ao focar em alguns celulares */
}
~~~

O drawer recebe CSS injetado por ai-assistant.js. Aplicar as alterações correspondentes também nesse bloco ou garantir que a nova folha venha depois dele.

~~~javascript
const drawer = document.querySelector('.rh-ai-drawer'); // obter ao criar/abrir o drawer
if (drawer && window.visualViewport) {
  const vv = window.visualViewport;
  const syncViewport = () => {
    drawer.style.setProperty('--rh-visible-height', vv.height + 'px');
    drawer.style.setProperty('--rh-visible-top', vv.offsetTop + 'px');
  };
  vv.addEventListener('resize', syncViewport);
  vv.addEventListener('scroll', syncViewport);
  syncViewport();
  // Remover os listeners se o drawer for destruído.
}
~~~

Não focar automaticamente o campo ao abrir o chat no celular, para não abrir o teclado inesperadamente. Ao fechar o drawer, devolver o foco ao botão Consultor.

## Ordem sugerida

1. Corrigir a sobreposição do Consultor e preservar a posição de leitura do chat.
2. Aplicar ajustes no Leaflet e medir o desempenho.
3. Adicionar OpenFreeMap como camada opcional com carregamento sob demanda.
4. Implementar streaming no proxy mantendo o fallback local.
