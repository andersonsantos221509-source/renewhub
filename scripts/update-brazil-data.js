#!/usr/bin/env node
// Atualiza o retrato estático de dados públicos ANEEL e ONS. Node 18+, sem dependências e sem chave.
// Uso: node scripts/update-brazil-data.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.resolve(__dirname, '..');
const ANEEL = 'https://dadosabertos.aneel.gov.br/api/3/action/datastore_search';
const ANEEL_RESOURCE = 'fcf2906c-7c32-4b9b-a637-054e7a5234f4';
const ONS = 'https://dados.ons.org.br/api/3/action/package_show?id=fator-capacidade-2';

async function request(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'RenewHub data updater' }, signal: AbortSignal.timeout(120000) });
      if (!res.ok) throw new Error('HTTP ' + res.status + ' em ' + new URL(url).host);
      return Buffer.from(await res.arrayBuffer()).toString('utf8').replace(/^\uFEFF/, '');
    } catch (err) {
      if (i >= tries) throw err;
      await new Promise(resolve => setTimeout(resolve, 1000 * i));
    }
  }
}

function parseCSV(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ';') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const headers = rows.shift();
  return rows.filter(r => r.length > 1).map(r => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
}

const round = (n, digits = 4) => Number(n.toFixed(digits));
function decimal(v) {
  assert.ok(v !== null && v !== undefined && String(v).trim() !== '', 'Valor numérico ausente');
  const s = String(v).trim();
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  assert.ok(Number.isFinite(n), 'Valor numérico inválido: ' + v);
  return n;
}

