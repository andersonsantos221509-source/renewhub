// RenewHub AI Assistant — Leitura técnica automática, RAG local com limiar de relevância e Consultor técnico
// Segurança: em produção usa o proxy /api/ai-chat (process.env.GEMINI_API_KEY no servidor).
// Sem backend (ex.: GitHub Pages), opera 100% localmente via motor de regras + RAG restrito ao RenewHub.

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
    'Você é o Consultor Técnico exclusivo do RenewHub.',
    'Escopo estrito: responda SOMENTE sobre RenewHub, energia solar/eólica, dados NASA POWER (GHI, WS10M), previsão Open-Meteo, coordenadas do mapa, dimensionamento (kWp), calculadora (economia, payback, CO2) e otimizações técnicas.',
    'Fora do escopo: recuse educadamente em 1 frase em português e redirecione para análises renováveis no RenewHub.',
    'Formato obrigatório: português do Brasil, bullets curtos (- ), números diretos com unidades, baseados apenas nos dados fornecidos, zero enrolação.'
  ].join(' ');

  // Base de conhecimento enxuta restrita ao RenewHub (Local RAG)
  const RENEWHUB_KB = [
    {
      id: 'overview',
      title: 'Sobre o RenewHub',
      tags: ['renewhub', 'site', 'plataforma', 'como', 'usar', 'mapa', 'funcionalidades', 'ajuda', 'exportar', 'csv'],
      content: 'O RenewHub avalia potencial solar e eólico via clique no mapa ou busca por cidade, exibindo GHI, vento, score (0-100), previsão 24h, calculadora de payback/CO2, gráfico 15d e exportação CSV.'
    },
    {
      id: 'nasa-power',
      title: 'Dados NASA POWER',
      tags: ['nasa', 'power', 'satelite', 'ghi', 'irradiacao', 'solar', 'vento', 'ws10m', '999', 'historico', '30'],
      content: 'NASA POWER fornece média dos últimos 30 dias de GHI (ALLSKY_SFC_SW_DWN, kWh/m²/dia) e vento a 10m (WS10M, m/s). Valores -999 são filtrados automaticamente.'
    },
    {
      id: 'open-meteo',
      title: 'Previsão Open-Meteo 24h',
      tags: ['open', 'meteo', 'previsao', '24h', 'clima', 'nuvens', 'temperatura', 'calor', 'radiacao', 'tempo'],
      content: 'Open-Meteo fornece radiação de ondas curtas (kWh/m²) e temperatura (2m) das próximas 24h. Calor acima de 32°C reduz eficiência FV em ~0,35%-0,45%/°C acima de 25°C.'
    },
    {
      id: 'score',
      title: 'Score de Adequação',
      tags: ['score', 'nota', 'adequacao', 'pontuacao', 'classificacao', 'avaliacao'],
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
      tags: ['tamanho', 'sistema', 'kwp', 'potencia', 'dimensionar', 'dimensionamento', 'consumo', 'kwh', 'mes', 'paineis', 'modulos', 'placa'],
      content: 'kWp sugerido = consumo mensal / (rendimento específico anual / 12), arredondado em passos de 0,5 kWp com PR 85%. Referência de módulo: ~550 Wp por painel.'
    },
    {
      id: 'optimization',
      title: 'Inclinação e Orientação',
      tags: ['otimizacao', 'otimizacoes', 'inclinacao', 'angulo', 'orientacao', 'norte', 'sul', 'hemisferio', 'telhado', 'eficiencia', 'ventilacao'],
      content: 'Inclinação anual ideal ≈ |latitude| (mín. 10° para autolimpeza). Hemisfério Sul: orientar para o Norte verdadeiro; Hemisfério Norte: Sul verdadeiro.'
    },
    {
      id: 'wind-hybrid',
      title: 'Viabilidade Eólica e Híbrido',
      tags: ['eolico', 'eolica', 'vento', 'turbina', 'aerogerador', 'hibrido', 'microeolica', 'torre', 'cutin'],
      content: 'Cut-in típico de microturbinas: ~3-4 m/s. A 10m: <3,5 m/s baixa viabilidade; 3,5-5,0 m/s microeólica complementar em torre >15m; >=5,0 m/s bom potencial para híbrido solar+eólico.'
    }
  ];

  const DOMAIN_KEYWORDS = new Set([
    'renewhub', 'solar', 'eolico', 'eolica', 'vento', 'ghi', 'irradiacao', 'radiacao',
    'nasa', 'power', 'open', 'meteo', 'satelite', 'previsao', 'score', 'potencial',
    'sistema', 'kwp', 'kwh', 'potencia', 'consumo', 'dimensionar', 'dimensionamento', 'painel',
    'paineis', 'modulo', 'modulos', 'placa', 'placas', 'inversor', 'bateria', 'rendimento',
    'calculadora', 'economia', 'payback', 'retorno', 'custo', 'capex', 'tarifa', 'co2', 'carbono',
    'capacidade', 'inclinacao', 'angulo', 'orientacao', 'norte', 'sul', 'hemisferio',
    'otimizacao', 'otimizacoes', 'eficiencia', 'temperatura', 'calor', 'ventilacao',
    'mapa', 'local', 'cidade', 'coordenada', 'coordenadas', 'latitude', 'longitude',
    'hibrido', 'turbina', 'aerogerador', 'energia', 'renovavel', 'renovaveis',
    'geracao', 'producao', 'csv', 'exportar', 'api', 'chave', 'gemini', 'resumo', 'analise', 'analisar'
  ]);

  const OFF_TOPIC_REPLY = [
    '- Sou exclusivo do **RenewHub**: respondo apenas sobre potencial solar/eólico, NASA POWER, Open-Meteo, dimensionamento (kWp), calculadora e otimizações.',
    '- Selecione um ponto no mapa ou pergunte sobre irradiação, vento, payback ou inclinação.'
  ].join('\n');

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

  function tokenize(str) {
    return normalizeText(str)
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2);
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

  function isOnTopic(query, ragChunks) {
    if (ragChunks.length > 0) return true;
    const tokens = tokenize(query);
    if (tokens.some((t) => DOMAIN_KEYWORDS.has(t))) return true;
    if (/\b\d+\s*(kwh|kwp|w|m\/s|r\$)\b/i.test(query)) return true;
    if (/^(oi|ola|olá|bom dia|boa tarde|boa noite|ajuda|help|resumo|status)\b/i.test(query.trim())) return true;
    return false;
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
    if (ghi === null || ghi === undefined || !Number.isFinite(ghi)) return { label: 'Indisponível', level: 'muted' };
    if (ghi >= 5.5) return { label: 'Excelente', level: 'good' };
    if (ghi >= 4.5) return { label: 'Bom', level: 'cyan' };
    if (ghi >= 3.5) return { label: 'Moderado', level: 'warn' };
    return { label: 'Baixo', level: 'muted' };
  }

  function rateWind(wind) {
    if (wind === null || wind === undefined || !Number.isFinite(wind)) return { label: 'Indisponível', level: 'muted' };
    if (wind >= 6.5) return { label: 'Alto', level: 'good' };
    if (wind >= 5.0) return { label: 'Bom', level: 'cyan' };
    if (wind >= 3.5) return { label: 'Moderado', level: 'warn' };
    return { label: 'Baixo', level: 'muted' };
  }

  function computeRecommendations(state, consumptionOverride) {
    const m = state.metrics || {};
    const hasLocation = Number.isFinite(state.lat) && Number.isFinite(state.lon);
    const solarRating = rateSolar(m.ghi);
    const windRating = rateWind(m.wind);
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

    if (Number.isFinite(m.wind)) {
      if (m.wind >= 5.0) {
        tips.push(`Vento **${m.wind.toFixed(1)} m/s** a 10 m (acima do cut-in ~3–4 m/s): viável para sistema híbrido solar + eólico.`);
      } else if (m.wind >= 3.5) {
        tips.push(`Vento **${m.wind.toFixed(1)} m/s** a 10 m (próximo ao cut-in ~3–4 m/s): microeólica apenas complementar em torre >15 m.`);
      } else {
        tips.push(`Vento **${m.wind.toFixed(1)} m/s** a 10 m (abaixo do cut-in típico ~3–4 m/s): priorize fotovoltaico puro.`);
      }
    }

    if (Number.isFinite(m.forecastGhi24h) && Number.isFinite(m.ghi) && m.ghi > 0) {
      const diffPct = Math.round(((m.forecastGhi24h - m.ghi) / m.ghi) * 100);
      if (diffPct >= 10) {
        tips.push(`Previsão 24h (Open-Meteo): **${m.forecastGhi24h.toFixed(2)} kWh/m²** (+${diffPct}% vs média 30d).`);
      } else if (diffPct <= -15) {
        tips.push(`Previsão 24h (Open-Meteo): **${m.forecastGhi24h.toFixed(2)} kWh/m²** (${diffPct}% vs média 30d, nebulosidade).`);
      } else {
        tips.push(`Previsão 24h (Open-Meteo): **${m.forecastGhi24h.toFixed(2)} kWh/m²** (na média histórica).`);
      }
    }

    if (Number.isFinite(m.forecastMaxTemp24h) && m.forecastMaxTemp24h >= 32) {
      tips.push(`Pico térmico de **${m.forecastMaxTemp24h}°C** em 24h: garanta ventilação sob os módulos (perda ~0,4%/°C acima de 25°C).`);
    }

    if (m.nasaError || (hasLocation && !Number.isFinite(m.ghi))) {
      tips.push('Dados NASA POWER indisponíveis neste ponto (-999/erro). Selecione um ponto próximo em terra firme.');
    }

    return {
      hasLocation,
      solarRating,
      windRating,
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
    return {
      local: state.locationLabel || (Number.isFinite(state.lat) ? `${state.lat.toFixed(3)}, ${state.lon.toFixed(3)}` : 'nenhum'),
      lat: Number.isFinite(state.lat) ? Number(state.lat.toFixed(3)) : null,
      lon: Number.isFinite(state.lon) ? Number(state.lon.toFixed(3)) : null,
      ghi30d: m.ghi ?? null,
      ghiMin: m.ghiMin ?? null,
      ghiMax: m.ghiMax ?? null,
      vento10m: m.wind ?? null,
      rendimentoAnualKwhKwp: m.solarPotential ?? null,
      rendimentoMensalKwhKwp: rec.specificYieldMonthly,
      prAssumidoPct: AI_CONFIG.assumedPrPercent,
      score: m.score ?? null,
      prevGhi24h: Number.isFinite(m.forecastGhi24h) ? Number(m.forecastGhi24h.toFixed(2)) : null,
      prevTempMax24h: m.forecastMaxTemp24h ?? null,
      sugestaoKwp: rec.suggestedKwp,
      consumoRefKwhMes: rec.targetConsumption,
      calcAtual: state.calc ? {
        kwp: state.calc.size,
        economiaAnual: Math.round(state.calc.annualSavings),
        paybackAnos: state.calc.payback ? Number(state.calc.payback.toFixed(1)) : null,
        co2TonAno: Number(state.calc.co2SavingsTons.toFixed(2))
      } : null
    };
  }

  function extractMonthlyKwhFromQuery(query) {
    const m = query.match(/(\d+(?:[.,]\d+)?)\s*kwh/i);
    if (!m) return null;
    const val = parseFloat(m[1].replace(',', '.'));
    return Number.isFinite(val) && val >= 30 && val <= 100000 ? val : null;
  }

  function generateLocalResponse(query, state, ragChunks) {
    if (!isOnTopic(query, ragChunks)) {
      return OFF_TOPIC_REPLY;
    }

    const q = normalizeText(query);
    const m = state.metrics || {};
    const hasLocation = Number.isFinite(state.lat) && Number.isFinite(state.lon);

    if (/\b(api|chave|gemini)\b/.test(q)) {
      return [
        '- Em produção (Vercel/Node), configure `GEMINI_API_KEY` no servidor para ativar `/api/ai-chat`.',
        '- Para testes locais sem backend, clique em **API** acima e informe uma chave temporária (`sessionStorage`) de aistudio.google.com/apikey.',
        '- Sem chave, o modo local analisa NASA POWER + Open-Meteo instantaneamente.'
      ].join('\n');
    }

    if (!hasLocation) {
      return [
        '- Nenhum ponto selecionado no mapa.',
        '- **Passo 1:** busque uma cidade ou clique no mapa.',
        '- **Passo 2:** após carregar NASA POWER e Open-Meteo, gero dimensionamento (kWp), score e otimizações.'
      ].join('\n');
    }

    if (m.nasaError || (!Number.isFinite(m.ghi) && !Number.isFinite(m.wind))) {
      const fStr = Number.isFinite(m.forecastGhi24h)
        ? `Previsão Open-Meteo 24h: **${m.forecastGhi24h.toFixed(2)} kWh/m²**.`
        : 'Open-Meteo também indisponível.';
      return [
        '- Dados NASA POWER indisponíveis neste ponto (valores `-999` ou falha na API).',
        `- ${fStr}`,
        '- Selecione uma coordenada próxima em terra firme para análise completa.'
      ].join('\n');
    }

    const customConsumption = extractMonthlyKwhFromQuery(query);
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

    const asksSolar = /solar|ghi|irradia|sol|radiac|rendimento/.test(q);
    const asksOpt = /otimiz|inclin|angul|orient|norte|sul|temp|calor|previs|clima|nuve/.test(q);
    const asksWind = /vento|eolic|hibrid|turbina|aerogerador|cutin/.test(q);
    const asksFinance = /econom|payback|retorno|custo|capex|co2|carbono|financ|dinheiro/.test(q);

    // Pergunta combinada (ex.: "potencial solar e inclinação")
    if (asksSolar && asksOpt) {
      const cf = m.solarPotential ? ((m.solarPotential / 8760) * 100).toFixed(1) : '—';
      const bullets = [
        `- **Solar — ${locName}:** **${rec.solarRating.label}** · GHI **${m.ghi} kWh/m²/dia** · **${m.solarPotential} kWh/kWp/ano** (${rec.specificYieldMonthly} kWh/kWp/mês, PR ${AI_CONFIG.assumedPrPercent}%, FC ${cf}%).`
      ];
      rec.tips.slice(0, 3).forEach((t) => bullets.push(`- ${t}`));
      return bullets.join('\n');
    }

    // Intenção: Vento / Eólico
    if (asksWind) {
      const w = Number.isFinite(m.wind) ? `${m.wind.toFixed(2)} m/s` : 'N/D';
      const verdict = m.wind >= 5.0
        ? 'Acima do cut-in (~3–4 m/s): viável para sistema híbrido solar + eólico em torre >15 m.'
        : m.wind >= 3.5
          ? 'Próximo ao cut-in (~3–4 m/s): microeólica apenas complementar em terreno aberto/elevado.'
          : 'Abaixo do cut-in típico (~3–4 m/s): baixa viabilidade eólica a 10 m; priorize solar FV.';
      return [
        `- **Potencial Eólico — ${locName}:** **${rec.windRating.label}** (${w} a 10 m, NASA POWER).`,
        `- ${verdict}`,
        '- Nota: a velocidade média cresce com a altura (cisalhamento vertical em torres de 30–80 m).'
      ].join('\n');
    }

    // Intenção: Solar / GHI
    if (asksSolar) {
      const range = (Number.isFinite(m.ghiMin) && Number.isFinite(m.ghiMax)) ? ` (30d: ${m.ghiMin}–${m.ghiMax})` : '';
      const cf = m.solarPotential ? ((m.solarPotential / 8760) * 100).toFixed(1) : '—';
      const f24 = Number.isFinite(m.forecastGhi24h) ? `${m.forecastGhi24h.toFixed(2)} kWh/m²` : 'N/D';
      return [
        `- **Potencial Solar — ${locName}:** **${rec.solarRating.label}** (GHI **${m.ghi} kWh/m²/dia**${range}).`,
        `- Rendimento específico: **${m.solarPotential} kWh/kWp/ano** (${rec.specificYieldMonthly} kWh/kWp/mês · PR ${AI_CONFIG.assumedPrPercent}% · FC ${cf}%).`,
        `- Previsão Open-Meteo 24h: **${f24}**.`
      ].join('\n');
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
    const bullets = [
      `- **${locName}** — Score **${m.score ?? '—'}/100** | Solar: **${rec.solarRating.label}** (${m.ghi ?? '—'} kWh/m²/dia) | Vento: **${rec.windRating.label}** (${m.wind ?? '—'} m/s).`,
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

  async function callServerProxy(message, snapshot, ragChunks) {
    if (proxyAvailable === false) return null;
    try {
      const res = await fetch(AI_CONFIG.proxyEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          history: chatHistory.slice(-AI_CONFIG.maxHistoryMessages),
          context: snapshot,
          ragChunks
        })
      });
      if (res.status === 404 || res.status === 405) {
        proxyAvailable = false;
        return null;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.reply) {
        if (res.status === 503) proxyAvailable = false;
        return null;
      }
      proxyAvailable = true;
      setModeBadge('Gemini Proxy', true);
      return data.reply;
    } catch {
      return null;
    }
  }

  async function callDevBrowserGemini(message, snapshot, ragChunks, apiKey) {
    const parts = [`DADOS_ATUAIS_RENEWHUB: ${JSON.stringify(snapshot)}`];
    if (ragChunks.length > 0) {
      parts.push('BASE_CONHECIMENTO_RELEVANTE:\n' + ragChunks.map((c) => `[${c.title}] ${c.content}`).join('\n'));
    }
    parts.push('PERGUNTA_USUARIO: ' + message);

    const url = `${AI_CONFIG.geminiEndpoint}/${encodeURIComponent(AI_CONFIG.geminiModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: STATIC_SYSTEM_INSTRUCTION }] },
        contents: [
          ...chatHistory.slice(-AI_CONFIG.maxHistoryMessages).map((m) => ({
            role: m.role,
            parts: [{ text: m.text }]
          })),
          { role: 'user', parts: [{ text: parts.join('\n\n') }] }
        ],
        generationConfig: { temperature: 0.3, maxOutputTokens: 320 }
      })
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    const reply = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
    if (!reply) throw new Error('Resposta vazia');
    setModeBadge('Gemini (dev)', true);
    return reply;
  }

  function appendMessage(role, text, meta, isLoading) {
    const box = document.getElementById('ai-messages');
    if (!box) return null;
    const item = document.createElement('div');
    item.className = `ai-msg ai-msg-${role}${isLoading ? ' ai-msg-loading' : ''}`;
    item.innerHTML = formatSafeMarkdown(text) + (meta ? `<span class="ai-msg-meta">${escapeHtml(meta)}</span>` : '');
    box.appendChild(item);
    box.scrollTop = box.scrollHeight;
    return item;
  }

  function pushHistory(role, text) {
    chatHistory.push({ role, text: String(text).slice(0, 600) });
    if (chatHistory.length > AI_CONFIG.maxHistoryMessages) {
      chatHistory = chatHistory.slice(-AI_CONFIG.maxHistoryMessages);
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

    // Guarda de escopo antes da chamada de API: economiza 100% de tokens e não polui memória
    if (!isOnTopic(prompt, ragChunks)) {
      appendMessage('bot', OFF_TOPIC_REPLY, 'Escopo RenewHub');
      if (sendBtn) sendBtn.disabled = false;
      return;
    }

    const thinkingEl = appendMessage('bot', 'Analisando dados de satélite...', '', true);
    const snapshot = buildCompactSnapshot(state);

    let reply = null;
    let meta = '';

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

    // 3. Fallback 100% local (regras + RAG restrito ao RenewHub)
    if (!reply) {
      setModeBadge('Modo local', false);
      reply = generateLocalResponse(prompt, state, ragChunks);
      if (!meta) meta = ragChunks.length ? `Modo local · ${ragChunks.length} ref.` : 'Modo local';
    }

    if (thinkingEl) {
      thinkingEl.classList.remove('ai-msg-loading');
      thinkingEl.innerHTML = formatSafeMarkdown(reply) + (meta ? `<span class="ai-msg-meta">${escapeHtml(meta)}</span>` : '');
    }
    pushHistory('user', prompt);
    pushHistory('model', reply);

    if (sendBtn) sendBtn.disabled = false;
    const box = document.getElementById('ai-messages');
    if (box) box.scrollTop = box.scrollHeight;
  }

  function resetConversation() {
    chatHistory = [];
    const box = document.getElementById('ai-messages');
    if (box) box.innerHTML = '';
    appendMessage('bot', '- Consultor técnico **RenewHub** pronto.\n- Selecione um ponto no mapa ou use os atalhos acima para analisar GHI, vento, kWp e otimizações.');
  }

  function handleLocationUpdate(state) {
    renderRecommendations(state);
    if (!Number.isFinite(state.lat) || !Number.isFinite(state.lon)) return;

    const locKey = `${state.lat.toFixed(3)},${state.lon.toFixed(3)}`;
    if (locKey !== lastLocationKey) {
      lastLocationKey = locKey;
      const locName = state.locationLabel ? state.locationLabel.split(',')[0] : locKey;
      const summary = generateLocalResponse('resumo', state, []);
      pushHistory('model', `[Ponto atualizado: ${locName}] ${summary}`);
      appendMessage('bot', summary, 'Leitura automática do ponto');
    }
  }

  function initAssistant() {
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
