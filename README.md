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
- Leaflet + Esri dark tiles / OpenStreetMap
- Chart.js
- NASA POWER REST API
- Nominatim (OpenStreetMap) para geocoding

Ideal para triagem de sites por empresas e análise de potencial por qualquer pessoa.

## Assistente IA e Recomendações

- **Recomendações automáticas**: sugere tamanho de sistema (kWp), geração mensal, inclinação/orientação por latitude, viabilidade eólica e alertas da previsão Open-Meteo 24h, com botão para aplicar na calculadora.
- **Chat IA restrito ao RenewHub**: utiliza RAG local com filtro de relevância, memória curta (últimas 6 mensagens) e respostas concisas.
- **Modo Local (padrão sem chave)**: funciona 100% no navegador sem precisar de API key.
- **Modo Gemini (opcional e seguro)**:
  1. Gere sua chave em [Google AI Studio](https://aistudio.google.com/apikey).
  2. Copie `.env.example` para `.env` (ou configure nas variáveis de ambiente da Vercel/servidor) e defina `GEMINI_API_KEY`.
  3. O front-end chama `/api/ai-chat` (`api/ai-chat.js`), mantendo a chave fora do navegador e do repositório.

## Estimativa pela foto da conta de luz

A página **Conta de energia** (`conta-energia.html`, PR #5) cuida de foto, câmera e recorte. O OCR local fica em `js/bill-ocr.js`, da branch `feature/bill-ocr-v2`. `js/bill-privacy-bridge.js` registra `window.RenewHubBillExtractor` usando esse OCR e não mantém um segundo leitor.

### Privacidade

- A leitura é local. A foto não é armazenada nem enviada.
- A página orienta recortar só consumo, tarifa e período.
- A consulta de irradiação exige autorização e envia cidade/UF, não endereço nem CEP completo.
- O assistente só recebe `minimizeBill(parsed)` depois da revisão, mais números da estimativa. Não recebe imagem, texto bruto, endereço ou identificadores da unidade.
- O endpoint `mode: "bill-extract"` herdado do PR #11 não é chamado pela página.

Testes: `node scripts/test-bill-ocr.js` e `node scripts/test-bill-privacy-bridge.js`.

## Painel de dados do Brasil e recursos para desenvolvimento

O [simulador](simulador.html) inclui tarifas residenciais da ANEEL, fatores de capacidade do ONS e busca de equipamentos. Veja o [catálogo de recursos e instruções de atualização](docs/RESOURCES.md).
