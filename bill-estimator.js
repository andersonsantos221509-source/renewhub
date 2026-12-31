// RenewHub — Estimativa por foto da conta de luz.
// Parser e cálculos funcionam no navegador e no Node (testes offline). OCR local via Tesseract.js (carregado sob demanda).
(function (globalScope) {
  'use strict';

  const PR_DEFAULT = 0.85; // Mesmo PR assumido em app.js e no assistente.
  const MODULE_WP_DEFAULT = 550;
  const DAYS_PER_MONTH = 30;
  const HOURS_PER_YEAR = 8760;
  const AIR_DENSITY = 1.225; // kg/m³, nível do mar
  const FIOB_SHARE_DEFAULT = 0.28; // Mesma premissa do simulador (fioBSharePct = 28)
  const SIMULTANEITY_DEFAULT = 0.30; // Premissa conservadora de consumo simultâneo
  const AVAILABILITY_KWH = { mono: 30, bi: 50, tri: 100 };
  const TESSERACT_SCRIPT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const MAX_FILE_BYTES = 15 * 1024 * 1024;

  const MONTHS = { JAN: 1, FEV: 2, MAR: 3, ABR: 4, MAI: 5, JUN: 6, JUL: 7, AGO: 8, SET: 9, OUT: 10, NOV: 11, DEZ: 12 };

  const DISTRIBUTORS = [
    ['CEMIG', /\bCEMIG\b/], ['CPFL PAULISTA', /\bCPFL\s+PAULISTA\b/], ['CPFL PIRATININGA', /\bCPFL\s+PIRATININGA\b/],
    ['CPFL', /\bCPFL\b/], ['RGE', /\bRGE\b/], ['ENEL', /\bENEL\b/], ['LIGHT', /\bLIGHT\b/],
    ['NEOENERGIA COELBA', /\bCOELBA\b/], ['NEOENERGIA PERNAMBUCO', /\bCELPE\b/], ['NEOENERGIA BRASILIA', /\bCEB\b/],
    ['NEOENERGIA COSERN', /\bCOSERN\b/], ['NEOENERGIA ELEKTRO', /\bELEKTRO\b/], ['NEOENERGIA', /\bNEOENERGIA\b/],
    ['COPEL', /\bCOPEL\b/], ['CELESC', /\bCELESC\b/], ['EQUATORIAL', /\bEQUATORIAL\b/], ['ENERGISA', /\bENERGISA\b/],
    ['EDP', /\bEDP\b/], ['AMAZONAS ENERGIA', /\bAMAZONAS\s+ENERGIA\b/], ['CEEE', /\bCEEE\b/]
  ];

  const UFS = 'AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO';

  function stripAccents(text) {
    return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  // Aceita "1.234,56", "1234,56", "1,234.56", "350" e "0,8567".
  function parsePtBrNumber(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
    let s = String(raw || '').trim().replace(/[^\d.,-]/g, '');
    if (!s || !/\d/.test(s)) return null;
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma >= 0 && lastDot >= 0) {
      if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(/,/g, '');
    } else if (lastComma >= 0) {
      const parts = s.split(',');
      if (parts.length === 2 && parts[1].length !== 3) s = parts[0] + '.' + parts[1];
      else if (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3) s = parts.join('');
      else s = parts.join('');
    } else if (lastDot >= 0) {
      const parts = s.split('.');
      if (parts.length > 2) s = parts.join('');
      else if (parts[1].length === 3 && parts[0].length <= 3) s = parts.join('');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  function normalizeLines(text) {
    return String(text || '')
      .replace(/\r/g, '\n')
      .split('\n')
      .map((l) => l.replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  }

  function numbersIn(line) {
    const out = [];
    const re = /-?\d{1,3}(?:[.\s]\d{3})+(?:,\d+)?|-?\d+(?:[.,]\d+)?/g;
    let m;
    while ((m = re.exec(line)) !== null) {
      const v = parsePtBrNumber(m[0].replace(/\s/g, '.'));
      if (v !== null) out.push({ value: v, raw: m[0], index: m.index });
    }
    return out;
  }

  function extractHistory(lines, upper) {
    const start = upper.findIndex((l) => /HISTORICO\s+(DE\s+)?CONSUMO|CONSUMO\s*\/?\s*kWh|HISTORICO/.test(l));
    if (start < 0) return [];
    const found = [];
    const seen = new Set();
    for (let i = start; i < Math.min(lines.length, start + 30); i++) {
      const line = upper[i];
      const re = /\b(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)[\/\-\s]?(\d{2,4})\b/g;
      const labels = [];
      let m;
      while ((m = re.exec(line)) !== null) labels.push({ mon: m[1], year: m[2], index: m.index, end: m.index + m[0].length });
      if (labels.length >= 3) {
        // Formato em linha: meses lado a lado e valores na(s) linha(s) seguinte(s).
        const values = [];
        for (let j = i + 1; j < Math.min(lines.length, i + 4) && values.length < labels.length; j++) {
          if (/\b(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\b/.test(upper[j])) break;
          numbersIn(lines[j]).forEach((n) => values.push(n.value));
        }
        labels.forEach((lb, k) => {
          if (values[k] !== undefined) pushHistory(found, seen, lb, values[k]);
        });
        continue;
      }
      if (labels.length >= 1) {
        // Formato em coluna: "JAN/25 320 30".
        const tail = line.slice(labels[0].end);
        const nums = numbersIn(tail).map((n) => n.value).filter((v) => v >= 0 && v < 1000000);
        if (nums.length) pushHistory(found, seen, labels[0], nums[0]);
      }
    }
    return found.slice(0, 13);
  }

  function pushHistory(found, seen, lb, value) {
    const year = lb.year.length === 2 ? '20' + lb.year : lb.year;
    const key = lb.mon + '/' + year;
    if (seen.has(key) || !Number.isFinite(value) || value < 0) return;
    seen.add(key);
    found.push({ month: key, kwh: value, order: Number(year) * 12 + MONTHS[lb.mon] });
  }

  function parseBillText(text) {
    const lines = normalizeLines(text);
    const upper = lines.map((l) => stripAccents(l).toUpperCase());
    const all = upper.join('\n');
    const result = {
      consumptionKwh: null,
      consumptionSource: null,
      history: [],
      tariffBrlKwh: null,
      tariffSource: null,
      totalBrl: null,
      referenceMonth: null,
      periodDays: null,
      distributor: null,
      city: null,
      uf: null,
      cep: null,
      connectionType: null,
      warnings: []
    };

    for (const [name, re] of DISTRIBUTORS) {
      if (re.test(all)) { result.distributor = name; break; }
    }

    const cep = all.match(/\b(\d{5})-?(\d{3})\b/);
    if (cep) result.cep = cep[1] + '-' + cep[2];

    for (const line of upper) {
      const m = line.match(new RegExp('\\b([A-Z][A-Z .\'-]{2,40}?)\\s*[-/,]\\s*(' + UFS + ')\\b'));
      if (m && !/CNPJ|INSCRICAO|RUA|AVENIDA|\bAV\b/.test(m[1])) {
        result.city = m[1].trim().replace(/\s+/g, ' ');
        result.uf = m[2];
        break;
      }
    }
    if (!result.city) {
      const idx = upper.findIndex((l) => /\b(CIDADE|MUNICIPIO)\b/.test(l));
      if (idx >= 0) {
        const m = upper[idx].match(/\b(?:CIDADE|MUNICIPIO)\b\s*:?\s*([A-Z][A-Z .'-]{2,40})/);
        if (m) result.city = m[1].trim();
      }
    }

    if (/\bTRIFASICO\b/.test(all)) result.connectionType = 'tri';
    else if (/\bBIFASICO\b/.test(all)) result.connectionType = 'bi';
    else if (/\bMONOFASICO\b/.test(all)) result.connectionType = 'mono';

    const ref = all.match(/\b(?:REFERENCIA|REF\.?|MES\s+DE\s+REFERENCIA|COMPETENCIA)\s*:?\s*(0?[1-9]|1[0-2])\/(20\d{2})\b/) ||
      all.match(/\b(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\/(20\d{2}|\d{2})\b/);
    if (ref) result.referenceMonth = ref[1] + '/' + ref[2];

    const days = all.match(/\b(\d{2})\s*DIAS\b/) || all.match(/\bDIAS\s*(?:DE\s+FATURAMENTO)?\s*:?\s*(\d{2})\b/);
    if (days) {
      const d = Number(days[1]);
      if (d >= 15 && d <= 45) result.periodDays = d;
    }

    result.history = extractHistory(lines, upper).sort((a, b) => a.order - b.order).map(({ month, kwh }) => ({ month, kwh }));

    // Consumo do mês: procura rótulos explícitos antes de usar o histórico.
    const consumptionPatterns = [
      /CONSUMO\s+(?:FATURADO|MEDIDO|DO\s+MES|TOTAL)?\s*(?:EM\s+)?KWH\D{0,20}?(\d[\d.,]*)/,
      /CONSUMO\s+(?:FATURADO|MEDIDO|DO\s+MES|TOTAL)\D{0,20}?(\d[\d.,]*)/,
      /ENERGIA\s+(?:ELETRICA|ATIVA)\D{0,12}?KWH\D{0,20}?(\d[\d.,]*)/,
      /\bKWH\s+CONSUMID[OA]S?\D{0,10}?(\d[\d.,]*)/
    ];
    for (const re of consumptionPatterns) {
      for (let i = 0; i < upper.length; i++) {
        if (/HISTORICO/.test(upper[i])) continue;
        const m = upper[i].match(re);
        if (m) {
          const v = parsePtBrNumber(m[1]);
          if (v !== null && v > 0 && v < 1000000) {
            result.consumptionKwh = v;
            result.consumptionSource = 'rotulo';
            break;
          }
        }
      }
      if (result.consumptionKwh !== null) break;
    }

    // Total a pagar.
    for (let i = 0; i < upper.length; i++) {
      if (!/TOTAL\s+A\s+PAGAR|VALOR\s+(?:TOTAL|A\s+PAGAR|DO\s+DOCUMENTO)|TOTAL\s+DA\s+FATURA/.test(upper[i])) continue;
      const nums = numbersIn(lines[i]).map((n) => n.value).filter((v) => v > 0);
      const next = nums.length ? nums : (lines[i + 1] ? numbersIn(lines[i + 1]).map((n) => n.value).filter((v) => v > 0) : []);
      if (next.length) { result.totalBrl = next[next.length - 1]; break; }
    }

    // Tarifa: preço unitário com tributos, se houver.
    let tariffCandidate = null;
    for (let i = 0; i < upper.length; i++) {
      const line = upper[i];
      if (!/TARIFA|PRECO\s+UNIT|VALOR\s+UNIT/.test(line) && !/ENERGIA\s+(?:ELETRICA|ATIVA)/.test(line)) continue;
      if (/BANDEIRA|ILUM|CIP|CONTRIB/.test(line)) continue;
      const decimals = (lines[i].match(/\d+[.,]\d{2,8}/g) || []).map(parsePtBrNumber).filter((v) => v !== null && v >= 0.1 && v <= 5);
      if (!decimals.length) continue;
      const withTax = /COM\s+TRIBUTOS|C\/\s*TRIBUTOS/.test(line);
      const pick = withTax ? decimals[decimals.length - 1] : decimals[0];
      if (withTax || tariffCandidate === null) {
        tariffCandidate = pick;
        result.tariffSource = withTax ? 'tarifa com tributos' : 'tarifa';
      }
      if (withTax) break;
    }
    if (tariffCandidate !== null) result.tariffBrlKwh = tariffCandidate;

    if (result.consumptionKwh === null && result.history.length) {
      const last = result.history[result.history.length - 1];
      result.consumptionKwh = last.kwh;
      result.consumptionSource = 'historico (' + last.month + ')';
    }

    if (result.tariffBrlKwh === null && result.totalBrl && result.consumptionKwh) {
      result.tariffBrlKwh = Math.round((result.totalBrl / result.consumptionKwh) * 10000) / 10000;
      result.tariffSource = 'total / consumo (inclui taxas fixas e iluminação pública)';
    }

    if (result.consumptionKwh === null) result.warnings.push('Consumo não identificado. Informe o consumo mensal manualmente.');
    if (result.tariffBrlKwh === null) result.warnings.push('Tarifa não identificada. Informe a tarifa manualmente.');
    return result;
  }

  // ---------- Privacidade: redação de dados pessoais ----------
  const REDACTED = '[removido]';
  const SENSITIVE_LABEL = /\b(NOME|CLIENTE|TITULAR|CONSUMIDOR|CPF|CNPJ|ENDERECO|LOGRADOURO|UC|UNIDADE\s+CONSUMIDORA|INSTALACAO|MEDIDOR|CODIGO\s+D[OA]\s+CLIENTE|N[O°º.]?\s*D[OA]\s+CLIENTE|CONTA\s+CONTRATO|PARCEIRO\s+DE\s+NEGOCIO|INSCRICAO)\b/;
  const ADDRESS_LINE = /\b(RUA|R\.|AVENIDA|AV\.|ALAMEDA|TRAVESSA|RODOVIA|ESTRADA|PRACA|BAIRRO|QUADRA|LOTE|APTO|APARTAMENTO)\b/;
  const KEEP_LINE = /\b(CONSUMO|KWH|TARIFA|HISTORICO|REFERENCIA|TOTAL|CEP|CIDADE|MUNICIPIO|ENERGIA|LEITURA|VENCIMENTO)\b/;
  const CPF_RE = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
  const CNPJ_RE = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;

  function isLabelOnly(line) {
    const up = stripAccents(line).toUpperCase().replace(/[:\-–]/g, ' ').trim();
    if (!up) return false;
    const m = up.match(SENSITIVE_LABEL);
    return Boolean(m && up.replace(SENSITIVE_LABEL, '').trim() === '');
  }

  function redactSensitiveText(text) {
    let s = String(text || '');
    s = s.replace(CNPJ_RE, REDACTED);
    s = s.replace(CPF_RE, REDACTED);
    s = s.replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, REDACTED);
    s = s.replace(/\(?\b\d{2}\)?\s*9?\d{4}-\d{4}\b/g, REDACTED);
    const lines = s.split('\n');
    let maskNext = false;
    return lines.map((line) => {
      const up = stripAccents(line).toUpperCase();
      if (maskNext) {
        maskNext = false;
        if (!KEEP_LINE.test(up) && line.trim()) {
          const cep = line.match(/\b\d{5}-\d{3}\b/);
          return REDACTED + (cep ? ' CEP ' + cep[0] : '');
        }
      }
      if (isLabelOnly(line)) {
        maskNext = true;
        return line;
      }
      const labelMatch = up.match(SENSITIVE_LABEL);
      if (!labelMatch && ADDRESS_LINE.test(up) && !KEEP_LINE.test(up)) {
        const cep = line.match(/\b\d{5}-\d{3}\b/);
        return REDACTED + (cep ? ' CEP ' + cep[0] : '');
      }
      if (!labelMatch) {
        return line.replace(/\b\d{6,}\b/g, (m, off) => {
          const around = line.slice(Math.max(0, off - 6), off + m.length + 6);
          return /\d{5}-\d{3}/.test(around) ? m : REDACTED;
        });
      }
      const cut = labelMatch.index + labelMatch[0].length;
      const head = line.slice(0, cut);
      const tail = line.slice(cut);
      const cep = tail.match(/\b\d{5}-\d{3}\b/);
      if (!tail.replace(/[:\-–\s]/g, '')) return head;
      return head + ' ' + REDACTED + (cep ? ' CEP ' + cep[0] : '');
    }).join('\n');
  }

  function lineKey(word) {
    const b = word.bbox || {};
    return Math.round(((b.y0 || 0) + (b.y1 || 0)) / 2 / 12);
  }

  // Recebe palavras do Tesseract ({ text, bbox:{x0,y0,x1,y1} }) e devolve caixas a cobrir.
  function findSensitiveBoxes(words) {
    const list = (words || []).filter((w) => w && typeof w.text === 'string' && w.bbox);
    const lines = new Map();
    for (const w of list) {
      const k = lineKey(w);
      if (!lines.has(k)) lines.set(k, []);
      lines.get(k).push(w);
    }
    const boxes = [];
    const add = (w) => boxes.push({ x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 });
    const ordered = Array.from(lines.entries()).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    let maskWholeNext = false;
    for (const group of ordered) {
      group.sort((a, b) => a.bbox.x0 - b.bbox.x0);
      const tokens = group.map((w) => stripAccents(w.text).toUpperCase());
      const joined = tokens.join(' ');
      const label = joined.match(SENSITIVE_LABEL);
      const labelEnd = label ? label.index + label[0].length : -1;
      const labelOnly = Boolean(label && joined.replace(SENSITIVE_LABEL, '').replace(/[:\-–]/g, '').trim() === '');
      const address = !label && ADDRESS_LINE.test(joined) && !KEEP_LINE.test(joined);
      const carry = maskWholeNext && !KEEP_LINE.test(joined);
      maskWholeNext = labelOnly;
      let cursor = 0;
      for (let i = 0; i < group.length; i++) {
        const w = group[i];
        const raw = w.text.trim();
        const start = cursor;
        cursor += tokens[i].length + 1;
        const isCep = /^\d{5}-?\d{3}$/.test(raw);
        if (isCep) continue;
        if (carry || address) { add(w); continue; }
        if (/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/.test(raw) || /\d{3}\.?\d{3}\.?\d{3}-?\d{2}/.test(raw) || /@/.test(raw)) {
          add(w);
          continue;
        }
        if (label && !labelOnly && start >= labelEnd) {
          add(w);
          continue;
        }
        if (/^\d{6,}$/.test(raw)) add(w);
      }
    }
    return boxes;
  }

  function averageHistory(history) {
    const vals = (history || []).map((h) => Number(h.kwh)).filter((v) => Number.isFinite(v) && v >= 0);
    if (!vals.length) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }

  function fioBMultiplierForYear(year) {
    const y = Number(year);
    if (y <= 2026) return 0.60;
    if (y === 2027) return 0.75;
    return 0.90;
  }

  function estimateSystem(input) {
    const o = input || {};
    const consumption = Number(o.monthlyKwh);
    const hsp = Number(o.hsp);
    const pr = Number.isFinite(Number(o.pr)) && Number(o.pr) > 0 ? Number(o.pr) : PR_DEFAULT;
    const moduleWp = Number(o.moduleWp) > 0 ? Number(o.moduleWp) : MODULE_WP_DEFAULT;
    const tariff = Number(o.tariff);
    const costPerKwp = Number(o.costPerKwp) > 0 ? Number(o.costPerKwp) : 4500;
    if (!(consumption > 0) || !(hsp > 0)) return { ok: false, reason: 'Informe consumo mensal e HSP válidos.' };

    const availability = AVAILABILITY_KWH[o.connectionType] || AVAILABILITY_KWH.bi;
    const connectionAssumed = !AVAILABILITY_KWH[o.connectionType];
    // Dimensiona para o consumo compensável: acima do custo de disponibilidade.
    const compensableMonthly = Math.max(0, consumption - availability);
    const targetMonthly = compensableMonthly > 0 ? compensableMonthly : consumption;
    const suggestedKwp = targetMonthly / (hsp * DAYS_PER_MONTH * pr);
    const modules = Math.max(1, Math.ceil((suggestedKwp * 1000) / moduleWp));
    const installedKwp = Math.round(modules * moduleWp) / 1000;
    const annualGeneration = installedKwp * hsp * 365 * pr;
    const annualConsumption = consumption * 12;
    const annualAvailability = availability * 12;
    const offsetKwh = Math.min(annualGeneration, Math.max(0, annualConsumption - annualAvailability));

    const year = Number(o.year) || new Date().getFullYear();
    const fioBMult = o.gd1 ? 0 : fioBMultiplierForYear(year);
    const fioBShare = Number.isFinite(Number(o.fioBShare)) ? Number(o.fioBShare) : FIOB_SHARE_DEFAULT;
    const simultaneity = Number.isFinite(Number(o.simultaneity)) ? Number(o.simultaneity) : SIMULTANEITY_DEFAULT;
    const hasTariff = tariff > 0;
    const injected = offsetKwh * (1 - simultaneity);
    const fioBCost = hasTariff ? injected * tariff * fioBShare * fioBMult : 0;
    const grossSavings = hasTariff ? offsetKwh * tariff : null;
    const netSavings = hasTariff ? Math.max(0, grossSavings - fioBCost) : null;
    const investment = installedKwp * costPerKwp;
    const payback = netSavings > 0 ? investment / netSavings : null;

    const wind = estimateWind(o.windMs, o.windHeightM);

    return {
      ok: true,
      pr,
      hsp,
      moduleWp,
      monthlyKwh: consumption,
      availabilityKwh: availability,
      connectionAssumed,
      compensableMonthly,
      suggestedKwp,
      modules,
      installedKwp,
      annualGeneration,
      annualConsumption,
      offsetKwh,
      tariff: hasTariff ? tariff : null,
      fioBYear: year,
      fioBMultiplier: fioBMult,
      fioBShare,
      simultaneity,
      fioBCost,
      grossSavings,
      netSavings,
      monthlySavings: netSavings !== null ? netSavings / 12 : null,
      costPerKwp,
      investment,
      payback,
      wind
    };
  }

  function estimateWind(windMs, heightM) {
    const v = Number(windMs);
    if (!(v > 0)) return null;
    const powerDensity = 0.5 * AIR_DENSITY * Math.pow(v, 3);
    let level = 'baixo';
    if (v >= 6) level = 'bom';
    else if (v >= 4.5) level = 'moderado';
    return {
      windMs: v,
      heightM: heightM || 10,
      powerDensityWm2: powerDensity,
      betzWm2: powerDensity * (16 / 27),
      level
    };
  }

  function buildCompactSummary(fields, estimate) {
    const f = fields || {};
    const parts = [];
    if (f.distributor) parts.push('distribuidora ' + f.distributor);
    if (f.city) parts.push('cidade ' + f.city + (f.uf ? '/' + f.uf : ''));
    if (Number(f.consumptionKwh) > 0) parts.push('consumo ' + Math.round(f.consumptionKwh) + ' kWh/mês');
    if (f.history && f.history.length >= 2) {
      const avg = averageHistory(f.history);
      if (avg !== null) parts.push('média ' + f.history.length + ' meses ' + Math.round(avg) + ' kWh');
    }
    if (Number(f.tariffBrlKwh) > 0) parts.push('tarifa R$ ' + Number(f.tariffBrlKwh).toFixed(3) + '/kWh');
    if (f.referenceMonth) parts.push('ref. ' + f.referenceMonth);
    if (estimate && estimate.ok) {
      parts.push('HSP ' + Number(estimate.hsp).toFixed(2));
      parts.push('sugestão ' + estimate.installedKwp.toFixed(2) + ' kWp (' + estimate.modules + ' mód.)');
      parts.push('geração ' + Math.round(estimate.annualGeneration) + ' kWh/ano');
      if (estimate.netSavings !== null) parts.push('economia líquida R$ ' + Math.round(estimate.netSavings) + '/ano');
      if (estimate.payback !== null) parts.push('payback ' + estimate.payback.toFixed(1) + ' anos');
      if (estimate.wind) parts.push('vento ' + estimate.wind.windMs.toFixed(1) + ' m/s (' + estimate.wind.level + ')');
    }
    return parts.join(' · ').slice(0, 420);
  }

  const api = {
    parsePtBrNumber,
    parseBillText,
    averageHistory,
    estimateSystem,
    estimateWind,
    buildCompactSummary,
    redactSensitiveText,
    findSensitiveBoxes,
    fioBMultiplierForYear,
    toYearMonth,
    toExtractorResult,
    constants: { PR_DEFAULT, MODULE_WP_DEFAULT, AVAILABILITY_KWH, FIOB_SHARE_DEFAULT, SIMULTANEITY_DEFAULT }
  };

  // ===================== Interface (somente navegador) =====================
  function initBillUi() {
    // A interface de foto/recorte fica na página conta-energia.html (PR #5).
    // Não injeta uma segunda interface na calculadora.
    if (typeof document === 'undefined') return;
    if (document.body && document.body.classList.contains('bill-page')) {
      initContaEnergiaBridge();
      return;
    }
    initAssistantLink();
    return;
    if (document.getElementById('bill-estimator')) return;
    const anchor = document.querySelector('.calculator');
    if (!anchor) return;

    const style = document.createElement('style');
    style.textContent = [
      '#bill-estimator{margin:1rem 0;padding:0.9rem;border:1px solid rgba(6,182,212,.35);border-radius:12px;background:rgba(15,23,42,.72);color:inherit}',
      '#bill-estimator h3{margin:0 0 .4rem}',
      '#bill-estimator .bill-privacy{font-size:.82rem;line-height:1.35;padding:.55rem .65rem;border-radius:8px;background:rgba(16,185,129,.10);border:1px solid rgba(16,185,129,.35)}',
      '#bill-estimator .bill-guide{font-size:.82rem;margin:.5rem 0}',
      '#bill-estimator .bill-actions{display:flex;flex-wrap:wrap;gap:.45rem;margin:.5rem 0}',
      '#bill-estimator button{cursor:pointer}',
      '#bill-estimator .bill-crop-wrap{position:relative;max-width:100%;touch-action:none;display:inline-block}',
      '#bill-estimator canvas{max-width:100%;height:auto;display:block;border-radius:6px}',
      '#bill-estimator .bill-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.45rem;margin:.5rem 0}',
      '#bill-estimator label{display:flex;flex-direction:column;gap:.15rem;font-size:.8rem}',
      '#bill-estimator input,#bill-estimator select{padding:.35rem .45rem;border-radius:6px;border:1px solid rgba(148,163,184,.4);background:#0b1120;color:inherit;min-width:0}',
      '#bill-estimator .bill-status{font-size:.8rem;min-height:1.1rem;color:#67e8f9}',
      '#bill-estimator .bill-results{font-size:.86rem}',
      '#bill-estimator .bill-results div{display:flex;justify-content:space-between;gap:.6rem;padding:.2rem 0;border-bottom:1px solid rgba(148,163,184,.15)}',
      '#bill-estimator .hidden{display:none!important}',
      '#bill-estimator .bill-map{margin:.5rem 0}#bill-estimator .bill-map svg{width:100%;max-width:420px;height:auto;display:block}#bill-estimator .bill-map figcaption{font-size:.75rem;opacity:.85}',
      '#bill-estimator #bill-crop-canvas{touch-action:none;max-width:100%;cursor:crosshair}',
      '#bill-estimator .bill-optin{font-size:.8rem;display:flex;gap:.4rem;align-items:flex-start}'
    ].join('');
    document.head.appendChild(style);

    const sec = document.createElement('section');
    sec.id = 'bill-estimator';
    sec.setAttribute('aria-label', 'Estimativa pela foto da conta de luz');
    sec.innerHTML = [
      '<h3>Estimativa pela foto da conta de luz</h3>',
      '<p class="bill-privacy"><strong>Privacidade:</strong> a leitura é feita <strong>no seu navegador</strong>. A foto não é armazenada nem enviada: fica só na memória e é descartada após a leitura. Não coletamos dados pessoais. Fotografe ou recorte apenas consumo/histórico em kWh, tarifa, período e, se quiser, cidade/CEP — sem nome, CPF/CNPJ, endereço completo ou número da UC.</p>',
      '<div class="bill-guide"><strong>O que capturar:</strong> ✅ consumo em kWh e “Histórico de consumo” · ✅ tarifa (R$/kWh) ou total · ✅ mês de referência · ✅ cidade/CEP. ❌ nome, CPF/CNPJ, endereço, nº da UC/instalação/cliente.</div>',
      '<figure class="bill-map" aria-label="Mapa das áreas da conta"><svg viewBox="0 0 320 180" role="img" aria-labelledby="bill-map-title"><title id="bill-map-title">Áreas úteis e áreas a evitar na foto da conta</title><rect x="4" y="4" width="312" height="172" rx="8" fill="#0f172a" stroke="#334155"/><rect x="14" y="14" width="150" height="28" fill="#7f1d1d"/><text x="20" y="32" fill="#fecaca" font-size="11">Nome / CPF — evitar</text><rect x="176" y="14" width="130" height="28" fill="#7f1d1d"/><text x="182" y="32" fill="#fecaca" font-size="11">UC / instalação — evitar</text><rect x="14" y="50" width="292" height="24" fill="#7f1d1d"/><text x="20" y="66" fill="#fecaca" font-size="11">Endereço completo — evitar</text><rect x="14" y="82" width="140" height="36" fill="#14532d"/><text x="20" y="104" fill="#bbf7d0" font-size="11">Consumo kWh / tarifa</text><rect x="166" y="82" width="140" height="36" fill="#14532d"/><text x="172" y="104" fill="#bbf7d0" font-size="11">Mês de referência</text><rect x="14" y="126" width="180" height="40" fill="#14532d"/><text x="20" y="150" fill="#bbf7d0" font-size="11">Histórico de consumo</text><rect x="206" y="126" width="100" height="40" fill="#14532d"/><text x="214" y="150" fill="#bbf7d0" font-size="11">Cidade / CEP</text></svg><figcaption>Verde: capture ou selecione. Vermelho: deixe fora do recorte.</figcaption></figure>',
      '<div class="bill-actions">',
      '<label class="ai-btn-secondary" style="padding:.35rem .6rem;border-radius:6px;border:1px solid rgba(148,163,184,.4)">Enviar foto (JPEG/PNG)<input type="file" id="bill-file" accept="image/jpeg,image/png" hidden></label>',
      '<label class="ai-btn-secondary" style="padding:.35rem .6rem;border-radius:6px;border:1px solid rgba(148,163,184,.4)">Tirar foto<input type="file" id="bill-camera" accept="image/*" capture="environment" hidden></label>',
      '</div>',
      '<div id="bill-crop-area" class="hidden">',
      '<p class="bill-guide">Arraste sobre a imagem para selecionar só a área necessária. Sem seleção, a imagem inteira é usada.</p>',
      '<div class="bill-crop-wrap"><canvas id="bill-crop-canvas"></canvas></div>',
      '<div class="bill-actions"><button type="button" id="bill-read-btn">Ler área selecionada (local)</button><button type="button" id="bill-discard-btn">Descartar foto</button></div>',
      '</div>',
      '<div class="bill-status" id="bill-status" role="status" aria-live="polite"></div>',
      '<div class="bill-grid">',
      '<label>Consumo mensal (kWh)<input type="number" id="bill-consumption" min="1" step="1" inputmode="decimal"></label>',
      '<label>Tarifa (R$/kWh)<input type="number" id="bill-tariff" min="0.05" step="0.001" inputmode="decimal"></label>',
      '<label>Mês de referência<input type="text" id="bill-reference" maxlength="12" placeholder="MM/AAAA"></label>',
      '<label>Distribuidora<input type="text" id="bill-distributor" maxlength="40"></label>',
      '<label>Cidade<input type="text" id="bill-city" maxlength="60"></label>',
      '<label>UF<input type="text" id="bill-uf" maxlength="2"></label>',
      '<label>Ligação<select id="bill-connection"><option value="">Não sei (assume bifásico)</option><option value="mono">Monofásico</option><option value="bi">Bifásico</option><option value="tri">Trifásico</option></select></label>',
      '<label>Regra Fio B<select id="bill-rule"><option value="new">Nova conexão (ano atual)</option><option value="gd1">GD I (sem Fio B até 2045)</option></select></label>',
      '<label>Custo do sistema (R$/kWp)<input type="number" id="bill-cost" value="4500" min="500" step="100"></label>',
      '</div>',
      '<p class="bill-guide" id="bill-history"></p>',
      '<label class="bill-optin"><input type="checkbox" id="bill-gemini-optin"> <span>Opcional: pedir ao Gemini para revisar <strong>somente o texto extraído e já sem dados pessoais</strong>. Desmarcado por padrão. A foto nunca é enviada. Disponível apenas quando o servidor com Gemini estiver ativo.</span></label>',
      '<div class="bill-actions"><button type="button" id="bill-estimate-btn">Estimar geração e economia</button><button type="button" id="bill-apply-btn" disabled>Usar na calculadora</button><button type="button" id="bill-gemini-btn" class="hidden">Revisar texto com Gemini</button></div>',
      '<div class="bill-results" id="bill-results" aria-live="polite"></div>'
    ].join('');
    anchor.insertAdjacentElement('afterend', sec);

    const $ = (id) => document.getElementById(id);
    const status = (msg) => { $('bill-status').textContent = msg || ''; };

    // Estado somente em memória.
    let sourceImage = null; // ImageBitmap ou HTMLImageElement
    let selection = null; // em coordenadas do canvas exibido
    let dragStart = null;
    let lastParsed = null;
    let lastEstimate = null;
    let lastOcrText = '';

    function clearCanvas(c) {
      if (!c) return;
      const ctx = c.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, c.width, c.height);
      c.width = 1;
      c.height = 1;
    }

    function releaseImage() {
      if (sourceImage && typeof sourceImage.close === 'function') {
        try { sourceImage.close(); } catch (_) {}
      }
      sourceImage = null;
      selection = null;
      dragStart = null;
      clearCanvas($('bill-crop-canvas'));
      $('bill-crop-area').classList.add('hidden');
    }

    async function loadFile(file, inputEl) {
      if (!file) return;
      if (!/^image\/(jpeg|png)$/.test(file.type)) {
        status('Envie uma imagem JPEG ou PNG.');
        if (inputEl) inputEl.value = '';
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        status('Imagem muito grande (máx. 15 MB).');
        if (inputEl) inputEl.value = '';
        return;
      }
      releaseImage();
      try {
        if (typeof createImageBitmap === 'function') {
          sourceImage = await createImageBitmap(file, { imageOrientation: 'from-image' });
        } else {
          const url = URL.createObjectURL(file);
          try {
            sourceImage = await new Promise((resolve, reject) => {
              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = reject;
              img.src = url;
            });
          } finally {
            URL.revokeObjectURL(url);
          }
        }
        drawCropPreview();
        $('bill-crop-area').classList.remove('hidden');
        status('Selecione a área com consumo, histórico e tarifa e toque em “Ler área selecionada”.');
      } catch (_) {
        status('Não foi possível abrir a imagem. Preencha os campos manualmente.');
      } finally {
        // O input não mantém referência ao arquivo.
        if (inputEl) inputEl.value = '';
      }
    }

    function drawCropPreview() {
      const c = $('bill-crop-canvas');
      if (!sourceImage || !c) return;
      const w = sourceImage.width;
      const h = sourceImage.height;
      const scale = Math.min(1, 900 / w);
      c.width = Math.round(w * scale);
      c.height = Math.round(h * scale);
      const ctx = c.getContext('2d');
      ctx.drawImage(sourceImage, 0, 0, c.width, c.height);
      if (selection) {
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2;
        ctx.fillStyle = 'rgba(34,211,238,.15)';
        ctx.fillRect(selection.x, selection.y, selection.w, selection.h);
        ctx.strokeRect(selection.x, selection.y, selection.w, selection.h);
      }
    }

    function pointerPos(ev) {
      const c = $('bill-crop-canvas');
      const r = c.getBoundingClientRect();
      return {
        x: (ev.clientX - r.left) * (c.width / r.width),
        y: (ev.clientY - r.top) * (c.height / r.height)
      };
    }

    const cropCanvas = $('bill-crop-canvas');
    cropCanvas.addEventListener('pointerdown', (ev) => {
      if (!sourceImage) return;
      dragStart = pointerPos(ev);
      selection = null;
      try { cropCanvas.setPointerCapture(ev.pointerId); } catch (_) {}
    });
    cropCanvas.addEventListener('pointermove', (ev) => {
      if (!dragStart) return;
      const p = pointerPos(ev);
      selection = {
        x: Math.min(dragStart.x, p.x),
        y: Math.min(dragStart.y, p.y),
        w: Math.abs(p.x - dragStart.x),
        h: Math.abs(p.y - dragStart.y)
      };
      drawCropPreview();
    });
    cropCanvas.addEventListener('pointerup', () => {
      if (selection && (selection.w < 12 || selection.h < 12)) selection = null;
      dragStart = null;
      drawCropPreview();
    });

    // Recorte + pré-processamento: escala, tons de cinza e contraste.
    function buildProcessedCanvas() {
      const w = sourceImage.width;
      const h = sourceImage.height;
      const preview = $('bill-crop-canvas');
      const ratio = w / preview.width;
      let sx = 0, sy = 0, sw = w, sh = h;
      if (selection) {
        sx = Math.max(0, selection.x * ratio);
        sy = Math.max(0, selection.y * ratio);
        sw = Math.min(w - sx, selection.w * ratio);
        sh = Math.min(h - sy, selection.h * ratio);
      }
      const target = Math.min(2, Math.max(1, 1800 / Math.max(sw, sh)));
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(sw * target));
      out.height = Math.max(1, Math.round(sh * target));
      const ctx = out.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(sourceImage, sx, sy, sw, sh, 0, 0, out.width, out.height);
      const img = ctx.getImageData(0, 0, out.width, out.height);
      const d = img.data;
      const contrast = 1.35;
      for (let i = 0; i < d.length; i += 4) {
        const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const v = Math.max(0, Math.min(255, (g - 128) * contrast + 128));
        d[i] = d[i + 1] = d[i + 2] = v;
      }
      ctx.putImageData(img, 0, 0);
      return out;
    }

    let tesseractPromise = null;
    function loadTesseract() {
      if (globalScope.Tesseract) return Promise.resolve(globalScope.Tesseract);
      if (tesseractPromise) return tesseractPromise;
      tesseractPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = TESSERACT_SCRIPT;
        s.async = true;
        s.crossOrigin = 'anonymous';
        s.onload = () => globalScope.Tesseract ? resolve(globalScope.Tesseract) : reject(new Error('Tesseract indisponível'));
        s.onerror = () => { tesseractPromise = null; reject(new Error('Falha ao carregar OCR')); };
        document.head.appendChild(s);
      });
      return tesseractPromise;
    }

    function collectWords(data) {
      if (Array.isArray(data.words) && data.words.length) return data.words;
      const words = [];
      (data.blocks || []).forEach((b) => (b.paragraphs || []).forEach((p) => (p.lines || []).forEach((l) => (l.words || []).forEach((w) => words.push(w)))));
      return words;
    }

    async function readSelection() {
      if (!sourceImage) return;
      status('Preparando imagem…');
      let canvas = null;
      let worker = null;
      try {
        canvas = buildProcessedCanvas();
        // A foto original é liberada assim que o recorte processado existe.
        const processed = canvas;
        releaseImage();
        status('Carregando OCR local (português)…');
        const T = await loadTesseract();
        worker = await T.createWorker('por');
        status('Lendo a conta no seu navegador…');
        const res = await worker.recognize(processed, {}, { text: true, blocks: true });
        const text = res && res.data ? String(res.data.text || '') : '';
        const words = res && res.data ? collectWords(res.data) : [];
        // Cobre dados pessoais na própria imagem processada (útil para conferência visual; nada é enviado).
        const boxes = findSensitiveBoxes(words);
        const ctx = processed.getContext('2d');
        ctx.fillStyle = '#000';
        boxes.forEach((b) => ctx.fillRect(b.x0 - 2, b.y0 - 2, (b.x1 - b.x0) + 4, (b.y1 - b.y0) + 4));
        lastOcrText = redactSensitiveText(text);
        lastParsed = parseBillText(text);
        fillForm(lastParsed);
        const found = lastParsed.consumptionKwh !== null;
        status(found
          ? 'Leitura concluída. Confira e corrija os campos antes de estimar.'
          : 'Não identifiquei o consumo. Preencha os campos manualmente.');
      } catch (err) {
        status('OCR local indisponível (sem internet para baixar o leitor ou falha na leitura). Preencha os campos manualmente.');
      } finally {
        if (worker) { try { await worker.terminate(); } catch (_) {} }
        clearCanvas(canvas);
        canvas = null;
        releaseImage();
      }
    }

    function fillForm(p) {
      if (!p) return;
      if (p.consumptionKwh !== null) $('bill-consumption').value = String(p.consumptionKwh);
      if (p.tariffBrlKwh !== null) $('bill-tariff').value = String(p.tariffBrlKwh);
      $('bill-reference').value = p.referenceMonth || '';
      $('bill-distributor').value = p.distributor || '';
      $('bill-city').value = p.city || '';
      $('bill-uf').value = p.uf || '';
      if (p.connectionType) $('bill-connection').value = p.connectionType;
      const hist = p.history || [];
      const avg = averageHistory(hist);
      $('bill-history').textContent = hist.length
        ? 'Histórico lido (' + hist.length + ' meses): ' + hist.map((h) => h.month + ' ' + h.kwh).join(' · ') + (avg !== null ? ' · média ' + Math.round(avg) + ' kWh' : '')
        : '';
      if (p.tariffSource && /total/.test(p.tariffSource)) {
        $('bill-history').textContent += ' · Tarifa estimada por ' + p.tariffSource + '.';
      }
    }

    function currentState() {
      try {
        return globalScope.RenewHubContext && typeof globalScope.RenewHubContext.getState === 'function'
          ? globalScope.RenewHubContext.getState()
          : null;
      } catch (_) { return null; }
    }

    async function geocodeCity(city, uf) {
      const q = [city, uf, 'Brasil'].filter(Boolean).join(', ');
      const url = 'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=5&language=pt&format=json';
      const res = await fetch(url);
      if (!res.ok) throw new Error('geocode');
      const data = await res.json();
      const list = Array.isArray(data.results) ? data.results : [];
      const wanted = stripAccents(uf || '').toUpperCase();
      const ufNames = { AC:'ACRE',AL:'ALAGOAS',AP:'AMAPA',AM:'AMAZONAS',BA:'BAHIA',CE:'CEARA',DF:'DISTRITO FEDERAL',ES:'ESPIRITO SANTO',GO:'GOIAS',MA:'MARANHAO',MT:'MATO GROSSO',MS:'MATO GROSSO DO SUL',MG:'MINAS GERAIS',PA:'PARA',PB:'PARAIBA',PR:'PARANA',PE:'PERNAMBUCO',PI:'PIAUI',RJ:'RIO DE JANEIRO',RN:'RIO GRANDE DO NORTE',RS:'RIO GRANDE DO SUL',RO:'RONDONIA',RR:'RORAIMA',SC:'SANTA CATARINA',SP:'SAO PAULO',SE:'SERGIPE',TO:'TOCANTINS' };
      const pick = list.find((r) => r.country_code === 'BR' && (!wanted || stripAccents(r.admin1 || '').toUpperCase() === ufNames[wanted])) || list[0] || null;
      if (!pick) throw new Error('Cidade não encontrada: ' + q);
      return { lat: Number(pick.latitude), lon: Number(pick.longitude), label: [pick.name, pick.admin1].filter(Boolean).join(', ') };
    }

    async function nasaClimate(lat, lon) {
      const url = 'https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN,WS10M,WS50M&community=RE&longitude=' + encodeURIComponent(lon) + '&latitude=' + encodeURIComponent(lat) + '&format=JSON';
      const res = await fetch(url);
      if (!res.ok) throw new Error('nasa');
      const data = await res.json();
      const p = (data && data.properties && data.properties.parameter) || {};
      const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v > -900;
      return {
        ghi: ok(p.ALLSKY_SFC_SW_DWN && p.ALLSKY_SFC_SW_DWN.ANN) ? p.ALLSKY_SFC_SW_DWN.ANN : null,
        ws10m: ok(p.WS10M && p.WS10M.ANN) ? p.WS10M.ANN : null,
        ws50m: ok(p.WS50M && p.WS50M.ANN) ? p.WS50M.ANN : null
      };
    }

    function fmt(n, d) {
      return Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
    }

    async function runEstimate() {
      const consumption = Number($('bill-consumption').value);
      if (!(consumption > 0)) { status('Informe o consumo mensal (kWh).'); return; }
      status('Buscando dados solares e de vento…');
      try {
        let lat = null, lon = null, label = '';
        const city = $('bill-city').value.trim();
        const st = currentState();
        if (city) {
          const g = await geocodeCity(city, $('bill-uf').value.trim());
          lat = g.lat; lon = g.lon; label = g.label;
        } else if (st && Number.isFinite(st.lat) && Number.isFinite(st.lon)) {
          lat = st.lat; lon = st.lon; label = st.locationLabel || 'ponto selecionado no mapa';
        } else {
          status('Informe a cidade da conta ou selecione um ponto no mapa.');
          return;
        }
        let ghi = null, wind = null, windH = 10, solarPotential = null;
        const samePoint = st && Number.isFinite(st.lat) && Math.abs(st.lat - lat) < 0.01 && Math.abs(st.lon - lon) < 0.01;
        const clim = samePoint && st ? Number(st.climatologyGhi || (st.metrics && st.metrics.climatologyGhi)) : NaN;
        if (samePoint && clim > 0) {
          ghi = clim;
          wind = Number(st.metrics.ws50m) > 0 ? Number(st.metrics.ws50m) : (Number(st.metrics.wind) > 0 ? Number(st.metrics.wind) : null);
          windH = Number(st.metrics.ws50m) > 0 ? 50 : 10;
        } else {
          const c = await nasaClimate(lat, lon);
          ghi = c.ghi;
          wind = c.ws50m || c.ws10m;
          windH = c.ws50m ? 50 : 10;
        }
        if (!(ghi > 0)) { status('Sem dados de irradiação para este local.'); return; }

        const tariffInput = Number($('bill-tariff').value);
        const costInput = Number($('bill-cost').value) || (st && st.calc && st.calc.costPerKwp) || 4500;
        lastEstimate = estimateSystem({
          monthlyKwh: consumption,
          hsp: ghi,
          tariff: tariffInput > 0 ? tariffInput : (st && st.calc ? st.calc.tariff : 0),
          costPerKwp: costInput,
          connectionType: $('bill-connection').value || null,
          gd1: $('bill-rule').value === 'gd1',
          windMs: wind,
          windHeightM: windH
        });
        renderEstimate(lastEstimate, label);
        $('bill-apply-btn').disabled = false;
        publishSummary();
        status('Estimativa pronta. É um pré-dimensionamento; confirme com um projeto técnico.');
      } catch (err) {
        status('Não foi possível obter os dados do local. Verifique a cidade ou selecione um ponto no mapa.');
      }
    }

    function renderEstimate(e, label) {
      if (!e || !e.ok) return;
      const rows = [
        ['Local', label || '—'],
        ['HSP (climatologia NASA POWER)', fmt(e.hsp, 2) + ' h/dia'],
        ['Sistema sugerido', fmt(e.installedKwp, 2) + ' kWp · ' + e.modules + ' módulos de ' + e.moduleWp + ' Wp'],
        ['Geração anual estimada', fmt(Math.round(e.annualGeneration), 0) + ' kWh/ano'],
        ['Custo de disponibilidade considerado', e.availabilityKwh + ' kWh/mês' + (e.connectionAssumed ? ' (bifásico assumido)' : '')],
        ['Economia anual líquida (Fio B ' + Math.round(e.fioBMultiplier * 100) + '%, ' + e.fioBYear + ')', e.netSavings !== null ? 'R$ ' + fmt(Math.round(e.netSavings), 0) : 'informe a tarifa'],
        ['Investimento estimado', 'R$ ' + fmt(Math.round(e.investment), 0)],
        ['Payback simples', e.payback !== null ? fmt(e.payback, 1) + ' anos' : '—']
      ];
      if (e.wind) {
        const note = e.wind.level === 'baixo'
          ? 'vento baixo: eólica pouco indicada'
          : (e.wind.level === 'moderado' ? 'vento moderado: avaliar microeólica' : 'bom potencial eólico');
        rows.push(['Vento a ' + e.wind.heightM + ' m', fmt(e.wind.windMs, 1) + ' m/s · ' + fmt(e.wind.powerDensityWm2, 0) + ' W/m² disponíveis · ' + note]);
      }
      $('bill-results').innerHTML = rows.map((r) => '<div><strong>' + r[0] + '</strong><span>' + String(r[1]).replace(/</g, '&lt;') + '</span></div>').join('') +
        '<p class="bill-guide">Premissas: PR ' + Math.round(e.pr * 100) + '%, simultaneidade ' + Math.round(e.simultaneity * 100) + '%, Fio B = ' + Math.round(e.fioBShare * 100) + '% da tarifa. Não inclui impostos específicos, bandeiras nem reajustes.</p>';
    }

    function publishSummary() {
      const fields = {
        distributor: $('bill-distributor').value.trim(),
        city: $('bill-city').value.trim(),
        uf: $('bill-uf').value.trim(),
        consumptionKwh: Number($('bill-consumption').value),
        tariffBrlKwh: Number($('bill-tariff').value),
        referenceMonth: $('bill-reference').value.trim(),
        history: lastParsed ? lastParsed.history : []
      };
      const summary = redactSensitiveText(buildCompactSummary(fields, lastEstimate));
      globalScope.RenewHubBillEstimate = { summary: summary.slice(0, 420), updatedAt: Date.now() };
      globalScope.dispatchEvent(new CustomEvent('renewhub:bill-estimate', { detail: { summary } }));
    }

    async function reviewWithGemini() {
      if (!$('bill-gemini-optin').checked) return;
      const text = redactSensitiveText(lastOcrText || '');
      if (!text.trim()) { status('Leia uma conta antes de pedir a revisão.'); return; }
      status('Enviando somente o texto sem dados pessoais ao Gemini…');
      try {
        const res = await fetch('./api/ai-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'bill-extract', text: text.slice(0, 2500) })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.fields) throw new Error('gemini');
        const f = data.fields;
        if (Number(f.consumptionKwh) > 0) $('bill-consumption').value = String(Number(f.consumptionKwh));
        if (Number(f.tariffBrlKwh) > 0) $('bill-tariff').value = String(Number(f.tariffBrlKwh));
        if (f.referenceMonth) $('bill-reference').value = String(f.referenceMonth).slice(0, 12);
        if (f.distributor) $('bill-distributor').value = String(f.distributor).slice(0, 40);
        if (f.city) $('bill-city').value = String(f.city).slice(0, 60);
        if (f.uf) $('bill-uf').value = String(f.uf).slice(0, 2);
        status('Revisão concluída. Confira os campos.');
      } catch (_) {
        status('Revisão externa indisponível. Os dados lidos localmente continuam válidos para edição.');
      }
    }

    $('bill-file').addEventListener('change', (e) => loadFile(e.target.files && e.target.files[0], e.target));
    $('bill-camera').addEventListener('change', (e) => loadFile(e.target.files && e.target.files[0], e.target));
    $('bill-read-btn').addEventListener('click', readSelection);
    $('bill-discard-btn').addEventListener('click', () => { releaseImage(); lastOcrText = ''; status('Foto descartada.'); });
    globalScope.addEventListener('pagehide', () => { releaseImage(); lastOcrText = ''; });
    $('bill-estimate-btn').addEventListener('click', runEstimate);
    $('bill-gemini-btn').addEventListener('click', reviewWithGemini);
    $('bill-gemini-optin').addEventListener('change', (e) => {
      $('bill-gemini-btn').classList.toggle('hidden', !e.target.checked);
    });
    $('bill-apply-btn').addEventListener('click', () => {
      if (!lastEstimate || !lastEstimate.ok) return;
      const ctxApi = globalScope.RenewHubContext;
      if (ctxApi && typeof ctxApi.applySystemSize === 'function') ctxApi.applySystemSize(lastEstimate.installedKwp);
      const tariffEl = document.getElementById('tariff');
      const t = Number($('bill-tariff').value);
      if (tariffEl && t > 0) {
        tariffEl.value = String(t);
        const btn = document.getElementById('calc-btn');
        if (btn) btn.click();
      }
      const cons = document.getElementById('ai-monthly-consumption');
      if (cons && Number($('bill-consumption').value) > 0) cons.value = String(Math.round(Number($('bill-consumption').value)));
      status('Sistema sugerido aplicado na calculadora.');
    });

    // Botão no assistente.
    function ensureAssistantChip() {
      const quick = document.querySelector('.ai-quick-prompts');
      if (!quick || document.getElementById('bill-assistant-btn')) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.id = 'bill-assistant-btn';
      b.className = 'ai-chip';
      b.textContent = 'Analisar conta de luz';
      b.addEventListener('click', () => {
        sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        $('bill-file').focus();
      });
      quick.appendChild(b);
    }
    ensureAssistantChip();
    // O assistente redesenha os atalhos; recoloca o botão se ele for removido.
    const chipHost = document.querySelector('.ai-quick-prompts');
    if (chipHost && typeof MutationObserver === 'function') {
      new MutationObserver(() => ensureAssistantChip()).observe(chipHost, { childList: true });
    }
  }


  const MONTH_NUM = { JAN: '01', FEV: '02', MAR: '03', ABR: '04', MAI: '05', JUN: '06', JUL: '07', AGO: '08', SET: '09', OUT: '10', NOV: '11', DEZ: '12' };

  function toYearMonth(ref) {
    if (!ref) return null;
    const s = String(ref).trim().toUpperCase();
    let m = s.match(/^(0?[1-9]|1[0-2])\/(20\d{2}|\d{2})$/);
    if (m) {
      const year = m[2].length === 2 ? '20' + m[2] : m[2];
      return year + '-' + String(m[1]).padStart(2, '0');
    }
    m = s.match(/^(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\/(20\d{2}|\d{2})$/);
    if (m) {
      const year = m[2].length === 2 ? '20' + m[2] : m[2];
      return year + '-' + MONTH_NUM[m[1]];
    }
    m = s.match(/^(20\d{2})-(0[1-9]|1[0-2])$/);
    return m ? m[0] : null;
  }

  function toExtractorResult(parsed) {
    const p = parsed || {};
    const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
    return {
      distribuidora: p.distributor || null,
      mesReferencia: toYearMonth(p.referenceMonth),
      consumoKwh: num(p.consumptionKwh),
      valorTotal: typeof p.totalBrl === 'number' && Number.isFinite(p.totalBrl) && p.totalBrl >= 0 ? p.totalBrl : null,
      tarifaKwh: num(p.tariffBrlKwh),
      source: 'ocr'
    };
  }

  let lastRedactedText = '';
  let lastParsedBill = null;

  function abortError() {
    return new DOMException('Cancelado', 'AbortError');
  }

  async function decodeBillImage(file) {
    if (typeof createImageBitmap === 'function') {
      return createImageBitmap(file, { imageOrientation: 'from-image' });
    }
    const url = URL.createObjectURL(file);
    try {
      return await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Não foi possível abrir a imagem.'));
        img.src = url;
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function preprocessBillImage(image) {
    const w = image.width || image.naturalWidth;
    const h = image.height || image.naturalHeight;
    const scale = Math.min(2, Math.max(1, 1800 / Math.max(w, h)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = Math.max(0, Math.min(255, (g - 128) * 1.35 + 128));
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  function wipeCanvas(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.width = 1;
    canvas.height = 1;
  }

  function loadTesseractLib() {
    if (globalScope.Tesseract) return Promise.resolve(globalScope.Tesseract);
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = TESSERACT_SCRIPT;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.onload = () => globalScope.Tesseract ? resolve(globalScope.Tesseract) : reject(new Error('Leitor local indisponível.'));
      s.onerror = () => reject(new Error('Não foi possível baixar o leitor local. Preencha os dados manualmente.'));
      document.head.appendChild(s);
    });
  }

  function wordsFromOcr(data) {
    if (Array.isArray(data.words) && data.words.length) return data.words;
    const words = [];
    (data.blocks || []).forEach((b) => (b.paragraphs || []).forEach((p) => (p.lines || []).forEach((l) => (l.words || []).forEach((w) => words.push(w)))));
    return words;
  }

  async function renewHubBillExtractor(file, options) {
    const opts = options || {};
    const signal = opts.signal;
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : function () {};
    if (signal && signal.aborted) throw abortError();
    if (!file) throw new Error('Nenhuma imagem para ler.');
    let image = null;
    let canvas = null;
    let worker = null;
    const onAbort = () => { if (worker) { try { worker.terminate(); } catch (_) {} } };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    try {
      onProgress('processing', 8);
      image = await decodeBillImage(file);
      if (signal && signal.aborted) throw abortError();
      canvas = preprocessBillImage(image);
      if (image && typeof image.close === 'function') { try { image.close(); } catch (_) {} }
      image = null;
      onProgress('processing', 25);
      const T = await loadTesseractLib();
      if (signal && signal.aborted) throw abortError();
      worker = await T.createWorker('por');
      onProgress('processing', 55);
      const res = await worker.recognize(canvas, {}, { text: true, blocks: true });
      if (signal && signal.aborted) throw abortError();
      const text = res && res.data ? String(res.data.text || '') : '';
      const words = res && res.data ? wordsFromOcr(res.data) : [];
      const boxes = findSensitiveBoxes(words);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000';
      boxes.forEach((b) => ctx.fillRect(b.x0 - 2, b.y0 - 2, (b.x1 - b.x0) + 4, (b.y1 - b.y0) + 4));
      lastParsedBill = parseBillText(text);
      lastRedactedText = redactSensitiveText(text);
      onProgress('processing', 100);
      const result = toExtractorResult(lastParsedBill);
      globalScope.RenewHubBillEstimate = {
        summary: redactSensitiveText(buildCompactSummary(lastParsedBill, null)).slice(0, 420),
        updatedAt: Date.now(),
        fields: result,
        city: lastParsedBill.city || null,
        uf: lastParsedBill.uf || null,
        history: lastParsedBill.history || []
      };
      globalScope.dispatchEvent(new CustomEvent('renewhub:bill-estimate', { detail: { source: 'ocr' } }));
      return result;
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      globalScope.dispatchEvent(new CustomEvent('renewhub:bill-extract-failed'));
      throw new Error('Não foi possível ler a conta localmente. Preencha os dados manualmente.');
    } finally {
      if (signal) signal.removeEventListener('abort', onAbort);
      if (worker) { try { await worker.terminate(); } catch (_) {} }
      if (image && typeof image.close === 'function') { try { image.close(); } catch (_) {} }
      image = null;
      wipeCanvas(canvas);
      canvas = null;
    }
  }

  if (typeof document !== 'undefined') {
    globalScope.RenewHubBillExtractor = renewHubBillExtractor;
  }

  function installAssistantFetchBridge() {
    if (globalScope.__renewHubBillFetchBridge || typeof globalScope.fetch !== 'function') return;
    globalScope.__renewHubBillFetchBridge = true;
    const original = globalScope.fetch.bind(globalScope);
    globalScope.fetch = function (input, init) {
      try {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        if (init && typeof init.body === 'string' && /api\/ai-chat/.test(url)) {
          const body = JSON.parse(init.body);
          const message = typeof body.message === 'string' ? body.message : '';
          let summary = globalScope.RenewHubBillEstimate && typeof globalScope.RenewHubBillEstimate.summary === 'string'
            ? globalScope.RenewHubBillEstimate.summary.slice(0, 420)
            : '';
          if (summary) summary = redactSensitiveText(summary).slice(0, 420);
          if (summary && body.mode !== 'bill-extract' && /conta|fatura|consumo|tarifa|payback|dimension|kwp/i.test(message)) {
            body.context = Object.assign({}, body.context || {}, { contaDeLuz: summary });
            init = Object.assign({}, init, { body: JSON.stringify(body) });
          }
        }
      } catch (_) {}
      return original(input, init);
    };
  }

  function initAssistantLink() {
    installAssistantFetchBridge();
    const quick = document.querySelector('.ai-quick-prompts');
    if (!quick || document.getElementById('bill-assistant-btn')) return;
    const b = document.createElement('a');
    b.id = 'bill-assistant-btn';
    b.className = 'ai-chip';
    b.href = 'conta-energia.html';
    b.textContent = 'Analisar conta de luz';
    quick.appendChild(b);
    new MutationObserver(() => {
      if (!document.getElementById('bill-assistant-btn')) {
        const host = document.querySelector('.ai-quick-prompts');
        if (host) host.appendChild(b);
      }
    }).observe(quick, { childList: true });
  }

  function showManualResult() {
    const result = document.getElementById('bill-result');
    if (!result) return;
    result.hidden = false;
    const title = document.getElementById('bill-result-title');
    if (title) title.focus();
  }

  function initContaEnergiaBridge() {
    if (document.getElementById('bill-privacy-local')) return;
    const privacy = document.querySelector('.bill-privacy');
    const note = document.createElement('p');
    note.id = 'bill-privacy-local';
    note.className = 'bill-muted';
    note.innerHTML = '<strong>Processamento local:</strong> a leitura usa OCR no seu navegador. A foto e o recorte ficam só na memória, não são armazenados nem enviados, e são descartados depois da leitura. Dados pessoais não são coletados. Nome, CPF/CNPJ, endereço completo e número da UC/instalação/cliente são cobertos e removidos do texto. A opção externa, se usada, é voluntária, vem desmarcada e envia somente texto já redigido — nunca a foto.';
    if (privacy) privacy.appendChild(note);
    else document.querySelector('.bill-wrap')?.prepend(note);

    const actions = document.querySelector('.bill-actions');
    if (actions && !document.getElementById('bill-manual-fallback')) {
      const manual = document.createElement('button');
      manual.type = 'button';
      manual.id = 'bill-manual-fallback';
      manual.className = 'bill-secondary';
      manual.textContent = 'Preencher dados manualmente';
      manual.addEventListener('click', showManualResult);
      actions.appendChild(manual);
    }
    globalScope.addEventListener('renewhub:bill-extract-failed', showManualResult);

    const result = document.getElementById('bill-result');
    if (!result || document.getElementById('bill-climate')) return;
    const panel = document.createElement('section');
    panel.id = 'bill-climate';
    panel.className = 'bill-card';
    panel.innerHTML = [
      '<h3>Estimativa com irradiação e vento do local</h3>',
      '<p class="bill-muted">Usa NASA POWER (climatologia) e, para achar a cidade, Open-Meteo. Considera custo de disponibilidade e Fio B da Lei 14.300. A estimativa acima continua disponível.</p>',
      '<div class="bill-result-grid"><label>Cidade<input id="bill-climate-city" maxlength="60" autocomplete="address-level2"></label><label>UF<input id="bill-climate-uf" maxlength="2" autocomplete="address-level1"></label><label>Ligação<select id="bill-climate-connection"><option value="">Não sei (assume bifásico)</option><option value="mono">Monofásico</option><option value="bi">Bifásico</option><option value="tri">Trifásico</option></select></label></div>',
      '<button type="button" id="bill-climate-btn">Calcular com dados do local</button>',
      '<p id="bill-climate-status" class="bill-muted" role="status" aria-live="polite"></p>',
      '<div id="bill-climate-out"></div>',
      '<label class="bill-radio"><input type="checkbox" id="bill-gemini-optin"> <span>Opcional: revisar somente o texto extraído e já sem dados pessoais com o Gemini. Desmarcado por padrão. A foto nunca é enviada.</span></label>',
      '<button type="button" id="bill-gemini-btn" class="bill-secondary" hidden>Revisar texto com Gemini</button>'
    ].join('');
    result.appendChild(panel);

    globalScope.addEventListener('renewhub:bill-estimate', () => {
      const est = globalScope.RenewHubBillEstimate;
      if (!est) return;
      if (est.city) document.getElementById('bill-climate-city').value = est.city;
      if (est.uf) document.getElementById('bill-climate-uf').value = est.uf;
      if (lastParsedBill && lastParsedBill.connectionType) document.getElementById('bill-climate-connection').value = lastParsedBill.connectionType;
    });

    document.getElementById('bill-gemini-optin').addEventListener('change', (e) => {
      document.getElementById('bill-gemini-btn').hidden = !e.target.checked;
    });
    document.getElementById('bill-gemini-btn').addEventListener('click', reviewRedactedText);
    document.getElementById('bill-climate-btn').addEventListener('click', runClimateEstimate);
  }

  async function reviewRedactedText() {
    const opt = document.getElementById('bill-gemini-optin');
    const status = document.getElementById('bill-climate-status');
    if (!opt || !opt.checked) return;
    const text = redactSensitiveText(lastRedactedText || '');
    if (!text.trim()) { status.textContent = 'Leia uma conta localmente antes da revisão externa.'; return; }
    status.textContent = 'Enviando somente o texto sem dados pessoais…';
    try {
      const res = await fetch('./api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'bill-extract', text: text.slice(0, 2500) })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.fields) throw new Error('gemini');
      const f = data.fields;
      if (Number(f.consumptionKwh) > 0) document.getElementById('bill-consumo').value = String(f.consumptionKwh);
      if (Number(f.tariffBrlKwh) > 0) document.getElementById('bill-tarifa').value = String(f.tariffBrlKwh);
      if (f.distributor) document.getElementById('bill-distribuidora').value = String(f.distributor).slice(0, 100);
      if (f.referenceMonth) {
        const ym = toYearMonth(f.referenceMonth);
        if (ym) document.getElementById('bill-mes').value = ym;
      }
      status.textContent = 'Revisão concluída. Confira os campos.';
    } catch (_) {
      status.textContent = 'Revisão externa indisponível. Os dados lidos localmente continuam editáveis.';
    }
  }

  async function runClimateEstimate() {
    const status = document.getElementById('bill-climate-status');
    const city = document.getElementById('bill-climate-city').value.trim();
    const uf = document.getElementById('bill-climate-uf').value.trim();
    const consumption = Number(document.getElementById('bill-consumo').value);
    if (!(consumption > 0)) { status.textContent = 'Informe o consumo mensal.'; return; }
    if (!city) { status.textContent = 'Informe a cidade para buscar a irradiação.'; return; }
    status.textContent = 'Buscando irradiação e vento…';
    try {
      const geoUrl = 'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=5&language=pt&format=json';
      const geoRes = await fetch(geoUrl);
      if (!geoRes.ok) throw new Error('geo');
      const geo = await geoRes.json();
      const list = Array.isArray(geo.results) ? geo.results : [];
      const pick = list.find((r) => r.country_code === 'BR') || list[0];
      if (!pick) throw new Error('cidade');
      const nasaUrl = 'https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN,WS10M,WS50M&community=RE&longitude=' + encodeURIComponent(pick.longitude) + '&latitude=' + encodeURIComponent(pick.latitude) + '&format=JSON';
      const nasaRes = await fetch(nasaUrl);
      if (!nasaRes.ok) throw new Error('nasa');
      const nasa = await nasaRes.json();
      const par = (nasa.properties && nasa.properties.parameter) || {};
      const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v > -900;
      const ghi = ok(par.ALLSKY_SFC_SW_DWN && par.ALLSKY_SFC_SW_DWN.ANN) ? par.ALLSKY_SFC_SW_DWN.ANN : null;
      const wind = ok(par.WS50M && par.WS50M.ANN) ? par.WS50M.ANN : (ok(par.WS10M && par.WS10M.ANN) ? par.WS10M.ANN : null);
      const windH = ok(par.WS50M && par.WS50M.ANN) ? 50 : 10;
      if (!(ghi > 0)) throw new Error('ghi');
      const sun = document.getElementById('bill-sun');
      if (sun) {
        sun.value = String(Math.round(ghi * 100) / 100);
        sun.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const tariff = Number(document.getElementById('bill-tarifa').value) || Number(document.getElementById('bill-manual').value) || 0;
      const cost = Number(document.getElementById('bill-capex').value) || 4500;
      const estimate = estimateSystem({
        monthlyKwh: consumption,
        hsp: ghi,
        tariff: tariff,
        costPerKwp: cost,
        connectionType: document.getElementById('bill-climate-connection').value || (lastParsedBill && lastParsedBill.connectionType) || null,
        windMs: wind,
        windHeightM: windH
      });
      const fmt = (n, d) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
      const rows = [
        'Local: ' + [pick.name, pick.admin1, uf].filter(Boolean).join(', '),
        'HSP: ' + fmt(estimate.hsp, 2) + ' h/dia',
        'Sistema sugerido: ' + fmt(estimate.installedKwp, 2) + ' kWp · ' + estimate.modules + ' módulos de ' + estimate.moduleWp + ' Wp',
        'Geração anual: ' + fmt(Math.round(estimate.annualGeneration), 0) + ' kWh/ano',
        'Custo de disponibilidade: ' + estimate.availabilityKwh + ' kWh/mês',
        'Economia anual líquida (Fio B ' + Math.round(estimate.fioBMultiplier * 100) + '%): ' + (estimate.netSavings !== null ? 'R$ ' + fmt(Math.round(estimate.netSavings), 0) : 'informe a tarifa'),
        'Payback simples: ' + (estimate.payback !== null ? fmt(estimate.payback, 1) + ' anos' : '—')
      ];
      if (estimate.wind) {
        const note = estimate.wind.level === 'baixo' ? 'vento baixo: eólica pouco indicada' : (estimate.wind.level === 'moderado' ? 'vento moderado' : 'bom potencial eólico');
        rows.push('Vento a ' + estimate.wind.heightM + ' m: ' + fmt(estimate.wind.windMs, 1) + ' m/s · ' + note);
      }
      document.getElementById('bill-climate-out').innerHTML = rows.map((r) => '<p>' + r.replace(/</g, '&lt;') + '</p>').join('');
      const summary = redactSensitiveText(buildCompactSummary({
        distributor: document.getElementById('bill-distribuidora').value.trim(),
        city: city,
        uf: uf,
        consumptionKwh: consumption,
        tariffBrlKwh: tariff,
        referenceMonth: document.getElementById('bill-mes').value,
        history: lastParsedBill ? lastParsedBill.history : []
      }, estimate));
      globalScope.RenewHubBillEstimate = Object.assign({}, globalScope.RenewHubBillEstimate || {}, { summary: summary.slice(0, 420), updatedAt: Date.now() });
      status.textContent = 'Estimativa do local pronta. O campo de sol pleno foi atualizado com a climatologia.';
    } catch (_) {
      status.textContent = 'Não foi possível obter os dados do local. Confira a cidade.';
    }
  }


  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initBillUi);
    else initBillUi();
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (globalScope) globalScope.RenewHubBillCore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
