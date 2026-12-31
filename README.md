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

A página **Conta de energia** (`conta-energia.html`, PR #5) já oferece foto, câmera e recorte. Este trabalho registra `window.RenewHubBillExtractor(file, { signal, onProgress })`, que faz OCR local com Tesseract.js e devolve `{ distribuidora, mesReferencia, consumoKwh, valorTotal, tarifaKwh, source: "ocr" }`, com `null` nos campos não identificados. Não há uma segunda interface de upload na calculadora. Se a leitura falhar, o botão **Preencher dados manualmente** abre o formulário editável.

### Privacidade

- O processamento padrão é **100% local**. O Tesseract.js (idioma `por`) só é baixado do CDN quando a pessoa pede a leitura.
- A foto fica **somente na memória**. Não vai para `localStorage`, `IndexedDB`, servidor nem logs. O `object URL` é revogado, os canvas são limpos e a imagem original é liberada depois do recorte ou ao descartar/sair da página. Só os campos extraídos permanecem na tela.
- Antes da leitura, a interface mostra um mapa das áreas úteis (consumo/histórico em kWh, tarifa, mês de referência, cidade/CEP) e das áreas a evitar (nome, CPF/CNPJ, endereço completo, número da UC/instalação/cliente). Dá para arrastar um retângulo e ler só essa região.
- A revisão pelo Gemini é **opcional e desmarcada**. Mesmo assim, **a foto nunca é enviada**. Só segue o texto já lido localmente e redigido. Se o OCR local falhar, nada é enviado e o preenchimento é manual.
- A redação usa padrões de CPF (`\d{3}\.\d{3}\.\d{3}-\d{2}`), CNPJ, e-mail, telefone e rótulos como Nome, Cliente, Endereço, UC, Instalação e Nº do Cliente. O CEP e a cidade são mantidos quando aparecem. As caixas das palavras do OCR cobrem esses trechos com preto na imagem processada, que também não é enviada.
- O resumo compacto entregue ao assistente passa pela mesma redação e só entra no contexto quando a pergunta fala de conta, consumo, tarifa, payback ou dimensionamento.
- O endpoint `POST /api/ai-chat` com `mode: "bill-extract"` recusa imagem, redige o texto de novo no servidor e devolve só os campos numéricos/cadastrais úteis. No GitHub Pages esse endpoint não existe; a leitura local continua funcionando.

Testes offline: `node scripts/bill-estimator-check.js` (também roda em `node scripts/ci-check.js`).
## Painel de dados do Brasil e recursos para desenvolvimento

O [simulador](simulador.html) inclui tarifas residenciais da ANEEL, fatores de capacidade do ONS e busca de equipamentos. Veja o [catálogo de recursos e instruções de atualização](docs/RESOURCES.md).