async function main() {
  const localIdx = process.argv.indexOf('--from-dir');
  const local = localIdx >= 0 ? process.argv[localIdx + 1] : null;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

  let tariffRows = [];
  if (local) {
    tariffRows = JSON.parse(fs.readFileSync(path.join(local, 'aneel-full.json'), 'utf8'));
  } else {
    const filters = {
      DscSubGrupo: 'B1', DscClasse: 'Residencial', DscSubClasse: 'Residencial',
      DscModalidadeTarifaria: 'Convencional', DscBaseTarifaria: 'Tarifa de Aplicação',
      DscDetalhe: 'Não se aplica'
    };
    let offset = 0, total = Infinity;
    while (offset < total) {
      const params = new URLSearchParams({
        resource_id: ANEEL_RESOURCE, limit: '1000', offset: String(offset), sort: '_id asc',
        filters: JSON.stringify(filters),
        fields: '_id,SigAgente,DscREH,DatInicioVigencia,DatFimVigencia,DscUnidadeTerciaria,VlrTUSD,VlrTE'
      });
      const json = JSON.parse(await request(ANEEL + '?' + params));
      assert.ok(json.success, 'Resposta inválida da ANEEL');
      total = json.result.total;
      const records = json.result.records;
      assert.ok(records.length || offset >= total, 'Paginação incompleta da ANEEL');
      offset += records.length;
      tariffRows.push(...records);
    }
  }

  const tariffs = tariffRows
    .filter(r => r.DatFimVigencia >= today)
    .map(r => {
      assert.strictEqual(r.DscUnidadeTerciaria, 'MWh', 'Unidade tarifária inesperada');
      const tusd = decimal(r.VlrTUSD) / 1000;
      const te = decimal(r.VlrTE) / 1000;
      const tariff = tusd + te;
      assert.ok(tariff >= 0.1 && tariff <= 5, 'Tarifa fora da faixa do simulador: ' + r.SigAgente + ' ' + tariff);
      return { distributor: r.SigAgente, start: r.DatInicioVigencia, end: r.DatFimVigencia, resolution: r.DscREH,
        tusd: round(tusd, 5), te: round(te, 5), brlPerKwh: round(tariff, 5) };
    })
    .sort((a, b) => a.distributor.localeCompare(b.distributor, 'pt-BR') || a.start.localeCompare(b.start));
  assert.ok(tariffs.length, 'Nenhuma tarifa ANEEL vigente');

  let csv, onsUrl;
  if (local) {
    csv = fs.readFileSync(path.join(local, 'ons.csv'), 'utf8').replace(/^\uFEFF/, '');
    onsUrl = 'https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/fator_capacidade_2_di/FATOR_CAPACIDADE-2_2026_12.csv';
  } else {
    const json = JSON.parse(await request(ONS));
    assert.ok(json.success, 'Resposta inválida do ONS');
    const resources = json.result.resources
      .map(r => ({ r, match: /FATOR_CAPACIDADE-2_(\d{4})_(\d{2})\.csv$/i.exec(r.url || '') }))
      .filter(x => x.match && x.match[1] + '-' + x.match[2] <= today.slice(0, 7))
      .sort((a, b) => (a.match[1] + a.match[2]).localeCompare(b.match[1] + b.match[2]));
    assert.ok(resources.length, 'Arquivo mensal do ONS não encontrado');
    onsUrl = resources[resources.length - 1].r.url;
    csv = await request(onsUrl);
  }

  const records = parseCSV(csv);
  assert.ok(records.length, 'Arquivo ONS vazio');
  const states = new Map();
  let start = '', end = '', skipped = 0;
  for (const r of records) {
    const type = r.nom_tipousina === 'Eólica' ? 'wind' : r.nom_tipousina === 'Solar' ? 'solar' : null;
    const date = (r.din_instante || '').slice(0, 10);
    if (!type || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !r.id_estado ||
        r.val_geracaoverificada === '' || r.val_capacidadeinstalada === '') { skipped++; continue; }
    const generation = Number(r.val_geracaoverificada);
    const capacity = Number(r.val_capacidadeinstalada);
    if (!Number.isFinite(generation) || !Number.isFinite(capacity) || capacity <= 0) { skipped++; continue; }
    if (!start || date < start) start = date;
    if (!end || date > end) end = date;
    for (const code of ['ALL', r.id_estado]) {
      if (!states.has(code)) states.set(code, { name: code === 'ALL' ? 'Todos os estados do ONS' : r.nom_estado, days: new Map(),
        solar: { g: 0, c: 0 }, wind: { g: 0, c: 0 } });
      const s = states.get(code);
      if (!s.days.has(date)) s.days.set(date, { solar: { g: 0, c: 0 }, wind: { g: 0, c: 0 } });
      for (const target of [s[type], s.days.get(date)[type]]) { target.g += generation; target.c += capacity; }
    }
  }
  assert.ok(states.size, 'Nenhum registro ONS utilizável');
  const dates = [];
  for (let t = Date.parse(start + 'T00:00:00Z'); t <= Date.parse(end + 'T00:00:00Z'); t += 86400000) {
    dates.push(new Date(t).toISOString().slice(0, 10));
  }
  const pct = x => x && x.c > 0 ? round(100 * x.g / x.c, 2) : null;
  const regions = {};
  for (const [code, s] of [...states.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    regions[code] = {
      name: s.name,
      solar: pct(s.solar), wind: pct(s.wind),
      dailySolar: dates.map(d => pct(s.days.get(d)?.solar)),
      dailyWind: dates.map(d => pct(s.days.get(d)?.wind))
    };
  }

  const data = {
    collectedAt: today,
    aneel: { source: 'https://dadosabertos.aneel.gov.br/dataset/tarifas-distribuidoras-energia-eletrica', license: 'ODbL', tariffs },
    ons: { source: 'https://dados.ons.org.br/dataset/fator-capacidade-2', file: onsUrl, license: 'CC BY', start, end, dates, regions }
  };
  const output = '// Dados públicos ANEEL (ODbL) e ONS (CC BY). Gerado por scripts/update-brazil-data.js.\n' +
    '(function (root) {\n  const data = ' + JSON.stringify(data) + ';\n' +
    '  if (typeof module !== "undefined" && module.exports) module.exports = data;\n' +
    '  else root.RenewHubBrazilData = data;\n' +
    '})(typeof globalThis !== "undefined" ? globalThis : this);\n';
  fs.writeFileSync(path.join(root, 'data', 'brazil-energy.js'), output);
  console.log('ANEEL: ' + tariffs.length + ' tarifas; ONS: ' + (states.size - 1) + ' estados, ' + start + ' a ' + end + '; ignorados: ' + skipped);
}
main().catch(err => { console.error(err.message); process.exitCode = 1; });
