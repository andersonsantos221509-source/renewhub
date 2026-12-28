# RenewHub

Plataforma web para avaliação de potencial de energias renováveis (solar e eólica) usando dados de satélite da NASA POWER API.

## Funcionalidades

- Mapa interativo (clique ou busca por cidade)
- Irradiação solar média (GHI) dos últimos 30 dias
- Velocidade média do vento
- Estimativa de produção solar (kWh/kWp/ano)
- Calculadora rápida de economia e payback
- Gráfico de irradiação diária

## Dados

Fonte: [NASA POWER API](https://power.larc.nasa.gov/) — dados derivados de satélite (CERES, MERRA-2 etc.), domínio público, sem necessidade de chave.

## Como usar

Abra `index.html` em um navegador moderno. A aplicação é 100% client-side.

## Stack

- HTML/CSS/JS puro
- Leaflet + CARTO dark tiles
- Chart.js
- NASA POWER REST API
- Nominatim (OpenStreetMap) para geocoding

Ideal para triagem de sites por empresas e análise de potencial por qualquer pessoa.