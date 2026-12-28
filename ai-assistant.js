// RenewHub AI Assistant — Assistente técnico geral integrado ao RenewHub + RAG seletivo por relevância
// Segurança: em produção usa o proxy /api/ai-chat (process.env.GEMINI_API_KEY no servidor).
// Sem backend (ex.: GitHub Pages), opera localmente para dados NASA POWER/Open-Meteo e Biblioteca Técnica.

(function () {
  const AI_CONFIG = {
    proxyEndpoint: './api/ai-chat',
    geminiModel: 'gemini-2.0-flash',
    geminiEndpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    sessionKeyName: 'renewhub_dev_gemini_key', // Apenas sessionStorage (opcional/dev)
    historyStorageKey: 'renewhub_ai_history_v1',
    locationStorageKey: 'renewhub_ai_location_v1',
    defaultMonthlyConsumptionKwh: 350,
    assumedPrPercent: 85, // Consistente com app.js (ghi * 365 * 0.85)
    maxHistoryMessages: 6,
    ragMinScore: 0.28,
    ragTopK: 3
  };

  const STATIC_SYSTEM_INSTRUCTION = [
    'Você é o Assistente Técnico de IA integrado ao RenewHub.',
    'Responda de forma útil, direta e técnica a qualquer pergunta (temas gerais, tecnologia, código, ciência, negócios e dia a dia), além do site RenewHub (energia solar/eólica, dados NASA POWER — GHI, climatologia anual, WS10M, WS50M — previsão Open-Meteo 24h, dimensionamento em kWp, calculadora de payback/CO2 e Biblioteca Técnica de placas, aerogeradores, cabos, inversores e baterias).',
    'Quando houver DADOS_ATUAIS_RENEWHUB ou BASE_TECNICA_RENEWHUB relevantes no turno do usuário, use esses dados com precisão sem inventar valores ausentes.',
    'Formato: português do Brasil técnico, sóbrio e conciso; use bullets curtos (- ) quando ajudar, números com unidades, sem clichês de IA e sem enrolação.'
  ].join(' ');

  // Base de conhecimento técnica do RenewHub (RAG seletivo injetado apenas quando relevante)
  const RENEWHUB_KB = [
    {
      id: 'overview',
      title: 'Sobre o RenewHub',
      tags: ['renewhub', 'plataforma', 'mapa', 'funcionalidades', 'exportar', 'csv', 'biblioteca', 'simulador'],
      content: 'O RenewHub avalia potencial solar e eólico via clique no mapa ou busca por cidade, exibindo GHI, climatologia anual, vento (10 m e 50 m), score (0-100), previsão 24h, calculadora de payback/CO2, gráfico 15d, exportação CSV e Biblioteca Técnica.'
    },
    {
      id: 'nasa-power',
      title: 'Dados NASA POWER',
      tags: ['nasa', 'power', 'satelite', 'ghi', 'irradiacao', 'solar', 'vento', 'ws10m', 'ws50m', 'climatologia', 'anual', '999', 'historico'],
      content: 'NASA POWER fornece média dos últimos 30 dias de GHI (ALLSKY_SFC_SW_DWN, kWh/m²/dia) e vento a 10 m (WS10M, m/s), além da climatologia anual de GHI e vento a 50 m (WS50M). Valores -999 são filtrados automaticamente.'
    },
    {
      id: 'open-meteo',
      title: 'Previsão Open-Meteo 24h',
      tags: ['openmeteo', 'meteo', 'previsao', '24h', 'clima', 'nuvens', 'temperatura', 'calor', 'radiacao'],
      content: 'Open-Meteo fornece radiação de ondas curtas (kWh/m²) e temperatura (2 m) das próximas 24h. Calor acima de 32°C reduz eficiência FV em ~0,35%-0,45%/°C acima de 25°C.'
    },
    {
      id: 'score',
      title: 'Score de Adequação',
      tags: ['score', 'adequacao', 'pontuacao', 'classificacao', 'avaliacao', 'renewhub'],
      content: 'Score 0-100 combina solar (até 70 pts, ref. GHI 6 kWh/m²/dia) e vento (até 30 pts, ref. 7 m/s).'
    },
    {
      id: 'calculator',
      title: 'Calculadora Solar e CO2',
      tags: ['calculadora', 'economia', 'payback', 'retorno', 'custo', 'capex', 'tarifa', 'co2', 'carbono', 'fator', 'capacidade'],
      content: 'Produção anual = kWp × rendimento específico (GHI × 365 × 0,85, PR 85%). CO2 evitado usa 0,45 kg/kWh (rede BR). Fator de capacidade = rendimento / 8760.'
    },
    {
      id: 'sizing',
      title: 'Dimensionamento de Sistema',
      tags: ['tamanho', 'kwp', 'potencia', 'dimensionar', 'dimensionamento', 'consumo', 'kwh', 'paineis', 'modulos', 'placa'],
      content: 'kWp sugerido = consumo mensal / (rendimento específico anual / 12), arredondado em passos de 0,5 kWp com PR 85%. Referência de módulo: ~550 Wp por painel.'
    },
    {
      id: 'optimization',
      title: 'Inclinação e Orientação',
      tags: ['otimizacao', 'otimizacoes', 'inclinacao', 'angulo', 'orientacao', 'norte', 'sul', 'hemisferio', 'telhado', 'eficiencia', 'ventilacao'],
      content: 'Inclinação anual ideal ≈ |latitude| (mín. 10° para autolimpeza). Hemisfério Sul: orientar para o Norte verdadeiro; Hemisfério Norte: Sul verdadeiro.'
    },
    {
      id: 'panels-tech',
      title: 'Biblioteca Técnica: Placas Solares',
      tags: ['placa', 'placas', 'painel', 'paineis', 'modulo', 'modulos', 'perc', 'topcon', 'bifacial', 'albedo', 'eficiencia', 'termico', 'biblioteca', 'catalogo', 'material', 'materiais'],
      content: 'PERC (~20-21,5% efic., coef. térmico ~-0,35%/°C): custo-benefício residencial. TOPCon (~22-23%, ~-0,29%/°C): menor degradação e melhor resposta ao calor, ideal para projetos corporativos. Bifacial: +5% a +15% de ganho traseiro em solo claro/elevado (alto albedo).'
    },
    {
      id: 'wind-turbines',
      title: 'Biblioteca Técnica: Aerogeradores e Vento',
      tags: ['aerogerador', 'aerogeradores', 'turbina', 'turbinas', 'eolico', 'eolica', 'vento', 'hibrido', 'microeolica', 'cutin', 'nominal', 'ws50m', 'ws10m', '50m', '10m', 'rugosidade', 'obstaculo', 'obstaculos', 'torre', 'microgeracao', 'comercial', 'biblioteca'],
      content: 'Cut-in típico: ~3-4 m/s; velocidade nominal: ~10-12 m/s. Vento a 50 m (WS50M) supera WS10M por menor rugosidade e ausência de obstáculos. Triagem corporativa a 50 m: >=6,0 m/s bom potencial comercial; 4,5-5,9 m/s moderado/híbrido; <4,5 m/s baixo.'
    },
    {
      id: 'solar-cables',
      title: 'Biblioteca Técnica: Cabos Solares',
      tags: ['cabo', 'cabos', 'fio', 'fios', 'bitola', 'bitolas', '4mm2', '6mm2', '10mm2', '4mm', '6mm', '10mm', 'mm2', 'queda', 'tensao', 'nbr', '16612', 'uv', 'isolacao', 'distancia', 'biblioteca', 'material', 'materiais'],
      content: 'Cabos fotovoltaicos exigem dupla isolação e proteção UV (NBR 16612). Bitolas comuns: 4 mm² (strings curtas), 6 mm² (padrão residencial/comercial) e 10 mm² (longas distâncias até o inversor). Limite técnico de queda de tensão: <=2% em CC e <=4% total.'
    },
    {
      id: 'inverters-batteries',
      title: 'Biblioteca Técnica: Inversores e Baterias',
      tags: ['inversor', 'inversores', 'microinversor', 'microinversores', 'hibrido', 'overload', 'fdi', 'bateria', 'baterias', 'lfp', 'lifepo4', 'litio', 'chumbo', 'acido', 'backup', 'offgrid', 'ciclos', 'descarga', 'biblioteca', 'material', 'materiais'],
      content: 'Inversor string: menor custo em telhados sem sombra; microinversor: otimização por módulo com sombreamento; híbrido: integra backup/baterias. FDI/overload típico: 1,1-1,3. Baterias LFP (LiFePO4): 80-90% DoD e 4.000-6.000 ciclos, superando chumbo-ácido (50% DoD, ~500-1.000 ciclos).'
    },
    {
      id: 'simulador-financeiro',
      title: 'Simulador: Payback, Fio B (Lei 14.300) e Sensibilidade',
      tags: ['fiob', '14300', 'tir', 'vpl', 'lcoe', 'sensibilidade', 'simultaneidade', 'wacc', 'payback', 'simulador', 'tarifa', 'capex'],
      content: 'Na Lei 14.300, o Fio B incide progressivamente sobre a energia injetada e compensada na rede; maior simultaneidade (autoconsumo instantâneo) reduz esse custo. A análise de sensibilidade (Tarifa × CAPEX × Geração) mostra o impacto em Payback, VPL, TIR e LCOE ao longo de 25 anos com degradação linear.'
    },
    {
      id: 'eficiencia-derating',
      title: 'Biblioteca Técnica: Eficiência e Derating',
      tags: ['derating', 'eficiencia', 'termico', 'temperatura', 'perdas', 'pr', 'coeficiente', 'perc', 'topcon', 'bifacial', 'inversor', 'biblioteca'],
      content: 'Eficiência STC típica: PERC 20-21,5% (-0,35%/°C), TOPCon N-Type 22-23,2% (-0,29%/°C), HJT/HPBC 22,5-24% (-0,26%/°C). Derating total (PR ~80-85%) combina temperatura da célula (>25°C), derating térmico do inversor (>45-50°C), sujeira (2-4%), mismatch (1-2%), queda em cabos (<=2% CC) e clipping (FDI 1,1-1,3).'
    }
  ];

  // Palavras-chave usadas apenas para injeção seletiva de contexto (economia de tokens) e roteamento local — nunca para bloquear perguntas
  const RENEWHUB_KEYWORDS = new Set([
    'renewhub', 'solar', 'eolico', 'eolica', 'vento', 'ghi', 'irradiacao', 'radiacao',
    'nasa', 'power', 'openmeteo', 'meteo', 'satelite', 'previsao', 'score', 'potencial',
    'climatologia', 'ws10m', 'ws50m', '50m', '10m',
    'kwp', 'kwh', 'potencia', 'consumo', 'dimensionar', 'dimensionamento', 'painel',
    'paineis', 'modulo', 'modulos', 'placa', 'placas', 'perc', 'topcon', 'bifacial', 'albedo',
    'inversor', 'inversores', 'microinversor', 'microinversores', 'overload', 'fdi',
    'bateria', 'baterias', 'lfp', 'lifepo4', 'litio', 'chumbo', 'backup', 'offgrid',
    'cabo', 'cabos', 'fio', 'fios', 'bitola', 'bitolas', 'mm2', '4mm2', '6mm2', '10mm2', 'tensao', 'nbr', '16612',
    'rendimento', 'calculadora', 'economia', 'payback', 'capex', 'tarifa', 'co2', 'carbono',
    'inclinacao', 'orientacao', 'hemisferio', 'telhado',
    'otimizacao', 'otimizacoes', 'eficiencia', 'temperatura', 'calor', 'ventilacao',
    'mapa', 'coordenada', 'coordenadas', 'latitude', 'longitude',
    'hibrido', 'turbina', 'turbinas', 'aerogerador', 'aerogeradores', 'cutin', 'rugosidade', 'microeolica',
    'energia', 'renovavel', 'renovaveis', 'geracao', 'csv', 'exportar',
    'biblioteca', 'catalogo', 'simulador', 'simulacao', 'material', 'materiais',
    'fiob', '14300', 'tir', 'vpl', 'lcoe', 'sensibilidade', 'simultaneidade', 'wacc',
    'derating', 'meteorologico', 'meteorologicos',
    'pina', 'pinb', 'pin', 'pins', 'esg', 'sin', 'escopo', 'escopo2', 'emissao', 'emissoes',
    'tco2', 'mcti', 'ons', 'perfil', 'perfis', 'horario', 'horaria', 'horarios', 'curva', 'curvas', 'carga', 'ponta',
    'bess', 'arbitragem', 'aneel', 'dod', 'soc', 'autonomia', 'intermediaria', 'foraponta',
    'geodesica', 'geodesico', 'poligono', 'gcr', 'terreno', 'hectare', 'hectares', 'm2', 'vertice', 'vertices'
  ]);

  let chatHistory = []; // Memória de janela deslizante (máx 6 mensagens)
  let restoredLocationState = null; // Último snapshot restaurado via sessionStorage
  let lastLocationKey = '';
  let lastSuggestedKwp = null;
  let proxyAvailable = null; // null = ainda não testado, true/false = cacheado
  let kbIndexCache = null;
  let dynamicIndexCache = { catalogRef: null, benchmarksRef: null, chunks: [] };

  const GENERIC_TAG_BLOCKLIST = new Set([
    'sistema', 'sistemas', 'dados', 'dado', 'uso', 'tipo', 'tipos', 'fonte', 'fontes',
    'modelo', 'modelos', 'classe', 'aberto', 'aberta', 'abertos', 'abertas', 'python',
    'codigo', 'web', 'rede', 'padrao', 'geral', 'referencia', 'kit', 'par', 'para',
    'com', 'sem', 'ate', 'alta', 'alto', 'baixa', 'baixo', 'medio', 'media', 'grande',
    'pequeno', 'area', 'areas', 'energia', 'eletrica', 'brasil', 'brasileiro'
  ]);

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  const STOPWORDS = new Set([
    'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas',
    'um', 'uma', 'uns', 'umas', 'ao', 'aos', 'ou', 'se', 'por', 'para',
    'com', 'sem', 'que', 'qual', 'quais', 'como', 'entre', 'sobre', 'mais',
    'muito', 'muita', 'isso', 'isto', 'esse', 'essa', 'este', 'esta', 'seu', 'sua',
    'the', 'and', 'for', 'with', 'how', 'what'
  ]);

  function tokenize(str) {
    return normalizeText(str)
      .replace(/open[\s-]*meteo/g, 'openmeteo')
      .replace(/cut[\s-]*in/g, 'cutin')
      .replace(/off[\s-]*grid/g, 'offgrid')
      .replace(/mm[²2]/g, 'mm2')
      .replace(/(\d+)\s*mm2/g, '$1mm2 mm2')
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
  }

  function readValidMetric(value) {
    return typeof value === 'number' && Number.isFinite(value) && value > -900 ? value : null;
  }

  function getOptionalMetrics(state) {
    const m = (state && state.metrics) || {};
    const rawWs50m = m.ws50m !== undefined && m.ws50m !== null ? m.ws50m : state?.ws50m;
    const rawClimGhi = m.climatologyGhi !== undefined && m.climatologyGhi !== null ? m.climatologyGhi : state?.climatologyGhi;
    return {
      ws50m: readValidMetric(rawWs50m),
      climatologyGhi: readValidMetric(rawClimGhi)
    };
  }

  function truncateChunk(text, maxLen = 256) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    const cut = clean.slice(0, maxLen - 1);
    const lastSep = Math.max(cut.lastIndexOf(' · '), cut.lastIndexOf(' '), maxLen - 32);
    return (lastSep > 80 ? cut.slice(0, lastSep) : cut).replace(/[·,;:\s-]+$/, '') + '…';
  }

  function extractSpecificTags(parts) {
    const tags = new Set();
    for (const part of parts) {
      if (!part) continue;
      for (const tok of tokenize(part)) {
        if (tok.length >= 2 && !GENERIC_TAG_BLOCKLIST.has(tok)) {
          tags.add(tok);
        }
      }
    }
    return tags;
  }

  function formatCatalogItemChunk(categoryKey, item) {
    if (!item || typeof item !== 'object') return null;
    const id = String(item.id || '').trim();
    const name = String(item.name || '').trim();
    if (!id || !name) return null;

    const categoryMeta = {
      panels: { label: 'Placa Solar', aliases: ['placa', 'placas', 'painel', 'paineis', 'modulo', 'modulos', 'fv'] },
      turbines: { label: 'Aerogerador', aliases: ['aerogerador', 'aerogeradores', 'turbina', 'turbinas', 'eolico', 'eolica', 'vento'] },
      cables: { label: 'Cabo Solar', aliases: ['cabo', 'cabos', 'fio', 'fios', 'conector', 'mc4', 'bitola'] },
      inverters: { label: 'Inversor', aliases: ['inversor', 'inversores', 'microinversor', 'mppt'] },
      batteries: { label: 'Bateria', aliases: ['bateria', 'baterias', 'lfp', 'lifepo4', 'bess', 'armazenamento'] },
      structures: { label: 'Estrutura', aliases: ['estrutura', 'estruturas', 'trilho', 'tracker', 'torre', 'fixacao'] },
      protections: { label: 'Proteção', aliases: ['protecao', 'dps', 'stringbox', 'disjuntor', 'aterramento', 'spda'] },
      accessories: { label: 'Acessório', aliases: ['acessorio', 'otimizador', 'mlpe', 'piranometro', 'medidor', 'monitoramento'] }
    };
    const meta = categoryMeta[categoryKey] || { label: 'Material', aliases: ['material', 'catalogo'] };
    const details = [];

    if (categoryKey === 'panels') {
      if (item.watts) details.push(`${item.watts}W`);
      if (item.efficiency) details.push(`efic. ${item.efficiency}%`);
      if (item.tempCoeff) details.push(`coef. ${item.tempCoeff}%/°C`);
      if (item.vocV) details.push(`Voc ${item.vocV}V`);
      if (item.warrantyYears) details.push(`garantia ${item.warrantyYears}a`);
      if (item.degradationAnnualPct) details.push(`degr. ${item.degradationAnnualPct}%/a`);
    } else if (categoryKey === 'turbines') {
      if (item.ratedKw) details.push(`${item.ratedKw} kW`);
      if (item.cutInMs) details.push(`cut-in ${item.cutInMs} m/s`);
      if (item.ratedMs) details.push(`nominal ${item.ratedMs} m/s`);
      if (item.rotorM) details.push(`rotor ${item.rotorM} m`);
      if (item.iecClass) details.push(item.iecClass);
    } else if (categoryKey === 'cables') {
      if (item.gaugeMm2) details.push(`${item.gaugeMm2} mm²`);
      if (item.maxCurrentA) details.push(`${item.maxCurrentA} A`);
      if (item.voltageRating) details.push(item.voltageRating);
      if (item.resistanceOhmKm) details.push(`R ${item.resistanceOhmKm} Ω/km`);
    } else if (categoryKey === 'inverters') {
      if (item.ratedKw) details.push(`${item.ratedKw} kW`);
      if (item.efficiency) details.push(`efic. ${item.efficiency}%`);
      if (item.mppt) details.push(`${item.mppt} MPPT`);
      if (item.mpptMinV && item.mpptMaxV) details.push(`${item.mpptMinV}-${item.mpptMaxV}V`);
      if (item.maxInputV) details.push(`máx ${item.maxInputV}V`);
      if (item.ipRating) details.push(item.ipRating);
    } else if (categoryKey === 'batteries') {
      if (item.capacityKwh) details.push(`${item.capacityKwh} kWh`);
      if (item.voltageV) details.push(`${item.voltageV}V`);
      if (item.cycles) details.push(`${item.cycles} ciclos`);
      if (item.dodPct) details.push(`DoD ${item.dodPct}%`);
      if (item.roundTripEffPct) details.push(`efic. ${item.roundTripEffPct}%`);
    } else if (categoryKey === 'structures') {
      if (item.material) details.push(item.material);
      if (item.windLoadMs) details.push(`vento até ${item.windLoadMs} m/s`);
      if (item.warrantyYears) details.push(`garantia ${item.warrantyYears}a`);
    } else if (categoryKey === 'protections') {
      if (item.voltageRating) details.push(item.voltageRating);
      if (item.breakingCapacity) details.push(item.breakingCapacity);
      if (item.ipRating) details.push(item.ipRating);
    } else if (item.specs) {
      details.push(item.specs);
    }

    if (item.norm) details.push(item.norm);
    if (item.useCase) details.push(`Uso: ${item.useCase}`);

    const title = `${meta.label}: ${name}`;
    const content = truncateChunk(details.join(' · '), 256);
    const titleTokens = extractSpecificTags([name, item.brand, item.subtype]);
    const tagSet = extractSpecificTags([
      ...meta.aliases,
      item.id,
      item.brand,
      item.subtype,
      item.category,
      item.norm,
      item.gaugeMm2 ? `${item.gaugeMm2}mm2` : ''
    ]);
    const contentTokens = new Set(tokenize(title + ' ' + content));

    return {
      id: `cat:${id}`,
      title,
      content,
      source: 'catalog',
      titleTokens,
      tagSet,
      contentTokens
    };
  }

  function buildCatalogChunks(catalog) {
    if (!catalog || typeof catalog !== 'object') return [];
    const buckets = [
      'panels', 'turbines', 'cables', 'inverters',
      'batteries', 'structures', 'protections', 'accessories'
    ];
    const seen = new Set();
    const out = [];

    for (const bucket of buckets) {
      const list = catalog[bucket];
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item || !item.id || seen.has(item.id)) continue;
        seen.add(item.id);
        const chunk = formatCatalogItemChunk(bucket, item);
        if (chunk) out.push(chunk);
      }
    }

    if (Array.isArray(catalog.materials)) {
      const catToBucket = {
        inversor: 'inverters',
        bateria: 'batteries',
        estrutura: 'structures',
        protecao: 'protections',
        acessorio: 'accessories'
      };
      for (const item of catalog.materials) {
        if (!item || !item.id || seen.has(item.id)) continue;
        seen.add(item.id);
        const mapped = catToBucket[item.category] || 'accessories';
        const chunk = formatCatalogItemChunk(mapped, item);
        if (chunk) out.push(chunk);
      }
    }

    return out;
  }

  function buildBenchmarkChunks(benchmarks) {
    if (!benchmarks || typeof benchmarks !== 'object') return [];
    const out = [];

    if (Array.isArray(benchmarks.atb)) {
      for (const item of benchmarks.atb) {
        if (!item || !item.id || !item.technology) continue;
        const title = `Benchmark NREL ATB: ${item.technology} (${item.atbClass || item.category || 'ATB'})`;
        const parts = [];
        if (item.capexUsdKw !== undefined) parts.push(`CAPEX $${item.capexUsdKw}/kW`);
        if (item.fixedOmUsdKwYr !== undefined) parts.push(`O&M $${item.fixedOmUsdKwYr}/kW·ano`);
        if (item.capacityFactorPct !== undefined) parts.push(`FC ${item.capacityFactorPct}%`);
        if (item.lcoeUsdMwh !== undefined) parts.push(`LCOE $${item.lcoeUsdMwh}/MWh`);
        if (item.lifetimeYr !== undefined) parts.push(`Vida ${item.lifetimeYr}a`);
        if (item.notes) parts.push(item.notes);
        const content = truncateChunk(parts.join(' · '), 256);
        const titleTokens = extractSpecificTags([item.technology, item.atbClass, 'nrel', 'atb']);
        const tagSet = extractSpecificTags(['nrel', 'atb', 'benchmark', 'lcoe', 'capex', item.category, item.id, item.technology, item.atbClass]);
        out.push({
          id: `bench:${item.id}`,
          title,
          content,
          source: 'benchmark',
          titleTokens,
          tagSet,
          contentTokens: new Set(tokenize(title + ' ' + content))
        });
      }
    }

    if (benchmarks.pvwattsLosses && typeof benchmarks.pvwattsLosses === 'object') {
      const pv = benchmarks.pvwattsLosses;
      const topItems = Array.isArray(pv.items)
        ? pv.items.slice(0, 5).map((i) => `${i.label || i.key} ${i.defaultPct}%`).join(', ')
        : '';
      const title = `Benchmark NREL ${pv.version || 'PVWatts'}: Perdas de Sistema`;
      const content = truncateChunk(
        `Perdas multiplicativas ${pv.totalMultiplicativePct}% · Inversor padrão ${pv.inverterDefaultEffPct}%${topItems ? ' · Itens: ' + topItems : ''}`,
        256
      );
      const titleTokens = extractSpecificTags(['pvwatts', 'perdas', 'nrel', pv.version]);
      const tagSet = extractSpecificTags(['pvwatts', 'perdas', 'soiling', 'mismatch', 'inversor', 'nrel', 'benchmark', 'pr']);
      out.push({
        id: 'bench:pvwatts-losses',
        title,
        content,
        source: 'benchmark',
        titleTokens,
        tagSet,
        contentTokens: new Set(tokenize(title + ' ' + content))
      });
    }

    if (Array.isArray(benchmarks.modelingReferences)) {
      for (const ref of benchmarks.modelingReferences) {
        if (!ref || !ref.id || !ref.name) continue;
        const title = `Referência Modelagem: ${ref.name}`;
        const content = truncateChunk(`${ref.org || ''} · Modelos: ${ref.models || ''} · Uso: ${ref.useCase || ''}`, 256);
        const titleTokens = extractSpecificTags([ref.name, ref.org]);
        const tagSet = extractSpecificTags(['benchmark', 'modelagem', 'simulacao', ref.name, ref.org, ref.id]);
        out.push({
          id: `bench:${ref.id}`,
          title,
          content,
          source: 'benchmark',
          titleTokens,
          tagSet,
          contentTokens: new Set(tokenize(title + ' ' + content))
        });
      }
    }

    if (Array.isArray(benchmarks.openSources)) {
      for (const src of benchmarks.openSources) {
        if (!src || !src.id || !src.name) continue;
        const title = `Fonte Aberta: ${src.name}`;
        const content = truncateChunk(`${src.type || ''} (${src.maintainer || ''}) · ${src.description || ''}`, 256);
        const titleTokens = extractSpecificTags([src.name, src.maintainer]);
        const tagSet = extractSpecificTags(['benchmark', 'dataset', src.name, src.maintainer, src.id]);
        out.push({
          id: `bench:${src.id}`,
          title,
          content,
          source: 'benchmark',
          titleTokens,
          tagSet,
          contentTokens: new Set(tokenize(title + ' ' + content))
        });
      }
    }

    // Dataset ESG / SIN Brasil (fator de emissão tCO2/MWh, Escopo 2, etc.) — defensivo
    const esgSources = [
      benchmarks.esgSin,
      benchmarks.esg,
      benchmarks.sin,
      benchmarks.sinEmissionFactor,
      benchmarks.emissions,
      benchmarks.carbonFactors
    ].filter((v) => v && typeof v === 'object');
    const seenEsgIds = new Set();
    const pushEsgEntry = (entry, fallbackId) => {
      if (!entry || typeof entry !== 'object') return;
      const id = String(entry.id || entry.key || fallbackId || `esg-${seenEsgIds.size + 1}`);
      if (seenEsgIds.has(id)) return;
      seenEsgIds.add(id);
      const name = entry.name || entry.label || entry.title || entry.region || 'SIN Brasil (ESG)';
      const parts = [];
      const tco2 = readValidMetric(entry.factorTco2Mwh ?? entry.tco2Mwh ?? entry.emissionFactorTco2Mwh ?? entry.sinFactorTco2Mwh ?? entry.factor);
      const kgKwh = readValidMetric(entry.factorKgKwh ?? entry.kgCo2Kwh ?? entry.kgKwh);
      const marginal = readValidMetric(entry.marginalTco2Mwh ?? entry.marginalFactorTco2Mwh);
      if (tco2 !== null) parts.push(`Fator SIN ${tco2} tCO₂/MWh`);
      if (kgKwh !== null) parts.push(`${kgKwh} kgCO₂/kWh`);
      if (marginal !== null) parts.push(`Marginal ${marginal} tCO₂/MWh`);
      if (entry.year || entry.referenceYear) parts.push(`Ano ${entry.year || entry.referenceYear}`);
      if (entry.scope) parts.push(String(entry.scope));
      if (entry.source || entry.org) parts.push(`Fonte: ${entry.source || entry.org}`);
      if (entry.notes || entry.description) parts.push(String(entry.notes || entry.description));
      if (parts.length === 0) return;
      const title = `ESG / SIN: ${name}`;
      const content = truncateChunk(parts.join(' · '), 256);
      const titleTokens = extractSpecificTags([name, 'esg', 'sin', 'co2', 'emissao']);
      const tagSet = extractSpecificTags(['esg', 'sin', 'co2', 'carbono', 'emissao', 'emissoes', 'escopo2', 'tco2', 'mwh', 'mcti', 'ons', 'fator', 'benchmark', name, id]);
      out.push({
        id: `bench:esg-${id}`,
        title,
        content,
        source: 'benchmark',
        titleTokens,
        tagSet,
        contentTokens: new Set(tokenize(title + ' ' + content))
      });
    };
    for (let i = 0; i < esgSources.length; i++) {
      const blk = esgSources[i];
      if (Array.isArray(blk)) {
        blk.forEach((item, idx) => pushEsgEntry(item, `esg-${i}-${idx}`));
      } else {
        pushEsgEntry(blk, `esg-${i}`);
        if (blk.sin && typeof blk.sin === 'object') pushEsgEntry(blk.sin, `esg-sin-${i}`);
        const nestedLists = [blk.factors, blk.items, blk.series, blk.scenarios];
        nestedLists.forEach((list, lIdx) => {
          if (Array.isArray(list)) list.forEach((item, idx) => pushEsgEntry(item, `esg-${i}-${lIdx}-${idx}`));
        });
      }
    }

    // Perfis horários 24h (curvas de carga / geração solar e eólica) — defensivo
    const profileSources = [
      benchmarks.profiles24h,
      benchmarks.hourlyProfiles24h,
      benchmarks.hourlyProfiles,
      benchmarks.perfis24h,
      benchmarks.loadProfiles24h,
      benchmarks.generationProfiles24h,
      benchmarks.profiles
    ].filter((v) => v && typeof v === 'object');
    const seenProfileIds = new Set();
    const pushProfile24h = (entry, fallbackKey) => {
      if (!entry) return;
      let arr = null;
      let obj = null;
      if (Array.isArray(entry)) {
        arr = entry;
      } else if (typeof entry === 'object') {
        obj = entry;
        arr = Array.isArray(entry.hours) ? entry.hours
          : (Array.isArray(entry.values) ? entry.values
            : (Array.isArray(entry.curve) ? entry.curve
              : (Array.isArray(entry.profile) ? entry.profile
                : (Array.isArray(entry.data) ? entry.data : null))));
      }
      const id = String((obj && (obj.id || obj.key)) || fallbackKey || `p24-${seenProfileIds.size + 1}`);
      if (seenProfileIds.has(id)) return;
      seenProfileIds.add(id);
      const name = (obj && (obj.name || obj.label || obj.title)) || String(fallbackKey || 'Perfil 24h');
      const parts = [];
      if (obj && (obj.type || obj.category)) parts.push(String(obj.type || obj.category));
      if (obj && obj.peakHour !== undefined && obj.peakHour !== null) parts.push(`Pico ${obj.peakHour}h`);
      if (obj && readValidMetric(obj.peakPct ?? obj.peakValue) !== null) {
        parts.push(`Máx ${readValidMetric(obj.peakPct ?? obj.peakValue)}${obj.unit ? ' ' + obj.unit : ''}`);
      }
      if (Array.isArray(arr) && arr.length > 0) {
        const nums = arr.map((v) => Number(typeof v === 'object' && v !== null ? (v.value ?? v.pct ?? v.kw ?? v.cf) : v));
        let maxVal = -Infinity;
        let maxIdx = -1;
        let sum = 0;
        let valid = 0;
        for (let h = 0; h < nums.length; h++) {
          if (Number.isFinite(nums[h])) {
            sum += nums[h];
            valid++;
            if (nums[h] > maxVal) { maxVal = nums[h]; maxIdx = h; }
          }
        }
        if (valid > 0) {
          const avg = sum / valid;
          parts.push(`${valid}h · Pico ${maxIdx}h (${Number(maxVal.toFixed(2))}) · Média ${Number(avg.toFixed(2))}`);
        }
      }
      if (obj && (obj.notes || obj.description)) parts.push(String(obj.notes || obj.description));
      if (parts.length === 0) return;
      const title = `Perfil 24h: ${name}`;
      const content = truncateChunk(parts.join(' · '), 256);
      const titleTokens = extractSpecificTags([name, 'perfil', '24h', 'horario', 'curva']);
      const tagSet = extractSpecificTags(['perfil', 'perfis', '24h', 'horario', 'horaria', 'curva', 'carga', 'geracao', 'ponta', 'benchmark', name, obj && obj.type, obj && obj.category, id]);
      out.push({
        id: `bench:profile24h-${id}`,
        title,
        content,
        source: 'benchmark',
        titleTokens,
        tagSet,
        contentTokens: new Set(tokenize(title + ' ' + content))
      });
    };
    for (let i = 0; i < profileSources.length; i++) {
      const srcBlock = profileSources[i];
      if (Array.isArray(srcBlock)) {
        srcBlock.forEach((item, idx) => pushProfile24h(item, `p24-${i}-${idx}`));
      } else {
        for (const [k, v] of Object.entries(srcBlock)) {
          if (k === 'meta' || k === 'source' || k === 'updated') continue;
          if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'object' && v[0] !== null && !('value' in v[0] && v.length === 24)) {
            v.forEach((item, idx) => pushProfile24h(item, `${k}-${idx}`));
          } else if (v && typeof v === 'object') {
            pushProfile24h(v, k);
          }
        }
      }
    }

    return out;
  }

  function getIndexedChunks() {
    if (!kbIndexCache) {
      kbIndexCache = RENEWHUB_KB.map((chunk) => ({
        id: chunk.id,
        title: chunk.title,
        content: chunk.content,
        source: 'kb',
        titleTokens: extractSpecificTags([chunk.title]),
        tagSet: new Set(chunk.tags),
        contentTokens: new Set(tokenize(chunk.title + ' ' + chunk.content))
      }));
    }

    const catRef = typeof window !== 'undefined' ? window.RenewHubCatalog || null : null;
    const benchRef = typeof window !== 'undefined'
      ? (window.RenewHubBenchmarks || (catRef && catRef.benchmarks) || null)
      : null;

    if (catRef !== dynamicIndexCache.catalogRef || benchRef !== dynamicIndexCache.benchmarksRef) {
      try {
        const dynamicChunks = [
          ...buildCatalogChunks(catRef),
          ...buildBenchmarkChunks(benchRef)
        ];
        dynamicIndexCache = { catalogRef: catRef, benchmarksRef: benchRef, chunks: dynamicChunks };
      } catch {
        dynamicIndexCache = { catalogRef: catRef, benchmarksRef: benchRef, chunks: [] };
      }
    }

    return kbIndexCache.concat(dynamicIndexCache.chunks);
  }

  // RAG local enxuto com filtro estrito por limiar de relevância (KB + catálogo + benchmarks lazy)
  function retrieveRelevantChunks(query) {
    const qTokens = tokenize(query);
    if (qTokens.length === 0) return [];
    const qSet = new Set(qTokens);
    const allChunks = getIndexedChunks();

    const scored = [];
    for (const chunk of allChunks) {
      let hits = 0;
      let strongHits = 0;
      let contentHits = 0;

      for (const tok of qSet) {
        if (chunk.titleTokens.has(tok)) {
          hits += 1.8;
          strongHits += 1;
        } else if (chunk.tagSet.has(tok)) {
          hits += 1.4;
          strongHits += 1;
        } else if (chunk.contentTokens.has(tok)) {
          hits += 0.7;
          contentHits += 1;
        }
      }

      if (hits <= 0) continue;

      // Bônus leve quando a consulta cita especificamente produto/norma/benchmark
      if ((chunk.source === 'catalog' || chunk.source === 'benchmark') && strongHits >= 2) {
        hits += 0.6;
      }

      const denom = Math.max(2, Math.min(qSet.size, 5));
      const score = hits / denom;

      // Trava anti-ruído: catálogo/benchmark exige ao menos 1 match forte (título/tag) e relevância real
      if (chunk.source === 'catalog' || chunk.source === 'benchmark') {
        if (strongHits === 0) continue;
        if (strongHits === 1 && contentHits === 0 && score < 0.45) continue;
      }

      if (score >= AI_CONFIG.ragMinScore) {
        scored.push({
          id: chunk.id,
          title: chunk.title,
          content: chunk.content,
          source: chunk.source,
          score: Number(score.toFixed(3))
        });
      }
    }

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, AI_CONFIG.ragTopK);
  }

  function isRenewHubQuery(query, ragChunks) {
    if (ragChunks.length > 0) return true;
    const tokens = tokenize(query);
    if (tokens.some((t) => RENEWHUB_KEYWORDS.has(t))) return true;
    if (/\b\d+\s*(kwh|kwp|m\/s|mm2|mm²)\b/i.test(query)) return true;
    if (/^(resumo|status)\b/i.test(query.trim())) return true;
    return false;
  }

  function isApiConfigQuery(normalizedQuery) {
    return /\b(gemini|api[\s_-]*key|chave\s+(da\s+|de\s+)?api|chave\s+gemini|configurar\s+(a\s+)?(api|chave))\b/.test(normalizedQuery);
  }

  function shouldInjectLocationContext(query, state, ragChunks) {
    const hasLocation = Number.isFinite(state?.lat) && Number.isFinite(state?.lon);
    const hasPins = Boolean(extractPinComparison(state));
    const hasSim = Boolean(getSimulatorLiveContext(state));
    const hasBess = Boolean(extractBessLiveContext(state));
    const hasArea = Boolean(extractGeodesicAreaContext(state));
    if (!hasLocation && !hasPins && !hasSim && !hasBess && !hasArea) return false;
    if (isRenewHubQuery(query, ragChunks)) return true;
    // Referência implícita ao ponto selecionado no mapa, Pin A/B, área geodésica, simulador/BESS ou explicação dos números
    const nq = normalizeText(query);
    if (isExplainNumbersQuery(nq)) return true;
    return /\b(esse|este|essa|esta|aqui|daqui|ponto|pontos|lugar|local|regiao|cidade|estes|esses|numeros|resultados|calculos|pin|pins|lcoe|sensibilidade|bess|tarifa|branca|ponta|area|poligono|geodesica|terreno|telhado)\b/.test(nq);
  }

  function safeSessionGet(key) {
    try {
      return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }

  function safeSessionSet(key, value) {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(key, value);
      }
    } catch {}
  }

  function safeSessionRemove(key) {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(key);
      }
    } catch {}
  }

  function saveHistoryToSession() {
    const clean = sanitizeHistory(chatHistory, AI_CONFIG.maxHistoryMessages);
    if (clean.length === 0) {
      safeSessionRemove(AI_CONFIG.historyStorageKey);
      return;
    }
    try {
      safeSessionSet(AI_CONFIG.historyStorageKey, JSON.stringify(clean));
    } catch {}
  }

  function loadHistoryFromSession() {
    const raw = safeSessionGet(AI_CONFIG.historyStorageKey);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return sanitizeHistory(parsed, AI_CONFIG.maxHistoryMessages);
    } catch {
      return [];
    }
  }

  function saveLocationToSession(state) {
    if (!state || !Number.isFinite(state.lat) || !Number.isFinite(state.lon)) return;
    try {
      const snapshot = buildCompactSnapshot(state);
      const payload = {
        v: 1,
        snapshot,
        state: {
          lat: Number(state.lat.toFixed(4)),
          lon: Number(state.lon.toFixed(4)),
          locationLabel: String(state.locationLabel || '').slice(0, 140),
          metrics: {
            ghi: readValidMetric(state.metrics?.ghi),
            ghiMin: readValidMetric(state.metrics?.ghiMin),
            ghiMax: readValidMetric(state.metrics?.ghiMax),
            wind: readValidMetric(state.metrics?.wind),
            ws50m: getOptionalMetrics(state).ws50m,
            climatologyGhi: getOptionalMetrics(state).climatologyGhi,
            solarPotential: readValidMetric(state.metrics?.solarPotential),
            score: readValidMetric(state.metrics?.score),
            forecastGhi24h: readValidMetric(state.metrics?.forecastGhi24h),
            forecastMaxTemp24h: readValidMetric(state.metrics?.forecastMaxTemp24h)
          },
          calc: state.calc && Number.isFinite(state.calc.size) ? {
            size: state.calc.size,
            tariff: readValidMetric(state.calc.tariff),
            costPerKwp: readValidMetric(state.calc.costPerKwp),
            annualSavings: readValidMetric(state.calc.annualSavings),
            payback: readValidMetric(state.calc.payback),
            co2SavingsTons: readValidMetric(state.calc.co2SavingsTons)
          } : null
        }
      };
      restoredLocationState = payload.state;
      safeSessionSet(AI_CONFIG.locationStorageKey, JSON.stringify(payload));
    } catch {}
  }

  function loadLocationFromSession() {
    const raw = safeSessionGet(AI_CONFIG.locationStorageKey);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      const st = parsed && typeof parsed === 'object' ? (parsed.state || null) : null;
      if (!st || !Number.isFinite(st.lat) || !Number.isFinite(st.lon)) return null;
      return {
        lat: st.lat,
        lon: st.lon,
        locationLabel: typeof st.locationLabel === 'string' ? st.locationLabel.slice(0, 140) : '',
        metrics: st.metrics && typeof st.metrics === 'object' ? st.metrics : {},
        calc: st.calc && typeof st.calc === 'object' && Number.isFinite(st.calc.size) ? st.calc : null
      };
    } catch {
      return null;
    }
  }

  function getState() {
    if (window.RenewHubContext && typeof window.RenewHubContext.getState === 'function') {
      const live = window.RenewHubContext.getState();
      if (live && Number.isFinite(live.lat) && Number.isFinite(live.lon)) {
        return live;
      }
      if (restoredLocationState) {
        return restoredLocationState;
      }
      return live || { lat: null, lon: null, locationLabel: '', metrics: {}, calc: null };
    }
    if (restoredLocationState) {
      return restoredLocationState;
    }
    return { lat: null, lon: null, locationLabel: '', metrics: {}, calc: null };
  }

  function getTargetConsumption() {
    const el = document.getElementById('ai-monthly-consumption');
    const val = parseFloat(el?.value);
    return Number.isFinite(val) && val >= 50 ? val : AI_CONFIG.defaultMonthlyConsumptionKwh;
  }

  function rateSolar(ghi) {
    const v = readValidMetric(ghi);
    if (v === null) return { label: 'Indisponível', level: 'muted' };
    if (v >= 5.5) return { label: 'Excelente', level: 'good' };
    if (v >= 4.5) return { label: 'Bom', level: 'cyan' };
    if (v >= 3.5) return { label: 'Moderado', level: 'warn' };
    return { label: 'Baixo', level: 'muted' };
  }

  function rateWind(wind) {
    const v = readValidMetric(wind);
    if (v === null) return { label: 'Indisponível', level: 'muted' };
    if (v >= 6.5) return { label: 'Alto', level: 'good' };
    if (v >= 5.0) return { label: 'Bom', level: 'cyan' };
    if (v >= 3.5) return { label: 'Moderado', level: 'warn' };
    return { label: 'Baixo', level: 'muted' };
  }

  function rateWind50m(ws50m) {
    const v = readValidMetric(ws50m);
    if (v === null) return { label: 'Indisponível', level: 'muted' };
    if (v >= 6.0) return { label: 'Bom (50 m)', level: 'good' };
    if (v >= 4.5) return { label: 'Moderado (50 m)', level: 'warn' };
    return { label: 'Baixo (50 m)', level: 'muted' };
  }

  function computeRecommendations(state, consumptionOverride) {
    const m = state.metrics || {};
    const hasLocation = Number.isFinite(state.lat) && Number.isFinite(state.lon);
    const ghi30d = readValidMetric(m.ghi);
    const wind10m = readValidMetric(m.wind);
    const { ws50m, climatologyGhi } = getOptionalMetrics(state);
    const solarRating = rateSolar(ghi30d !== null ? ghi30d : climatologyGhi);
    const windRating = ws50m !== null ? rateWind50m(ws50m) : rateWind(wind10m);
    const targetConsumption = Number.isFinite(consumptionOverride) && consumptionOverride >= 30
      ? consumptionOverride
      : getTargetConsumption();

    let suggestedKwp = null;
    let estimatedMonthlyKwh = null;
    let specificYieldMonthly = null;
    let panelCount = null;
    let estimatedPayback = null;

    if (Number.isFinite(m.solarPotential) && m.solarPotential > 0) {
      const monthlyPerKwp = m.solarPotential / 12;
      specificYieldMonthly = Math.round(monthlyPerKwp);
      suggestedKwp = Math.max(1, Math.round((targetConsumption / monthlyPerKwp) * 2) / 2);
      estimatedMonthlyKwh = Math.round(suggestedKwp * monthlyPerKwp);
      panelCount = Math.max(2, Math.ceil((suggestedKwp * 1000) / 550));
      if (state.calc && state.calc.tariff > 0 && state.calc.costPerKwp > 0) {
        const annualSav = suggestedKwp * m.solarPotential * state.calc.tariff;
        estimatedPayback = annualSav > 0 ? (suggestedKwp * state.calc.costPerKwp) / annualSav : null;
      }
    }

    const tips = [];
    if (hasLocation) {
      const absLat = Math.abs(state.lat);
      const tilt = Math.max(10, Math.min(45, Math.round(absLat)));
      let orientation = 'Norte ou Sul (10° para escoamento)';
      if (state.lat <= -3) orientation = 'Norte verdadeiro (0°)';
      else if (state.lat >= 3) orientation = 'Sul verdadeiro (180°)';
      tips.push(`Inclinação ideal: **~${tilt}°** voltado para **${orientation}**.`);
    }

    // Triagem climatológica anual (NASA POWER) vs média recente 30d
    if (climatologyGhi !== null) {
      if (ghi30d !== null && climatologyGhi > 0) {
        const devPct = Math.round(((ghi30d - climatologyGhi) / climatologyGhi) * 100);
        if (devPct >= 10) {
          tips.push(`Climatologia anual NASA: **${climatologyGhi.toFixed(2)} kWh/m²/dia** (GHI 30d **+${devPct}%** acima — sazonalidade favorável; considere a média anual para estabilidade de longo prazo).`);
        } else if (devPct <= -10) {
          tips.push(`Climatologia anual NASA: **${climatologyGhi.toFixed(2)} kWh/m²/dia** (GHI 30d **${devPct}%** abaixo — período mais nublado/sazonal; a média anual reflete melhor o rendimento de longo prazo).`);
        } else {
          const sign = devPct >= 0 ? '+' : '';
          tips.push(`Climatologia anual NASA: **${climatologyGhi.toFixed(2)} kWh/m²/dia** (GHI 30d alinhado, ${sign}${devPct}% — boa estabilidade anual).`);
        }
      } else {
        tips.push(`Climatologia anual NASA: **${climatologyGhi.toFixed(2)} kWh/m²/dia** (referência de longo prazo para estabilidade de geração).`);
      }
    }

    // Triagem eólica corporativa (prioriza WS50M quando disponível, mantendo WS10M como referência)
    if (ws50m !== null) {
      const ref10m = wind10m !== null ? ` (10 m: ${wind10m.toFixed(1)} m/s)` : '';
      if (ws50m >= 6.0) {
        tips.push(`Vento a 50 m: **${ws50m.toFixed(1)} m/s**${ref10m} — bom potencial comercial para híbrido solar + eólico corporativo.`);
      } else if (ws50m >= 4.5) {
        tips.push(`Vento a 50 m: **${ws50m.toFixed(1)} m/s**${ref10m} — potencial moderado; microeólica/híbrido apenas em terreno aberto ou elevado.`);
      } else {
        tips.push(`Vento a 50 m: **${ws50m.toFixed(1)} m/s**${ref10m} — potencial comercial baixo; priorize fotovoltaico puro.`);
      }
    } else if (wind10m !== null) {
      if (wind10m >= 5.0) {
        tips.push(`Vento **${wind10m.toFixed(1)} m/s** a 10 m (acima do cut-in ~3–4 m/s): viável para sistema híbrido solar + eólico.`);
      } else if (wind10m >= 3.5) {
        tips.push(`Vento **${wind10m.toFixed(1)} m/s** a 10 m (próximo ao cut-in ~3–4 m/s): microeólica complementar em torre >15 m.`);
      } else {
        tips.push(`Vento **${wind10m.toFixed(1)} m/s** a 10 m (abaixo do cut-in típico ~3–4 m/s): priorize fotovoltaico puro.`);
      }
    }

    if (Number.isFinite(m.forecastGhi24h) && ghi30d !== null && ghi30d > 0) {
      const diffPct = Math.round(((m.forecastGhi24h - ghi30d) / ghi30d) * 100);
      if (diffPct >= 10) {
        tips.push(`Previsão 24h (Open-Meteo): **${m.forecastGhi24h.toFixed(2)} kWh/m²** (+${diffPct}% vs média 30d).`);
      } else if (diffPct <= -15) {
        tips.push(`Previsão 24h (Open-Meteo): **${m.forecastGhi24h.toFixed(2)} kWh/m²** (${diffPct}% vs média 30d, nebulosidade).`);
      } else {
        tips.push(`Previsão 24h (Open-Meteo): **${m.forecastGhi24h.toFixed(2)} kWh/m²** (na média histórica).`);
      }
    }

    if (Number.isFinite(m.forecastMaxTemp24h) && m.forecastMaxTemp24h >= 32) {
      tips.push(`Pico térmico de **${m.forecastMaxTemp24h}°C** em 24h: garanta ventilação sob os módulos (perda ~0,4%/°C acima de 25°C; TOPCon tem menor perda térmica).`);
    }

    if (m.nasaError || (hasLocation && ghi30d === null && climatologyGhi === null)) {
      tips.push('Dados NASA POWER indisponíveis neste ponto (-999/erro). Selecione um ponto próximo em terra firme.');
    }

    return {
      hasLocation,
      solarRating,
      windRating,
      ws50m,
      climatologyGhi,
      targetConsumption,
      suggestedKwp,
      estimatedMonthlyKwh,
      specificYieldMonthly,
      panelCount,
      estimatedPayback,
      tips
    };
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatInlineSafe(text) {
    return escapeHtml(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  }

  // Formatador seguro (zero XSS): converte linhas com "-", "*" ou "•" em lista <ul> estruturada
  function formatSafeMarkdown(text) {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) return '';

    const html = [];
    let inList = false;

    for (const line of lines) {
      const bulletMatch = line.match(/^(?:[-*•])\s+(.*)$/);
      if (bulletMatch) {
        if (!inList) {
          html.push('<ul class="ai-msg-list">');
          inList = true;
        }
        html.push(`<li>${formatInlineSafe(bulletMatch[1])}</li>`);
      } else {
        if (inList) {
          html.push('</ul>');
          inList = false;
        }
        html.push(`<p class="ai-msg-p">${formatInlineSafe(line)}</p>`);
      }
    }
    if (inList) html.push('</ul>');
    return html.join('');
  }

  function renderRecommendations(state) {
    const card = document.getElementById('ai-recommendations');
    const badgesEl = document.getElementById('ai-rating-badges');
    const bodyEl = document.getElementById('ai-recs-body');
    const applyBtn = document.getElementById('ai-apply-size-btn');
    if (!card || !badgesEl || !bodyEl) return;

    if (!Number.isFinite(state.lat) || !Number.isFinite(state.lon)) {
      card.classList.add('hidden');
      return;
    }

    const rec = computeRecommendations(state);
    lastSuggestedKwp = rec.suggestedKwp;
    card.classList.remove('hidden');

    badgesEl.innerHTML = '';
    const solarBadge = document.createElement('span');
    solarBadge.className = `ai-badge ai-badge-${rec.solarRating.level}`;
    solarBadge.textContent = `Solar: ${rec.solarRating.label}`;
    const windBadge = document.createElement('span');
    windBadge.className = `ai-badge ai-badge-${rec.windRating.level}`;
    windBadge.textContent = `Vento: ${rec.windRating.label}`;
    badgesEl.append(solarBadge, windBadge);

    if (applyBtn) {
      applyBtn.disabled = !rec.suggestedKwp;
      applyBtn.textContent = rec.suggestedKwp
        ? `Aplicar ${rec.suggestedKwp} kWp`
        : 'Sugestão indisponível';
    }

    const lines = [];
    if (rec.suggestedKwp) {
      const pb = rec.estimatedPayback ? ` · payback ~${rec.estimatedPayback.toFixed(1)} anos` : '';
      lines.push(
        `Sistema sugerido: **${rec.suggestedKwp} kWp** (~${rec.panelCount} módulos 550W) → **~${rec.estimatedMonthlyKwh.toLocaleString('pt-BR')} kWh/mês** (ref. ${rec.targetConsumption} kWh/mês · ${rec.specificYieldMonthly} kWh/kWp/mês, PR ${AI_CONFIG.assumedPrPercent}%${pb}).`
      );
    } else {
      lines.push('Não foi possível sugerir kWp sem GHI válido da NASA POWER.');
    }
    rec.tips.forEach((t) => lines.push(t));

    bodyEl.innerHTML = '<ul class="ai-recs-list">' +
      lines.map((l) => `<li>${formatInlineSafe(l)}</li>`).join('') +
      '</ul>';
  }

  function normalizePinPoint(raw, fallbackLabel) {
    if (!raw || typeof raw !== 'object') return null;
    const rm = raw.metrics && typeof raw.metrics === 'object' ? raw.metrics : {};
    const lat = Number.isFinite(Number(raw.lat)) ? Number(raw.lat) : null;
    const lon = Number.isFinite(Number(raw.lon ?? raw.lng)) ? Number(raw.lon ?? raw.lng) : null;
    const ghi = readValidMetric(raw.ghi ?? raw.climatologyGhi ?? rm.ghi ?? rm.climatologyGhi);
    const ws50m = readValidMetric(raw.ws50m ?? rm.ws50m);
    const wind10m = readValidMetric(raw.wind ?? raw.wind10m ?? raw.ws10m ?? rm.wind);
    const solarPotential = readValidMetric(raw.solarPotential ?? rm.solarPotential);
    const score = readValidMetric(raw.score ?? rm.score);
    const hasAny = (lat !== null && lon !== null) || ghi !== null || ws50m !== null || wind10m !== null || solarPotential !== null || score !== null;
    if (!hasAny) return null;
    const rawLabel = raw.label || raw.locationLabel || raw.name || '';
    const label = rawLabel
      ? String(rawLabel).split(',')[0].trim().slice(0, 42)
      : (lat !== null && lon !== null ? `${lat.toFixed(2)}, ${lon.toFixed(2)}` : fallbackLabel);
    return {
      label,
      lat: lat !== null ? Number(lat.toFixed(3)) : null,
      lon: lon !== null ? Number(lon.toFixed(3)) : null,
      ghi,
      ws50m,
      wind10m,
      solarPotential,
      score,
      soilingRisk: String(raw.soilingRisk || rm.soilingRisk || '').trim()
    };
  }

  function extractPinComparison(state) {
    try {
      const ctx = typeof window !== 'undefined' && window.RenewHubContext ? window.RenewHubContext : null;
      const sources = [];
      if (state && typeof state === 'object') sources.push(state);
      if (ctx && typeof ctx === 'object') {
        sources.push(ctx);
        if (typeof ctx.getComparison === 'function') {
          const c = ctx.getComparison();
          if (c && typeof c === 'object') sources.push(c);
        }
      }
      let rawA = null;
      let rawB = null;
      for (const s of sources) {
        const nested = s.compare || s.comparison || s.compareState || null;
        const candidates = nested && typeof nested === 'object' ? [nested, s] : [s];
        for (const c of candidates) {
          const a = c.pinA || c.locationA || c.pointA || c.a || (Array.isArray(c.pins) && c.pins.length >= 2 ? c.pins[0] : null);
          const b = c.pinB || c.locationB || c.pointB || c.b || (Array.isArray(c.pins) && c.pins.length >= 2 ? c.pins[1] : null);
          if (a && b && typeof a === 'object' && typeof b === 'object') {
            rawA = a;
            rawB = b;
            break;
          }
        }
        if (rawA && rawB) break;
      }
      const pinA = normalizePinPoint(rawA, 'Pin A');
      const pinB = normalizePinPoint(rawB, 'Pin B');
      if (!pinA || !pinB) return null;
      const pctDelta = (a, b) => (a !== null && b !== null && a > 0 ? Number((((b - a) / a) * 100).toFixed(1)) : null);
      const windA = pinA.ws50m !== null ? pinA.ws50m : pinA.wind10m;
      const windB = pinB.ws50m !== null ? pinB.ws50m : pinB.wind10m;
      const windUnit = (pinA.ws50m !== null && pinB.ws50m !== null) ? '50 m' : '10 m';
      return {
        pinA,
        pinB,
        windUnit,
        deltaGhiPct: pctDelta(pinA.ghi, pinB.ghi),
        deltaWindPct: pctDelta(windA, windB),
        deltaPotentialPct: pctDelta(pinA.solarPotential, pinB.solarPotential),
        deltaScore: (pinA.score !== null && pinB.score !== null) ? Number((pinB.score - pinA.score).toFixed(1)) : null
      };
    } catch {
      return null;
    }
  }

  function cleanTextSnippet(val, maxLen = 160) {
    if (val === null || val === undefined) return '';
    const cleaned = String(val).replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (!cleaned || cleaned === '—' || cleaned === '-' || cleaned === 'N/D') return '';
    return cleaned.length > maxLen ? (cleaned.slice(0, maxLen - 1).trimEnd() + '…') : cleaned;
  }

  function extractBessLiveContext(state) {
    const readText = (id) => {
      if (typeof document === 'undefined') return '';
      const el = document.getElementById(id);
      return el && typeof el.textContent === 'string' ? cleanTextSnippet(el.textContent, 140) : '';
    };
    const readVal = (id) => {
      if (typeof document === 'undefined') return '';
      const el = document.getElementById(id);
      return el && typeof el.value === 'string' ? cleanTextSnippet(el.value, 60) : '';
    };

    const data = {
      usableKwh: '',
      dodDetail: '',
      backupHours: '',
      backupDetail: '',
      arbitrageBrl: '',
      arbitrageMonthlyBrl: '',
      arbitrageSpread: '',
      payback: '',
      capexDetail: '',
      badge: '',
      alerts: '',
      profile: '',
      criticalKw: '',
      tarifaPonta: '',
      tarifaInter: '',
      tarifaFora: '',
      cyclesPerYear: '',
      rawSummary: ''
    };

    let hasMeasuredDomKpi = false;

    if (typeof document !== 'undefined') {
      const detailsEl = document.getElementById('sim-bess-details');
      if (detailsEl) {
        data.usableKwh = readText('res-bess-usable-kwh');
        data.dodDetail = readText('res-bess-dod-detail');
        data.backupHours = readText('res-bess-backup-hours');
        data.backupDetail = readText('res-bess-backup-detail');
        data.arbitrageBrl = readText('res-bess-arb-brl');
        data.arbitrageSpread = readText('res-bess-arb-spread');
        data.payback = readText('res-bess-payback');
        data.capexDetail = readText('res-bess-capex-detail');
        data.badge = readText('res-bess-summary-badge');
        data.alerts = readText('res-bess-alerts');

        const profEl = document.getElementById('sim-bess-profile');
        if (profEl) {
          const optText = profEl.options && profEl.selectedIndex >= 0 && profEl.options[profEl.selectedIndex]
            ? cleanTextSnippet(profEl.options[profEl.selectedIndex].textContent, 60)
            : '';
          data.profile = optText || cleanTextSnippet(profEl.value, 40);
        }
        data.criticalKw = readVal('sim-critical-kw');
        data.tarifaPonta = readVal('sim-tb-ponta');
        data.tarifaInter = readVal('sim-tb-inter');
        data.tarifaFora = readVal('sim-tb-fora');
        data.cyclesPerYear = readVal('sim-tb-days');

        hasMeasuredDomKpi = Boolean(
          data.usableKwh || data.backupHours || data.arbitrageBrl || data.payback
        );

        const hasStructuredKpiNodes = Boolean(
          document.getElementById('res-bess-usable-kwh') ||
          document.getElementById('res-bess-backup-hours') ||
          document.getElementById('res-bess-arb-brl') ||
          document.getElementById('res-bess-payback')
        );
        if (!hasMeasuredDomKpi && !hasStructuredKpiNodes) {
          const raw = cleanTextSnippet(detailsEl.textContent, 220);
          if (raw) {
            data.rawSummary = raw;
            hasMeasuredDomKpi = true;
          }
        }
      }
    }

    let hasStructuredObj = false;
    try {
      const ctx = typeof window !== 'undefined' && window.RenewHubContext ? window.RenewHubContext : null;
      const candidates = [
        state && (state.bess || state.bessResults || state.tarifaBranca),
        state && state.simulator && (state.simulator.bess || state.simulator.bessResults || state.simulator.tarifaBranca),
        ctx && (ctx.bess || ctx.bessResults || ctx.tarifaBranca),
        ctx && ctx.simulator && (ctx.simulator.bess || ctx.simulator.bessResults || ctx.simulator.tarifaBranca)
      ].filter((v) => v && typeof v === 'object');

      for (const b of candidates) {
        const cap = readValidMetric(b.usableKwh ?? b.capacityKwh ?? b.kwh ?? b.energiaEntregavelKwh);
        if (!data.usableKwh && cap !== null) {
          data.usableKwh = cap.toFixed(1) + ' kWh';
          hasStructuredObj = true;
        }
        const bHours = readValidMetric(b.backupHours ?? b.autonomyHours ?? b.autonomiaHoras);
        if (!data.backupHours && bHours !== null) {
          data.backupHours = bHours.toFixed(1) + ' h';
          hasStructuredObj = true;
        }
        const arbAnnual = readValidMetric(b.arbitrageAnnualBrl ?? b.annualSavingsBrl ?? b.economiaAnual ?? b.arbitragemAnual);
        if (!data.arbitrageBrl && arbAnnual !== null) {
          data.arbitrageBrl = 'R$ ' + Math.round(arbAnnual).toLocaleString('pt-BR') + '/ano';
          hasStructuredObj = true;
        }
        const arbMonthly = readValidMetric(b.arbitrageMonthlyBrl ?? b.monthlySavingsBrl ?? b.economiaMensal);
        if (!data.arbitrageMonthlyBrl && arbMonthly !== null) {
          data.arbitrageMonthlyBrl = 'R$ ' + Math.round(arbMonthly).toLocaleString('pt-BR') + '/mês';
          hasStructuredObj = true;
        }
        const pb = readValidMetric(b.paybackYears ?? b.payback ?? b.paybackAnos);
        if (!data.payback && pb !== null) {
          data.payback = pb.toFixed(1) + ' anos';
          hasStructuredObj = true;
        } else if (!data.payback && typeof b.payback === 'string' && cleanTextSnippet(b.payback, 40)) {
          data.payback = cleanTextSnippet(b.payback, 40);
          hasStructuredObj = true;
        }
        const spread = readValidMetric(b.spreadBrlKwh ?? b.netSpreadBrlKwh ?? b.spread);
        if (!data.arbitrageSpread && spread !== null) {
          data.arbitrageSpread = 'R$ ' + spread.toFixed(2) + '/kWh';
          hasStructuredObj = true;
        }
        if (!data.tarifaPonta && readValidMetric(b.tarifaPonta ?? b.pontaBrlKwh) !== null) {
          data.tarifaPonta = String(readValidMetric(b.tarifaPonta ?? b.pontaBrlKwh));
        }
        if (!data.tarifaInter && readValidMetric(b.tarifaInter ?? b.intermediariaBrlKwh) !== null) {
          data.tarifaInter = String(readValidMetric(b.tarifaInter ?? b.intermediariaBrlKwh));
        }
        if (!data.tarifaFora && readValidMetric(b.tarifaFora ?? b.foraPontaBrlKwh) !== null) {
          data.tarifaFora = String(readValidMetric(b.tarifaFora ?? b.foraPontaBrlKwh));
        }
        if (!data.profile && typeof b.profile === 'string') {
          data.profile = cleanTextSnippet(b.profile, 60);
        }
      }
    } catch {
      // Ignora campos malformados defensivamente
    }

    if (!hasMeasuredDomKpi && !hasStructuredObj) return null;
    return data;
  }

  function extractGeodesicAreaContext(state) {
    const result = {
      totalAreaM2: null,
      usableAreaM2: null,
      areaHa: null,
      estimatedKwp: null,
      modules: null,
      gcr: null,
      profileLabel: '',
      vertices: null,
      domTotalText: '',
      domUsableText: '',
      domModulesText: '',
      domKwpText: ''
    };

    try {
      const ctx = typeof window !== 'undefined' && window.RenewHubContext ? window.RenewHubContext : null;
      const nestedSources = [
        state && (state.mapArea || state.areaEstimate || state.geodesicArea || state.polygonArea || state.roofArea || state.area),
        ctx && (ctx.mapArea || ctx.areaEstimate || ctx.geodesicArea || ctx.polygonArea || ctx.roofArea || ctx.area)
      ].filter((v) => v && typeof v === 'object');

      const sources = [
        ...nestedSources,
        state && typeof state === 'object' ? state : null,
        ctx && typeof ctx === 'object' ? ctx : null
      ].filter(Boolean);

      for (const s of sources) {
        if (result.totalAreaM2 === null) {
          const a = readValidMetric(s.totalAreaM2 ?? s.geodesicAreaM2 ?? s.polygonAreaM2 ?? s.areaM2 ?? s.area_m2);
          if (a !== null && a > 0) result.totalAreaM2 = a;
        }
        if (result.usableAreaM2 === null) {
          const u = readValidMetric(s.usableAreaM2 ?? s.areaUtilM2 ?? s.usefulAreaM2);
          if (u !== null && u > 0) result.usableAreaM2 = u;
        }
        if (result.areaHa === null) {
          const ha = readValidMetric(s.areaHa ?? s.hectares);
          if (ha !== null && ha > 0) result.areaHa = ha;
        }
        if (result.estimatedKwp === null) {
          const kwp = readValidMetric(s.estimatedKwp ?? s.installableKwp ?? s.simulatorKwp ?? s.potenciaKwp ?? (nestedSources.includes(s) ? s.kwp : null));
          if (kwp !== null && kwp > 0) result.estimatedKwp = kwp;
        }
        if (result.modules === null) {
          const mods = readValidMetric(s.modules ?? s.moduleCount ?? s.modulos);
          if (mods !== null && mods > 0) result.modules = Math.round(mods);
        }
        if (result.gcr === null) {
          const g = readValidMetric(s.gcr ?? (s.profile && typeof s.profile === 'object' ? s.profile.gcr : null));
          if (g !== null && g > 0 && g <= 1) result.gcr = g;
        }
        if (!result.profileLabel) {
          const lbl = (s.profile && typeof s.profile === 'object' ? s.profile.label : null) ?? s.profileLabel ?? (typeof s.profile === 'string' ? s.profile : null);
          if (lbl) result.profileLabel = cleanTextSnippet(lbl, 50);
        }
        if (result.vertices === null) {
          const v = readValidMetric(s.vertices ?? s.pointsCount ?? (Array.isArray(s.points) ? s.points.length : null));
          if (v !== null && v >= 3) result.vertices = Math.round(v);
        }
      }
    } catch {
      // Ignora campos malformados defensivamente
    }

    // Fallback DOM defensivo para #map-area-panel (app.js)
    if (typeof document !== 'undefined') {
      const panel = document.getElementById('map-area-panel');
      if (panel && !panel.classList.contains('is-hidden') && !panel.classList.contains('hidden')) {
        const metrics = panel.querySelectorAll ? panel.querySelectorAll('.map-area-metric') : [];
        metrics.forEach((row) => {
          const labelEl = row.querySelector ? row.querySelector('.map-area-metric-label') : null;
          const valEl = row.querySelector ? row.querySelector('.map-area-metric-value') : null;
          const lbl = normalizeText(labelEl ? labelEl.textContent : '');
          const val = cleanTextSnippet(valEl ? valEl.textContent : '', 60);
          if (!val) return;
          if (lbl.includes('area total') && !result.domTotalText) result.domTotalText = val;
          else if (lbl.includes('area util') && !result.domUsableText) result.domUsableText = val;
          else if (lbl.includes('modulo') && !result.domModulesText) result.domModulesText = val;
          else if ((lbl.includes('potencia') || lbl.includes('kwp')) && !result.domKwpText) result.domKwpText = val;
        });
      }
    }

    const hasAny = (
      result.totalAreaM2 !== null ||
      result.areaHa !== null ||
      result.estimatedKwp !== null ||
      Boolean(result.domTotalText) ||
      Boolean(result.domKwpText)
    );
    return hasAny ? result : null;
  }

  function formatAreaSummaryText(area) {
    if (!area) return '';
    const parts = [];
    if (area.totalAreaM2 !== null) {
      const haStr = area.areaHa !== null
        ? (' (' + area.areaHa.toFixed(2) + ' ha)')
        : (area.totalAreaM2 >= 10000 ? (' (' + (area.totalAreaM2 / 10000).toFixed(2) + ' ha)') : '');
      parts.push('Área total **' + Math.round(area.totalAreaM2).toLocaleString('pt-BR') + ' m²' + haStr + '**');
    } else if (area.areaHa !== null) {
      parts.push('Área total **' + area.areaHa.toFixed(2) + ' ha**');
    } else if (area.domTotalText) {
      parts.push('Área total **' + area.domTotalText + '**');
    }

    if (area.usableAreaM2 !== null) {
      const gcrStr = area.gcr !== null ? (' (GCR ' + area.gcr.toFixed(2) + ')') : '';
      parts.push('Área útil **' + Math.round(area.usableAreaM2).toLocaleString('pt-BR') + ' m²**' + gcrStr);
    } else if (area.domUsableText) {
      parts.push('Área útil **' + area.domUsableText + '**');
    }

    if (area.modules !== null) {
      parts.push('**' + area.modules.toLocaleString('pt-BR') + ' módulos**');
    } else if (area.domModulesText) {
      parts.push('Módulos: **' + area.domModulesText + '**');
    }

    if (area.estimatedKwp !== null) {
      parts.push('Potência estimada **' + area.estimatedKwp.toFixed(2) + ' kWp**');
    } else if (area.domKwpText) {
      parts.push('Potência estimada **' + area.domKwpText + '**');
    }
    return parts.join(' · ');
  }

  function buildCompactSnapshot(state) {
    const m = state.metrics || {};
    const rec = computeRecommendations(state);
    const { ws50m, climatologyGhi } = getOptionalMetrics(state);
    const snapshot = {
      local: state.locationLabel || (Number.isFinite(state.lat) ? `${state.lat.toFixed(3)}, ${state.lon.toFixed(3)}` : 'nenhum'),
      lat: Number.isFinite(state.lat) ? Number(state.lat.toFixed(3)) : null,
      lon: Number.isFinite(state.lon) ? Number(state.lon.toFixed(3)) : null,
      ghi30d: readValidMetric(m.ghi),
      ghiMin: readValidMetric(m.ghiMin),
      ghiMax: readValidMetric(m.ghiMax),
      vento10m: readValidMetric(m.wind),
      rendimentoAnualKwhKwp: readValidMetric(m.solarPotential),
      rendimentoMensalKwhKwp: rec.specificYieldMonthly,
      prAssumidoPct: AI_CONFIG.assumedPrPercent,
      score: readValidMetric(m.score),
      prevGhi24h: Number.isFinite(m.forecastGhi24h) ? Number(m.forecastGhi24h.toFixed(2)) : null,
      prevTempMax24h: readValidMetric(m.forecastMaxTemp24h),
      sugestaoKwp: rec.suggestedKwp,
      consumoRefKwhMes: rec.targetConsumption,
      calcAtual: state.calc ? {
        kwp: state.calc.size,
        economiaAnual: Math.round(state.calc.annualSavings),
        paybackAnos: state.calc.payback ? Number(state.calc.payback.toFixed(1)) : null,
        co2TonAno: Number(state.calc.co2SavingsTons.toFixed(2))
      } : null
    };
    if (ws50m !== null) snapshot.ws50m = ws50m;
    if (climatologyGhi !== null) snapshot.climatologyGhi = climatologyGhi;

    const pinComp = extractPinComparison(state);
    if (pinComp) {
      snapshot.comparacaoPins = {
        pinA: {
          local: pinComp.pinA.label,
          ghi: pinComp.pinA.ghi,
          vento: pinComp.pinA.ws50m ?? pinComp.pinA.wind10m,
          geracaoKwhKwp: pinComp.pinA.solarPotential,
          score: pinComp.pinA.score
        },
        pinB: {
          local: pinComp.pinB.label,
          ghi: pinComp.pinB.ghi,
          vento: pinComp.pinB.ws50m ?? pinComp.pinB.wind10m,
          geracaoKwhKwp: pinComp.pinB.solarPotential,
          score: pinComp.pinB.score
        },
        deltaGhiPctBvsA: pinComp.deltaGhiPct,
        deltaVentoPctBvsA: pinComp.deltaWindPct,
        deltaScoreBvsA: pinComp.deltaScore
      };
    }

    const sim = getSimulatorLiveContext(state);
    if (sim) {
      const simCompact = {};
      if (sim.lcoeText) simCompact.lcoe = sim.lcoeText;
      if (sim.lcoeUsdText) simCompact.lcoeUsd = sim.lcoeUsdText;
      if (sim.npv25y) simCompact.vpl25a = sim.npv25y;
      if (sim.discountedPayback) simCompact.paybackDescontado = sim.discountedPayback;
      else if (sim.payback) simCompact.payback = sim.payback;
      if (sim.sensitivitySummary) simCompact.sensibilidade = sim.sensitivitySummary;
      if (sim.wacc) simCompact.waccPct = sim.wacc;
      if (sim.fiobYear) simCompact.fiobAno = sim.fiobYear;
      if (Object.keys(simCompact).length > 0) snapshot.simulador = simCompact;
    }

    const bess = extractBessLiveContext(state);
    if (bess) {
      const bessCompact = {};
      if (bess.usableKwh) bessCompact.energiaEntregavel = bess.usableKwh;
      if (bess.backupHours) bessCompact.autonomiaBackup = bess.backupHours;
      if (bess.arbitrageBrl) bessCompact.arbitragem = bess.arbitrageBrl;
      if (bess.arbitrageMonthlyBrl) bessCompact.economiaMensal = bess.arbitrageMonthlyBrl;
      if (bess.payback) bessCompact.paybackBess = bess.payback;
      if (bess.tarifaPonta) bessCompact.tarifaPonta = bess.tarifaPonta;
      if (bess.tarifaFora) bessCompact.tarifaForaPonta = bess.tarifaFora;
      if (bess.profile) bessCompact.perfilCarga = bess.profile;
      if (bess.rawSummary && Object.keys(bessCompact).length === 0) bessCompact.resumo = bess.rawSummary;
      if (Object.keys(bessCompact).length > 0) snapshot.bess = bessCompact;
    }

    const area = extractGeodesicAreaContext(state);
    if (area) {
      const areaCompact = {};
      if (area.totalAreaM2 !== null) areaCompact.areaTotalM2 = Math.round(area.totalAreaM2);
      else if (area.domTotalText) areaCompact.areaTotal = area.domTotalText;
      if (area.usableAreaM2 !== null) areaCompact.areaUtilM2 = Math.round(area.usableAreaM2);
      if (area.areaHa !== null) areaCompact.areaHa = Number(area.areaHa.toFixed(2));
      if (area.estimatedKwp !== null) areaCompact.kwpEstimado = Number(area.estimatedKwp.toFixed(2));
      else if (area.domKwpText) areaCompact.kwpEstimado = area.domKwpText;
      if (area.modules !== null) areaCompact.modulos = area.modules;
      if (area.gcr !== null) areaCompact.gcr = area.gcr;
      if (area.profileLabel) areaCompact.perfil = area.profileLabel;
      if (Object.keys(areaCompact).length > 0) snapshot.areaMapa = areaCompact;
    }

    return snapshot;
  }

  function extractMonthlyKwhFromQuery(query) {
    const m = query.match(/(\d+(?:[.,]\d+)?)\s*kwh/i);
    if (!m) return null;
    const val = parseFloat(m[1].replace(',', '.'));
    return Number.isFinite(val) && val >= 30 && val <= 100000 ? val : null;
  }

  function hasDeterministicNumbers(state) {
    const st = state && typeof state === 'object' ? state : {};
    const m = st.metrics || {};
    const opt = getOptionalMetrics(st);
    const hasMetrics = Number.isFinite(st.lat) && Number.isFinite(st.lon) && (
      readValidMetric(m.ghi) !== null ||
      opt.climatologyGhi !== null ||
      readValidMetric(m.wind) !== null ||
      opt.ws50m !== null ||
      readValidMetric(m.solarPotential) !== null ||
      readValidMetric(m.score) !== null ||
      readValidMetric(m.forecastGhi24h) !== null
    );
    const hasCalc = Boolean(st.calc && Number.isFinite(st.calc.size));
    const hasPins = Boolean(extractPinComparison(st));
    const sim = getSimulatorLiveContext(st);
    const hasSim = Boolean(sim && (sim.lcoeText || sim.payback || sim.discountedPayback || sim.npv25y || sim.sensitivitySummary || sim.savingsAnnual || sim.totalAnnual));
    const hasBess = Boolean(extractBessLiveContext(st));
    const hasArea = Boolean(extractGeodesicAreaContext(st));
    return hasMetrics || hasCalc || hasPins || hasSim || hasBess || hasArea;
  }

  function isExplainNumbersQuery(normalizedQuery) {
    return /\b(explicar|explique|entender|interpretar|significam)\b.*\b(numeros|resultados|calculos|metricas|valores)\b/.test(normalizedQuery) ||
      /^explicar\s+(estes|esses|os)\s+numeros\b/.test(normalizedQuery.trim());
  }

  function buildExplainNumbersResponse(state) {
    if (!hasDeterministicNumbers(state)) {
      return [
        '- Ainda não há números determinísticos carregados nesta página.',
        '- Selecione um ponto no mapa ou execute a calculadora/simulador para eu explicar cada métrica calculada (GHI, vento, score, geração e payback).'
      ].join('\n');
    }

    const m = state.metrics || {};
    const ghi30d = readValidMetric(m.ghi);
    const wind10m = readValidMetric(m.wind);
    const solarPot = readValidMetric(m.solarPotential);
    const score = readValidMetric(m.score);
    const f24 = readValidMetric(m.forecastGhi24h);
    const fTemp = readValidMetric(m.forecastMaxTemp24h);
    const { ws50m, climatologyGhi } = getOptionalMetrics(state);
    const locName = state.locationLabel
      ? state.locationLabel.split(',')[0]
      : (Number.isFinite(state.lat) && Number.isFinite(state.lon)
        ? `${state.lat.toFixed(2)}, ${state.lon.toFixed(2)}`
        : 'Simulação atual');

    const bullets = [`- **Leitura didática dos números — ${locName}** (valores determinísticos já calculados):`];

    if (ghi30d !== null || climatologyGhi !== null) {
      const ghiTxt = ghi30d !== null ? `GHI 30d de **${ghi30d.toFixed(2)} kWh/m²/dia**` : '';
      const climTxt = climatologyGhi !== null ? `climatologia anual de **${climatologyGhi.toFixed(2)} kWh/m²/dia**` : '';
      const sep = ghiTxt && climTxt ? ' e ' : '';
      const potTxt = solarPot !== null ? ` Com PR ${AI_CONFIG.assumedPrPercent}%, isso corresponde ao rendimento específico de **${solarPot} kWh/kWp/ano**.` : '';
      bullets.push(`- **Irradiação Solar:** ${ghiTxt}${sep}${climTxt} indica a energia solar média incidente por m² ao dia.${potTxt}`);
    }

    if (ws50m !== null || wind10m !== null) {
      const w50Txt = ws50m !== null ? `**${ws50m.toFixed(2)} m/s** a 50 m (referência comercial >= 6,0 m/s)` : '';
      const w10Txt = wind10m !== null ? `**${wind10m.toFixed(2)} m/s** a 10 m` : '';
      const sep = w50Txt && w10Txt ? ' e ' : '';
      bullets.push(`- **Vento:** ${w50Txt}${sep}${w10Txt}. Turbinas costumam partir (cut-in) em ~3–4 m/s; alturas maiores reduzem perdas por rugosidade.`);
    }

    if (score !== null) {
      bullets.push(`- **Score (${score}/100):** combina o recurso solar (até 70 pts, ref. 6 kWh/m²/dia) e eólico (até 30 pts, ref. 7 m/s) para triagem rápida do local.`);
    }

    if (state.calc && Number.isFinite(state.calc.size)) {
      const sav = readValidMetric(state.calc.annualSavings);
      const pb = readValidMetric(state.calc.payback);
      const co2 = readValidMetric(state.calc.co2SavingsTons);
      const parts = [`sistema de **${state.calc.size} kWp**`];
      if (sav !== null) parts.push(`economia estimada de **R$ ${Math.round(sav).toLocaleString('pt-BR')}/ano**`);
      if (pb !== null) parts.push(`payback simples de **${pb.toFixed(1)} anos**`);
      if (co2 !== null) parts.push(`**${co2.toFixed(2)} t CO₂/ano** evitadas (fator 0,45 kg/kWh)`);
      bullets.push(`- **Simulação Financeira:** ${parts.join(' · ')}.`);
    }

    if (f24 !== null) {
      const tempNote = fTemp !== null && fTemp >= 32
        ? ` Temperatura máx. de **${fTemp.toFixed(1)}°C** pode reduzir a eficiência FV (~0,35%–0,45%/°C acima de 25°C).`
        : '';
      bullets.push(`- **Previsão 24h (Open-Meteo):** **${f24.toFixed(2)} kWh/m²** esperados nas próximas 24h.${tempNote}`);
    }

    const pinComp = extractPinComparison(state);
    if (pinComp) {
      const a = pinComp.pinA;
      const b = pinComp.pinB;
      const pParts = [];
      if (a.ghi !== null && b.ghi !== null) {
        const d = pinComp.deltaGhiPct !== null ? ` (${pinComp.deltaGhiPct >= 0 ? '+' : ''}${pinComp.deltaGhiPct}%)` : '';
        pParts.push(`GHI **${a.ghi.toFixed(2)}** vs **${b.ghi.toFixed(2)} kWh/m²/dia**${d}`);
      }
      const wA = a.ws50m ?? a.wind10m;
      const wB = b.ws50m ?? b.wind10m;
      if (wA !== null && wB !== null) {
        const d = pinComp.deltaWindPct !== null ? ` (${pinComp.deltaWindPct >= 0 ? '+' : ''}${pinComp.deltaWindPct}%)` : '';
        pParts.push(`Vento (${pinComp.windUnit}) **${wA.toFixed(2)}** vs **${wB.toFixed(2)} m/s**${d}`);
      }
      if (a.solarPotential !== null && b.solarPotential !== null) {
        pParts.push(`Rendimento **${Math.round(a.solarPotential)}** vs **${Math.round(b.solarPotential)} kWh/kWp/ano**`);
      }
      if (a.score !== null && b.score !== null) {
        const diff = pinComp.deltaScore !== null ? ` (${pinComp.deltaScore >= 0 ? '+' : ''}${pinComp.deltaScore} pts)` : '';
        pParts.push(`Score **${a.score}** vs **${b.score}/100**${diff}`);
      }
      bullets.push(`- **Comparação Pin A (${a.label}) vs Pin B (${b.label}):** ${pParts.join(' · ') || 'dois pontos ativos no comparador'}. Diferenças percentuais mostram quanto o Pin B rende acima ou abaixo do Pin A.`);
    }

    const sim = getSimulatorLiveContext(state);
    if (sim) {
      if (sim.lcoeText) {
        const usdNote = sim.lcoeUsdText ? ` (${sim.lcoeUsdText})` : '';
        const refNote = sim.atbRefLcoe ? ` · Ref. NREL ATB 2024: ${sim.atbRefLcoe}${sim.atbStatus ? ` (${sim.atbStatus})` : ''}` : '';
        bullets.push(`- **LCOE (Custo Nivelado de Energia):** **${sim.lcoeText}**${usdNote}${refNote}. Representa o custo médio nivelado por unidade gerada em 25 anos (CAPEX + O&M + WACC + degradação); quanto menor frente à tarifa local, maior a margem do projeto.`);
      }
      const finParts = [];
      if (sim.npv25y) finParts.push(`VPL 25 anos: **${sim.npv25y}**`);
      if (sim.discountedPayback) finParts.push(`Payback descontado: **${sim.discountedPayback}**`);
      else if (sim.payback) finParts.push(`Payback: **${sim.payback}**`);
      if (sim.savingsAnnual) finParts.push(`Economia anual: **${sim.savingsAnnual}**`);
      if (finParts.length) {
        bullets.push(`- **Indicadores do Simulador:** ${finParts.join(' · ')} (valores já calculados deterministicamente).`);
      }
      if (sim.sensitivitySummary) {
        bullets.push(`- **Matriz de Sensibilidade:** ${sim.sensitivitySummary}. Mostra o intervalo entre cenário otimista, base e conservador ao variar CAPEX e tarifa (testa a resiliência do retorno).`);
      }
    }

    const bess = extractBessLiveContext(state);
    if (bess) {
      const bParts = [];
      if (bess.usableKwh) bParts.push('Energia entregável: **' + bess.usableKwh + '**');
      if (bess.backupHours) bParts.push('Backup crítico: **' + bess.backupHours + '**');
      if (bess.arbitrageBrl) bParts.push('Arbitragem: **' + bess.arbitrageBrl + '**');
      if (bess.arbitrageMonthlyBrl) bParts.push('Economia mensal: **' + bess.arbitrageMonthlyBrl + '**');
      if (bess.payback) bParts.push('Payback incremental BESS: **' + bess.payback + '**');
      const detail = bParts.length ? bParts.join(' · ') : bess.rawSummary;
      if (detail) {
        bullets.push('- **BESS & Tarifa Branca ANEEL (Grupo B):** ' + detail + '. Na Tarifa Branca, a bateria carrega fora da ponta ou com excedente solar e descarrega nas 3h de Ponta (18h–21h em dias úteis), capturando o spread líquido já descontando DoD e eficiência ida/volta.');
      }
    }

    const area = extractGeodesicAreaContext(state);
    if (area) {
      const areaTxt = formatAreaSummaryText(area);
      if (areaTxt) {
        const ratioNote = (area.usableAreaM2 !== null && area.estimatedKwp !== null && area.estimatedKwp > 0)
          ? (' Densidade resultante ≈ **' + (area.usableAreaM2 / area.estimatedKwp).toFixed(1) + ' m² úteis/kWp**.')
          : '';
        bullets.push('- **Área Geodésica & kWp do Mapa:** ' + areaTxt + '.' + ratioNote + ' O GCR (Ground Coverage Ratio) desconta recuos, corredores e sombreamento entre fileiras para converter área bruta em área útil instalável.');
      }
    }

    return bullets.join('\n');
  }

  function buildLibraryResponseFromChunks(ragChunks, hasLocation) {
    const libIds = new Set(['panels-tech', 'wind-turbines', 'solar-cables', 'inverters-batteries']);
    const relevant = (ragChunks || []).filter(
      (c) => c.source === 'catalog' || c.source === 'benchmark' || libIds.has(c.id)
    );
    if (relevant.length === 0) return null;
    const bullets = relevant.map((c) => `- **${c.title}:** ${c.content}`);
    if (!hasLocation && relevant.some((c) => c.source !== 'benchmark')) {
      bullets.push('- Selecione um ponto no mapa para cruzar essas especificações com GHI e vento locais.');
    }
    return bullets.join('\n');
  }

  function summarizeSensitivityData(rawSens) {
    if (!rawSens || typeof rawSens !== 'object') return '';
    try {
      // Formato 3x3 de simulador.js: { rows: [{ label, capexBrl, cells: [{ paybackYears, npv25yBrl, isBase }] }] }
      if (Array.isArray(rawSens.rows) && rawSens.rows.length > 0) {
        let bestPb = Infinity;
        let worstPb = -Infinity;
        let basePb = null;
        let baseNpv = null;
        for (const r of rawSens.rows) {
          if (!r || !Array.isArray(r.cells)) continue;
          for (const cell of r.cells) {
            if (!cell || typeof cell !== 'object') continue;
            const pb = readValidMetric(cell.paybackYears ?? cell.payback);
            const npv = readValidMetric(cell.npv25yBrl ?? cell.npv ?? cell.vpl);
            if (pb !== null) {
              if (pb < bestPb) bestPb = pb;
              if (pb > worstPb) worstPb = pb;
            }
            if (cell.isBase) {
              if (pb !== null) basePb = pb;
              if (npv !== null) baseNpv = npv;
            }
          }
        }
        const parts = [];
        if (Number.isFinite(bestPb)) parts.push(`Otimista ${bestPb.toFixed(1)} anos`);
        if (basePb !== null) parts.push(`Base ${basePb.toFixed(1)} anos${baseNpv !== null ? ` (VPL R$ ${Math.round(baseNpv).toLocaleString('pt-BR')})` : ''}`);
        if (Number.isFinite(worstPb)) parts.push(`Conservador ${worstPb.toFixed(1)} anos`);
        return parts.join(' · ');
      }
      // Formato cenários nomeados: { otimista, base, conservador } ou { optimistic, base, conservative }
      const opt = rawSens.otimista || rawSens.optimistic || null;
      const base = rawSens.base || rawSens.baseline || null;
      const cons = rawSens.conservador || rawSens.conservative || null;
      const fmtScen = (label, sc) => {
        if (!sc) return '';
        if (typeof sc === 'string' || typeof sc === 'number') return `${label}: ${sc}`;
        const p = [];
        const pb = readValidMetric(sc.paybackYears ?? sc.payback);
        const lcoe = readValidMetric(sc.lcoeBrlKwh ?? sc.lcoeBrlMwh ?? sc.lcoe);
        const npv = readValidMetric(sc.npv25yBrl ?? sc.npv ?? sc.vpl);
        if (pb !== null) p.push(`payback ${pb.toFixed(1)}a`);
        if (lcoe !== null) p.push(`LCOE ${lcoe}`);
        if (npv !== null) p.push(`VPL R$ ${Math.round(npv).toLocaleString('pt-BR')}`);
        return p.length ? `${label} (${p.join(', ')})` : '';
      };
      const named = [fmtScen('Otimista', opt), fmtScen('Base', base), fmtScen('Conservador', cons)].filter(Boolean);
      if (named.length) return named.join(' · ');
    } catch {
      return '';
    }
    return '';
  }

  function readSensitivityFromDom() {
    if (typeof document === 'undefined') return '';
    try {
      const tbody = document.getElementById('sim-sensitivity-tbody');
      if (tbody) {
        const cells = Array.from(tbody.querySelectorAll('td'));
        if (cells.length > 0) {
          const cellTexts = cells
            .map((td) => String(td.textContent || '').replace(/\s+/g, ' ').trim())
            .filter((t) => t && t !== '—' && t !== 'N/D');
          if (cellTexts.length > 0) {
            const baseCell = cells.find((td) => td.className && String(td.className).includes('is-base'));
            const baseText = baseCell ? String(baseCell.textContent || '').replace(/\s+/g, ' ').trim() : '';
            const first = cellTexts[0];
            const last = cellTexts[cellTexts.length - 1];
            const parts = [];
            if (first) parts.push(`Extremo 1: ${first.slice(0, 48)}`);
            if (baseText) parts.push(`Base: ${baseText.slice(0, 48)}`);
            if (last && last !== first) parts.push(`Extremo 2: ${last.slice(0, 48)}`);
            return parts.join(' · ');
          }
        }
      }
      const caption = document.getElementById('res-sens-caption');
      const capText = caption && typeof caption.textContent === 'string' ? caption.textContent.trim() : '';
      return capText && capText !== '—' ? capText.slice(0, 180) : '';
    } catch {
      return '';
    }
  }

  function getSimulatorLiveContext(state) {
    const readText = (id) => {
      if (typeof document === 'undefined') return '';
      const el = document.getElementById(id);
      const t = el && typeof el.textContent === 'string' ? el.textContent.trim() : '';
      return t && t !== '—' && t !== '-' && t !== 'N/D' ? t : '';
    };
    const readVal = (id) => {
      if (typeof document === 'undefined') return '';
      const el = document.getElementById(id);
      return el && typeof el.value === 'string' ? el.value.trim() : '';
    };

    const data = {
      location: readText('sim-loc-label'),
      payback: readText('res-payback'),
      discountedPayback: readText('res-disc-payback'),
      nominalPayback: readText('res-nom-payback'),
      npv25y: readText('res-npv-25y'),
      savingsAnnual: readText('res-savings-annual'),
      totalAnnual: readText('res-total-annual'),
      cableDrop: readText('res-cable-drop'),
      lcoeText: readText('res-lcoe-brl'),
      lcoeUsdText: readText('res-lcoe-usd'),
      atbStatus: readText('res-atb-status'),
      atbRefLcoe: readText('res-atb-ref-lcoe'),
      sensitivitySummary: readSensitivityFromDom(),
      tariff: readVal('sim-tariff'),
      fiobYear: readVal('sim-fiob-year'),
      simultaneity: readVal('sim-simultaneity'),
      fiobShare: readVal('sim-fiob-share'),
      wacc: readVal('sim-wacc')
    };

    // Mescla defensiva com contexto estruturado em state / window.RenewHubContext
    try {
      const ctx = typeof window !== 'undefined' && window.RenewHubContext ? window.RenewHubContext : null;
      const simSources = [
        state && (state.simulator || state.simulador),
        ctx && (ctx.simulator || ctx.simulador),
        state,
        ctx
      ].filter((v) => v && typeof v === 'object');
      for (const s of simSources) {
        const lcoeObj = s.lcoe && typeof s.lcoe === 'object' ? s.lcoe : s;
        const lcoeBrlKwh = readValidMetric(lcoeObj.lcoeBrlKwh ?? lcoeObj.brlKwh ?? (typeof s.lcoe === 'number' && s.lcoe < 10 ? s.lcoe : null));
        const lcoeBrlMwh = readValidMetric(lcoeObj.lcoeBrlMwh ?? lcoeObj.brlMwh ?? (typeof s.lcoe === 'number' && s.lcoe >= 10 ? s.lcoe : null));
        const lcoeUsdMwh = readValidMetric(lcoeObj.lcoeUsdMwh ?? lcoeObj.usdMwh);
        if (!data.lcoeText) {
          if (lcoeBrlKwh !== null) data.lcoeText = `R$ ${lcoeBrlKwh.toFixed(2)}/kWh`;
          else if (lcoeBrlMwh !== null) data.lcoeText = `R$ ${Math.round(lcoeBrlMwh)}/MWh`;
          else if (typeof s.lcoe === 'string' && s.lcoe.trim()) data.lcoeText = s.lcoe.trim();
        }
        if (!data.lcoeUsdText && lcoeUsdMwh !== null) {
          data.lcoeUsdText = `US$ ${lcoeUsdMwh.toFixed(1)}/MWh`;
        }
        if (!data.npv25y && readValidMetric(s.npv25yBrl ?? s.vpl25y ?? s.npv) !== null) {
          data.npv25y = `R$ ${Math.round(readValidMetric(s.npv25yBrl ?? s.vpl25y ?? s.npv)).toLocaleString('pt-BR')}`;
        }
        if (!data.discountedPayback && readValidMetric(s.discountedPaybackYears) !== null) {
          data.discountedPayback = `${readValidMetric(s.discountedPaybackYears).toFixed(1)} anos`;
        }
        if (!data.sensitivitySummary) {
          const sens = s.sensitivityMatrix || s.sensitivity || s.sensibilidade || null;
          const sum = summarizeSensitivityData(sens);
          if (sum) data.sensitivitySummary = sum;
        }
      }
    } catch {
      // Ignora campos malformados defensivamente
    }

    const hasAny = Object.values(data).some(Boolean);
    return hasAny ? data : null;
  }

  function buildSimulatorFinanceResponse(q, state) {
    const sim = getSimulatorLiveContext(state);
    const bullets = [];
    if (/\btir\b|\bvpl\b/.test(q)) {
      bullets.push('- **Como melhorar TIR e VPL no Simulador:**');
      bullets.push('- **Aumente a simultaneidade (autoconsumo instantâneo):** deslocar cargas (climatização, bombas, recarga) para o horário solar reduz a parcela injetada sujeita ao Fio B (Lei 14.300).');
      bullets.push('- **Otimize CAPEX (R$/kWp) e perdas:** compare módulos TOPCon/PERC e mantenha queda de tensão CC <= 2% (bitola 6 mm² ou 10 mm² em trechos longos) e FDI do inversor entre 1,1 e 1,3.');
      bullets.push('- **Sensibilidade ao WACC e tarifa:** reduzir o custo de capital (WACC) eleva diretamente o VPL; tarifas regionais mais altas encurtam o payback descontado e aumentam a TIR.');
    } else if (/\blcoe\b/.test(q) && !/fio\s*b|fiob|sensibilidade/.test(q)) {
      bullets.push('- **LCOE (Custo Nivelado de Energia — 25 anos):**');
      bullets.push('- **Conceito:** divide o valor presente dos custos totais (CAPEX + O&M) pela energia total gerada descontada pelo **WACC** ao longo de 25 anos (já considerando degradação anual).');
      bullets.push('- **Leitura prática:** compare o LCOE (R$/kWh ou R$/MWh) com a tarifa da distribuidora e com o benchmark **NREL ATB 2024**; quanto menor o LCOE frente à tarifa, maior a viabilidade econômica.');
    } else if (/\bfio\s*b\b|\bfiob\b|14\.?300/.test(q) && !/sensibilidade|payback/.test(q)) {
      bullets.push('- **Impacto do Fio B (Lei 14.300 / GD):**');
      bullets.push('- **Regra de transição:** incide sobre a parcela de energia **injetada na rede** e compensada posteriormente, com escalonamento anual progressivo sobre o componente TUSD Fio B.');
      bullets.push('- **Autoconsumo isento:** a energia consumida instantaneamente durante a geração solar **não paga Fio B** — por isso a taxa de simultaneidade é a principal alavanca econômica.');
      bullets.push('- **Mitigação técnica:** combine gestão de carga diurna, dimensionamento aderente ao perfil de consumo e, quando aplicável, armazenamento LFP (LiFePO4) para deslocamento de ponta.');
    } else {
      bullets.push('- **Payback, LCOE, Fio B (Lei 14.300) e Sensibilidade (25 anos):**');
      bullets.push('- **Payback simples vs descontado:** o payback simples mede o retorno nominal do CAPEX; o descontado aplica o **WACC** e a degradação linear anual (~0,4%–0,55%/ano), refletindo o retorno real junto ao **VPL**, **TIR** e **LCOE**.');
      bullets.push('- **Fio B (Lei 14.300):** cobra parcela progressiva da TUSD Fio B apenas sobre a energia injetada na rede; elevar a **simultaneidade** (autoconsumo instantâneo) reduz o impacto na fatura.');
      bullets.push('- **Matriz de sensibilidade (3×3):** cruzar variações de Tarifa e CAPEX (±15%) permite testar cenários otimista, base e conservador e verificar a resiliência do projeto.');
    }
    if (sim) {
      const parts = [];
      if (sim.lcoeText) parts.push(`LCOE: **${sim.lcoeText}**${sim.lcoeUsdText ? ` (${sim.lcoeUsdText})` : ''}`);
      if (sim.npv25y) parts.push(`VPL 25a: **${sim.npv25y}**`);
      if (sim.discountedPayback) parts.push(`Payback desc.: **${sim.discountedPayback}**`);
      else if (sim.payback) parts.push(`Payback: **${sim.payback}**`);
      if (sim.savingsAnnual) parts.push(`Economia anual: **${sim.savingsAnnual}**`);
      if (sim.simultaneity) parts.push(`Simultaneidade: **${sim.simultaneity}%**`);
      if (sim.fiobYear) parts.push(`Ano Fio B: **${sim.fiobYear}**`);
      if (sim.wacc) parts.push(`WACC: **${sim.wacc}%**`);
      if (parts.length) {
        bullets.push(`- **Contexto vivo do Simulador:** ${parts.join(' · ')}.`);
      }
      if (sim.sensitivitySummary) {
        bullets.push(`- **Matriz de sensibilidade atual:** ${sim.sensitivitySummary}.`);
      }
    } else if (state && state.calc && Number.isFinite(state.calc.payback)) {
      bullets.push(`- **Contexto atual da calculadora:** ${state.calc.size} kWp · Payback estimado **${state.calc.payback.toFixed(1)} anos**.`);
    }
    return bullets.join('\n');
  }

  function buildPinComparisonResponse(state) {
    const pinComp = extractPinComparison(state);
    if (!pinComp) {
      return [
        '- Ainda não há dois pontos ativos no comparador **Pin A vs Pin B**.',
        '- Ative o modo de comparação no mapa, marque o **Pin A** e o **Pin B** e clique novamente para comparar GHI, vento, rendimento específico e score lado a lado.'
      ].join('\n');
    }
    const a = pinComp.pinA;
    const b = pinComp.pinB;
    const bullets = [`- **Comparativo Pin A (${a.label}) vs Pin B (${b.label}):**`];
    if (a.ghi !== null && b.ghi !== null) {
      const d = pinComp.deltaGhiPct !== null ? ` (${pinComp.deltaGhiPct >= 0 ? '+' : ''}${pinComp.deltaGhiPct}% B vs A)` : '';
      const win = b.ghi === a.ghi ? 'empate' : (b.ghi > a.ghi ? 'Pin B superior' : 'Pin A superior');
      bullets.push(`- **Irradiação (GHI):** Pin A **${a.ghi.toFixed(2)}** vs Pin B **${b.ghi.toFixed(2)} kWh/m²/dia**${d} — ${win}.`);
    }
    const wA = a.ws50m ?? a.wind10m;
    const wB = b.ws50m ?? b.wind10m;
    if (wA !== null && wB !== null) {
      const d = pinComp.deltaWindPct !== null ? ` (${pinComp.deltaWindPct >= 0 ? '+' : ''}${pinComp.deltaWindPct}% B vs A)` : '';
      const win = wB === wA ? 'empate' : (wB > wA ? 'Pin B mais ventoso' : 'Pin A mais ventoso');
      bullets.push(`- **Vento (${pinComp.windUnit}):** Pin A **${wA.toFixed(2)}** vs Pin B **${wB.toFixed(2)} m/s**${d} — ${win}.`);
    }
    if (a.solarPotential !== null && b.solarPotential !== null) {
      const d = pinComp.deltaPotentialPct !== null ? ` (${pinComp.deltaPotentialPct >= 0 ? '+' : ''}${pinComp.deltaPotentialPct}%)` : '';
      bullets.push(`- **Rendimento específico:** Pin A **${Math.round(a.solarPotential)}** vs Pin B **${Math.round(b.solarPotential)} kWh/kWp/ano**${d}.`);
    }
    if (a.score !== null && b.score !== null) {
      const d = pinComp.deltaScore !== null ? ` (${pinComp.deltaScore >= 0 ? '+' : ''}${pinComp.deltaScore} pts)` : '';
      const win = b.score === a.score ? 'empate técnico' : (b.score > a.score ? `vantagem geral para **Pin B (${b.label})**` : `vantagem geral para **Pin A (${a.label})**`);
      bullets.push(`- **Score RenewHub:** Pin A **${a.score}/100** vs Pin B **${b.score}/100**${d} — ${win}.`);
    }
    return bullets.join('\n');
  }

  function buildEsgSinResponse(ragChunks, state) {
    const esgChunks = (ragChunks || []).filter((c) => c.source === 'benchmark' && String(c.id || '').startsWith('bench:esg-'));
    const bullets = ['- **ESG e Fator de Emissão do SIN (Brasil / Escopo 2):**'];
    if (esgChunks.length > 0) {
      esgChunks.slice(0, 2).forEach((c) => bullets.push(`- **${c.title}:** ${c.content}`));
    } else {
      bullets.push('- **SIN Brasil (MCTI / GHG Protocol Escopo 2):** o fator médio anual da rede brasileira varia conforme o despacho hidrelétrico/térmico (tipicamente ~0,03–0,09 tCO₂/MWh no SIN médio, versus fatores marginais mais altos em horários de ponta térmica).');
    }
    bullets.push('- **Uso em projetos renováveis:** multiplique a geração anual (MWh/ano) pelo fator de emissão de referência (tCO₂/MWh) para reportar emissões evitadas em inventários ESG/Escopo 2.');
    if (state && state.calc && Number.isFinite(state.calc.co2SavingsTons)) {
      bullets.push(`- **Cálculo atual na plataforma:** **${state.calc.co2SavingsTons.toFixed(2)} tCO₂/ano** estimadas para ${state.calc.size} kWp.`);
    }
    return bullets.join('\n');
  }

  function buildProfiles24hResponse(ragChunks) {
    const pChunks = (ragChunks || []).filter((c) => c.source === 'benchmark' && String(c.id || '').startsWith('bench:profile24h-'));
    const bullets = ['- **Perfis Horários 24h (Geração e Carga):**'];
    if (pChunks.length > 0) {
      pChunks.slice(0, 3).forEach((c) => bullets.push(`- **${c.title}:** ${c.content}`));
    } else {
      bullets.push('- **Curva solar 24h:** concentração entre 8h e 16h com pico próximo ao meio-dia solar (~11h–13h); exige casamento com carga diurna ou bateria LFP para elevar simultaneidade.');
      bullets.push('- **Curva eólica e carga:** ventos frequentemente complementam o fim da tarde/noite (horário de ponta residencial 18h–21h), reduzindo injeção sujeita ao Fio B.');
    }
    return bullets.join('\n');
  }

  function buildEfficiencyDeratingResponse(ragChunks, hasLocation) {
    const bullets = [
      '- **Comparativo de Eficiência (STC) e Derating Térmico:**',
      '- **Módulos FV:** PERC (~20–21,5%, coef. térmico ~-0,35%/°C), **TOPCon N-Type** (~22–23,2%, ~-0,29%/°C, menor degradação) e **HJT/HPBC** (~22,5–24%, ~-0,26%/°C). Bifaciais somam +5% a +15% com alto albedo.',
      '- **Derating térmico e de sistema (PR ~80–85%):** acima de 25 °C na célula (operação típica 45–65 °C), a potência cai conforme o coeficiente térmico; inversores também aplicam derating acima de ~45–50 °C ambiente.',
      '- **Outras perdas de PR:** sujeira (2–4%), mismatch (1–2%), queda de tensão em cabos (manter <=2% CC pela NBR 16612) e clipping em inversores com FDI > 1,3.'
    ];
    const extra = (ragChunks || [])
      .filter((c) => c.source === 'catalog' || c.source === 'benchmark')
      .slice(0, 2);
    extra.forEach((c) => bullets.push(`- **${c.title}:** ${c.content}`));
    if (!hasLocation) {
      bullets.push('- Selecione um ponto no mapa para cruzar este derating com a temperatura máxima 24h e o GHI locais.');
    }
    return bullets.join('\n');
  }

  function buildWeatherAlertsResponse(state) {
    const hasLocation = Number.isFinite(state?.lat) && Number.isFinite(state?.lon);
    if (!hasLocation) {
      return [
        '- Nenhum ponto selecionado no mapa para consultar alertas meteorológicos 24h.',
        '- Busque uma cidade ou clique no mapa na Home para carregar a previsão **Open-Meteo 24h** (radiação e temperatura máxima) e vento **NASA POWER**.'
      ].join('\n');
    }
    const m = state.metrics || {};
    const f24 = readValidMetric(m.forecastGhi24h);
    const fTemp = readValidMetric(m.forecastMaxTemp24h);
    const wind10 = readValidMetric(m.wind);
    const locName = state.locationLabel ? state.locationLabel.split(',')[0] : `${state.lat.toFixed(2)}, ${state.lon.toFixed(2)}`;
    const bullets = [`- **Alertas Meteorológicos 24h — ${locName}** (Open-Meteo / NASA POWER):`];
    if (f24 !== null) {
      const irrAlert = f24 < 3.5
        ? 'Nebulosidade elevada prevista: espere geração FV abaixo da média climatológica.'
        : f24 >= 5.5
          ? 'Céu favorável / alta radiação prevista: pico de geração FV nas horas centrais.'
          : 'Radiação moderada prevista para as próximas 24h.';
      bullets.push(`- **Radiação 24h:** **${f24.toFixed(2)} kWh/m²** — ${irrAlert}`);
    } else {
      bullets.push('- **Radiação 24h:** dado Open-Meteo indisponível no momento.');
    }
    if (fTemp !== null) {
      const tempAlert = fTemp >= 32
        ? `Alerta de calor (**${fTemp.toFixed(1)} °C**): derating térmico relevante nos módulos (~0,3%–0,45%/°C acima de 25 °C na célula); garanta ventilação traseira.`
        : `Temperatura máxima prevista de **${fTemp.toFixed(1)} °C**: baixo impacto de derating térmico extremo.`;
      bullets.push(`- **Temperatura 24h:** ${tempAlert}`);
    }
    if (wind10 !== null) {
      bullets.push(`- **Vento de referência (10 m):** **${wind10.toFixed(2)} m/s** (${wind10 >= 8 ? 'atenção a cargas de vento em estruturas' : 'condição operacional normal'}).`);
    }
    return bullets.join('\n');
  }

  function buildBessTarifaBrancaResponse(state) {
    const bess = extractBessLiveContext(state);
    const lines = [];
    if (bess) {
      const kpis = [];
      if (bess.usableKwh) kpis.push('Energia entregável: **' + bess.usableKwh + '**' + (bess.dodDetail ? (' (' + bess.dodDetail + ')') : ''));
      if (bess.backupHours) kpis.push('Autonomia de backup: **' + bess.backupHours + '**' + (bess.backupDetail ? (' (' + bess.backupDetail + ')') : ''));
      if (bess.arbitrageBrl) kpis.push('Arbitragem anual: **' + bess.arbitrageBrl + '**' + (bess.arbitrageSpread ? (' · ' + bess.arbitrageSpread) : ''));
      if (bess.arbitrageMonthlyBrl) kpis.push('Economia mensal: **' + bess.arbitrageMonthlyBrl + '**');
      if (bess.payback) kpis.push('Payback incremental BESS: **' + bess.payback + '**' + (bess.capexDetail ? (' (' + bess.capexDetail + ')') : ''));

      lines.push('- **BESS & Tarifa Branca ANEEL (Grupo B — números calculados):**');
      if (kpis.length) {
        for (const k of kpis) lines.push('- ' + k + '.');
      } else if (bess.rawSummary) {
        lines.push('- Resumo lido do módulo BESS: ' + bess.rawSummary + '.');
      }
      if (bess.tarifaPonta || bess.tarifaInter || bess.tarifaFora) {
        const tParts = [];
        if (bess.tarifaPonta) tParts.push('Ponta R$ ' + bess.tarifaPonta + '/kWh');
        if (bess.tarifaInter) tParts.push('Intermediária R$ ' + bess.tarifaInter + '/kWh');
        if (bess.tarifaFora) tParts.push('Fora-Ponta R$ ' + bess.tarifaFora + '/kWh');
        lines.push('- **Postos horários configurados:** ' + tParts.join(' · ') + (bess.cyclesPerYear ? (' (' + bess.cyclesPerYear + ' ciclos/ano)') : '') + '.');
      }
      lines.push('- **Leitura técnica:** a arbitragem gera ganho líquido quando o spread Ponta vs. Fora-Ponta compensa a eficiência ida/volta (round-trip) e o custo por ciclo da bateria LFP; aplicável apenas ao **Grupo B** (baixa tensão, 3h de Ponta em dias úteis, 18h–21h).');
      return lines.join('\n');
    }

    return [
      '- **BESS & Tarifa Branca ANEEL (Grupo B):** nenhum resultado BESS ativo foi detectado nesta página.',
      '- **Como funciona:** no Grupo B (baixa tensão), a Tarifa Branca diferencia **Ponta** (3h em dias úteis, geralmente 18h–21h), **Intermediária** (1h antes e 1h depois) e **Fora de Ponta** (demais horas e fins de semana).',
      '- **Arbitragem + Backup:** o BESS carrega fora da ponta ou com excedente solar e descarrega na Ponta; o ganho líquido depende do **spread tarifário**, **DoD útil** e **eficiência ida/volta** (round-trip), além de prover autonomia para cargas críticas.',
      '- Abra o bloco **BESS · Arbitragem Tarifa Branca ANEEL** no Simulador e selecione uma bateria + inversor híbrido para analisar seus números exatos.'
    ].join('\n');
  }

  function buildGeodesicAreaResponse(state) {
    const area = extractGeodesicAreaContext(state);
    if (area) {
      const summary = formatAreaSummaryText(area);
      const gcrTxt = area.gcr !== null ? area.gcr.toFixed(2) : 'tipicamente 0,45–0,75 conforme telhado ou solo';
      const lines = [
        '- **Área Geodésica & Capacidade Estimada no Mapa:** ' + summary + '.',
        '- **Relação m²/kWp e GCR:** módulos de ~550 Wp (~2,58 m²) exigem ~4,7 m² de área de módulo por kWp; ao aplicar o **GCR** (' + gcrTxt + '), a densidade bruta sobe para ~6,5–10,5 m²/kWp para acomodar recuos, corredores de manutenção e evitar sombreamento entre fileiras.'
      ];
      if (area.profileLabel) {
        lines.push('- **Perfil aplicado:** ' + area.profileLabel + (area.vertices ? (' (' + area.vertices + ' vértices)') : '') + '. Os números refletem o cálculo geodésico determinístico do polígono desenhado.');
      }
      lines.push('- **Próximo passo:** leve o valor em kWp para o **Simulador** para validar Fio B (Lei 14.300), LCOE, VPL e sensibilidade financeira.');
      return lines.join('\n');
    }

    return [
      '- **Área Geodésica & kWp no Mapa:** nenhum polígono desenhado foi detectado no contexto atual.',
      '- **Como usar:** na Home, ative o **Medidor de Área PV** no mapa e marque pelo menos **3 vértices** sobre o telhado ou terreno.',
      '- **Critério técnico:** o cálculo geodésico converte área bruta (m² / ha) em área útil via **GCR** (descontando recuos e sombreamento) e estima quantidade de módulos e potência instalável em **kWp** (~6,5–10,5 m² brutos/kWp conforme o perfil).'
    ].join('\n');
  }

  function generateLocalResponse(query, state, ragChunks) {
    const q = normalizeText(query);
    const m = state.metrics || {};
    const hasLocation = Number.isFinite(state.lat) && Number.isFinite(state.lon);
    const ghi30d = readValidMetric(m.ghi);
    const wind10m = readValidMetric(m.wind);
    const { ws50m, climatologyGhi } = getOptionalMetrics(state);
    const customConsumption = extractMonthlyKwhFromQuery(query);

    if (isApiConfigQuery(q)) {
      return [
        '- Em produção (Vercel/Node), configure `GEMINI_API_KEY` no servidor para ativar `/api/ai-chat` com respostas completas para qualquer tema.',
        '- Para testes locais sem backend, clique em **API** acima e informe uma chave temporária (`sessionStorage`) de aistudio.google.com/apikey.',
        '- Sem chave, o modo local continua analisando NASA POWER, Open-Meteo e a Biblioteca Técnica instantaneamente.'
      ].join('\n');
    }

    if (isExplainNumbersQuery(q)) {
      return buildExplainNumbersResponse(state);
    }

    if (/^(oi|ola|bom dia|boa tarde|boa noite|ajuda|help)\b/.test(q.trim())) {
      return [
        '- Olá! Sou o assistente técnico integrado ao **RenewHub**.',
        '- Com o Gemini ativo (`./api/ai-chat` ou **API**), respondo a **qualquer pergunta** (temas gerais, código, engenharia, ciência ou negócios).',
        '- Em modo local estático, analiso na hora dados **NASA POWER** (GHI, WS10M, WS50M), **Open-Meteo 24h**, dimensionamento (`kWp`) e a **Biblioteca Técnica**.'
      ].join('\n');
    }

    if (!isRenewHubQuery(query, ragChunks)) {
      return [
        '- Esta instância está operando em **modo local estático** (sem backend `/api/ai-chat` ou chave Gemini ativa nesta sessão).',
        '- Para respostas completas com **Gemini** sobre qualquer tema geral ou técnico, configure `GEMINI_API_KEY` no servidor ou clique em **API** acima para testes locais (`sessionStorage`).',
        '- Enquanto isso, o motor local responde instantaneamente sobre dados de satélite (NASA POWER / Open-Meteo), dimensionamento solar/eólico e a Biblioteca Técnica.'
      ].join('\n');
    }

    const asksPinCompare = /\b(pin\s*a|pin\s*b|comparar\s+pins|a\s*vs\.?\s*b|dois\s+pontos)\b/.test(q);
    const asksBessTarifaBranca = /\b(bess|tarifa\s*branca|arbitragem|fora[\s-]*ponta|posto\s+ponta|grupo\s*b)\b/.test(q) ||
      (/\bponta\b/.test(q) && /\b(bateria|baterias|tarifa|aneel|horario|intermediari)\b/.test(q));
    const asksGeodesicArea = /\b(geodesic|poligono|medidor\s+de\s+area|gcr)\b/.test(q) ||
      /\barea\s+(desenhada|medida|util|total|do\s+mapa|do\s+telhado|do\s+terreno)\b/.test(q) ||
      (/\b(area|telhado|terreno)\b/.test(q) && /\b(kwp|m2|m²|hectare|hectares|modulo|modulos|potencia|mapa|poligono|sombreamento)\b/.test(q));
    const asksEsgSin = /\b(esg|sin|escopo\s*2|tco2|mcti)\b/.test(q) || (/\bfator\b/.test(q) && /\bemiss/.test(q));
    const asksProfiles24h = (/\b(perfil|perfis|curva|curvas)\b/.test(q) && /\b(24h|horari|carga|geracao|solar|eolic)\b/.test(q)) || (/\b24h\b/.test(q) && /\b(perfil|perfis|curva|carga)\b/.test(q));
    const asksSimFinance = /\b(fio\s*b|fiob|14\.?300|sensibilidade|tir|vpl|lcoe|simultaneidade|wacc)\b/.test(q);
    const asksDerating = /\bderating\b/.test(q) || (/\beficiencia\b/.test(q) && /\b(compar|perda|perdas|termic|temperatura|pr|biblioteca)\b/.test(q));
    const asksWeatherAlerts = /\b(alerta|alertas|meteorologic)\b/.test(q) || (/\b24h\b/.test(q) && /\b(previsao|clima|tempo|calor|nuve)\b/.test(q));

    if (asksPinCompare) {
      return buildPinComparisonResponse(state);
    }
    if (asksBessTarifaBranca) {
      return buildBessTarifaBrancaResponse(state);
    }
    if (asksGeodesicArea) {
      return buildGeodesicAreaResponse(state);
    }
    if (asksEsgSin) {
      return buildEsgSinResponse(ragChunks, state);
    }
    if (asksProfiles24h) {
      return buildProfiles24hResponse(ragChunks);
    }
    if (asksSimFinance) {
      return buildSimulatorFinanceResponse(q, state);
    }
    if (asksDerating) {
      return buildEfficiencyDeratingResponse(ragChunks, hasLocation);
    }
    if (asksWeatherAlerts) {
      return buildWeatherAlertsResponse(state);
    }

    const asksPanelsTech = /\b(perc|topcon|bifacial|albedo)\b/.test(q) ||
      (/\b(placa|placas|painel|paineis|modulo|modulos)\b/.test(q) && /\b(tipo|tipos|melhor|diferenca|compar|eficiencia|tecnologia|biblioteca|material)\b/.test(q));
    const asksCables = /\b(cabo|cabos|fio|fios|bitola|bitolas|queda|tensao|16612|isolacao|uv)\b/.test(q) || /\b(4|6|10)\s*mm[²2]?\b/.test(q);
    const asksInverterBattery = /\b(inversor|inversores|microinversor|microinversores|string|overload|fdi|bateria|baterias|lfp|lifepo4|litio|chumbo|backup|off[\s-]*grid)\b/.test(q);
    const asksLibraryGeneral = /\b(biblioteca|catalogo|materiais)\b/.test(q);
    const asksWind = /vento|eolic|hibrid|turbina|aerogerador|cut[\s-]*in|ws50m|50m|rugosidade/.test(q);

    const hasCatalogOrBenchmarkMatch = (ragChunks || []).some(
      (c) => c.source === 'catalog' || c.source === 'benchmark'
    );
    const asksLocationSizing = Boolean(customConsumption) || /\b(dimension|quantos|sugere|aqui|neste|local|ponto)\b/.test(q);

    // Biblioteca Técnica, Catálogo Dinâmico e Benchmarks NREL (funciona com ou sem ponto no mapa)
    if (
      (hasCatalogOrBenchmarkMatch && !asksLocationSizing) ||
      asksPanelsTech || asksCables || asksInverterBattery || (asksLibraryGeneral && !hasLocation)
    ) {
      const libReply = buildLibraryResponseFromChunks(ragChunks, hasLocation);
      if (libReply) return libReply;
    }

    if (!hasLocation) {
      const libReply = buildLibraryResponseFromChunks(ragChunks, false);
      if (libReply) return libReply;
      return [
        '- Nenhum ponto selecionado no mapa.',
        '- **Passo 1:** busque uma cidade ou clique no mapa para carregar NASA POWER e Open-Meteo.',
        '- **Passo 2:** ou pergunte diretamente sobre a Biblioteca Técnica (placas PERC/TOPCon/bifacial, aerogeradores, cabos 4/6/10 mm², inversores e baterias).'
      ].join('\n');
    }

    if (m.nasaError || (ghi30d === null && climatologyGhi === null && wind10m === null && ws50m === null)) {
      const fStr = Number.isFinite(m.forecastGhi24h)
        ? `Previsão Open-Meteo 24h: **${m.forecastGhi24h.toFixed(2)} kWh/m²**.`
        : 'Open-Meteo também indisponível.';
      return [
        '- Dados NASA POWER indisponíveis neste ponto (valores `-999` ou falha na API).',
        `- ${fStr}`,
        '- Selecione uma coordenada próxima em terra firme para análise completa.'
      ].join('\n');
    }

    const rec = computeRecommendations(state, customConsumption);
    const locName = state.locationLabel ? state.locationLabel.split(',')[0] : `${state.lat.toFixed(2)}, ${state.lon.toFixed(2)}`;

    // Intenção: Dimensionamento / consumo
    if (customConsumption || /tamanho|dimension|kwp|sistema|consumo|paine|placa|modulo/.test(q)) {
      if (!rec.suggestedKwp) return '- GHI inválido para dimensionamento. Selecione outro ponto no mapa.';
      const pb = rec.estimatedPayback ? `~${rec.estimatedPayback.toFixed(1)} anos` : 'ver calculadora';
      const applyHint = customConsumption
        ? `Ajuste "Consumo mensal de ref." para **${rec.targetConsumption} kWh** acima para aplicar na calculadora.`
        : `Use o botão **Aplicar ${rec.suggestedKwp} kWp** acima para simular na calculadora.`;
      return [
        `- **Dimensionamento — ${locName}** (ref. **${rec.targetConsumption} kWh/mês**, PR ${AI_CONFIG.assumedPrPercent}%):`,
        `- Potência sugerida: **${rec.suggestedKwp} kWp** (~${rec.panelCount} módulos de 550 Wp).`,
        `- Geração estimada: **~${rec.estimatedMonthlyKwh.toLocaleString('pt-BR')} kWh/mês** (${rec.specificYieldMonthly} kWh/kWp/mês · ${m.solarPotential} kWh/kWp/ano).`,
        `- Payback estimado: **${pb}**. ${applyHint}`
      ].join('\n');
    }

    const asksSolar = /solar|ghi|irradia|sol|radiac|rendimento|climatologia/.test(q);
    const asksOpt = /otimiz|inclin|angul|orient|norte|sul|temp|calor|previs|clima|nuve/.test(q);
    const asksFinance = /econom|payback|retorno|custo|capex|co2|carbono|financ|dinheiro/.test(q);

    // Pergunta combinada (ex.: "potencial solar e inclinação")
    if (asksSolar && asksOpt) {
      const cf = m.solarPotential ? ((m.solarPotential / 8760) * 100).toFixed(1) : '—';
      const ghiLabel = ghi30d !== null ? `${ghi30d.toFixed(2)} kWh/m²/dia` : 'N/D';
      const climNote = climatologyGhi !== null ? ` · Climatologia anual: **${climatologyGhi.toFixed(2)} kWh/m²/dia**` : '';
      const bullets = [
        `- **Solar — ${locName}:** **${rec.solarRating.label}** · GHI 30d **${ghiLabel}**${climNote} · **${m.solarPotential ?? '—'} kWh/kWp/ano** (${rec.specificYieldMonthly ?? '—'} kWh/kWp/mês, PR ${AI_CONFIG.assumedPrPercent}%, FC ${cf}%).`
      ];
      rec.tips.slice(0, 3).forEach((t) => bullets.push(`- ${t}`));
      return bullets.join('\n');
    }

    // Intenção: Vento / Eólico / Aerogeradores
    if (asksWind) {
      const w10 = wind10m !== null ? `${wind10m.toFixed(2)} m/s` : 'N/D';
      if (ws50m !== null) {
        const verdict50 = ws50m >= 6.0
          ? 'Bom potencial comercial a 50 m (>=6,0 m/s): viável para projetos híbridos solar + eólico corporativos.'
          : ws50m >= 4.5
            ? 'Potencial moderado a 50 m (4,5–5,9 m/s): viável apenas para microeólica ou híbrido em terreno aberto/elevado.'
            : 'Potencial baixo a 50 m (<4,5 m/s): baixa viabilidade comercial; priorize fotovoltaico puro.';
        return [
          `- **Potencial Eólico — ${locName}:** **${rec.windRating.label}** (50 m: **${ws50m.toFixed(2)} m/s** · 10 m: ${w10}, NASA POWER).`,
          `- ${verdict50}`,
          '- Referência técnica: cut-in típico ~3–4 m/s e nominal ~10–12 m/s; WS50M reduz efeito de rugosidade e obstáculos.'
        ].join('\n');
      }
      const verdict10 = wind10m !== null && wind10m >= 5.0
        ? 'Acima do cut-in (~3–4 m/s): viável para sistema híbrido solar + eólico em torre >15 m.'
        : wind10m !== null && wind10m >= 3.5
          ? 'Próximo ao cut-in (~3–4 m/s): microeólica apenas complementar em terreno aberto/elevado.'
          : 'Abaixo do cut-in típico (~3–4 m/s): baixa viabilidade eólica a 10 m; priorize solar FV.';
      return [
        `- **Potencial Eólico — ${locName}:** **${rec.windRating.label}** (${w10} a 10 m, NASA POWER).`,
        `- ${verdict10}`,
        '- Nota: a velocidade média cresce com a altura (WS50M / torres de 30–80 m reduzem efeito de rugosidade e obstáculos).'
      ].join('\n');
    }

    // Intenção: Solar / GHI / Climatologia
    if (asksSolar) {
      const range = (readValidMetric(m.ghiMin) !== null && readValidMetric(m.ghiMax) !== null) ? ` (30d: ${m.ghiMin}–${m.ghiMax})` : '';
      const cf = m.solarPotential ? ((m.solarPotential / 8760) * 100).toFixed(1) : '—';
      const f24 = Number.isFinite(m.forecastGhi24h) ? `${m.forecastGhi24h.toFixed(2)} kWh/m²` : 'N/D';
      const ghiStr = ghi30d !== null ? `${ghi30d.toFixed(2)} kWh/m²/dia` : 'N/D';
      const bullets = [
        `- **Potencial Solar — ${locName}:** **${rec.solarRating.label}** (GHI 30d **${ghiStr}**${range}).`
      ];
      if (climatologyGhi !== null) {
        const devStr = (ghi30d !== null && climatologyGhi > 0)
          ? ` (desvio 30d vs anual: ${Math.round(((ghi30d - climatologyGhi) / climatologyGhi) * 100) >= 0 ? '+' : ''}${Math.round(((ghi30d - climatologyGhi) / climatologyGhi) * 100)}%)`
          : '';
        bullets.push(`- Climatologia anual NASA: **${climatologyGhi.toFixed(2)} kWh/m²/dia**${devStr} — base de estabilidade de longo prazo.`);
      }
      bullets.push(`- Rendimento específico: **${m.solarPotential ?? '—'} kWh/kWp/ano** (${rec.specificYieldMonthly ?? '—'} kWh/kWp/mês · PR ${AI_CONFIG.assumedPrPercent}% · FC ${cf}%).`);
      bullets.push(`- Previsão Open-Meteo 24h: **${f24}**.`);
      return bullets.join('\n');
    }

    // Intenção: Otimização / Inclinação / Clima
    if (asksOpt) {
      const bullets = [`- **Otimizações — ${locName}:**`];
      rec.tips.forEach((t) => bullets.push(`- ${t}`));
      return bullets.join('\n');
    }

    // Intenção: Economia / Payback / CO2
    if (asksFinance) {
      if (!state.calc) return '- Clique em **Atualizar cálculo** na calculadora para gerar os indicadores financeiros.';
      const c = state.calc;
      return [
        `- **Simulação atual (${c.size} kWp) — ${locName}:**`,
        `- Economia anual: **R$ ${Math.round(c.annualSavings).toLocaleString('pt-BR')}** | Payback: **${c.payback ? c.payback.toFixed(1) + ' anos' : 'N/D'}** | CAPEX: R$ ${Math.round(c.estimatedCost).toLocaleString('pt-BR')}.`,
        `- CO₂ evitado: **${c.co2SavingsTons.toFixed(2)} t/ano** (${Math.round(c.co2SavingsKg).toLocaleString('pt-BR')} kg/ano, fator 0,45 kg/kWh).`
      ].join('\n');
    }

    // Resumo executivo padrão
    const windSummary = ws50m !== null
      ? `${ws50m.toFixed(1)} m/s a 50 m${wind10m !== null ? ` / ${wind10m.toFixed(1)} m/s a 10 m` : ''}`
      : (wind10m !== null ? `${wind10m.toFixed(1)} m/s a 10 m` : '—');
    const ghiSummary = ghi30d !== null
      ? `${ghi30d.toFixed(2)} kWh/m²/dia${climatologyGhi !== null ? ` · anual ${climatologyGhi.toFixed(2)}` : ''}`
      : (climatologyGhi !== null ? `anual ${climatologyGhi.toFixed(2)} kWh/m²/dia` : '—');
    const bullets = [
      `- **${locName}** — Score **${m.score ?? '—'}/100** | Solar: **${rec.solarRating.label}** (${ghiSummary}) | Vento: **${rec.windRating.label}** (${windSummary}).`,
      rec.suggestedKwp ? `- Sugestão: **${rec.suggestedKwp} kWp** (~${rec.estimatedMonthlyKwh.toLocaleString('pt-BR')} kWh/mês · ${rec.specificYieldMonthly} kWh/kWp/mês, PR ${AI_CONFIG.assumedPrPercent}%).` : null,
      rec.tips[0] ? `- ${rec.tips[0]}` : null
    ].filter(Boolean);
    return bullets.join('\n');
  }

  function getDevSessionKey() {
    try {
      return sessionStorage.getItem(AI_CONFIG.sessionKeyName) || '';
    } catch {
      return '';
    }
  }

  function setModeBadge(label, active) {
    const badge = document.getElementById('ai-mode-badge');
    if (!badge) return;
    badge.textContent = label;
    badge.classList.toggle('is-live', Boolean(active));
  }

  function isStaticHost() {
    try {
      const loc = typeof window !== 'undefined' ? window.location : null;
      if (!loc) return false;
      const protocol = String(loc.protocol || '').toLowerCase();
      if (protocol === 'file:') return true;
      const hostname = String(loc.hostname || '').toLowerCase();
      return hostname === 'github.io' || hostname.endsWith('.github.io');
    } catch {
      return false;
    }
  }

  function sanitizeHistory(rawHistory, maxMessages = AI_CONFIG.maxHistoryMessages) {
    if (!Array.isArray(rawHistory)) return [];
    const merged = [];
    for (const m of rawHistory) {
      if (!m || (m.role !== 'user' && m.role !== 'model') || typeof m.text !== 'string') continue;
      const text = m.text.trim().slice(0, 600);
      if (!text) continue;
      if (merged.length === 0 && m.role !== 'user') continue;
      const prev = merged[merged.length - 1];
      if (prev && prev.role === m.role) {
        prev.text = `${prev.text}\n${text}`.slice(0, 600);
      } else {
        merged.push({ role: m.role, text });
      }
    }
    while (merged.length > 0 && merged[merged.length - 1].role !== 'model') {
      merged.pop();
    }
    const limit = Math.max(0, Number(maxMessages) || 0);
    const sliced = limit > 0 ? merged.slice(-limit) : [];
    while (sliced.length > 0 && sliced[0].role !== 'user') {
      sliced.shift();
    }
    return sliced;
  }

  async function callServerProxy(message, snapshot, ragChunks) {
    if (proxyAvailable === false) return null;
    if (isStaticHost()) {
      proxyAvailable = false;
      return null;
    }
    try {
      const res = await fetch(AI_CONFIG.proxyEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          history: sanitizeHistory(chatHistory),
          context: snapshot,
          ragChunks: (ragChunks || []).map(({ id, title, content, score }) => ({ id, title, content, score }))
        })
      });
      if (res.status === 404 || res.status === 405 || res.status === 503) {
        proxyAvailable = false;
        return null;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || typeof data.reply !== 'string' || !data.reply.trim()) {
        if (!data) proxyAvailable = false;
        return null;
      }
      proxyAvailable = true;
      setModeBadge('Gemini Proxy', true);
      return data.reply.trim();
    } catch {
      proxyAvailable = false;
      return null;
    }
  }

  async function callDevBrowserGemini(message, snapshot, ragChunks, apiKey) {
    const parts = [];
    if (snapshot) {
      parts.push(`DADOS_ATUAIS_RENEWHUB: ${JSON.stringify(snapshot)}`);
    }
    if (ragChunks.length > 0) {
      parts.push('BASE_TECNICA_RENEWHUB:\n' + ragChunks.map((c) => `[${c.title}] ${c.content}`).join('\n'));
    }
    parts.push('PERGUNTA_USUARIO: ' + message);

    const safeHistory = sanitizeHistory(chatHistory);
    const url = `${AI_CONFIG.geminiEndpoint}/${encodeURIComponent(AI_CONFIG.geminiModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: STATIC_SYSTEM_INSTRUCTION }] },
        contents: [
          ...safeHistory.map((m) => ({
            role: m.role,
            parts: [{ text: m.text }]
          })),
          { role: 'user', parts: [{ text: parts.join('\n\n') }] }
        ],
        generationConfig: { temperature: 0.35, maxOutputTokens: 480 }
      })
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    const reply = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
    if (!reply) throw new Error('Resposta vazia');
    setModeBadge('Gemini (dev)', true);
    return reply;
  }


  // === RenewHub Animated AI Mascot & Logo Loader ===
  let mascotUidCounter = 0;

  function getMascotSvg(variant) {
    const uid = ++mascotUidCounter;
    const isThinking = variant === 'thinking';
    return `<svg class="rh-mascot-svg" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="rhShell${uid}" x1="8" y1="12" x2="40" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#00d4ff"/>
          <stop offset="100%" stop-color="#00ff88"/>
        </linearGradient>
        <linearGradient id="rhVisor${uid}" x1="12" y1="18" x2="36" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#0a1628"/>
          <stop offset="100%" stop-color="#102542"/>
        </linearGradient>
      </defs>
      <g class="rh-mascot-body">
        <line x1="24" y1="14" x2="24" y2="9" stroke="url(#rhShell${uid})" stroke-width="2.2" stroke-linecap="round"/>
        <circle class="rh-mascot-spark" cx="24" cy="7" r="3" fill="${isThinking ? '#00ff88' : '#00d4ff'}"/>
        <rect x="7" y="21" width="3.5" height="9" rx="1.75" fill="#00d4ff" opacity="0.85"/>
        <rect x="37.5" y="21" width="3.5" height="9" rx="1.75" fill="#00ff88" opacity="0.85"/>
        <rect x="10.5" y="13.5" width="27" height="23.5" rx="8.5" fill="#0f1b33" stroke="url(#rhShell${uid})" stroke-width="2"/>
        <rect x="14" y="18" width="20" height="12.5" rx="5.5" fill="url(#rhVisor${uid})" stroke="rgba(0,212,255,0.32)" stroke-width="1"/>
        <g class="rh-mascot-eyes">
          <ellipse cx="19.5" cy="24" rx="2.1" ry="2.4" fill="#00d4ff"/>
          <ellipse cx="28.5" cy="24" rx="2.1" ry="2.4" fill="#00ff88"/>
        </g>
        <path d="M20.5 33.2 Q24 35.4 27.5 33.2" stroke="#00ff88" stroke-width="1.8" stroke-linecap="round" fill="none"/>
      </g>
    </svg>`;
  }

  const MASCOT_STYLE_ID = 'rh-ai-mascot-styles';

  function injectMascotStyles() {
    if (typeof document === 'undefined' || !document.head || document.getElementById(MASCOT_STYLE_ID)) {
      return;
    }
    const style = document.createElement('style');
    style.id = MASCOT_STYLE_ID;
    style.textContent =
      '.rh-mascot-typing{display:inline-flex;align-items:center;gap:0.55rem;font-style:normal;}' +
      '.rh-typing-avatar,.ai-typing-mascot{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;flex-shrink:0;animation:rh-mascot-bob 1.8s ease-in-out infinite;}' +
      '.rh-typing-avatar svg,.ai-typing-mascot svg,.rh-mascot-badge svg{display:block;width:28px;height:28px;}' +
      '.rh-mascot-badge{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;flex-shrink:0;}' +
      '.rh-mascot-eyes{transform-box:fill-box;transform-origin:center;animation:rh-mascot-blink 3.4s ease-in-out infinite;}' +
      '.rh-mascot-spark{animation:rh-mascot-spark 1.8s ease-in-out infinite;}' +
      '.rh-typing-content,.ai-typing-wrap{display:inline-flex;align-items:center;gap:0.45rem;line-height:1.2;}' +
      '.rh-typing-label,.ai-typing-label{font-size:0.78rem;color:var(--text-muted,#8b9bb4);letter-spacing:0.01em;}' +
      '.rh-typing-dots,.ai-typing-dots{display:inline-flex;align-items:center;gap:0.22rem;}' +
      '.rh-typing-dots span,.ai-typing-dot{display:inline-block;width:5px;height:5px;border-radius:50%;background:#06b6d4;opacity:0.45;animation:rh-typing-bounce 1.05s ease-in-out infinite;}' +
      '.rh-typing-dots span:nth-child(1),.ai-typing-dot:nth-child(1){animation-delay:0s;}' +
      '.rh-typing-dots span:nth-child(2),.ai-typing-dot:nth-child(2){animation-delay:0.16s;}' +
      '.rh-typing-dots span:nth-child(3),.ai-typing-dot:nth-child(3){animation-delay:0.32s;}' +
      '.ai-fab.has-mascot .rh-mascot-svg{width:22px;height:22px;margin-right:0.3rem;vertical-align:middle;}' +
      '.rh-logo-loader.is-hidden{display:none;}' +
      '@keyframes rh-mascot-bob{0%,100%{transform:translateY(0);}50%{transform:translateY(-2.5px);}}' +
      '@keyframes rh-mascot-blink{0%,44%,50%,100%{transform:scaleY(1);}47%{transform:scaleY(0.14);}}' +
      '@keyframes rh-mascot-spark{0%,100%{opacity:0.65;}50%{opacity:1;}}' +
      '@keyframes rh-typing-bounce{0%,60%,100%{transform:translateY(0);opacity:0.4;}30%{transform:translateY(-3.5px);opacity:1;background:#10b981;}}' +
      '.ai-msg-footer{display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-top:0.38rem;flex-wrap:wrap;}' +
      '.ai-copy-btn{margin-left:auto;padding:0.16rem 0.5rem;font-size:0.72rem;line-height:1.25;border-radius:6px;border:1px solid rgba(148,163,184,0.35);background:transparent;color:inherit;cursor:pointer;opacity:0.82;transition:opacity 0.15s,border-color 0.15s,color 0.15s;}' +
      '.ai-copy-btn:hover,.ai-copy-btn:focus-visible{opacity:1;border-color:#06b6d4;outline:none;}' +
      '.ai-copy-btn[data-copied="true"]{opacity:1;border-color:#10b981;color:#10b981;}' +
      '.ai-clear-btn,.ai-export-md-btn{padding:0.22rem 0.58rem;font-size:0.78rem;line-height:1.25;border-radius:6px;border:1px solid rgba(148,163,184,0.35);background:transparent;color:inherit;cursor:pointer;transition:border-color 0.15s,color 0.15s;}' +
      '.ai-clear-btn:hover,.ai-clear-btn:focus-visible,.ai-export-md-btn:hover,.ai-export-md-btn:focus-visible{border-color:#06b6d4;outline:none;}' +
      '.ai-export-md-btn[data-exported="true"]{border-color:#10b981;color:#10b981;}' +
      '.ai-context-chip{cursor:pointer;}' +
      '.rh-ai-fab-auto{position:fixed;right:1.25rem;bottom:1.25rem;z-index:1200;display:inline-flex;align-items:center;gap:0.4rem;padding:0.62rem 1rem;border-radius:999px;border:1px solid rgba(6,182,212,0.45);background:#0f172a;color:#e2e8f0;font-size:0.86rem;font-weight:600;cursor:pointer;box-shadow:0 10px 28px rgba(2,6,23,0.45);transition:transform 0.15s,border-color 0.15s;}' +
      '.rh-ai-fab-auto:hover,.rh-ai-fab-auto:focus-visible{transform:translateY(-1px);border-color:#22d3ee;outline:2px solid #22d3ee;outline-offset:2px;}' +
      '.rh-ai-drawer{position:fixed;right:1.25rem;bottom:4.6rem;z-index:1201;width:min(420px,calc(100vw - 1.5rem));max-height:min(78vh,640px);display:flex;flex-direction:column;border-radius:14px;border:1px solid rgba(148,163,184,0.28);background:#0b1120;color:#e2e8f0;box-shadow:0 18px 48px rgba(2,6,23,0.65);overflow:hidden;}' +
      '.rh-ai-drawer.hidden,.rh-ai-drawer.is-hidden{display:none;}' +
      '.rh-ai-drawer-panel{display:flex;flex-direction:column;height:100%;max-height:min(78vh,640px);padding:0.85rem;gap:0.6rem;background:transparent;color:inherit;}' +
      '.rh-ai-drawer .ai-card-header{display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;padding-bottom:0.45rem;border-bottom:1px solid rgba(148,163,184,0.2);}' +
      '.rh-ai-drawer .ai-title-wrap{display:inline-flex;align-items:center;gap:0.45rem;min-width:0;}' +
      '.rh-ai-drawer .ai-title{margin:0;font-size:0.95rem;font-weight:700;color:#f8fafc;}' +
      '.rh-ai-drawer .ai-mode-badge{font-size:0.72rem;padding:0.12rem 0.45rem;border-radius:999px;background:rgba(6,182,212,0.14);color:#67e8f9;border:1px solid rgba(6,182,212,0.3);}' +
      '.rh-ai-drawer .ai-header-actions{display:inline-flex;align-items:center;gap:0.35rem;flex-wrap:wrap;}' +
      '.rh-ai-drawer .ai-close-btn{padding:0.18rem 0.52rem;font-size:1rem;line-height:1;border-radius:6px;border:1px solid rgba(148,163,184,0.35);background:transparent;color:#cbd5e1;cursor:pointer;}' +
      '.rh-ai-drawer .ai-close-btn:hover,.rh-ai-drawer .ai-close-btn:focus-visible{border-color:#22d3ee;color:#f8fafc;outline:none;}' +
      '.rh-ai-drawer .ai-quick-prompts{display:flex;flex-wrap:wrap;gap:0.38rem;}' +
      '.rh-ai-drawer .ai-chip{padding:0.28rem 0.58rem;font-size:0.76rem;border-radius:999px;border:1px solid rgba(148,163,184,0.32);background:rgba(30,41,59,0.7);color:#e2e8f0;cursor:pointer;text-align:left;}' +
      '.rh-ai-drawer .ai-chip:hover,.rh-ai-drawer .ai-chip:focus-visible{border-color:#06b6d4;outline:none;}' +
      '.rh-ai-drawer .ai-messages{flex:1 1 auto;min-height:180px;max-height:360px;overflow-y:auto;display:flex;flex-direction:column;gap:0.55rem;padding:0.35rem 0.15rem;}' +
      '.rh-ai-drawer .ai-msg{padding:0.58rem 0.72rem;border-radius:10px;font-size:0.84rem;line-height:1.45;background:rgba(30,41,59,0.75);border:1px solid rgba(148,163,184,0.18);color:#e2e8f0;}' +
      '.rh-ai-drawer .ai-msg-user{align-self:flex-end;background:rgba(6,182,212,0.18);border-color:rgba(6,182,212,0.35);max-width:88%;}' +
      '.rh-ai-drawer .ai-msg-list{margin:0.2rem 0 0.2rem 1.1rem;padding:0;}' +
      '.rh-ai-drawer .ai-msg-p{margin:0.15rem 0;}' +
      '.rh-ai-drawer .ai-chat-form{display:flex;gap:0.45rem;padding-top:0.4rem;border-top:1px solid rgba(148,163,184,0.2);}' +
      '.rh-ai-drawer .ai-chat-form input{flex:1 1 auto;min-width:0;padding:0.48rem 0.65rem;border-radius:8px;border:1px solid rgba(148,163,184,0.35);background:#0f172a;color:#f8fafc;font-size:0.84rem;}' +
      '.rh-ai-drawer .ai-chat-form input:focus-visible{border-color:#22d3ee;outline:none;}' +
      '.rh-ai-drawer .ai-chat-form button[type="submit"]{padding:0.48rem 0.85rem;border-radius:8px;border:1px solid rgba(16,185,129,0.5);background:#0f766e;color:#f8fafc;font-size:0.84rem;font-weight:600;cursor:pointer;}' +
      '@media (prefers-reduced-motion: reduce){.rh-typing-avatar,.ai-typing-mascot,.rh-mascot-eyes,.rh-mascot-spark,.rh-typing-dots span,.ai-typing-dot{animation:none;}.rh-typing-dots span,.ai-typing-dot{opacity:0.85;}}';
    document.head.appendChild(style);
  }

  function createTypingIndicator(label) {
    const safeLabel = escapeHtml(label || 'Digitando');
    const item = document.createElement('div');
    item.className = 'ai-msg ai-msg-bot bot ai-msg-loading rh-mascot-typing';
    item.setAttribute('role', 'status');
    item.setAttribute('aria-live', 'polite');
    item.innerHTML =
      '<span class="rh-typing-avatar ai-typing-mascot">' + getMascotSvg('thinking') + '</span>' +
      '<span class="rh-typing-content ai-typing-wrap">' +
        '<span class="rh-typing-label ai-typing-label">' + safeLabel + '</span>' +
        '<span class="rh-typing-dots ai-typing-dots" aria-hidden="true">' +
          '<span class="ai-typing-dot"></span>' +
          '<span class="ai-typing-dot"></span>' +
          '<span class="ai-typing-dot"></span>' +
        '</span>' +
      '</span>';
    return item;
  }

  function mountMascotBadges() {
    const titleWrap = document.querySelector('#ai-assistant .ai-title-wrap');
    if (titleWrap && !titleWrap.querySelector('.rh-mascot-badge')) {
      const badge = document.createElement('span');
      badge.className = 'rh-mascot-badge';
      badge.setAttribute('aria-hidden', 'true');
      badge.innerHTML = getMascotSvg('idle');
      titleWrap.insertBefore(badge, titleWrap.firstChild);
    }
    const fab = document.getElementById('ai-fab');
    if (fab && !fab.querySelector('.rh-mascot-svg')) {
      fab.classList.add('has-mascot');
      fab.insertAdjacentHTML('afterbegin', getMascotSvg('idle'));
    }
  }

  function ensureLogoLoader() {
    let el = document.getElementById('rh-logo-loader');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'rh-logo-loader';
    el.className = 'rh-logo-loader is-hidden';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('aria-label', 'Carregando RenewHub');
    el.innerHTML = `
      <div class="rh-loader-card">
        <div class="rh-loader-orbit">
          <img src="logo.svg" alt="RenewHub" class="rh-loader-logo" width="138" height="48">
        </div>
        <div class="rh-loader-bar" aria-hidden="true"></div>
        <p class="rh-loader-text">Carregando dados RenewHub...</p>
      </div>
    `;
    document.body.appendChild(el);
    return el;
  }

  const RenewHubLoader = {
    show(text) {
      const el = ensureLogoLoader();
      el.removeAttribute('data-auto-dismiss');
      const label = el.querySelector('.rh-loader-text');
      if (label && text) label.textContent = String(text);
      el.classList.remove('is-hidden');
      el.setAttribute('aria-hidden', 'false');
    },
    hide() {
      const el = document.getElementById('rh-logo-loader');
      if (!el) return;
      el.classList.add('is-hidden');
      el.setAttribute('aria-hidden', 'true');
    }
  };

  window.RenewHubLoader = RenewHubLoader;
  window.RenewHubMascot = { getSvg: getMascotSvg, createTypingIndicator };

  function stripMarkdownForCopy(text) {
    return String(text || '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\r\n/g, '\n')
      .trim();
  }

  async function copyTextToClipboard(text) {
    const value = String(text || '');
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(value);
        return true;
      } catch {
        // Fallback abaixo
      }
    }
    if (typeof document === 'undefined' || !document.body) return false;
    let ta = null;
    try {
      ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      ta.style.pointerEvents = 'none';
      document.body.appendChild(ta);
      if (typeof ta.focus === 'function') ta.focus();
      if (typeof ta.select === 'function') ta.select();
      const ok = typeof document.execCommand === 'function' ? Boolean(document.execCommand('copy')) : false;
      return ok;
    } catch {
      return false;
    } finally {
      if (ta && ta.parentNode) {
        ta.parentNode.removeChild(ta);
      }
    }
  }

  function createCopyButton(rawText) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ai-copy-btn';
    btn.setAttribute('aria-label', 'Copiar resposta');
    btn.textContent = 'Copiar';
    let resetTimer = null;
    btn.addEventListener('click', async () => {
      const clean = stripMarkdownForCopy(rawText);
      const copied = await copyTextToClipboard(clean);
      if (copied) {
        btn.textContent = 'Copiado';
        btn.dataset.copied = 'true';
        if (resetTimer) clearTimeout(resetTimer);
        resetTimer = setTimeout(() => {
          btn.textContent = 'Copiar';
          delete btn.dataset.copied;
          resetTimer = null;
        }, 1500);
      }
    });
    return btn;
  }

  function appendMessage(role, text, meta, isLoading) {
    const box = document.getElementById('ai-messages');
    if (!box) return null;
    const isAssistantRole = role === 'bot' || role === 'assistant' || role === 'model';
    const item = isLoading && isAssistantRole
      ? createTypingIndicator(text)
      : (() => {
          const el = document.createElement('div');
          el.className = `ai-msg ai-msg-${role}${isLoading ? ' ai-msg-loading' : ''}`;
          el.innerHTML = formatSafeMarkdown(text);
          if (isAssistantRole && !isLoading) {
            const footer = document.createElement('div');
            footer.className = 'ai-msg-footer';
            if (meta) {
              const metaEl = document.createElement('span');
              metaEl.className = 'ai-msg-meta';
              metaEl.textContent = String(meta);
              footer.appendChild(metaEl);
            }
            footer.appendChild(createCopyButton(text));
            el.appendChild(footer);
          } else if (meta) {
            const metaEl = document.createElement('span');
            metaEl.className = 'ai-msg-meta';
            metaEl.textContent = String(meta);
            el.appendChild(metaEl);
          }
          return el;
        })();
    box.appendChild(item);
    box.scrollTop = box.scrollHeight;
    return item;
  }

  function pushHistory(role, text) {
    if (role !== 'user' && role !== 'model') return;
    const cleanText = String(text || '').trim().slice(0, 600);
    if (!cleanText) return;
    if (chatHistory.length === 0 && role !== 'user') return;
    const prev = chatHistory[chatHistory.length - 1];
    if (prev && prev.role === role) {
      prev.text = `${prev.text}\n${cleanText}`.slice(0, 600);
    } else {
      chatHistory.push({ role, text: cleanText });
    }
    if (chatHistory.length > AI_CONFIG.maxHistoryMessages) {
      chatHistory = chatHistory.slice(-AI_CONFIG.maxHistoryMessages);
    }
    while (chatHistory.length > 0 && chatHistory[0].role !== 'user') {
      chatHistory.shift();
    }
    saveHistoryToSession();
  }

  async function handleUserPrompt(rawPrompt) {
    const prompt = String(rawPrompt || '').trim();
    if (!prompt) return;

    const input = document.getElementById('ai-chat-input');
    const sendBtn = document.getElementById('ai-send-btn');
    if (input) input.value = '';
    if (sendBtn) sendBtn.disabled = true;

    appendMessage('user', prompt);

    const state = getState();
    const ragChunks = retrieveRelevantChunks(prompt);
    const snapshot = shouldInjectLocationContext(prompt, state, ragChunks)
      ? buildCompactSnapshot(state)
      : null;

    const thinkingStart = Date.now();
    const thinkingEl = appendMessage('bot', 'Digitando', '', true);

    let reply = null;
    let meta = '';

    try {
      // 1. Tenta proxy serverless seguro (/api/ai-chat) primeiro
      reply = await callServerProxy(prompt, snapshot, ragChunks);
      if (reply) {
        meta = 'Gemini · ./api/ai-chat';
      }

      // 2. Se sem proxy, tenta chave dev temporária (sessionStorage) se o usuário informou
      if (!reply) {
        const devKey = getDevSessionKey();
        if (devKey) {
          try {
            reply = await callDevBrowserGemini(prompt, snapshot, ragChunks, devKey);
            meta = 'Gemini (dev)';
          } catch {
            meta = 'Fallback local (erro na chave Gemini)';
          }
        }
      }

      // 3. Fallback local estático (motor técnico RenewHub + orientação para Gemini em temas gerais)
      if (!reply) {
        setModeBadge('Modo local', false);
        reply = generateLocalResponse(prompt, state, ragChunks);
        if (!meta) meta = ragChunks.length ? `Modo local · ${ragChunks.length} ref.` : 'Modo local';
      }

      const elapsed = Date.now() - thinkingStart;
      if (elapsed < 240) {
        await new Promise((r) => setTimeout(r, 240 - elapsed));
      }
    } finally {
      if (thinkingEl && thinkingEl.parentNode) {
        thinkingEl.parentNode.removeChild(thinkingEl);
      }
      if (sendBtn) sendBtn.disabled = false;
    }

    if (reply) {
      appendMessage('bot', reply, meta);
      pushHistory('user', prompt);
      pushHistory('model', reply);
    }
    const box = document.getElementById('ai-messages');
    if (box) box.scrollTop = box.scrollHeight;
  }

  function updateExplainButtonState(state) {
    const btn = document.getElementById('ai-explain-numbers-btn');
    if (!btn) return;
    btn.disabled = !hasDeterministicNumbers(state || getState());
  }

  function handleExplainNumbersClick() {
    const state = getState();
    const chatBox = document.getElementById('ai-messages');
    if (chatBox) {
      const chatPanel = document.getElementById('ai-assistant');
      if (chatPanel && typeof chatPanel.scrollIntoView === 'function') {
        chatPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      handleUserPrompt('Explicar estes números');
      return;
    }

    // Páginas sem chat completo (ex.: biblioteca.html / simulador.html): exibe explicação sanitizada inline
    const btn = document.getElementById('ai-explain-numbers-btn');
    if (!btn || !btn.parentNode) return;
    let out = document.getElementById('ai-explain-output');
    if (!out) {
      out = document.createElement('div');
      out.id = 'ai-explain-output';
      out.className = 'ai-explain-output ai-msg ai-msg-bot';
      out.setAttribute('role', 'status');
      out.setAttribute('aria-live', 'polite');
      btn.parentNode.insertBefore(out, btn.nextSibling);
    }
    out.innerHTML = formatSafeMarkdown(buildExplainNumbersResponse(state));
  }

  const LIBRARY_PAGE_SLUGS = [
    'biblioteca',
    'placas-solares',
    'geradores-eolicos',
    'fios-cabos',
    'inversores-baterias',
    'estruturas-protecoes',
    'componentes-extras',
    'baterias',
    'inversores',
    'estruturas',
    'materiais'
  ];

  function detectCurrentPage() {
    const path = (typeof window !== 'undefined' && window.location && typeof window.location.pathname === 'string')
      ? window.location.pathname.toLowerCase()
      : '';
    if (path.includes('simulador')) return 'simulador';
    if (LIBRARY_PAGE_SLUGS.some((slug) => path.includes(slug))) return 'biblioteca';
    if (typeof document !== 'undefined') {
      if (document.getElementById('sim-panel-select') || document.getElementById('sim-fiob-year') || document.getElementById('res-payback')) {
        return 'simulador';
      }
      if (document.getElementById('benchmarks-heading') || document.getElementById('cats-title') || document.getElementById('kit-bar')) {
        return 'biblioteca';
      }
    }
    return 'home';
  }

  function getContextualPrompts(page, state) {
    if (page === 'simulador') {
      return [
        {
          label: 'Explicar payback/Fio B/sensibilidade',
          prompt: 'Explicar payback/Fio B/sensibilidade'
        },
        {
          label: 'Como melhorar TIR e VPL?',
          prompt: 'Como melhorar TIR e VPL?'
        },
        {
          label: 'Avaliar impacto do Fio B (Lei 14.300)',
          prompt: 'Avaliar impacto do Fio B (Lei 14.300)'
        }
      ];
    }
    if (page === 'biblioteca') {
      return [
        {
          label: 'Comparar eficiência e derating',
          prompt: 'Comparar eficiência e derating'
        },
        {
          label: 'Painel TOPCon vs PERC vs Bifacial',
          prompt: 'Painel TOPCon vs PERC vs Bifacial'
        },
        {
          label: 'Cabo solar 4 mm² vs 6 mm² (NBR 16612)',
          prompt: 'Cabo solar 4 mm² vs 6 mm² (NBR 16612)'
        }
      ];
    }
    // Home (index.html / mapa)
    const st = state || getState();
    const hasLoc = Number.isFinite(st?.lat) && Number.isFinite(st?.lon);
    const shortLoc = hasLoc
      ? (st.locationLabel
          ? String(st.locationLabel).split(',')[0].trim().slice(0, 28)
          : `${st.lat.toFixed(2)}, ${st.lon.toFixed(2)}`)
      : '';
    const mapLabel = shortLoc
      ? `Analisar este ponto do mapa (${shortLoc})`
      : 'Analisar este ponto do mapa';
    const homeChips = [
      {
        label: mapLabel,
        prompt: mapLabel
      }
    ];
    if (extractPinComparison(st)) {
      homeChips.push({
        label: 'Comparar Pin A vs Pin B',
        prompt: 'Comparar Pin A vs Pin B'
      });
    }
    if (extractGeodesicAreaContext(st)) {
      homeChips.push({
        label: 'Explicar área e kWp do mapa',
        prompt: 'Explicar área geodésica e kWp estimado do polígono no mapa'
      });
    }
    homeChips.push(
      {
        label: 'Dimensionar sistema para este local',
        prompt: 'Dimensionar sistema para este local'
      },
      {
        label: 'Alertas meteorológicos 24h',
        prompt: 'Alertas meteorológicos 24h'
      }
    );
    return homeChips;
  }

  function ensureQuickPromptsContainer() {
    if (typeof document === 'undefined') return null;
    let container = document.querySelector('.ai-quick-prompts');
    if (container) return container;
    const messagesBox = document.getElementById('ai-messages');
    if (!messagesBox || !messagesBox.parentNode) return null;
    container = document.createElement('div');
    container.className = 'ai-quick-prompts';
    container.setAttribute('role', 'group');
    container.setAttribute('aria-label', 'Perguntas rápidas');
    messagesBox.parentNode.insertBefore(container, messagesBox);
    return container;
  }

  function renderContextualChips(state) {
    const container = ensureQuickPromptsContainer();
    if (!container) return;
    const page = detectCurrentPage();
    const prompts = getContextualPrompts(page, state || getState());
    const explainBtn = document.getElementById('ai-explain-numbers-btn');

    // Remove chips antigos sem remover o botão "Explicar estes números" nem duplicar
    Array.from(container.querySelectorAll('.ai-chip')).forEach((el) => {
      if (el.id === 'ai-explain-numbers-btn') return;
      if (el.parentNode) el.parentNode.removeChild(el);
    });

    const insertBeforeNode = explainBtn && explainBtn.parentNode === container ? explainBtn : null;
    for (const item of prompts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ai-chip ai-context-chip';
      btn.dataset.prompt = item.prompt;
      btn.dataset.rhContextChip = 'true';
      btn.dataset.page = page;
      btn.dataset.rhBound = 'true';
      btn.textContent = item.label;
      btn.addEventListener('click', () => handleUserPrompt(btn.dataset.prompt || btn.textContent));
      if (insertBeforeNode) {
        container.insertBefore(btn, insertBeforeNode);
      } else {
        container.appendChild(btn);
      }
    }
  }

  function mountClearButton() {
    if (typeof document === 'undefined') return null;
    let clearBtn = document.getElementById('ai-clear-btn');
    if (!clearBtn) {
      const chatRoot = document.getElementById('ai-assistant');
      const headerActions =
        (chatRoot && chatRoot.querySelector('.ai-header-actions')) ||
        document.querySelector('.ai-header-actions') ||
        (chatRoot && chatRoot.querySelector('.ai-card-header')) ||
        document.querySelector('.ai-quick-prompts');
      const messagesBox = document.getElementById('ai-messages');
      if (!headerActions && (!messagesBox || !messagesBox.parentNode)) return null;

      clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.id = 'ai-clear-btn';
      clearBtn.className = 'ai-btn-ghost ai-clear-btn';
      clearBtn.title = 'Limpar conversa';
      clearBtn.setAttribute('aria-label', 'Limpar conversa');
      clearBtn.textContent = 'Limpar conversa';

      if (headerActions) {
        headerActions.appendChild(clearBtn);
      } else {
        messagesBox.parentNode.insertBefore(clearBtn, messagesBox);
      }
    } else {
      clearBtn.setAttribute('aria-label', 'Limpar conversa');
      clearBtn.title = 'Limpar conversa';
      clearBtn.textContent = 'Limpar conversa';
    }

    if (!clearBtn.dataset.rhBound) {
      clearBtn.dataset.rhBound = 'true';
      clearBtn.addEventListener('click', () => resetConversation(true));
    }
    return clearBtn;
  }

  function stripHtmlForMarkdown(text) {
    return String(text || '')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<\/?[a-zA-Z!/?][^>]*>/g, '')
      .replace(/\r\n/g, '\n')
      .trim();
  }

  function buildConversationMarkdown(state) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const st = state || getState();
    const lines = [
      '# RenewHub — Conversa com Assistente Técnico',
      '',
      `- **Data/Hora:** ${dateStr} ${timeStr}`
    ];
    if (st && Number.isFinite(st.lat) && Number.isFinite(st.lon)) {
      const locLabel = stripHtmlForMarkdown(st.locationLabel || `${st.lat.toFixed(3)}, ${st.lon.toFixed(3)}`);
      lines.push(`- **Localização:** ${locLabel} (${st.lat.toFixed(3)}, ${st.lon.toFixed(3)})`);
      const m = st.metrics || {};
      const mParts = [];
      if (readValidMetric(m.ghi) !== null) mParts.push(`GHI ${readValidMetric(m.ghi).toFixed(2)} kWh/m²/dia`);
      if (readValidMetric(m.wind) !== null) mParts.push(`Vento ${readValidMetric(m.wind).toFixed(2)} m/s`);
      if (readValidMetric(m.score) !== null) mParts.push(`Score ${readValidMetric(m.score)}/100`);
      if (mParts.length) lines.push(`- **Métricas:** ${mParts.join(' · ')}`);
    }
    lines.push('', '---', '');
    for (const turn of chatHistory) {
      const heading = turn.role === 'user' ? '### Usuário' : '### Assistente';
      const clean = stripHtmlForMarkdown(turn.text);
      if (!clean) continue;
      lines.push(heading, '', clean, '');
    }
    return { markdown: lines.join('\n').trim() + '\n', dateStr };
  }

  function exportConversationMarkdown(triggerBtn) {
    const btn = triggerBtn || (typeof document !== 'undefined' ? document.getElementById('ai-export-md-btn') : null);
    if (!Array.isArray(chatHistory) || chatHistory.length === 0) {
      if (btn) {
        const prev = btn.textContent || 'Exportar .md';
        btn.textContent = 'Sem mensagens';
        setTimeout(() => { btn.textContent = prev; }, 1600);
      }
      return false;
    }
    let objectUrl = '';
    try {
      const { markdown, dateStr } = buildConversationMarkdown(getState());
      const filename = `renewhub-chat-${dateStr}.md`;
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
      if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function' || typeof document === 'undefined') {
        return false;
      }
      objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      link.rel = 'noopener';
      link.style.display = 'none';
      if (document.body) document.body.appendChild(link);
      link.click();
      if (link.parentNode) link.parentNode.removeChild(link);
      if (btn) {
        btn.dataset.exported = 'true';
        btn.textContent = 'Exportado';
        setTimeout(() => {
          btn.dataset.exported = 'false';
          btn.textContent = 'Exportar .md';
        }, 1600);
      }
      return true;
    } catch {
      return false;
    } finally {
      if (objectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        const urlToRevoke = objectUrl;
        setTimeout(() => {
          try { URL.revokeObjectURL(urlToRevoke); } catch (_) {}
        }, 1000);
      }
    }
  }

  function mountExportMdButton() {
    if (typeof document === 'undefined') return null;
    let exportBtn = document.getElementById('ai-export-md-btn');
    if (!exportBtn) {
      const clearBtn = document.getElementById('ai-clear-btn');
      const chatRoot = document.getElementById('ai-assistant');
      const headerActions =
        (clearBtn && clearBtn.parentNode) ||
        (chatRoot && chatRoot.querySelector('.ai-header-actions')) ||
        document.querySelector('.ai-header-actions') ||
        (chatRoot && chatRoot.querySelector('.ai-card-header')) ||
        document.querySelector('.ai-quick-prompts');
      const messagesBox = document.getElementById('ai-messages');
      if (!headerActions && (!messagesBox || !messagesBox.parentNode)) return null;

      exportBtn = document.createElement('button');
      exportBtn.type = 'button';
      exportBtn.id = 'ai-export-md-btn';
      exportBtn.className = 'ai-btn-ghost ai-export-md-btn';
      exportBtn.title = 'Exportar conversa em Markdown';
      exportBtn.setAttribute('aria-label', 'Exportar conversa em Markdown');
      exportBtn.textContent = 'Exportar .md';

      if (clearBtn && clearBtn.parentNode) {
        clearBtn.parentNode.insertBefore(exportBtn, clearBtn.nextSibling);
      } else if (headerActions) {
        headerActions.appendChild(exportBtn);
      } else {
        messagesBox.parentNode.insertBefore(exportBtn, messagesBox);
      }
    } else {
      exportBtn.setAttribute('aria-label', 'Exportar conversa em Markdown');
      exportBtn.title = 'Exportar conversa em Markdown';
      exportBtn.textContent = 'Exportar .md';
    }

    if (!exportBtn.dataset.rhBound) {
      exportBtn.dataset.rhBound = 'true';
      exportBtn.addEventListener('click', () => exportConversationMarkdown(exportBtn));
    }
    return exportBtn;
  }

  function mountExplainButton() {
    if (document.getElementById('ai-explain-numbers-btn')) {
      updateExplainButtonState(getState());
      return;
    }
    const applyBtn = document.getElementById('ai-apply-size-btn');
    const quickPrompts = document.querySelector('.ai-quick-prompts');
    const fallbackContainer =
      document.getElementById('ai-recs-body') ||
      document.getElementById('calc-results') ||
      document.getElementById('sim-results') ||
      document.querySelector('[data-deterministic-results]');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'ai-explain-numbers-btn';
    btn.className = 'ai-btn-secondary ai-explain-btn';
    btn.textContent = 'Explicar estes números';
    btn.addEventListener('click', handleExplainNumbersClick);

    if (applyBtn && applyBtn.parentNode) {
      applyBtn.parentNode.insertBefore(btn, applyBtn.nextSibling);
    } else if (quickPrompts) {
      btn.className = 'ai-chip ai-explain-btn';
      quickPrompts.appendChild(btn);
    } else if (fallbackContainer && fallbackContainer.parentNode) {
      fallbackContainer.parentNode.insertBefore(btn, fallbackContainer.nextSibling);
    } else {
      return;
    }
    updateExplainButtonState(getState());
  }

  function resetConversation(clearStorage = true) {
    chatHistory = [];
    if (clearStorage) {
      safeSessionRemove(AI_CONFIG.historyStorageKey);
    }
    const box = document.getElementById('ai-messages');
    if (box) box.textContent = '';
    appendMessage('bot', '- Assistente técnico **RenewHub** pronto.\n- Pergunte sobre **qualquer tema** (geral, técnico, código, ciência) ou selecione um ponto no mapa para analisar GHI, vento (10 m / 50 m), kWp e a Biblioteca Técnica.');
  }

  function restoreConversationFromSession() {
    const restored = loadHistoryFromSession();
    if (restored.length === 0) {
      resetConversation(false);
      return;
    }
    chatHistory = restored;
    const box = document.getElementById('ai-messages');
    if (box) box.textContent = '';
    for (const turn of chatHistory) {
      if (turn.role === 'user') {
        appendMessage('user', turn.text);
      } else {
        appendMessage('bot', turn.text, 'Sessão restaurada');
      }
    }
  }

  function handleLocationUpdate(state) {
    renderRecommendations(state);
    updateExplainButtonState(state);
    renderContextualChips(state);
    if (!Number.isFinite(state.lat) || !Number.isFinite(state.lon)) return;

    saveLocationToSession(state);
    const locKey = `${state.lat.toFixed(3)},${state.lon.toFixed(3)}`;
    if (locKey !== lastLocationKey) {
      lastLocationKey = locKey;
      const summary = generateLocalResponse('resumo', state, []);
      appendMessage('bot', summary, 'Leitura automática do ponto');
    }
  }

  function ensureAssistantDom() {
    if (typeof document === 'undefined' || !document.body) return;
    const hasChatRoot = Boolean(document.getElementById('ai-assistant'));
    const hasMessages = Boolean(document.getElementById('ai-messages'));

    if (!hasChatRoot && !hasMessages) {
      let drawer = document.getElementById('ai-drawer');
      if (!drawer) {
        drawer = document.createElement('aside');
        drawer.id = 'ai-drawer';
        drawer.className = 'rh-ai-drawer hidden';
        drawer.setAttribute('role', 'dialog');
        drawer.setAttribute('aria-label', 'Consultor técnico RenewHub');
        drawer.setAttribute('aria-hidden', 'true');
        if (drawer.dataset) drawer.dataset.rhAutoInjected = 'true';

        const section = document.createElement('section');
        section.id = 'ai-assistant';
        section.className = 'ai-card ai-chat-panel rh-ai-drawer-panel';
        section.setAttribute('aria-label', 'Consultor técnico RenewHub');

        const header = document.createElement('div');
        header.className = 'ai-card-header';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'ai-title-wrap';
        const title = document.createElement('h3');
        title.className = 'ai-title';
        title.textContent = 'Consultor Técnico';
        const modeBadge = document.createElement('span');
        modeBadge.id = 'ai-mode-badge';
        modeBadge.className = 'ai-mode-badge';
        modeBadge.textContent = 'Modo local';
        titleWrap.appendChild(title);
        titleWrap.appendChild(modeBadge);

        const headerActions = document.createElement('div');
        headerActions.className = 'ai-header-actions';
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.id = 'ai-close-btn';
        closeBtn.className = 'ai-close-btn';
        closeBtn.title = 'Fechar consultor técnico (Esc)';
        closeBtn.setAttribute('aria-label', 'Fechar consultor técnico');
        closeBtn.textContent = '×';
        headerActions.appendChild(closeBtn);

        header.appendChild(titleWrap);
        header.appendChild(headerActions);

        const quickPrompts = document.createElement('div');
        quickPrompts.className = 'ai-quick-prompts';
        quickPrompts.setAttribute('role', 'group');
        quickPrompts.setAttribute('aria-label', 'Perguntas rápidas');

        const messages = document.createElement('div');
        messages.id = 'ai-messages';
        messages.className = 'ai-messages';
        messages.setAttribute('role', 'log');
        messages.setAttribute('aria-live', 'polite');
        messages.setAttribute('aria-relevant', 'additions text');

        const form = document.createElement('form');
        form.id = 'ai-chat-form';
        form.className = 'ai-chat-form';

        const input = document.createElement('input');
        input.type = 'text';
        input.id = 'ai-chat-input';
        input.setAttribute('aria-label', 'Mensagem para o consultor técnico');
        input.placeholder = 'Dúvidas sobre energia, simulador, biblioteca ou qualquer tema...';
        input.autocomplete = 'off';

        const sendBtn = document.createElement('button');
        sendBtn.type = 'submit';
        sendBtn.id = 'ai-send-btn';
        sendBtn.textContent = 'Enviar';

        form.appendChild(input);
        form.appendChild(sendBtn);

        section.appendChild(header);
        section.appendChild(quickPrompts);
        section.appendChild(messages);
        section.appendChild(form);
        drawer.appendChild(section);
        document.body.appendChild(drawer);
      }
    }

    if (!document.getElementById('ai-fab')) {
      const fab = document.createElement('button');
      fab.type = 'button';
      fab.id = 'ai-fab';
      fab.className = 'ai-fab rh-ai-fab-auto';
      fab.title = 'Abrir consultor técnico (Alt+I)';
      fab.setAttribute('aria-label', 'Abrir consultor técnico (Alt+I)');
      fab.setAttribute('aria-expanded', 'false');
      fab.setAttribute('aria-keyshortcuts', 'Alt+I');
      const targetDrawer = document.getElementById('ai-drawer') || document.getElementById('results-panel') || document.getElementById('ai-assistant');
      if (targetDrawer && targetDrawer.id) fab.setAttribute('aria-controls', targetDrawer.id);
      if (fab.dataset) fab.dataset.rhAutoInjected = 'true';
      const labelSpan = document.createElement('span');
      labelSpan.textContent = 'Consultor';
      fab.appendChild(labelSpan);
      document.body.appendChild(fab);
    }
  }

  function initAssistant() {
    injectMascotStyles();
    ensureAssistantDom();
    mountMascotBadges();
    const initialLoader = document.getElementById('rh-logo-loader');
    if (initialLoader && initialLoader.getAttribute('data-auto-dismiss') === 'true') {
      setTimeout(() => RenewHubLoader.hide(), 360);
    }
    restoredLocationState = loadLocationFromSession();
    if (restoredLocationState) {
      lastLocationKey = `${restoredLocationState.lat.toFixed(3)},${restoredLocationState.lon.toFixed(3)}`;
    }
    restoreConversationFromSession();
    renderContextualChips(getState());
    mountExplainButton();
    mountClearButton();
    mountExportMdButton();
    if (restoredLocationState) {
      renderRecommendations(getState());
      updateExplainButtonState(getState());
    }
    if (getDevSessionKey()) setModeBadge('Gemini (dev)', true);

    const form = document.getElementById('ai-chat-form') || document.getElementById('ai-form');
    const input = document.getElementById('ai-chat-input') || document.getElementById('ai-input');
    if (form && input && !(form.dataset && form.dataset.rhSubmitBound)) {
      if (form.dataset) form.dataset.rhSubmitBound = 'true';
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        handleUserPrompt(input.value);
      });
    }

    document.querySelectorAll('.ai-chip').forEach((btn) => {
      if (btn.id === 'ai-explain-numbers-btn' || btn.dataset.rhBound) return;
      btn.dataset.rhBound = 'true';
      btn.addEventListener('click', () => handleUserPrompt(btn.dataset.prompt || btn.textContent));
    });

    const settingsToggle = document.getElementById('ai-settings-toggle');
    const settingsPanel = document.getElementById('ai-settings-panel');
    if (settingsToggle && settingsPanel) {
      settingsToggle.addEventListener('click', () => settingsPanel.classList.toggle('hidden'));
    }

    const saveKeyBtn = document.getElementById('ai-save-key-btn');
    const removeKeyBtn = document.getElementById('ai-remove-key-btn');
    const keyInput = document.getElementById('ai-api-key-input');
    if (saveKeyBtn && keyInput) {
      saveKeyBtn.addEventListener('click', () => {
        const key = keyInput.value.trim();
        if (!key) return;
        try { sessionStorage.setItem(AI_CONFIG.sessionKeyName, key); } catch {}
        keyInput.value = '';
        setModeBadge('Gemini (dev)', true);
        if (settingsPanel) settingsPanel.classList.add('hidden');
        appendMessage('bot', '- Chave Gemini temporária ativada nesta sessão (`sessionStorage`).');
      });
    }
    if (removeKeyBtn) {
      removeKeyBtn.addEventListener('click', () => {
        try { sessionStorage.removeItem(AI_CONFIG.sessionKeyName); } catch {}
        setModeBadge('Modo local', false);
        appendMessage('bot', '- Chave temporária removida. Modo local restaurado.');
      });
    }

    const consumptionEl = document.getElementById('ai-monthly-consumption');
    if (consumptionEl) {
      consumptionEl.addEventListener('input', () => renderRecommendations(getState()));
    }

    const applyBtn = document.getElementById('ai-apply-size-btn');
    if (applyBtn) {
      applyBtn.addEventListener('click', () => {
        if (!lastSuggestedKwp || !window.RenewHubContext) return;
        if (window.RenewHubContext.applySystemSize(lastSuggestedKwp)) {
          const prev = applyBtn.textContent;
          applyBtn.textContent = 'Aplicado';
          setTimeout(() => { applyBtn.textContent = prev; }, 1400);
        }
      });
    }

    setupDrawerAccessibility();

    if (!window.__rhAiEventsBound) {
      window.__rhAiEventsBound = true;
      window.addEventListener('renewhub:data-updated', (e) => handleLocationUpdate(e.detail || getState()));
      window.addEventListener('renewhub:compare-updated', (e) => {
        const st = e.detail || getState();
        updateExplainButtonState(st);
        renderContextualChips(st);
      });
      window.addEventListener('renewhub:area-updated', (e) => {
        const st = e.detail || getState();
        updateExplainButtonState(st);
        renderContextualChips(st);
      });
      window.addEventListener('renewhub:calc-updated', (e) => {
        const st = e.detail || getState();
        renderRecommendations(st);
        updateExplainButtonState(st);
        saveLocationToSession(st);
      });
    }
  }

  function getDrawerElements() {
    if (typeof document === 'undefined') {
      return { fab: null, drawer: null, chatEl: null, messagesEl: null, inputEl: null };
    }
    const fab = document.getElementById('ai-fab') ||
      (document.querySelector ? document.querySelector('[data-ai-fab], .ai-fab') : null);
    const explicitDrawer = document.getElementById('ai-drawer') ||
      document.getElementById('results-panel') ||
      document.getElementById('ai-panel') ||
      (document.querySelector ? document.querySelector('[data-ai-drawer]') : null);
    const chatEl = document.getElementById('ai-assistant');
    const drawer = explicitDrawer || (fab && chatEl ? chatEl : null);
    const messagesEl = document.getElementById('ai-messages');
    const inputEl = document.getElementById('ai-chat-input') || document.getElementById('ai-input');
    return { fab, drawer, chatEl: chatEl || drawer, messagesEl, inputEl };
  }

  function isDrawerOpen(drawer) {
    if (!drawer) return false;
    if (drawer.classList && (drawer.classList.contains('hidden') || drawer.classList.contains('is-hidden'))) return false;
    if (drawer.hidden === true) return false;
    if (typeof drawer.getAttribute === 'function' && drawer.getAttribute('aria-hidden') === 'true') return false;
    return true;
  }

  function isElementHiddenInContainer(el, container) {
    let cur = el;
    while (cur && cur !== container) {
      if (cur.hidden === true) return true;
      if (cur.classList && (cur.classList.contains('hidden') || cur.classList.contains('is-hidden'))) return true;
      if (typeof cur.getAttribute === 'function' && cur.getAttribute('aria-hidden') === 'true') return true;
      cur = cur.parentNode;
    }
    return false;
  }

  function getFocusableElements(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return [];
    const selector = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
    const nodes = Array.from(container.querySelectorAll(selector));
    return nodes.filter((el) => !el.disabled && !isElementHiddenInContainer(el, container));
  }

  function syncDrawerAriaState() {
    const { fab, drawer, messagesEl } = getDrawerElements();
    if (messagesEl) {
      messagesEl.setAttribute('aria-live', 'polite');
      messagesEl.setAttribute('aria-relevant', 'additions text');
      if (!messagesEl.getAttribute('role')) messagesEl.setAttribute('role', 'log');
    }
    if (drawer) {
      if (!drawer.getAttribute('role')) drawer.setAttribute('role', 'dialog');
      if (!drawer.getAttribute('aria-label') && !drawer.getAttribute('aria-labelledby')) {
        drawer.setAttribute('aria-label', 'Consultor técnico RenewHub');
      }
      const open = isDrawerOpen(drawer);
      drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
      if (fab) {
        if (drawer.id) fab.setAttribute('aria-controls', drawer.id);
        fab.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (!fab.getAttribute('aria-label')) fab.setAttribute('aria-label', 'Abrir consultor técnico (Alt+I)');
        fab.setAttribute('aria-keyshortcuts', 'Alt+I');
      }
    } else if (fab) {
      fab.setAttribute('aria-expanded', 'false');
      if (!fab.getAttribute('aria-label')) fab.setAttribute('aria-label', 'Abrir consultor técnico (Alt+I)');
      fab.setAttribute('aria-keyshortcuts', 'Alt+I');
    }
  }

  function focusDrawerControl(drawer, inputEl) {
    if (inputEl && !inputEl.disabled && !isElementHiddenInContainer(inputEl, drawer) && typeof inputEl.focus === 'function') {
      inputEl.focus();
      return;
    }
    const focusables = getFocusableElements(drawer);
    if (focusables.length > 0 && typeof focusables[0].focus === 'function') {
      focusables[0].focus();
      return;
    }
    if (drawer && typeof drawer.focus === 'function') {
      if (drawer.getAttribute && !drawer.getAttribute('tabindex')) drawer.setAttribute('tabindex', '-1');
      drawer.focus();
    }
  }

  function openAiDrawer(options = {}) {
    const { fab, drawer, chatEl, inputEl } = getDrawerElements();
    if (!drawer) return false;
    if (drawer.classList) {
      drawer.classList.remove('hidden');
      drawer.classList.remove('is-hidden');
    }
    drawer.hidden = false;
    drawer.setAttribute('aria-hidden', 'false');
    if (fab) fab.setAttribute('aria-expanded', 'true');
    if (options.scroll !== false && chatEl && typeof chatEl.scrollIntoView === 'function') {
      chatEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    focusDrawerControl(drawer, inputEl);
    return true;
  }

  function closeAiDrawer(options = {}) {
    const { fab, drawer } = getDrawerElements();
    if (!drawer) return false;
    if (options.restoreFocus !== false && fab && typeof fab.focus === 'function') {
      fab.focus();
    }
    if (drawer.classList) {
      drawer.classList.add('hidden');
      drawer.classList.remove('open');
      drawer.classList.remove('is-open');
    }
    drawer.setAttribute('aria-hidden', 'true');
    if (fab) fab.setAttribute('aria-expanded', 'false');
    return true;
  }

  function toggleAiDrawer() {
    const { drawer } = getDrawerElements();
    if (!drawer) return false;
    return isDrawerOpen(drawer)
      ? closeAiDrawer({ restoreFocus: true })
      : openAiDrawer({ scroll: true });
  }

  function setupDrawerAccessibility() {
    syncDrawerAriaState();
    const { fab, drawer } = getDrawerElements();

    if (fab && !(fab.dataset && fab.dataset.rhA11yBound)) {
      if (fab.dataset) fab.dataset.rhA11yBound = 'true';
      fab.addEventListener('click', () => {
        toggleAiDrawer();
      });
    }

    if (drawer && typeof drawer.querySelectorAll === 'function') {
      drawer.querySelectorAll('#ai-close-btn, #close-panel-btn, [data-ai-close], .ai-close-btn').forEach((closeBtn) => {
        if (closeBtn.dataset && closeBtn.dataset.rhA11yCloseBound) return;
        if (closeBtn.dataset) closeBtn.dataset.rhA11yCloseBound = 'true';
        closeBtn.addEventListener('click', () => closeAiDrawer({ restoreFocus: true }));
      });
    }

    if (typeof document !== 'undefined' && !window.__rhAiKeydownBound) {
      window.__rhAiKeydownBound = true;
      document.addEventListener('keydown', (e) => {
        if (!e) return;
        const { drawer: liveDrawer } = getDrawerElements();
        if (!liveDrawer) return;

        // Atalho Alt+I (ignora AltGr = Ctrl+Alt e Meta+Alt)
        const isAltI = Boolean(
          e.altKey && !e.ctrlKey && !e.metaKey &&
          (e.key === 'i' || e.key === 'I' || e.code === 'KeyI')
        );
        if (isAltI) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          toggleAiDrawer();
          return;
        }

        // Escape fecha o drawer aberto e restaura o foco ao FAB
        if (e.key === 'Escape' && isDrawerOpen(liveDrawer)) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          closeAiDrawer({ restoreFocus: true });
          return;
        }

        // Navegação limpa de foco por Tab/Shift+Tab dentro do drawer aberto
        if (e.key === 'Tab' && isDrawerOpen(liveDrawer)) {
          const active = document.activeElement;
          const inside = active && typeof liveDrawer.contains === 'function' && liveDrawer.contains(active);
          if (!inside) return;
          const focusables = getFocusableElements(liveDrawer);
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && active === first) {
            if (typeof e.preventDefault === 'function') e.preventDefault();
            if (typeof last.focus === 'function') last.focus();
          } else if (!e.shiftKey && active === last) {
            if (typeof e.preventDefault === 'function') e.preventDefault();
            if (typeof first.focus === 'function') first.focus();
          }
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', initAssistant);
})();
