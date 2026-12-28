// Serverless Proxy de IA do RenewHub (compatível com Vercel / Node 18+)
// Configure GEMINI_API_KEY nas variáveis de ambiente (nunca exponha no front-end).

const STATIC_SYSTEM_INSTRUCTION = [
  'Você é o Consultor Técnico exclusivo do RenewHub.',
  'Escopo estrito: responda SOMENTE sobre RenewHub, energia solar/eólica, dados NASA POWER (GHI, climatologia anual, WS10M, WS50M), previsão Open-Meteo 24h, coordenadas do mapa, dimensionamento (kWp), calculadora (economia, payback, CO2), otimizações e Biblioteca Técnica (placas PERC/TOPCon/bifacial, aerogeradores, cabos solares/bitolas, inversores e baterias).',
  'Fora do escopo: recuse em 1 frase objetiva em português e redirecione para análises renováveis no RenewHub.',
  'Formato obrigatório: português do Brasil técnico e sóbrio, bullets curtos (- ), números diretos com unidades, baseados apenas nos dados fornecidos, zero enrolação e sem clichês de IA.',
  'Se algum dado estiver indisponível ou nulo, informe claramente sem inventar valores.'
].join(' ');

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .slice(-6)
    .filter((m) => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string' && m.text.trim())
    .map((m) => ({
      role: m.role,
      parts: [{ text: m.text.trim().slice(0, 600) }]
    }));
}

function sanitizeRagChunks(ragChunks) {
  if (!Array.isArray(ragChunks)) return [];
  return ragChunks
    .filter((c) => c && typeof c.title === 'string' && typeof c.content === 'string' && c.content.trim())
    .slice(0, 3)
    .map((c) => ({
      title: c.title.trim().slice(0, 80),
      content: c.content.trim().slice(0, 360)
    }));
}

function sanitizeContext(context) {
  if (!context || typeof context !== 'object' || Array.isArray(context)) return null;
  const clean = {};
  for (const [k, v] of Object.entries(context)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'number' && (!Number.isFinite(v) || v <= -900)) continue;
    clean[k] = v;
  }
  return Object.keys(clean).length > 0 ? clean : null;
}

function buildDynamicUserTurn(message, context, ragChunks) {
  const parts = [];
  const safeContext = sanitizeContext(context);
  if (safeContext) {
    parts.push('DADOS_ATUAIS_RENEWHUB: ' + JSON.stringify(safeContext));
  }
  const safeChunks = sanitizeRagChunks(ragChunks);
  if (safeChunks.length > 0) {
    const kbText = safeChunks.map((c) => `[${c.title}] ${c.content}`).join('\n');
    parts.push('BASE_CONHECIMENTO_RELEVANTE:\n' + kbText);
  }
  parts.push('PERGUNTA_USUARIO: ' + message.trim().slice(0, 800));
  return parts.join('\n\n');
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY não configurada no servidor',
      fallback: true
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'JSON inválido' });
    }
  }

  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message) {
    return res.status(400).json({ error: 'Mensagem obrigatória' });
  }

  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const cachedContent = process.env.GEMINI_CACHED_CONTENT || '';
  const history = sanitizeHistory(body?.history);
  const userTurn = buildDynamicUserTurn(message, body?.context, body?.ragChunks);

  // Prefixo imutável (system_instruction ou cachedContent) separado do turno dinâmico para prompt caching
  const payload = {
    contents: [
      ...history,
      { role: 'user', parts: [{ text: userTurn }] }
    ],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 320
    }
  };

  if (cachedContent) {
    payload.cachedContent = cachedContent;
  } else {
    payload.system_instruction = {
      parts: [{ text: STATIC_SYSTEM_INSTRUCTION }]
    };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      return res.status(502).json({
        error: data?.error?.message || `Gemini HTTP ${upstream.status}`,
        fallback: true
      });
    }

    const reply = data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim();

    if (!reply) {
      return res.status(502).json({ error: 'Resposta vazia do modelo', fallback: true });
    }

    return res.status(200).json({
      reply,
      provider: 'gemini-proxy',
      model,
      cached: Boolean(cachedContent)
    });
  } catch (err) {
    return res.status(502).json({
      error: 'Falha ao conectar à API Gemini',
      detail: err instanceof Error ? err.message : String(err),
      fallback: true
    });
  }
};
