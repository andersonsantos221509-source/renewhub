#!/usr/bin/env node
// Testes offline do RAG e do proxy de IA (sem chamadas externas ao Gemini).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const root = path.resolve(__dirname, '..');
const ai = fs.readFileSync(path.join(root, 'ai-assistant.js'), 'utf8');
const apiText = fs.readFileSync(path.join(root, 'api/ai-chat.js'), 'utf8');

function part(start, end) {
  const i = ai.indexOf(start);
  const j = ai.indexOf(end, i + start.length);
  assert(i >= 0 && j > i, 'Trecho não encontrado: ' + start);
  return ai.slice(i, j);
}
function promptOf(text) {
  const i = text.indexOf('const STATIC_SYSTEM_INSTRUCTION');
  const end = "].join(' ');";
  return vm.runInNewContext(text.slice(i, text.indexOf(end, i) + end.length) + '\n;STATIC_SYSTEM_INSTRUCTION');
}

const browser = { console, Math, Set, Map, WeakMap, Array, JSON, Object, String, Number };
browser.window = browser;
vm.createContext(browser);
for (const f of ['data/catalog.js', 'data/benchmarks.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), browser, { filename: f });
}
const code = [
  part('  const AI_CONFIG', '  const RENEWHUB_KEYWORDS'),
  part('  let kbIndexCache', '  function readValidMetric'),
  'function getDynamicCo2Factor() { return 0.287; }\nfunction formatCo2FactorPtBr(v) { return String(v); }',
  part('  function readValidMetric', '  function getOptionalMetrics'),
  part('  function truncateChunk', '  function isRenewHubQuery'),
  'this.retrieve = retrieveRelevantChunks; this.kb = RENEWHUB_KB; this.indexed = getIndexedChunks;'
].join('\n');
vm.runInContext(code, browser);

assert.strictEqual(promptOf(ai), promptOf(apiText), 'Prompts do navegador e do servidor divergem');
assert(/especialista/.test(promptOf(apiText)));

const expert = browser.kb.filter((c) => c.id.startsWith('expert-'));
assert(expert.length >= 5 && expert.length <= 10);
assert.strictEqual(new Set(browser.kb.map((c) => c.id)).size, browser.kb.length, 'IDs duplicados');
for (const c of expert) {
  assert(c.content.length <= 360, c.id + ' excede o limite do proxy');
  assert(c.title.length <= 80, c.id + ' título longo');
  assert(/^https:\/\//.test(c.sourceUrl), c.id + ' sem fonte');
}

const cases = [
  ['Como dimensionar kWp com HSP e PR?', 'expert-sizing-hsp-pr'],
  ['Quantos módulos em série na string considerando Voc e MPPT?', 'expert-strings-temperatura'],
  ['O que é NOCT?', 'expert-strings-temperatura'],
  ['Como calcular payback e ROI?', 'expert-payback-roi'],
  ['Onde encontro dados de GHI e HSP?', 'expert-fontes-ghi'],
  ['Qual a fórmula da potência eólica e limite de Betz?', 'expert-eolica-potencia'],
  ['Me explique Weibull', 'expert-weibull'],
  ['Como dimensionar banco de baterias com DoD e autonomia?', 'expert-bess-dimensionamento'],
  ['Como calcular queda de tensão em cabos?', 'expert-cabos-quedatensao'],
  ['Como funciona o Fio B da Lei 14.300 em 2027?', 'expert-lei14300-fiob'],
  ['NBR 16274', 'expert-normas-abnt'],
  ['Qual a inclinação dos painéis no Brasil?', 'optimization'],
  ['Como funciona o RenewHub?', 'overview']
];
for (const [q, expected] of cases) {
  const result = browser.retrieve(q);
  assert(result.length <= 3, q);
  assert(result.some((c) => c.id === expected), q + ' => ' + result.map((c) => c.id).join(', '));
  for (const c of result) {
    assert(c.score >= 0.45, q);
    if (c !== result[0]) assert(c.score / result[0].score > 0.7, q);
  }
}
for (const q of ['Qual a capital da França?', 'Como fazer um bolo de chocolate?', 'obrigado', 'energia', '']) {
  assert.strictEqual(browser.retrieve(q).length, 0, q);
}
assert(browser.indexed().length > browser.kb.length, 'Catálogo e benchmarks devem continuar indexados');

async function callApi(body, env = {}) {
  const previous = global.fetch;
  let payload = null;
  global.fetch = async (_url, options) => {
    payload = JSON.parse(options.body);
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }) };
  };
  const saved = { ...process.env };
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.GEMINI_CACHED_CONTENT;
  Object.assign(process.env, env);
  const res = {
    statusCode: 0,
    body: null,
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end() { return this; }
  };
  try {
    await require(path.join(root, 'api/ai-chat.js'))({ method: 'POST', body }, res);
    return { res, payload };
  } finally {
    global.fetch = previous;
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
}

(async () => {
  const chunk = browser.retrieve('Como dimensionar kWp com HSP e PR?')[0];
  const { res, payload } = await callApi({
    message: 'Como dimensionar?',
    tone: 'didatico',
    context: { lat: -23.5 },
    ragChunks: [
      chunk,
      { ...chunk },
      { id: 'low', title: 'Baixo', content: 'Conteúdo pouco relevante', score: 0.3 },
      { id: 'relative', title: 'Relativo', content: 'Conteúdo secundário', score: chunk.score * 0.5 },
      { id: 'invalid', title: 'Inválido', content: 'Pontuação inválida', score: 'alto' }
    ]
  });
  assert.strictEqual(res.statusCode, 200);
  const turn = payload.contents[payload.contents.length - 1].parts[0].text;
  assert.strictEqual(turn.split(chunk.content).length - 1, 1);
  assert(turn.includes('| CRESESB'));
  assert(!turn.includes(chunk.sourceUrl), 'URLs completas não devem consumir tokens');
  assert(!turn.includes('Conteúdo pouco relevante'));
  assert(!turn.includes('Conteúdo secundário'));
  assert(!turn.includes('Pontuação inválida'));
  assert(turn.includes('TOM_RESPOSTA: didatico'));
  assert(turn.includes('DADOS_ATUAIS_RENEWHUB'));
  assert.strictEqual(payload.system_instruction.parts[0].text, promptOf(ai));

  const legacy = await callApi({ message: 'Teste', ragChunks: [{ title: 'Antigo', content: 'Cliente anterior' }] });
  assert(legacy.payload.contents[0].parts[0].text.includes('Cliente anterior'));
  const cached = await callApi({ message: 'Teste' }, { GEMINI_CACHED_CONTENT: 'cachedContents/test' });
  assert.strictEqual(cached.payload.cachedContent, 'cachedContents/test');
  assert.strictEqual(cached.payload.system_instruction, undefined);
  console.log('[OK] AI RAG, prompts e proxy (offline) passaram');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
