'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ocr = require('../js/bill-ocr.js');
const bridge = require('../js/bill-privacy-bridge.js');

const parsed = ocr.parseBill([
  'CEMIG',
  'NOME: MARIA SILVA',
  'CPF 123.456.789-09',
  'ENDERECO: RUA DAS FLORES 100',
  'BELO HORIZONTE - MG',
  'CEP 30130-000',
  'UC 3001234567',
  'Consumo kWh 350',
  'Tarifa 0,90'
].join('\n'));
parsed.address = 'RUA DAS FLORES 100';
parsed.rawText = 'NOME: MARIA SILVA';
const min = bridge.sanitizeMinimized(parsed);
const text = JSON.stringify(min);
for (const secret of ['MARIA', 'SILVA', 'RUA DAS FLORES', '123.456.789-09', '30130-000', '3001234567', 'address', 'rawText']) {
  assert.ok(!text.includes(secret), 'campo sensível presente: ' + secret);
}
assert.strictEqual(min.consumptionKwh, 350);
assert.ok(!Object.prototype.hasOwnProperty.call(min, 'address'));
assert.ok(!Object.prototype.hasOwnProperty.call(min, 'cep'));

const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'bill-privacy-bridge.js'), 'utf8');
assert.ok(src.includes('recognizeBill'));
assert.ok(src.includes('minimizeBill'));
assert.ok(!/localStorage/.test(src));
assert.ok(!/imageBase64|inlineData|FormData/.test(src));
assert.ok(src.includes('sessionStorage'));

const html = fs.readFileSync(path.join(__dirname, '..', 'conta-energia.html'), 'utf8');
assert.ok(html.indexOf('js/bill-ocr.js') < html.indexOf('js/bill-privacy-bridge.js'));
assert.ok(html.indexOf('js/bill-privacy-bridge.js') < html.indexOf('conta-energia.js'));
assert.ok(!fs.existsSync(path.join(__dirname, '..', 'bill-estimator.js')));

console.log('[OK] Ponte de privacidade da conta: minimização e integração sem OCR duplicado');
