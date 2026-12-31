#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const data = require('../data/brazil-energy.js');

assert.ok(data.aneel.tariffs.length > 0);
const unique = new Set();
for (const t of data.aneel.tariffs) {
  const key = t.distributor + '|' + t.start;
  assert.ok(!unique.has(key), 'Tarifa duplicada: ' + key);
  unique.add(key);
  assert.ok(t.start <= t.end);
  assert.ok(Math.abs(t.brlPerKwh - (t.tusd + t.te)) < 0.00002);
  assert.ok(t.brlPerKwh >= 0.1 && t.brlPerKwh <= 5);
}
assert.ok(data.ons.regions.ALL);
assert.strictEqual(data.ons.dates[0], data.ons.start);
assert.strictEqual(data.ons.dates[data.ons.dates.length - 1], data.ons.end);
for (const [code, r] of Object.entries(data.ons.regions)) {
  for (const series of [r.dailySolar, r.dailyWind]) {
    assert.strictEqual(series.length, data.ons.dates.length, code);
    for (const v of series) assert.ok(v === null || (Number.isFinite(v) && v >= 0), code);
  }
}

const html = fs.readFileSync(path.join(__dirname, '..', 'simulador.html'), 'utf8');
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
assert.ok(html.includes('<script src="brazil-resources.js" defer><\/script>'));
for (const file of ['brazil-resources.js', 'brazil-resources.css', 'data/brazil-energy.js',
  'vendor/minisearch-7.3.0.js', 'vendor/uplot-1.6.32.min.js', 'vendor/uplot-1.6.32.min.css']) {
  assert.ok(fs.existsSync(path.join(__dirname, '..', file)), file);
  assert.ok(sw.includes("'./" + file + "'"), 'Fora do cache PWA: ' + file);
}

// O módulo não deve fazer consultas externas ao inicializar.
const elements = new Map();
const get = id => {
  if (!elements.has(id)) elements.set(id, { addEventListener() {}, open: false });
  return elements.get(id);
};
const context = {
  window: {},
  document: { getElementById: get, createElement() { throw new Error('Carregamento antecipado'); } },
  Intl
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'brazil-resources.js'), 'utf8'), context);
assert.strictEqual(context.window.RenewHubBrazil.contextFor('tarifa ANEEL').length, 0);
console.log('[OK] Dados ANEEL/ONS, integração e carregamento sob demanda');
