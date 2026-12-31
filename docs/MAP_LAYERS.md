# RenewHub — Camadas adicionais para o mapa

Verificação em 31/12/2026, sobre a main 66cee75. Complementa os ajustes de Leaflet, cache e animação recomendados em docs/VISUAL_MAP_CHAT.md. A main atual já tem carregamento tardio, preferCanvas, zoomSnap de 0,5 e OpenFreeMap escuro como camada vetorial opcional; manter essa implementação.

Foram solicitados tiles individuais sobre Brasília, sem chave, das camadas Esri, NASA, EOX, OpenTopoMap e AWS citadas como testadas abaixo. As respostas tiveram CORS, compatível com crossOrigin: true usado em createBaseLayers(). Esri e NASA WMTS usam **{z}/{y}/{x}**; os provedores XYZ comuns usam **{z}/{x}/{y}**. Não fazer precache em massa.

## 1. Escolhas prioritárias, gratuitas e sem chave

### Relevo

| Camada | URL em Leaflet | Zoom e cobertura | Uso e atribuição |
|---|---|---|---|
| **NASA GIBS — ASTER relevo sombreado** | https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/ASTER_GDEM_Greyscale_Shaded_Relief/default/GoogleMapsCompatible_Level12/{z}/{y}/{x}.jpeg | maxNativeZoom: 12. Camada estática; tile de Brasília verificado. NASA GIBS disponibiliza visualizações globais. | Dados abertos da NASA; citar NASA GIBS/ESDIS. Termos: https://nasa-gibs.github.io/gibs-api-docs/ . Sem biblioteca adicional. |
| Esri World Hillshade (Dark) | https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade_Dark/MapServer/tile/{z}/{y}/{x} | Global, 24 m segundo a Esri. Testada nos zooms 10, 13, 14 e 16 em Brasília. | Esri Master License Agreement; somente visualização online, sem exportação para offline. |
| Esri World Hillshade | Trocar World_Hillshade_Dark por World_Hillshade na URL anterior | Cobertura global até cerca de 1:72.000 (zoom 13), maior detalhe em partes dos EUA e Europa. Usar maxNativeZoom: 13. | Atribuição: Sources: Esri, Vantor, Airbus DS, USGS, NGA, NASA, CGIAR, N Robinson, NCEAS, NLS, OS, NMA, Geodatastyrelsen, Rijkswaterstaat, GSA, Geoland, FEMA, Intermap, and the GIS user community. |
| OpenTopoMap, já existente | https://a.tile.opentopomap.org/{z}/{x}/{y}.png | O site atual limita a 17; testado em 10 e 17. Mundo, incluindo Brasil. | CC-BY-SA. Map data: © OpenStreetMap, SRTM; Style: © OpenTopoMap. https://opentopomap.org/about . A página avisa que o servidor de renderização ficou menor em janeiro de 2026; manter como opção e não sobrecarregar. |
| AWS / Mapzen Terrain Tiles | https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png | maxNativeZoom: 15. Global; testado no Brasil. PNG contém altitude numérica, não uma imagem para exibir diretamente. | Sem conta AWS. Créditos por fonte; no Brasil, citar principalmente USGS (SRTM/GMTED2010) e NOAA (ETOPO1), conforme https://github.com/tilezen/joerd/blob/master/docs/attribution.md . https://registry.opendata.aws/terrain-tiles/ |

Outras camadas Esri testadas:

- **World Terrain Base:** https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}. Global até cerca de 1:1 milhão; o zoom 9 retornou imagem em Brasília e os zooms 10 e 12 retornaram uma imagem repetida. Usar maxNativeZoom: 9 e fazer overzoom. Créditos: Sources: Esri, USGS, NOAA.
- **World Shaded Relief:** https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}. A Esri informa 90 m para áreas terrestres entre 60° N e 56° S. Em Brasília respondeu com imagens nos zooms 10 e 12; no zoom 14 retornou a mesma imagem repetida vista em World Terrain Base. Crédito declarado: Copyright: (c) 2014 Esri.
- Sobreposição transparente de referência para terreno: https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Reference_Overlay/MapServer/tile/{z}/{y}/{x}. Créditos: Sources: Esri, Garmin, USGS, NPS.

