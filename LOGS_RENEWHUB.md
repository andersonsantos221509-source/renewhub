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
