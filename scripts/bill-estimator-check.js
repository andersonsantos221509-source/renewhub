'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const bill = require('../bill-estimator.js');

assert.strictEqual(bill.parsePtBrNumber('1.234,56'), 1234.56);
assert.strictEqual(bill.parsePtBrNumber('0,8567'), 0.8567);
assert.strictEqual(bill.parsePtBrNumber('1,234.56'), 1234.56);

const sample = [
  'CEMIG Distribuição',
  'NOME: MARIA SILVA',
  'CPF: 123.456.789-09',
  'CNPJ 12.345.678/0001-95',
  'ENDERECO: RUA DAS FLORES 100',
  'BELO HORIZONTE - MG',
  'CEP 30130-000',
  'UC 3001234567',
  'INSTALACAO 3009876543',
  'Nº do Cliente',
  '9988776655',
  'Consumo kWh 350',
  'HISTÓRICO DE CONSUMO',
  'AGO/2026 340',
  'SET/2026 360',
  'OUT/2026 355',
  'Tarifa 0,85670',
  'Referência 11/2026',
  'Total a pagar R$ 412,30',
  'Ligação Monofásico'
].join('\n');

const parsed = bill.parseBillText(sample);
assert.strictEqual(parsed.consumptionKwh, 350);
assert.strictEqual(parsed.tariffBrlKwh, 0.8567);
assert.strictEqual(parsed.distributor, 'CEMIG');
assert.strictEqual(parsed.city, 'BELO HORIZONTE');
assert.strictEqual(parsed.uf, 'MG');
assert.strictEqual(parsed.cep, '30130-000');
assert.strictEqual(parsed.connectionType, 'mono');
assert.strictEqual(parsed.referenceMonth, '11/2026');
assert.strictEqual(parsed.history.length, 3);

const redacted = bill.redactSensitiveText(sample);
for (const secret of ['MARIA', 'SILVA', '123.456.789-09', '12.345.678/0001-95', 'RUA DAS FLORES', '3001234567', '3009876543', '9988776655']) {
  assert.ok(!redacted.includes(secret), 'dado pessoal permaneceu: ' + secret);
}
assert.ok(redacted.includes('30130-000'), 'CEP deve ser preservado');
assert.ok(redacted.includes('BELO HORIZONTE'), 'cidade deve ser preservada');
assert.ok(redacted.includes('Consumo kWh 350'), 'consumo deve ser preservado');
assert.ok(redacted.includes('0,85670'), 'tarifa deve ser preservada');
assert.ok(!/\[ \[removido\]/.test(redacted));

const cpfBare = bill.redactSensitiveText('documento 12345678909 e email ana@exemplo.com');
assert.ok(!cpfBare.includes('12345678909'));
assert.ok(!cpfBare.includes('ana@exemplo.com'));

const words = [
  { text: 'NOME:', bbox: { x0: 0, y0: 0, x1: 40, y1: 10 } },
  { text: 'MARIA', bbox: { x0: 45, y0: 0, x1: 90, y1: 10 } },
  { text: 'SILVA', bbox: { x0: 95, y0: 0, x1: 140, y1: 10 } },
  { text: 'UC', bbox: { x0: 0, y0: 20, x1: 20, y1: 30 } },
  { text: '3001234567', bbox: { x0: 25, y0: 20, x1: 110, y1: 30 } },
  { text: 'CEP', bbox: { x0: 0, y0: 40, x1: 25, y1: 50 } },
  { text: '30130-000', bbox: { x0: 30, y0: 40, x1: 100, y1: 50 } },
  { text: 'Consumo', bbox: { x0: 0, y0: 60, x1: 60, y1: 70 } },
  { text: '350', bbox: { x0: 65, y0: 60, x1: 90, y1: 70 } },
  { text: 'NOME', bbox: { x0: 0, y0: 80, x1: 40, y1: 90 } },
  { text: 'JOAO', bbox: { x0: 0, y0: 100, x1: 40, y1: 110 } },
  { text: '123.456.789-09', bbox: { x0: 0, y0: 120, x1: 80, y1: 130 } }
];
const boxes = bill.findSensitiveBoxes(words);
const covered = (x, y) => boxes.some((b) => b.x0 === x && b.y0 === y);
assert.ok(covered(45, 0) && covered(95, 0), 'nome deve ser coberto');
assert.ok(covered(25, 20), 'UC deve ser coberta');
assert.ok(!covered(30, 40), 'CEP não deve ser coberto');
assert.ok(!covered(65, 60), 'consumo não deve ser coberto');
assert.ok(covered(0, 100), 'nome na linha seguinte ao rótulo deve ser coberto');
assert.ok(covered(0, 120), 'CPF deve ser coberto');

const est = bill.estimateSystem({ monthlyKwh: 350, hsp: 5, tariff: 0.9, connectionType: 'mono', costPerKwp: 4500, windMs: 3.2 });
assert.strictEqual(est.ok, true);
assert.strictEqual(est.modules, 5);
assert.strictEqual(est.installedKwp, 2.75);
assert.ok(Math.abs(est.payback - 4.06) < 0.05);
assert.strictEqual(est.wind.level, 'baixo');
const summary = bill.buildCompactSummary(parsed, est);
assert.ok(summary.length <= 420);
assert.ok(!/MARIA|CPF|123\.456/.test(summary));

const src = fs.readFileSync(path.join(__dirname, '..', 'bill-estimator.js'), 'utf8');
assert.ok(!/localStorage|sessionStorage|indexedDB/i.test(src), 'foto/dados não devem ir para armazenamento do navegador');
assert.ok(src.includes('URL.revokeObjectURL'));
assert.ok(src.includes('id="bill-gemini-optin"'));
assert.ok(!/id="bill-gemini-optin"[^>]*checked/.test(src));
assert.ok(src.includes("mode: 'bill-extract'"));
assert.ok(!/imageBase64|inlineData/.test(src));

const api = fs.readFileSync(path.join(__dirname, '..', 'api', 'ai-chat.js'), 'utf8');
assert.ok(api.includes("mode === 'bill-extract'"));
assert.ok(api.includes('imagens não são aceitas'));


assert.strictEqual(bill.toYearMonth('11/2026'), '2026-11');
assert.strictEqual(bill.toYearMonth('NOV/26'), '2026-11');
const mapped = bill.toExtractorResult(parsed);
assert.deepStrictEqual(Object.keys(mapped).sort(), ['consumoKwh','distribuidora','mesReferencia','source','tarifaKwh','valorTotal'].sort());
assert.strictEqual(mapped.source, 'ocr');
assert.strictEqual(mapped.consumoKwh, 350);
assert.strictEqual(mapped.mesReferencia, '2026-11');
assert.strictEqual(mapped.valorTotal, 412.3);
const empty = bill.toExtractorResult({});
assert.strictEqual(empty.consumoKwh, null);
assert.strictEqual(empty.distribuidora, null);
assert.ok(src.includes('globalScope.RenewHubBillExtractor = renewHubBillExtractor'));
assert.ok(src.includes('Não injeta uma segunda interface'));
const conta = fs.readFileSync(path.join(__dirname, '..', 'conta-energia.html'), 'utf8');
assert.ok(conta.indexOf('bill-estimator.js') < conta.indexOf('conta-energia.js'));
const contaJs = fs.readFileSync(path.join(__dirname, '..', 'conta-energia.js'), 'utf8');
assert.ok(contaJs.includes('window.RenewHubBillExtractor'));
assert.ok(/const BILL_ENDPOINT = null;/.test(contaJs));

console.log('[OK] Bill estimator parser, estimate and privacy redaction tests passed');