As camadas Esri continuam acessíveis sem chave e são itens públicos, mas os itens remetem ao [Esri Master License Agreement](https://www.esri.com/en-us/legal/terms/full-master-agreement). A [documentação do ArcGIS Online](https://doc.esri.com/en/arcgis-online/latest/reference/terms-of-use.html) diz que o conteúdo público geralmente é destinado a uso pessoal ou não comercial, sujeito aos termos de cada item. A Esri também documenta os [serviços atuais de mapas básicos](https://developers.arcgis.com/documentation/glossary/arcgis-basemap-services/) com autenticação. Portanto, acesso sem chave não equivale a uma licença aberta confirmada. Para uma licença mais clara, preferir NASA ou EOX 2016.

Decodificação Terrarium, conforme https://github.com/tilezen/joerd/blob/master/docs/formats.md :

~~~javascript
// Para uma célula de um PNG Terrarium desenhado em canvas com crossOrigin = 'anonymous'.
const elevationMeters = (red, green, blue) => red * 256 + green + blue / 256 - 32768;
// Não mostrar esses PNGs codificados diretamente ao usuário.
~~~

### Satélite e híbrido

| Camada | URL em Leaflet | Zoom e cobertura | Uso e atribuição |
|---|---|---|---|
| **EOX Sentinel-2 cloudless 2016** | https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg | Global. O conjunto de matrizes WMTS declara níveis 0–21; tiles verificados em Brasília nos zooms 10, 13, 14 e 15. A imagem é de 2016. | [Licença](https://cloudless.eox.at/license-non-commercial): somente 2016 é CC BY 4.0. Atribuição: EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017). |
| **Esri World Imagery**, já existente | https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x} | Manter maxZoom: 19. Verificado em Brasília até 18. Detalhe real varia por local. | Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community. Atualizar a atribuição atual, que cita Maxar. Mesma ressalva de termos da Esri. |
| **Esri limites e nomes** | https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x} | Fundo transparente, feito para mapas escuros. Verificado em Brasília nos zooms 10 e 16. | Sources: Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS User Community. |
| Esri rodovias | https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x} | Exibir somente a partir do zoom 10–12. Verificado em 13 e 16. | Sources: Esri, HERE, Garmin, © OpenStreetMap contributors. |

As versões mais recentes do EOX são CC BY-NC-SA 4.0 para uso não comercial; uso comercial exige licença da EOX. Fixar s2cloudless_3857 para usar 2016.

### Irradiação solar

NASA GIBS WMTS, projeção EPSG:3857, TileMatrixSet **GoogleMapsCompatible_Level6**, **maxNativeZoom: 6**, maxZoom: 19. Dados mensais de baixa resolução: ampliar não cria detalhe local.

~~~text
https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MERRA2_Incident_Shortwave_Over_Land_Monthly/default/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png
~~~

O segundo segmento **default** escolhe a data padrão do serviço. Para um mês fixo, substituí-lo por **YYYY-MM-01**, por exemplo **2026-10-01**, que era a data padrão na verificação. As duas URLs retornaram a mesma imagem. Informar na legenda que a unidade é **W/m²** e que se trata de média mensal terrestre, não de previsão para hoje.

