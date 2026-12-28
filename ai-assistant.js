// RenewHub AI Assistant — Assistente técnico geral integrado ao RenewHub + RAG seletivo por relevância
// Segurança: em produção usa o proxy /api/ai-chat (process.env.GEMINI_API_KEY no servidor).
// Sem backend (ex.: GitHub Pages), opera localmente para dados NASA POWER/Open-Meteo e Biblioteca Técnica.

(function () {
  const AI_CONFIG = {
    proxyEndpoint: '/api/ai-chat',
    geminiModel: 'gemini-2.0-flash',
    geminiEndpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    sessionKeyName: 'renewhub_dev_gemini_key', // Apenas sessionStorage (opcional/dev)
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
    'biblioteca', 'catalogo', 'simulador', 'simulacao', 'material', 'materiais'
  ]);

  let chatHistory = []; // Memória de janela deslizante (máx 6 mensagens)
  let lastLocationKey = '';
  let lastSuggestedKwp = null;
  let proxyAvailable = null; // null = ainda não testado, true/false = cacheado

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

  // RAG local enxuto com filtro estrito por limiar de relevância
  function retrieveRelevantChunks(query) {
    const qTokens = tokenize(query);
    if (qTokens.length === 0) return [];
    const qSet = new Set(qTokens);

    const scored = RENEWHUB_KB.map((chunk) => {
      const tagSet = new Set(chunk.tags);
      const contentTokens = new Set(tokenize(chunk.title + ' ' + chunk.content));
      let hits = 0;
      for (const tok of qSet) {
        if (tagSet.has(tok)) hits += 1.5;
        else if (contentTokens.has(tok)) hits += 0.8;
      }
      const denom = Math.max(2, Math.min(qSet.size, 5));
      const score = hits / denom;
      return { id: chunk.id, title: chunk.title, content: chunk.content, score };
    });

    return scored
      .filter((c) => c.score >= AI_CONFIG.ragMinScore)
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
    if (!hasLocation) return false;
    if (isRenewHubQuery(query, ragChunks)) return true;
    // Referência implícita ao ponto selecionado no mapa (ex.: "esse lugar é bom?")
    return /\b(esse|este|essa|esta|aqui|daqui|ponto|lugar|local|regiao|cidade)\b/.test(normalizeText(query));
  }

  function getState() {
    if (window.RenewHubContext && typeof window.RenewHubContext.getState === 'function') {
      return window.RenewHubContext.getState();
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
    return snapshot;
  }

  function extractMonthlyKwhFromQuery(query) {
    const m = query.match(/(\d+(?:[.,]\d+)?)\s*kwh/i);
    if (!m) return null;
    const val = parseFloat(m[1].replace(',', '.'));
    return Number.isFinite(val) && val >= 30 && val <= 100000 ? val : null;
  }

  function buildLibraryResponseFromChunks(ragChunks, hasLocation) {
    const libIds = new Set(['panels-tech', 'wind-turbines', 'solar-cables', 'inverters-batteries']);
    const relevant = (ragChunks || []).filter((c) => libIds.has(c.id));
    if (relevant.length === 0) return null;
    const bullets = relevant.map((c) => `- **${c.title}:** ${c.content}`);
    if (!hasLocation) {
      bullets.push('- Selecione um ponto no mapa para cruzar essas especificações com GHI e vento locais.');
    }
    return bullets.join('\n');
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

    if (/^(oi|ola|bom dia|boa tarde|boa noite|ajuda|help)\b/.test(q.trim())) {
      return [
        '- Olá! Sou o assistente técnico integrado ao **RenewHub**.',
        '- Com o Gemini ativo (`/api/ai-chat` ou **API**), respondo a **qualquer pergunta** (temas gerais, código, engenharia, ciência ou negócios).',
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

    const asksPanelsTech = /\b(perc|topcon|bifacial|albedo)\b/.test(q) ||
      (/\b(placa|placas|painel|paineis|modulo|modulos)\b/.test(q) && /\b(tipo|tipos|melhor|diferenca|compar|eficiencia|tecnologia|biblioteca|material)\b/.test(q));
    const asksCables = /\b(cabo|cabos|fio|fios|bitola|bitolas|queda|tensao|16612|isolacao|uv)\b/.test(q) || /\b(4|6|10)\s*mm[²2]?\b/.test(q);
    const asksInverterBattery = /\b(inversor|inversores|microinversor|microinversores|string|overload|fdi|bateria|baterias|lfp|lifepo4|litio|chumbo|backup|off[\s-]*grid)\b/.test(q);
    const asksLibraryGeneral = /\b(biblioteca|catalogo|materiais)\b/.test(q);
    const asksWind = /vento|eolic|hibrid|turbina|aerogerador|cut[\s-]*in|ws50m|50m|rugosidade/.test(q);

    // Biblioteca Técnica (funciona com ou sem ponto selecionado no mapa)
    if (asksPanelsTech || asksCables || asksInverterBattery || (asksLibraryGeneral && !hasLocation)) {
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
          ragChunks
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

  function appendMessage(role, text, meta, isLoading) {
    const box = document.getElementById('ai-messages');
    if (!box) return null;
    const item = isLoading && role === 'bot'
      ? createTypingIndicator(text)
      : (() => {
          const el = document.createElement('div');
          el.className = `ai-msg ai-msg-${role}${isLoading ? ' ai-msg-loading' : ''}`;
          el.innerHTML = formatSafeMarkdown(text) + (meta ? `<span class="ai-msg-meta">${escapeHtml(meta)}</span>` : '');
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
        meta = 'Gemini · /api/ai-chat';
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

  function resetConversation() {
    chatHistory = [];
    const box = document.getElementById('ai-messages');
    if (box) box.innerHTML = '';
    appendMessage('bot', '- Assistente técnico **RenewHub** pronto.\n- Pergunte sobre **qualquer tema** (geral, técnico, código, ciência) ou selecione um ponto no mapa para analisar GHI, vento (10 m / 50 m), kWp e a Biblioteca Técnica.');
  }

  function handleLocationUpdate(state) {
    renderRecommendations(state);
    if (!Number.isFinite(state.lat) || !Number.isFinite(state.lon)) return;

    const locKey = `${state.lat.toFixed(3)},${state.lon.toFixed(3)}`;
    if (locKey !== lastLocationKey) {
      lastLocationKey = locKey;
      const summary = generateLocalResponse('resumo', state, []);
      appendMessage('bot', summary, 'Leitura automática do ponto');
    }
  }

  function initAssistant() {
    injectMascotStyles();
    mountMascotBadges();
    const initialLoader = document.getElementById('rh-logo-loader');
    if (initialLoader && initialLoader.getAttribute('data-auto-dismiss') === 'true') {
      setTimeout(() => RenewHubLoader.hide(), 360);
    }
    resetConversation();
    if (getDevSessionKey()) setModeBadge('Gemini (dev)', true);

    const form = document.getElementById('ai-chat-form');
    const input = document.getElementById('ai-chat-input');
    if (form && input) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        handleUserPrompt(input.value);
      });
    }

    document.querySelectorAll('.ai-chip').forEach((btn) => {
      btn.addEventListener('click', () => handleUserPrompt(btn.dataset.prompt || btn.textContent));
    });

    const clearBtn = document.getElementById('ai-clear-btn');
    if (clearBtn) clearBtn.addEventListener('click', resetConversation);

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

    const fab = document.getElementById('ai-fab');
    if (fab) {
      fab.addEventListener('click', () => {
        const panel = document.getElementById('results-panel');
        if (panel) panel.classList.remove('hidden');
        const chatEl = document.getElementById('ai-assistant');
        if (chatEl) chatEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (input) setTimeout(() => input.focus(), 250);
      });
    }

    window.addEventListener('renewhub:data-updated', (e) => handleLocationUpdate(e.detail || getState()));
    window.addEventListener('renewhub:calc-updated', (e) => renderRecommendations(e.detail || getState()));
  }

  document.addEventListener('DOMContentLoaded', initAssistant);
})();
