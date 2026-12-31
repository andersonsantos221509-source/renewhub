#!/usr/bin/env node
// RenewHub CI Check — sintaxe JS, auditoria HTML/links, manifesto PWA, proteção contra truncamento e testes do simulador
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');

function walkFiles(dir, prefix = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === 'icons') continue;
    const rel = prefix ? prefix + '/' + entry.name : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, rel));
    } else {
      out.push(rel);
    }
  }
  return out;
}

const allRelFiles = walkFiles(root).filter((f) => !path.basename(f).startsWith('_'));
const allFilesSet = new Set(allRelFiles);

// 1. Core file truncation safeguard (prevents accidental partial overwrites like the 46-line app.js incident)
const MIN_CORE_BYTES = {
  'app.js': 400000,
  'simulador.js': 400000,
  'library.js': 400000,
  'ai-assistant.js': 500000,
  'index.html': 30000,
  'simulador.html': 150000,
  'biblioteca.html': 100000,
  'sw.js': 1500,
  'pwa-register.js': 1000,
};
for (const [rel, minBytes] of Object.entries(MIN_CORE_BYTES)) {
  const full = path.join(root, rel);
  assert.ok(fs.existsSync(full), 'Missing core file: ' + rel);
  const size = fs.statSync(full).size;
  assert.ok(size >= minBytes, `Core file ${rel} appears truncated (${size} bytes < ${minBytes} bytes)`);
}
console.log('[OK] Core file truncation safeguard passed (' + Object.keys(MIN_CORE_BYTES).length + ' files)');

// 2. JS syntax check via node --check
const jsFiles = allRelFiles.filter((f) => f.endsWith('.js') && f !== 'app.prev.js');
for (const jf of jsFiles) {
  execFileSync(process.execPath, ['--check', path.join(root, jf)], { stdio: 'pipe' });
}
console.log('[OK] JS syntax check passed (' + jsFiles.length + ' files)');

// 3. HTML inline script syntax & broken internal links check
const htmlFiles = allRelFiles.filter((f) => f.endsWith('.html'));
let inlineScriptCount = 0;
const brokenLinks = [];
for (const hf of htmlFiles) {
  const html = fs.readFileSync(path.join(root, hf), 'utf8');
  const attrRe = /(?:href|src)=["']([^"']+)["']/gi;
  let m;
  while ((m = attrRe.exec(html)) !== null) {
    const val = m[1].trim();
    if (!val || val.startsWith('#') || val.startsWith('http://') || val.startsWith('https://') ||
        val.startsWith('mailto:') || val.startsWith('tel:') || val.startsWith('data:') || val.startsWith('javascript:')) continue;
    const clean = val.split('#')[0].split('?')[0].replace(/^\.\//, '');
    if (clean && !allFilesSet.has(clean)) {
      brokenLinks.push({ file: hf, ref: val });
    }
  }
  const scriptRe = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let sm;
  let idx = 0;
  while ((sm = scriptRe.exec(html)) !== null) {
    idx++;
    const tag = sm[0].slice(0, sm[0].indexOf('>'));
    if (/type=["']application\/(?:ld\+json|json)["']/i.test(tag)) continue;
    inlineScriptCount++;
    new vm.Script(sm[1], { filename: hf + '#script' + idx });
  }
}
assert.strictEqual(brokenLinks.length, 0, 'Broken internal links: ' + JSON.stringify(brokenLinks));
console.log(`[OK] HTML audit passed (${htmlFiles.length} pages, ${inlineScriptCount} inline scripts, 0 broken links)`);

// 4. PWA manifest check
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
assert.ok(manifest.name && manifest.short_name && manifest.start_url && manifest.display, 'Manifest missing required fields');
assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'Manifest missing icons');
console.log('[OK] manifest.webmanifest valid');

// 5. Simulator financial & BESS edge-case unit tests
const sim = require(path.join(root, 'simulador.js'));

const cfZero = sim.computeCashflow25y({ annualKwh: 0, tariff: 0.85, capexBrl: 0 });
assert.strictEqual(cfZero.nominalPaybackYears, null);
assert.strictEqual(cfZero.discountedPaybackYears, null);

const cfZeroTariff = sim.computeCashflow25y({ annualKwh: 8000, tariff: 0, capexBrl: 25000 });
assert.strictEqual(cfZeroTariff.nominalPaybackYears, null);
assert.strictEqual(cfZeroTariff.discountedPaybackYears, null);
assert.strictEqual(cfZeroTariff.irrPct, null);
assert.ok(cfZeroTariff.npv25yBrl < 0);

const cfHighDeg = sim.computeCashflow25y({ annualKwh: 8000, tariff: 0.9, capexBrl: 20000, degradationAnnualPct: 5 });
assert.ok(Number.isFinite(cfHighDeg.npv25yBrl));
assert.ok(cfHighDeg.years.every((y) => y.genKwh >= 0 && Number.isFinite(y.cfBrl)));

const cfNormal = sim.computeCashflow25y({ annualKwh: 8500, tariff: 0.95, capexBrl: 22000 });
assert.ok(cfNormal.npv25yBrl > 0 && cfNormal.irrPct > 15);
assert.ok(cfNormal.discountedPaybackYears > cfNormal.nominalPaybackYears);

assert.strictEqual(sim.computeIrrPct([-100, -10, -10]), null);
assert.strictEqual(sim.computeIrrPct([100, 10, 10]), null);
assert.strictEqual(sim.computeIrrPct([]), null);

const bat = { name: 'LFP 5kWh', capacityKwh: 5, dodPct: 90, efficiencyPct: 92 };
const bessZero = sim.computeBessWhiteTariff({
  battery: bat, batteryQty: 2,
  inverter: { name: 'Hibrido 5kW', ratedKw: 5, subtype: 'Híbrido' },
  tbPonta: 0, tbInter: 0, tbFora: 0, dailyLoadKwh: 0
});
assert.ok(Number.isFinite(bessZero.backupHours));
assert.strictEqual(bessZero.spreadPositive, false);

const mathRes = sim.runSimulationMath({
  location: { lat: -3.73, lon: -38.52, ghi: 5.8, wind: 6.2 },
  panel: { name: '550W', watts: 550, areaM2: 2.5, priceBrl: 900 },
  panelQty: 10,
  inverter: { name: 'Hibrido 5kW', ratedKw: 5, efficiencyPct: 97, priceBrl: 6500 },
  battery: bat, batteryQty: 2, dailyLoadKwh: 0, tariff: 0.85,
});
assert.strictEqual(mathRes.autonomyHours, 0);
assert.ok(Number.isFinite(mathRes.totalAnnualKwh) && mathRes.totalAnnualKwh > 0);
console.log('[OK] Simulator financial & BESS edge-case tests passed (7/7)');