Atribuição: We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS). [Termos e política de uso](https://nasa-gibs.github.io/gibs-api-docs/). Nenhuma biblioteca adicional.

Legenda oficial: https://gibs.earthdata.nasa.gov/legends/MERRA2_Incident_Shortwave_Over_Land_Monthly_H.png . A escala de cores termina na faixa de 420 W/m² ou mais: https://gibs.earthdata.nasa.gov/colormaps/v1.3/MERRA2_Incident_Shortwave_Over_Land_Monthly.xml .

Alternativa WMS, se necessária; preferir WMTS para desempenho:

~~~javascript
const solarWMS = L.tileLayer.wms('https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi', {
  layers: 'MERRA2_Incident_Shortwave_Over_Land_Monthly',
  format: 'image/png',
  transparent: true,
  version: '1.3.0',
  opacity: 0.6
});
~~~

### Vento

**NASA GIBS**, global, sem chave, mesma política NASA acima:

~~~text
https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MERRA2_Surface_Wind_Speed_Monthly/default/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png
~~~

maxNativeZoom: 6. Data padrão verificada: 2026-10-01. Unidade: m/s. Legenda: https://gibs.earthdata.nasa.gov/legends/MERRA2_Surface_Wind_Speed_Monthly_H.png .

**Setas ou partículas atuais com Open-Meteo/GFS:**

~~~text
https://api.open-meteo.com/v1/forecast?latitude=4,4,-3,-3&longitude=-72,-65,-72,-65&current=wind_speed_10m,wind_direction_10m,shortwave_radiation&wind_speed_unit=ms&models=gfs_seamless
~~~

Não são tiles. Sem chave. [Termos](https://open-meteo.com/en/terms): API gratuita apenas para uso não comercial, menos de 10.000 chamadas/dia, 5.000/hora e 600/minuto. Licença CC BY 4.0. Atribuição: Weather data by Open-Meteo.com. Carregar somente ao ativar a camada e guardar a grade em cache; solicitar vários locais aumenta o consumo da API. Para um site comercial, manter NASA GIBS ou contratar o plano adequado do Open-Meteo.

- **Setas estáticas:** Leaflet nativo, 0 KB adicional; opção padrão para celular e para quem prefere movimento reduzido.
- [leaflet-velocity 0.0.5](https://github.com/danwild/leaflet-velocity): MIT, 11,1 KB, cerca de 4,3 KB gzip local. https://cdn.jsdelivr.net/npm/leaflet-velocity@0.0.5/dist/leaflet-velocity.min.js . Biblioteca antiga; o README cita Leaflet 1.0.3. Testar com o Leaflet 1.9.4 do site antes de publicar.
- [leaflet.heat 1.0.1](https://github.com/Leaflet/Leaflet.heat): BSD-2-Clause, 5,3 KB, cerca de 2,3 KB gzip local. https://cdn.jsdelivr.net/npm/leaflet.heat@1.0.1/dist/leaflet-heat.js . Carregar sob demanda.

## 2. Código visual: relevo, satélite e rótulos

~~~javascript
function pane(name, z) {
  const p = map.getPane(name) || map.createPane(name);
  p.style.zIndex = String(z);
  p.style.pointerEvents = 'none';
  return name;
}
pane('rhRelief', 250);
pane('rhData', 350);
pane('rhLabels', 390);

// Leaflet: tilePane=200, overlayPane=400, markerPane=600, popupPane=700.
const nasaCredit = 'NASA GIBS / ESDIS';
const relief = L.tileLayer(
  'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/ASTER_GDEM_Greyscale_Shaded_Relief/default/GoogleMapsCompatible_Level12/{z}/{y}/{x}.jpeg',
  {pane:'rhRelief', maxNativeZoom:12, maxZoom:19, opacity:0.28,
   className:'rh-relief', crossOrigin:true, attribution:nasaCredit}
);

const imagery = L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  {maxZoom:19, crossOrigin:true,
   attribution:'Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community'}
);
const placeLabels = L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  {pane:'rhLabels', maxZoom:19, crossOrigin:true,
   attribution:'Sources: Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS User Community'}
);
const roads = L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
  {pane:'rhLabels', minZoom:11, maxZoom:19, opacity:0.65, crossOrigin:true,
   attribution:'Sources: Esri, HERE, Garmin, © OpenStreetMap contributors'}
);
const hybrid = L.layerGroup([imagery, roads, placeLabels]);

const openHybrid = L.layerGroup([
  L.tileLayer(
    'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg',
    {maxZoom:19, crossOrigin:true,
     attribution:'<a href="https://cloudless.eox.at/">EOxCloudless</a> https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)'}
  ),
  placeLabels
]);
~~~

Para integrar um grupo como camada base, adicionar a mesma referência ao objeto retornado por createBaseLayers() e revisar getSavedMapLayer(), persistência e fallback do mapa vetorial, que hoje enumera objetos de baseLayers. Se openHybrid e hybrid compartilharem placeLabels, criar instâncias separadas evita que a remoção de um grupo remova os rótulos do outro. OpenHybrid pode usar os limites do IBGE no lugar dos rótulos Esri se a intenção for evitar totalmente a Esri.

~~~css
#map .leaflet-map-pane { isolation: isolate; }
#map .leaflet-rhRelief-pane {
  mix-blend-mode: soft-light;
}
#map .rh-legend {
  max-width: min(230px, calc(100vw - 7rem));
  padding: 8px 10px;
  border: 1px solid rgba(148, 163, 184, .3);
  border-radius: 10px;
  background: rgba(11, 17, 32, .94);
  color: #e2e8f0;
  font-size: 12px;
  line-height: 1.35;
}
#map .rh-legend img {
  display: block;
  width: 100%;
  height: auto;
  margin-top: 4px;
  background: #fff; /* a legenda oficial pode ter texto escuro */
  border-radius: 4px;
}
~~~

