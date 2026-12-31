# RenewHub — Catálogo de recursos

Pesquisa feita em 31/12/2026. O RenewHub é um site estático em HTML, CSS e JavaScript puro, publicado no GitHub Pages; o assistente opcional usa Gemini por meio de \`api/ai-chat.js\` (proxy compatível com Vercel/Node). As opções abaixo priorizam compatibilidade com essa base, sem migração de framework.

**Já utilizados, não duplicar:** NASA POWER, Open-Meteo (incluindo geocodificação, elevação e qualidade do ar), Nominatim, OpenStreetMap/Esri, Leaflet, Chart.js, Google Fonts, Gemini e a base de referências em \`data/benchmarks.js\`. PVGIS, PVWatts e pvlib já eram citados como referências, mas não havia consulta em execução a essas APIs.

Os limites devem ser conferidos novamente nos sites oficiais antes de ampliar o uso. "Sem chave" indica acesso público; não significa ausência de limites ou de obrigação de atribuição.

## Dados de energia renovável

| Recurso | URL | Por que serve ao RenewHub | Custo e chave | Agentes |
|---|---|---|---|---|
| ANEEL — Tarifas das distribuidoras | https://dadosabertos.aneel.gov.br/dataset/tarifas-distribuidoras-energia-eletrica | **Integrado.** Tarifas homologadas TE e TUSD para substituir estimativas fixas no cálculo de economia e payback. | Gratuito, sem chave; licença ODbL. | Design, AI Tech |
| ONS — Fator de capacidade | https://dados.ons.org.br/dataset/fator-capacidade-2 | **Integrado.** Compara geração solar e eólica observada por estado. Abrange apenas usinas e conjuntos despachados pelo ONS. | Gratuito, sem chave; Creative Commons Atribuição. | Design, AI Tech, Aesthetic |
| PVGIS 5.3 — Comissão Europeia | https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/using-pvgis-5/api-non-interactive-service_en | Estimativa independente de produção fotovoltaica e inclinação ideal para validar as estimativas atuais. | Sem chave; 30 chamadas/s por IP, além de limites de processamento simultâneo. API temporariamente indisponível em 31/12/2026; aviso informa indisponibilidade até 4 de janeiro. | AI Tech, Tester |
| PVWatts v8 — NLR (antigo NREL) | https://developer.nlr.gov/docs/solar/pvwatts/v8/ | Outra referência para produção fotovoltaica e perdas do sistema. | Requer chave; até 1.000 requisições por hora. Manter eventual chave no servidor, por exemplo em \`PVWATTS_API_KEY\`. Não integrado. | AI Tech, Tester |
| CRESESB — SunData v3.0 | https://cresesb.cepel.br/index.php?section=sundata | Referência brasileira de irradiação solar mensal. A página informa última modificação em 25/01/2018; tratar como consulta complementar, não como API atual. | Consulta web pública. Não foi verificada uma API. | AI Tech, Design |

### Limites de serviços já usados

- Open-Meteo: https://open-meteo.com/en/terms — API gratuita somente para uso não comercial, com menos de 10.000 chamadas/dia, 5.000/hora e 600/minuto; atribuição CC BY 4.0. Relevante se o RenewHub atender clientes comerciais.

## Assistente técnico e busca

| Recurso | URL | Por que serve ao RenewHub | Custo e chave | Agentes |
|---|---|---|---|---|
| MiniSearch | https://github.com/lucaong/minisearch | **Integrado.** Busca local tolerante a erros de digitação no catálogo de equipamentos; também pode melhorar a busca por tokens do RAG atual. | Gratuito, MIT, sem chave; funciona no navegador. | Design, AI Tech |
| Gemini Embeddings | https://aistudio.google.com/docs/embeddings | Busca semântica complementar à recuperação léxica atual do assistente. | Requer \`GEMINI_API_KEY\` no servidor. \`gemini-embedding-001\` e Gemini Embedding 2 têm entrada gratuita no plano gratuito; o conteúdo do plano gratuito pode ser usado para melhorar os produtos do Google. Preços: https://aistudio.google.com/docs/pricing | AI Tech |
| Gemini Function Calling | https://aistudio.google.com/docs/function-calling | Permite que o assistente chame funções determinísticas de dimensionamento, tarifas e payback, em vez de calcular apenas por texto. | Requer \`GEMINI_API_KEY\`; sujeito à disponibilidade e aos limites do modelo escolhido. | AI Tech |
| Transformers.js | https://huggingface.co/docs/transformers.js/index | Executa modelos de embeddings localmente no navegador, preservando um modo sem servidor. Carregar somente sob demanda devido ao peso dos modelos. | Biblioteca aberta; execução local não exige chave de API. Conferir a licença de cada modelo. | AI Tech |
| PVEducation | https://www.pveducation.org/ | Material técnico de referência sobre células, módulos e sistemas fotovoltaicos para curadoria da base de conhecimento. | Leitura web pública; citar a fonte e respeitar direitos autorais ao reutilizar conteúdo. | AI Tech |

Fontes complementares de energia solar e eólica: [U.S. Department of Energy — Solar Radiation Basics](https://www.energy.gov/cmei/systems/solar-radiation-basics) e [How Do Wind Turbines Work?](https://www.energy.gov/cmei/systems/how-do-wind-turbines-work), ambas de leitura pública.

## Interface, animação, gráficos e mapas

| Recurso | URL | Por que serve ao RenewHub | Custo e chave | Agentes |
|---|---|---|---|---|
| uPlot | https://github.com/leeoniya/uPlot | **Integrado.** Gráfico leve de séries temporais para o fator de capacidade do ONS; Chart.js continua atendendo os gráficos existentes. | Gratuito, MIT, sem chave. | Aesthetic, Design |
| Lucide | https://lucide.dev/guide/ | **Integrado parcialmente.** Ícones SVG consistentes no novo painel, usando apenas os cinco ícones necessários. | Gratuito, ISC (alguns ícones MIT), sem chave. | Aesthetic, Design |
| Motion | https://motion.dev/ | Animações para JavaScript puro; respeitar \`prefers-reduced-motion\`, já adotado no site. | Núcleo gratuito e aberto; Motion+ é uma oferta separada. Sem chave para o núcleo. | Aesthetic |
| Web Awesome | https://webawesome.com/ | Componentes web reutilizáveis sem React para diálogos, abas e formulários acessíveis. Sucessor do Shoelace, que deixou de receber desenvolvimento ativo. | Componentes básicos gratuitos; há recursos Pro pagos. Não requer chave de API para componentes abertos. | Design, Aesthetic |
| MapLibre GL JS + OpenFreeMap | https://openfreemap.org/ | Alternativa futura ao mapa atual, com mapas vetoriais personalizáveis; [MapLibre](https://maplibre.org/) renderiza os mapas. Manter o Leaflet atual enquanto ele atender ao uso. | OpenFreeMap público: gratuito, sem registro e sem chave; o site declara não impor limite de visualizações ou requisições. | Aesthetic, Design |

[Open Props](https://open-props.style/) (MIT) é outra opção para padronizar espaçamentos, sombras e transições em CSS puro.

## Testes, desempenho, análise e publicação

| Recurso | URL | Por que serve ao RenewHub | Custo e chave | Agentes |
|---|---|---|---|---|
| Playwright | https://playwright.dev/ | Automatiza no CI os testes de navegador das 12 páginas, incluindo mobile e modo offline. | Gratuito, Apache 2.0, sem chave. | Tester |
| axe-core | https://github.com/dequelabs/axe-core | Detecta problemas de acessibilidade e contraste no tema escuro. | Gratuito, MPL 2.0, sem chave. | Tester, Design |
| Lighthouse | https://github.com/GoogleChrome/lighthouse | Mede desempenho, SEO e acessibilidade; útil porque vários arquivos JS e CSS do site são grandes. | Gratuito, Apache 2.0, sem chave para execução local. | Tester, Aesthetic |
| GoatCounter | https://www.goatcounter.com/ | Análise de visitas com foco em privacidade; o site ainda não usa uma ferramenta de analytics. | Serviço hospedado gratuito mantido por doações, ou auto-hospedado; hospedado requer conta. | Design, Tester |
| Railway | https://docs.railway.com/pricing/plans | Hospedagem possível para um servidor Node que entregue o site estático e o proxy do Gemini. GitHub Pages não executa \`api/ai-chat.js\`. | [Planos](https://railway.com/pricing): existe plano Free; a documentação consultada informa US$ 5 de uso mensal gratuito e serviço que pode hibernar. Requer conta; configurar \`GEMINI_API_KEY\` como variável secreta no servidor. | AI Tech, Tester |

[ESLint](https://eslint.org/) é uma adição gratuita para encontrar erros de JavaScript além da checagem de sintaxe atual. [Umami](https://umami.is/pricing) é uma alternativa de analytics, com plano Hobby gratuito de até 100 mil eventos/mês para um site.

## Integração atual

O simulador contém o painel retrátil **Dados oficiais do Brasil e busca de equipamentos**:

- **ANEEL:** tarifas residenciais B1 convencionais, armazenadas como cópia local. O usuário decide se aplica a tarifa ao simulador. O valor aplicado é arredondado para centavos; TE + TUSD não incluem impostos, bandeiras nem custos fixos.
- **ONS e uPlot:** fator de capacidade agregado por estado e por dia, calculado pela soma da geração verificada dividida pela soma da capacidade instalada.
- **MiniSearch:** busca no catálogo técnico existente.
- **Lucide:** ícones inline no painel.
- Depois que o painel é aberto, o assistente recebe os dados selecionados quando a pergunta trata de tarifas, ANEEL, ONS ou fator de capacidade.

Os arquivos do painel são carregados sob demanda e incluídos no cache do PWA. Não há chave nova nem requisição do navegador para ANEEL ou ONS. As respostas dessas fontes consultadas durante a pesquisa não apresentaram cabeçalho CORS; além disso, o arquivo mensal do ONS tinha cerca de 40 MB. Por isso foi usada uma cópia estática.

### Atualizar os dados

Com Node 18 ou superior, executar na raiz:

\`\`\`sh
node scripts/update-brazil-data.js
node scripts/ci-check.js
node scripts/test-brazil-data.js
\`\`\`

O comando baixa dados públicos e reescreve \`data/brazil-energy.js\`. A cópia não se atualiza sozinha: revisar periodicamente e trocar a versão do cache em \`sw.js\` ao publicar dados novos. O painel não permite aplicar tarifas cujo período de vigência tenha terminado.

### Prioridades seguintes

1. Atualizar periodicamente as tarifas ANEEL e os dados ONS.
2. Conectar o Gemini às calculadoras existentes por function calling.
3. Adicionar busca semântica ao RAG, com embeddings Gemini ou pré-calculados.
4. Hospedar o proxy de IA em servidor compatível, como Railway, mantendo a chave fora do navegador.
5. Automatizar Playwright, axe-core e Lighthouse no CI.
