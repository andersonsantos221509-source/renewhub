'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const apiSrc = fs.readFileSync(path.join(root, 'api/ai-chat.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'ai-assistant.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

assert.ok(apiSrc.includes('streamGenerateContent?alt=sse'));
assert.ok(apiSrc.includes('generateContent?key='), 'fallback sem streaming deve permanecer');
assert.ok(apiSrc.includes('maxOutputTokens: 480'));
assert.ok(ui.includes('marked@18.4.5'));
assert.ok(ui.includes('dompurify@3.5.3'));
assert.ok(ui.includes('noopener noreferrer'));
assert.ok(ui.includes('ai-msg-body'));
assert.ok(ui.includes('< 80'));
assert.ok(ui.includes('Ir para o final'));
assert.ok(ui.includes('ai-stop-btn'));
assert.ok(ui.includes('Gerando resposta'));
assert.ok(ui.includes('Resposta concluída'));
assert.ok(ui.includes('prefers-reduced-motion'));
assert.ok(ui.includes('visualViewport'));
assert.ok(ui.includes("font-size:16px"));
assert.ok(app.includes('preferCanvas: true'));
assert.ok(app.includes('openfreemap.org/styles/dark'));
assert.ok(app.includes('World_Dark_Gray_Base'));
assert.ok(app.includes('tile.openstreetmap.org'));

const bill = fs.readFileSync(path.join(root, 'bill-estimator.js'), 'utf8');
assert.ok(bill.includes('__renewHubBillFetchBridge'));
assert.ok(bill.includes('contaDeLuz'));

function mockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    chunks: [],
    headersSent: false,
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(obj) { this.body = obj; this.headersSent = true; return this; },
    write(chunk) { this.headersSent = true; this.chunks.push(String(chunk)); },
    end() { this.ended = true; return this; }
  };
  return res;
}

(async () => {
  const handler = require('../api/ai-chat.js');
  const prev = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  const originalFetch = global.fetch;
  global.fetch = async (url) => {
    assert.ok(String(url).includes(':streamGenerateContent?alt=sse'));
    const payload = 'data: {"candidates":[{"content":{"parts":[{"text":"Olá "}]}}]}\n\ndata: {"candidates":[{"content":{"parts":[{"text":"mundo"}]}}]}\n\n';
    const bytes = new TextEncoder().encode(payload);
    let sent = false;
    return {
      ok: true,
      body: {
        getReader() {
          return {
            async read() {
              if (sent) return { done: true, value: undefined };
              sent = true;
              return { done: false, value: bytes };
            }
          };
        }
      }
    };
  };
  const res = mockRes();
  await handler({ method: 'POST', headers: { accept: 'text/event-stream' }, body: { message: 'oi', stream: true } }, res);
  const out = res.chunks.join('');
  assert.ok(out.includes('"delta":"Olá "'));
  assert.ok(out.includes('"delta":"mundo"'));
  assert.ok(out.includes('[DONE]'));
  assert.ok(String(res.headers['Content-Type']).includes('text/event-stream'));

  global.fetch = async (url) => {
    assert.ok(String(url).includes(':generateContent?key='));
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'resposta' }] } }] }) };
  };
  const res2 = mockRes();
  await handler({ method: 'POST', headers: {}, body: { message: 'oi' } }, res2);
  assert.strictEqual(res2.body.reply, 'resposta');
  global.fetch = originalFetch;
  if (prev === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = prev;
  console.log('[OK] Chat UX streaming, markdown e mapa');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