Leaflet nomeia o painel criado com **leaflet-{nome}-pane**; portanto, usar **#map .leaflet-rhRelief-pane**. Testar soft-light e, como alternativa, a camada Esri World Hillshade (Dark) em screen com opacidade de 0,15–0,25. Não aplicar o filtro ao painel de rótulos, ao satélite ou à camada de dados.

## 3. Código: dados solares, vento e legenda

~~~javascript
const solar = L.tileLayer(
  'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MERRA2_Incident_Shortwave_Over_Land_Monthly/default/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png',
  {pane:'rhData', maxNativeZoom:6, maxZoom:19, opacity:.6,
   crossOrigin:true, attribution:nasaCredit}
);
const windMonthly = L.tileLayer(
  'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MERRA2_Surface_Wind_Speed_Monthly/default/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png',
  {pane:'rhData', maxNativeZoom:6, maxZoom:19, opacity:.6,
   crossOrigin:true, attribution:nasaCredit}
);

const legend = L.control({position:'bottomleft'});
legend.onAdd = () => {
  const el = L.DomUtil.create('div', 'leaflet-control rh-legend');
  L.DomEvent.disableClickPropagation(el);
  L.DomEvent.disableScrollPropagation(el);
  return el;
};
function showLegend(kind) {
  legend.remove();
  if (!kind) return;
  legend.addTo(map);
  const el = legend.getContainer();
  el.replaceChildren();
  const solarKind = kind === 'solar';
  const title = document.createElement('strong');
  title.textContent = solarKind
    ? 'Irradiação mensal sobre o solo (W/m²)'
    : 'Vento mensal na superfície (m/s)';
  const img = document.createElement('img');
  const id = solarKind ? 'MERRA2_Incident_Shortwave_Over_Land_Monthly' : 'MERRA2_Surface_Wind_Speed_Monthly';
  img.src = 'https://gibs.earthdata.nasa.gov/legends/' + id + '_H.png';
  img.alt = solarKind ? 'Escala de cores: 0 a 420 W/m² ou mais' : 'Escala de cores: até 18 m/s ou mais';
  const note = document.createElement('div');
  note.textContent = 'NASA GIBS / MERRA-2 · mês padrão mais recente do serviço';
  el.append(title, img, note);
}

// Uma camada temática por vez evita misturar escalas de cores.
function setTheme(kind) {
  map.removeLayer(solar);
  map.removeLayer(windMonthly);
  if (kind === 'solar') solar.addTo(map);
  if (kind === 'wind') windMonthly.addTo(map);
  showLegend(kind);
}
~~~

No celular, conferir a posição da legenda em relação aos demais controles e ao botão Consultor. Para indicar um mês exato, ler o campo Default da dimensão Time no [arquivo de capacidades do GIBS](https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/1.0.0/WMTSCapabilities.xml), que é grande (cerca de 6,5 MB); não baixá-lo em cada visita. Preferir uma data fixa atualizada periodicamente na URL e na legenda.

