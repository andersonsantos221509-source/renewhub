# RenewHub — Estimativa a partir da foto da conta de energia

Esta versão foi atualizada com a main, que já contém os dados de tarifas da ANEEL em data/brazil-energy.js. O desenvolvimento começou a partir de resources/catalog-and-brazil-data-v2, antes da integração dessa dependência à main.

O módulo js/bill-ocr.js pode ser carregado no navegador ou no Node para testes. Ele não está ligado às páginas existentes.

## Fluxo

1. O usuário escolhe uma foto JPEG, PNG ou WebP de até 20 MB.
2. O navegador desenha a imagem em Canvas, converte para tons de cinza e, opcionalmente, aplica limiar de Otsu.
3. Tesseract.js lê o português no próprio dispositivo.
4. parseBill(text) extrai os campos. A interface futura deve permitir ao usuário revisar e corrigir os valores.
5. Com consentimento explícito, estimateFromBill(parsed, {consent:true}) consulta Nominatim e NASA POWER e dimensiona o sistema.
6. A interface usa minimizeBill(parsed) para compartilhar apenas dados reduzidos com o assistente e descarta o restante.

## OCR recomendado

| Opção | Uso e custo | Tamanho e limitações |
|---|---|---|
| [Tesseract.js 7.0.0](https://github.com/naptha/tesseract.js) | **Recomendado.** Apache 2.0, sem chave, roda em navegador. Usar idioma por. | Script principal: cerca de 63 KB. Um núcleo WASM LSTM SIMD da versão 7 tem cerca de 3,9 MB; o [dado português comprimido 4.0.0_best_int](https://cdn.jsdelivr.net/npm/@tesseract.js-data/por@1.0.0/4.0.0_best_int/por.traineddata.gz) tem cerca de 1,39 MB. Carregar somente quando o usuário iniciar. O Tesseract.js mantém ou baixa o modelo conforme sua configuração; este módulo desativa o cache de dados do OCR. |
| Canvas 2D | Pré-processamento nativo, sem biblioteca nem chave. | Redimensiona a imagem para no máximo 3000 px no maior lado, converte em cinza e permite limiar opcional. Em fotos com sombras, comparar o resultado em cinza com o resultado limiarizado. |
| [OpenCV.js](https://docs.opencv.org/5.x/js_tutorials/js_setup/js_usage/js_usage.html) | Opcional para correção de perspectiva, rotação e limiar adaptativo. | O arquivo [opencv.js da versão 4.x](https://docs.opencv.org/4.x/opencv.js) verificada tinha cerca de 11 MB sem compressão. Usar somente se Canvas não bastar. |
| [PDF.js](https://mozilla.github.io/pdf.js/) | Futuro suporte a contas baixadas em PDF. Extrair o texto digital antes de recorrer ao OCR. | Apache 2.0. Não implementado neste módulo. |
| [Gemini — compreensão de imagens](https://aistudio.google.com/docs/image-understanding) | Fallback opcional para fotos difíceis ou layouts muito diferentes. | Envia a imagem ao servidor, exige chave no servidor e está sujeito às [condições e limites do Gemini](https://aistudio.google.com/docs/pricing). Na camada gratuita, o conteúdo pode ser usado para melhorar os produtos Google. Não implementado; o proxy atual api/ai-chat.js aceita somente texto. |

Os tamanhos acima foram consultados nos arquivos distribuídos; não representam um benchmark de desempenho. O tempo real depende do celular, da resolução e da qualidade da foto. O layout varia entre distribuidoras: o OCR pode ler colunas fora de ordem.

### Uso

Carregar sob demanda:

~~~html
<script src="js/bill-ocr.js" defer><\/script>
~~~

~~~javascript
const api = window.RenewHubBillOCR;
const session = await api.recognizeBill(file, { keepImage: true });
try {
  // Revisar session.parsed e ajustar session.sensitiveBoxes com o usuário.
  const redacted = api.redactImage(session.image, session.sensitiveBoxes);
  try {
    const blob = await api.exportImage(redacted); // Blob local em PNG; não faz upload.
    const estimate = await api.estimateFromBill(session.parsed, { consent: userConsented });
    // Usar estimate e api.minimizeBill(session.parsed).
  } finally {
    api.clearCanvas(redacted);
  }
} finally {
  session.dispose();
  api.clearCache();
}
~~~

Sem keepImage: true, a imagem é liberada assim que o OCR termina. Para instalação obrigatoriamente autossuficiente, informar selfHostBase já na primeira chamada.

### Hospedagem própria do OCR

Por padrão, o navegador baixa Tesseract.js, o worker, o núcleo e o modelo de uma CDN. A foto **não é enviada** à CDN, mas essa configuração ainda faz requisições de download a terceiros.

Para evitar qualquer CDN, publicar no próprio site um diretório com:

- tesseract.min.js e worker.min.js, do pacote tesseract.js;
- tesseract-core-lstm.wasm.js, do pacote tesseract.js-core compatível;
- por.traineddata.gz, da variante comprimida de @tesseract.js-data/por.

Depois chamar recognizeBill(file, { selfHostBase: '/renewhub/ocr' }), ajustando o caminho conforme a publicação. Esses arquivos não foram incluídos neste repositório. A variante escolhida pelo modo autossuficiente prioriza compatibilidade; pode ser mais lenta que uma variante SIMD.

## Extração dos campos

A [REN ANEEL 1.000/2021, art. 327](https://www.leinamao.com.br/leis/resolucao-aneel-1000/art-327) (texto reproduzido pelo Lei na Mão) exige, observadas as disposições do Módulo 11 do PRODIST, informações como identificação do consumidor e da unidade consumidora, total e vencimento, grandezas medidas e faturadas, tarifas, adicionais de bandeiras, histórico de consumo quando aplicável, impostos e dados de pagamento. Isso padroniza **conteúdo**, não significa que todas as distribuidoras usem o mesmo desenho de fatura.

| Distribuidora | Identificadores usados no parser |
|---|---|
| Enel | Enel CE, Enel RJ; no restante do texto, combinar com a UF. Para outras unidades Enel, o usuário seleciona a distribuidora. |
| Neoenergia | Coelba → COELBA; Celpe → Neoenergia PE; Cosern → COSERN; Elektro → ELEKTRO. |
| CPFL | CPFL Paulista, CPFL Piratininga, CPFL Santa Cruz. CPFL isolado fica ambíguo. |
| Cemig | CEMIG-D. |
| Light | LIGHT SESA. |
| Equatorial | Combinar com AL, GO, MA, PA ou PI. |
| Copel | COPEL-DIS. |

Heurísticas implementadas:
- Aceita números brasileiros como 1.250,50.
- Consumo: rótulos Consumo (kWh), Consumo faturado ou linhas de energia fornecida com unidade kWh. A energia injetada/compensada fica separada e gera aviso.
- Histórico: procura linhas do tipo 01/2026 250 ou JAN/2026 250 dentro da seção de histórico; mantém até 12 meses. Com pelo menos três meses, usa a média desse histórico; caso contrário, usa o consumo atual.
- Tarifa: busca tarifa explícita ou preço unitário de uma linha agrupada de energia. Se TE e TUSD aparecem em linhas separadas, não considera uma delas como tarifa completa.
- Total, bandeira, endereço, cidade/UF, CEP, classe e subgrupo são identificados por rótulos e padrões.
- O parser não extrai nome, CPF nem número da unidade consumidora.

Limitações: são heurísticas validadas com dados sintéticos. Barras de histórico sem valores numéricos legíveis exigem correção manual ou análise específica. Contas de grupo A, tarifa branca e faturas com geração distribuída precisam de revisão. Não usar total dividido por kWh como se fosse a tarifa regulada: o total pode incluir impostos, iluminação pública e outros encargos.

### Projetos públicos encontrados

- [JoaoIto/BillLens](https://github.com/JoaoIto/BillLens): API Node.js/NestJS para faturas em PDF, com foco no padrão Cemig, usando IA multimodal. É uma referência de integração com serviço externo, não um parser local genérico.
- [GabrielVGobbi/file_extractor](https://github.com/GabrielVGobbi/file_extractor): serviço Python que descreve suporte a documentos fiscais brasileiros, incluindo contas de Enel/Eletropaulo, CEMIG, CPFL e Light. Conferir a licença antes de reutilizar código.
- [Tarifas abertas da ANEEL](https://dadosabertos.aneel.gov.br/dataset/tarifas-distribuidoras-energia-eletrica): dados oficiais de tarifas por distribuidora; não são um conjunto de fotos ou faturas de clientes.

Não foi encontrado um conjunto público geral de faturas brasileiras que pudesse ser recomendado para treinar e validar todas essas distribuidoras. Criar uma base de validação com contas sintéticas ou efetivamente anonimizadas.

## Localização e dimensionamento

1. Enviar ao Nominatim somente cidade e UF quando disponíveis; se não houver cidade, enviar o CEP. Não enviar rua e número.
2. Consultar NASA POWER Climatology, parâmetro ALLSKY_SFC_SW_DWN, em kWh/m²/dia.
3. Calcular geração anual por kWp somando irradiância mensal × dias do mês × taxa de desempenho. O valor padrão é 0,85; 550 W por módulo é apenas um valor inicial.
4. Calcular kWp necessário = consumo mensal médio × 12 / geração anual por kWp. Arredondar para cima o número de módulos.
5. Buscar tarifa vigente na base ANEEL para cliente residencial B1. Se não houver correspondência, usar a tarifa extraída da fatura.
6. Exibir custo estimado apenas da energia. A tarifa ANEEL exclui impostos, bandeiras e encargos fixos; a estimativa não é uma previsão exata da fatura nem uma garantia de economia.

### Política do Nominatim

A [política oficial](https://operations.osmfoundation.org/policies/nominatim/) permite no máximo **1 requisição por segundo**, exige identificação por User-Agent ou HTTP Referer, cache dos resultados e atribuição ao OpenStreetMap. Não usar para autocompletar consultas.

O módulo serializa as consultas, espera pelo menos 1,1 segundo entre inícios de requisições e mantém cache somente em memória. No servidor, envia User-Agent identificando o RenewHub. O navegador não permite definir User-Agent pelo fetch; nele, a requisição usa referrerPolicy: 'strict-origin'. Uma implantação com muitos usuários deve coordenar o limite entre todas as instâncias ou usar serviço próprio. A fila deste módulo não coordena as buscas já existentes nas outras páginas do RenewHub.

Alternativas para completar o endereço: [ViaCEP](https://viacep.com.br/) retorna logradouro, município e UF; [BrasilAPI CEP v2](https://brasilapi.com.br/docs#tag/CEP-V2) pode retornar coordenadas. Não foram adicionadas chamadas automáticas a esses serviços, para minimizar o compartilhamento de localização. Exibir na interface a atribuição retornada em attribution.

## Privacidade e LGPD

- **OCR local:** recognizeBill processa a imagem no navegador. O módulo não contém envio de imagens, não salva em localStorage e não registra o texto do OCR em logs.
- **Minimização:** reter apenas kWh, tarifa e cidade; se necessário, guardar somente os cinco primeiros dígitos do CEP. Usar minimizeBill antes de passar dados ao assistente, analytics ou outras partes do sistema. Cidade e prefixo de CEP ainda podem contribuir para identificação quando combinados com outros dados.
- **Localização externa:** a estimativa exige consent: true. Antes dessa chamada, informar ao usuário quais dados de localização serão enviados ao Nominatim e à NASA POWER.
- **Upload opcional futuro:** exigir consentimento separado e específico para o fallback externo. Se a proposta for enviar apenas o texto, enviar os campos minimizados. Se for necessário enviar imagem, mostrar a versão ocultada, permitir ajustes manuais e enviar somente o novo arquivo exportado por exportImage, nunca o arquivo original.
- **Ocultação:** suggestSensitiveRegions(data) usa as coordenadas das palavras do Tesseract para sugerir linhas com nome, CPF, endereço, CEP, unidade consumidora/instalação e referências a pagamento. redactImage(canvas, boxes) devolve uma nova imagem com retângulos pretos. cropImage permite recortar a área útil. A função também aceita mode: 'blur', mas desfoque não é considerado anonimização segura; preferir preto.
- **Limitações da detecção:** QR Code e código de barras podem não produzir texto no OCR. Um nome sem rótulo também pode passar despercebido. Por isso, a revisão manual é obrigatória.
- **Metadados e descarte:** redesenhar e exportar por Canvas gera outro arquivo sem o EXIF original. URLs temporárias são revogadas, o worker é encerrado e os Canvas são liberados. A memória de trabalho do JavaScript não pode ser apagada com garantia absoluta; limpar referências e chamar dispose() e clearCache() ao finalizar.

A [Lei Geral de Proteção de Dados, Lei nº 13.709/2018](https://www.gov.br/anpd/pt-br), trata de finalidade, necessidade, transparência e segurança no tratamento de dados pessoais. Estas medidas ajudam a reduzir a exposição, mas não substituem uma avaliação de conformidade do produto.

### Bibliotecas para edição da imagem

| Recurso | Licença | Tamanho observado | Recomendação |
|---|---|---|---|
| Canvas 2D nativo; [filtro do Canvas](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/filter) | Nativo do navegador | Sem download adicional | **Usar primeiro**, como neste módulo. |
| [Cropper.js](https://github.com/fengyuanchen/cropperjs) | MIT | Cerca de 51 KB no arquivo distribuído [cropper.min.js 2.3.1](https://cdn.jsdelivr.net/npm/cropperjs@2.3.1/dist/cropper.min.js) | Adicionar somente se for necessário um editor interativo de recorte. |
| Konva | MIT | Pacote npm 10.14.0: cerca de 1,96 MB desempacotado | Dispensável para esta função; adequado a um editor com várias formas. |

## Testes

~~~sh
node scripts/ci-check.js
node scripts/test-bill-ocr.js
~~~

## Uso pelo assistente de IA

Passar somente minimizeBill(parsed), depois da revisão do usuário, e os resultados numéricos de estimateFromBill. Não enviar imagem, texto bruto, endereço, CEP completo, nome, CPF ou identificadores da unidade. O assistente deve informar a fonte da tarifa, os avisos e que o dimensionamento é uma estimativa.

## Integração opcional com a página existente

A página conta-energia.html já oferece recorte de imagem e aceita um extrator em window.RenewHubBillExtractor. Carregar js/bill-ocr.js não ativa esse extrator. Para ativá-lo explicitamente, depois de carregar os dois scripts:

~~~javascript
window.RenewHubBillExtractor = window.RenewHubBillOCR.createBillExtractor({
  // Opcional: selfHostBase: '/renewhub/ocr'
});
~~~

O adaptador devolve distribuidora, mês de referência, consumo, valor total e tarifa, sem endereço nem texto bruto. A página existente já faz recorte de imagem; ela não oferece, por si só, a revisão das regiões de ocultação para um eventual upload. Se futuramente houver upload pela página, integrar antes as funções de ocultação deste módulo.

## Ponte com a página Conta de energia

`js/bill-privacy-bridge.js` liga `js/bill-ocr.js` à página `conta-energia.html` do PR #5. Ele não implementa outro OCR.

- Define `window.RenewHubBillExtractor` usando `recognizeBill` e devolve o contrato da página (`distribuidora`, `mesReferencia`, `consumoKwh`, `valorTotal`, `tarifaKwh`, `source: "ocr"`).
- A foto continua só na memória do OCR e é descartada com `dispose()`.
- Nenhuma imagem e nenhum texto bruto são enviados. Não há fallback externo de visão.
- A consulta de localização só ocorre com autorização e envia cidade/UF ao Open-Meteo. As coordenadas aproximadas seguem para a NASA POWER. O adaptador evita mandar CEP completo ao Nominatim.
- O dimensionamento reutiliza `estimateFromBill`. O payback complementar considera custo de disponibilidade e Fio B de forma conservadora. A nota de vento usa a velocidade da NASA POWER.
- O assistente só recebe `minimizeBill` depois da revisão do usuário, junto com números da estimativa. O resumo minimizado fica em `sessionStorage` apenas após o botão de compartilhar e pode ser apagado. Não inclui endereço, CEP completo, nome, CPF ou identificadores da unidade.