### Ventos animados ou setas

~~~javascript
let windCache = null;
async function getBrazilWind() {
  if (windCache && Date.now() - windCache.saved < 30 * 60 * 1000) return windCache.value;
  const nx = 5, ny = 5, dx = 8, dy = 8, lo1 = -70, la1 = 2;
  const points = [];
  // Norte para sul; dentro de cada linha, oeste para leste.
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) points.push([la1 - j * dy, lo1 + i * dx]);
  }
  const q = new URLSearchParams({
    latitude: points.map(p => p[0]).join(','),
    longitude: points.map(p => p[1]).join(','),
    current: 'wind_speed_10m,wind_direction_10m,shortwave_radiation',
    wind_speed_unit: 'ms',
    models: 'gfs_seamless'
  });
  const response = await fetch('https://api.open-meteo.com/v1/forecast?' + q);
  if (!response.ok) throw new Error('Falha ao obter dados de vento');
  const rows = await response.json();
  if (!Array.isArray(rows) || rows.length !== points.length) throw new Error('Grade incompleta');
  const u = [], v = [];
  for (const row of rows) {
    const speed = row.current?.wind_speed_10m;
    const dir = row.current?.wind_direction_10m;
    if (!Number.isFinite(speed) || !Number.isFinite(dir)) throw new Error('Dados de vento ausentes');
    const rad = dir * Math.PI / 180;
    // Direção meteorológica: de onde o vento vem.
    u.push(-speed * Math.sin(rad));
    v.push(-speed * Math.cos(rad));
  }
  const header = {
    lo1, la1, nx, ny, dx, dy,
    refTime: rows[0].current.time + 'Z',
    forecastTime: 0,
    parameterCategory: 2
  };
  const value = {
    points, rows,
    velocity: [
      {header:{...header, parameterNumber:2}, data:u},
      {header:{...header, parameterNumber:3}, data:v}
    ]
  };
  windCache = {saved:Date.now(), value};
  return value;
}

async function createCurrentWindLayer() {
  const g = await getBrazilWind();
  const group = L.layerGroup();
  if (L.velocityLayer && !prefersReducedMotion() && !isMobileMapViewport()) {
    return L.velocityLayer({
      data:g.velocity, maxVelocity:15, displayValues:false
    });
  }
  g.points.forEach((p, i) => {
    const c = g.rows[i].current;
    const angle = (c.wind_direction_10m + 180) % 360;
    const icon = L.divIcon({
      className:'rh-wind-arrow',
      html:'<span style="display:block;color:#67e8f9;font-size:20px;transform:rotate(' + angle + 'deg)">↑</span>',
      iconSize:[22,22], iconAnchor:[11,11]
    });
    L.marker(p, {icon, interactive:false, keyboard:false})
      .bindTooltip(c.wind_speed_10m.toLocaleString('pt-BR') + ' m/s')
      .addTo(group);
  });
  return group;
}
~~~

Carregar leaflet-velocity antes de chamar a função, se desejar partículas. Acrescentar a atribuição Open-Meteo ao ativar e removê-la ao desativar, com map.attributionControl.addAttribution() e removeAttribution(). O cache acima vale apenas para chamadas sequenciais; reutilizar a mesma Promise se várias ativações puderem ocorrer ao mesmo tempo. Se o usuário desativar a camada antes do fim do carregamento, não adicionar a camada atrasada. O horário padrão do Open-Meteo é GMT, por isso o sufixo Z.

### NASA POWER em grade ou mapa de calor

Endpoint regional testado, sem chave e com CORS:

~~~text
https://power.larc.nasa.gov/api/temporal/climatology/regional?parameters=ALLSKY_SFC_SW_DWN&community=RE&latitude-min=-16&latitude-max=-14&longitude-min=-49&longitude-max=-47&format=JSON
~~~

O endpoint de ponto também foi testado:
~~~text
https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN,WS10M&community=RE&longitude=-47.9&latitude=-15.8&format=JSON
~~~

ALLSKY_SFC_SW_DWN vem em kWh/m²/dia; WS10M, em m/s. O valor de dados ausentes é header.fill_value (-999). Preferir gerar antecipadamente um arquivo estático para todo o Brasil, em vez de consultar muitas regiões a cada visita. O exemplo regional validado cobre uma área de 2° × 2°; não foi verificado o tamanho máximo permitido.

~~~javascript
// data: resposta regional do NASA POWER, carregada do arquivo estático.
function powerGrid(data, halfStep = 0.5) {
  const palette = ['#164e63', '#0e7490', '#0891b2', '#22d3ee', '#a3e635', '#facc15'];
  const fill = data.header.fill_value;
  return L.layerGroup(data.features.flatMap(f => {
    const v = f.properties.parameter.ALLSKY_SFC_SW_DWN.ANN;
    if (v == null || v === fill) return [];
    const [lon, lat] = f.geometry.coordinates;
    const index = Math.max(0, Math.min(palette.length - 1, Math.floor(v - 2)));
    return [L.rectangle(
      [[lat-halfStep, lon-halfStep],[lat+halfStep, lon+halfStep]],
      {stroke:false, fillColor:palette[index], fillOpacity:.55, interactive:false}
    )];
  }));
}

// Alternativa qualitativa; requer leaflet.heat carregado.
function powerHeat(data) {
  const fill = data.header.fill_value;
  return L.heatLayer(
    data.features
      .filter(f => {
        const v = f.properties.parameter.ALLSKY_SFC_SW_DWN.ANN;
        return v != null && v !== fill;
      })
      .map(f => [
        f.geometry.coordinates[1],
        f.geometry.coordinates[0],
        Math.max(0, Math.min(1, f.properties.parameter.ALLSKY_SFC_SW_DWN.ANN / 8))
      ]),
    {radius:25, blur:20, max:1, maxZoom:6}
  );
}
~~~

A escala de cores acima é uma proposta visual; ajustar as faixas aos dados efetivamente usados e repetir as mesmas cores na legenda. Para valores quantitativos, preferir a grade: o mapa de calor suaviza e sobrepõe intensidades. Faça a geometria corresponder ao espaçamento real da grade.

### Outros atlas

- **Global Solar Atlas:** dados geralmente CC BY 4.0; [termos](https://globalsolaratlas.info/support/terms-of-use). Baixar por [país](https://globalsolaratlas.info/download), incluindo o Brasil, e hospedar uma versão processada. Os termos proíbem acesso automatizado ao aplicativo; não usar os endpoints internos como fonte de tiles.
- **Global Wind Atlas:** CC BY 4.0; [termos](https://globalwindatlas.info/en/about/TermsOfUse), com restrição semelhante a acesso automatizado. Usar downloads oficiais para gerar uma camada própria.
- **INPE/LABREN — Atlas Brasileiro de Energia Solar, 2ª edição (2017):** [base de dados](https://labren.ccst.inpe.br/atlas_2017.html) com 72.272 registros e médias mensais e anuais; [serviço de obtenção](https://www.gov.br/pt-br/servicos/obter-dados-do-atlas-brasileiro-de-energia-solar-atlas-solar) informa CSV, SHP e NetCDF. Não encontrei um serviço de tiles documentado, e a consulta aos metadados do catálogo retornou erro 502. Confirmar a licença antes de redistribuir um arquivo derivado.

## 4. Estados, regiões e zoom

[API de malhas do IBGE](https://servicodados.ibge.gov.br/api/docs/malhas?versao=3), sem chave. A URL abaixo retornou as 27 unidades federativas, cerca de 98,5 KB, com CORS. A geometria traz apenas codarea. O primeiro dígito desse código identifica a região: 1 Norte, 2 Nordeste, 3 Sudeste, 4 Sul, 5 Centro-Oeste. Para nomes e siglas, usar também https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome . Creditar **Fonte: IBGE** e salvar uma cópia local para reduzir dependência da API.

~~~javascript
async function loadBrazilStates() {
  const url = 'https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo%2Bjson&qualidade=minima&intrarregiao=UF';
  const [meshResponse, listResponse] = await Promise.all([
    fetch(url),
    fetch('https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome')
  ]);
  if (!meshResponse.ok || !listResponse.ok) throw new Error('Falha ao carregar estados');
  const [mesh, list] = await Promise.all([meshResponse.json(), listResponse.json()]);
  const statesById = new Map(list.map(s => [String(s.id), s]));
  const baseStyle = {color:'#67e8f9', weight:1, opacity:.7, fillColor:'#06b6d4', fillOpacity:.03};
  const highlighted = {color:'#34d399', weight:2.5, opacity:1, fillColor:'#10b981', fillOpacity:.18};

  const states = L.geoJSON(mesh, {
    style:baseStyle,
    attribution:'Fonte: IBGE',
    onEachFeature(feature, layer) {
      const s = statesById.get(String(feature.properties.codarea));
      layer.bindTooltip(s ? s.nome : feature.properties.codarea, {sticky:true});
      layer.on({
        mouseover:() => layer.setStyle(highlighted),
        mouseout:() => states.resetStyle(layer),
        click:() => zoomToState(feature.properties.codarea)
      });
    }
  }).addTo(map);

  function zoomToLayer(layer) {
    map.flyToBounds(layer.getBounds(), {
      padding:[24,24], maxZoom:8,
      animate:!prefersReducedMotion(), duration:.8
    });
  }
  function zoomToState(code) {
    states.eachLayer(layer => {
      if (String(layer.feature.properties.codarea) === String(code)) zoomToLayer(layer);
    });
  }
  function zoomToRegion(regionId) {
    const selected = [];
    states.eachLayer(layer => {
      if (!regionId || String(layer.feature.properties.codarea)[0] === String(regionId)) selected.push(layer);
    });
    if (selected.length) zoomToLayer(L.featureGroup(selected));
  }
  return {states, statesById, zoomToState, zoomToRegion};
}
~~~

Oferecer também um seletor HTML de região e estado, porque clicar no polígono não basta para navegação por teclado. Se uma camada temática de cores for aplicada aos estados, mudar baseStyle para a função que calcula as cores; resetStyle() volta ao estilo original da camada GeoJSON.

**Restrição de área opcional:** o mapa atual começa em visão global. Não restringi-lo permanentemente ao Brasil. Ao entrar em um modo Brasil, chamar map.setMaxBounds([[-35,-75],[6,-32]]) e definir map.options.maxBoundsViscosity = 0.8; ao voltar, restaurar map.setMaxBounds([[-85,-Infinity],[85,Infinity]]). Os limites são aproximados.

**Detalhe conforme o zoom:**

~~~javascript
// Alternar uma camada sem retirar a escolha do usuário do controle.
function bindZoomDetail(layer, minimumZoom, isEnabled) {
  const sync = () => {
    const visible = isEnabled() && map.getZoom() >= minimumZoom;
    if (visible && !map.hasLayer(layer)) layer.addTo(map);
    if (!visible && map.hasLayer(layer)) layer.removeFrom(map);
  };
  map.on('zoomend', sync);
  sync();
  return sync;
}
~~~

- Manter zoomSnap: 0.5 e zoomDelta: 0.5, já configurados.
- Usar maxNativeZoom para ampliar o último nível real e maxZoom para permitir que o usuário continue aproximando. Exemplo: {maxNativeZoom: 6, maxZoom: 19}.
- **Retina:** usar {r} somente com provedor que publique imagens @2x, como Stadia. Leaflet substitui {r} por @2x em telas de alta densidade. Manter detectRetina: false nessas camadas para não pedir tiles de outro nível.
- Coordenar bindZoomDetail com a alternância das sobreposições: chamar sync ao mudar a escolha do usuário.

## 5. Coropletia e gráfico no popup

Reutilizar window.RenewHubBrazilData de data/brazil-energy.js, carregado sob demanda. O arquivo contém ONS por UF (ons.regions.BA.solar, wind, dailySolar, dailyWind), licença CC BY. A ANEEL nesse arquivo fornece tarifas por distribuidora, sob ODbL; não é uma série por estado pronta para coropletia.

~~~javascript
// Carregar antes data/brazil-energy.js e vendor/uplot-1.6.32.min.js,
// além do CSS correspondente ao uPlot.
function openStateChart(layer, uf) {
  const ons = window.RenewHubBrazilData.ons;
  const region = ons.regions[uf];
  const container = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = region ? region.name + ' — fator de capacidade ONS (%)' : 'Sem dados do ONS';
  const note = document.createElement('div');
  note.style.fontSize = '12px';
  note.textContent = 'ONS · ' + ons.start + ' a ' + ons.end;
  container.append(title, note);
  const chart = document.createElement('div');
  container.append(chart);
  let plot = null;
  const popup = L.popup({maxWidth:300, minWidth:220})
    .setLatLng(layer.getBounds().getCenter())
    .setContent(container)
    .openOn(map);
  if (!region || !window.uPlot) return popup;
  const xs = ons.dates.map(d => Date.parse(d + 'T12:00:00Z') / 1000);
  plot = new window.uPlot({
    width:Math.max(180, Math.min(260, window.innerWidth - 90)),
    height:140,
    cursor:{drag:{x:false}},
    scales:{y:{range:[0,100]}},
    series:[
      {label:'Data'},
      {label:'Solar (%)', stroke:'#0891b2', width:2},
      {label:'Eólica (%)', stroke:'#059669', width:2}
    ]
  }, [xs, region.dailySolar, region.dailyWind], chart);
  popup.on('remove', () => { if (plot) { plot.destroy(); plot = null; } });
  popup.update();
  return popup;
}

function onsFill(uf, kind = 'solar') {
  const v = window.RenewHubBrazilData.ons.regions[uf]?.[kind];
  if (v == null) return '#64748b'; // sem dados, nunca tratar como zero
  return v >= 50 ? '#047857' : v >= 30 ? '#10b981' : v >= 15 ? '#22d3ee' : '#155e75';
}
~~~

Rotular os gráficos com fonte e período. Se forem dados sintéticos, escrever **Exemplo demonstrativo**.

## 6. Outras alternativas e seletor

- **Base mais rápida/bonita:** manter OpenFreeMap dark, já integrado sob demanda, e Esri como fallback. Ativar somente as camadas necessárias; cada sobreposição raster adiciona uma nova série de requisições.
- **Stadia Stamen Terrain:** https://tiles.stadiamaps.com/tiles/stamen_terrain/{z}/{x}/{y}{r}.png, até zoom 20. [Documentação](https://docs.stadiamaps.com/map-styles/stamen-terrain/). Atribuição: Stadia Maps, Stamen Design, OpenMapTiles e OpenStreetMap. Exige domínio autorizado ou chave; plano gratuito de 200.000 créditos/mês, sem uso comercial ([preços](https://stadiamaps.com/pricing)).
- **MapTiler:** Outdoor, satellite e terrain-rgb exigem chave; [Tiles API](https://docs.maptiler.com/cloud/api/tiles/). O [plano gratuito](https://www.maptiler.com/cloud/pricing/) é para testes, uso pessoal ou não comercial e exige logo do MapTiler. Não priorizar em relação às opções sem chave.
- **Google:** não usar endereços diretos de tiles do Google Maps em Leaflet. Os [termos do Google Maps Platform](https://cloud.google.com/maps-platform/terms) restringem extração e uso do conteúdo fora dos serviços permitidos.
- **Seletor de camadas:** manter mapLayerControl recolhido. Organizar em três grupos: mapa base (radio), relevo e rótulos (checkboxes) e tema de energia (Nenhum / Irradiação / Vento). Acrescentar seletor de região/estado e controle de opacidade. Mostrar apenas a legenda do tema ativo. No celular, usar painel inferior recolhível com alvos de toque de pelo menos 44 px.
