// RenewHub — Simulador Técnico por Materiais e Região (8 categorias)
// Integra window.RenewHubCatalog + localStorage (renewhub_location / renewhub_selected_kit) + NASA POWER

const SIM_CO2_KG_PER_KWH = 0.45;
const SIM_BASE_SOLAR_DERATE = 0.82;
const SIM_HOURS_PER_YEAR = 8760;
const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const NASA_MONTH_KEYS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const DEFAULT_LOCATION = {
  lat: -23.5505,
  lon: -46.6333,
  label: 'São Paulo, SP (referência inicial)',
  ghi: 4.53,
  climatologyGhi: 4.53,
  wind: 3.1,
  ws50m: 4.98,
  solarPotential: 1405,
  monthlyGhi: null
};

const fmtInt = (n) => Math.round(n).toLocaleString('pt-BR');
const fmtDec = (n, d = 2) => Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtBrl = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

let activeLocation = { ...DEFAULT_LOCATION };
let simChart = null;
let lastSimResult = null;

function readStorageJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function writeStorageJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) {}
}

function parseNasaVal(val, max = 100) {
  return typeof val === 'number' && Number.isFinite(val) && val > -900 && val >= 0 && val < max ? val : null;
}

function resolveCatalogCategories(catalog) {
  const cat = catalog || {};
  const materials = Array.isArray(cat.materials) ? cat.materials : [];
  const pickMat = (re) => materials.filter((m) => re.test(`${m.category || ''} ${m.subtype || ''} ${m.name || ''}`));

  return {
    panels: Array.isArray(cat.panels) ? cat.panels : [],
    turbines: Array.isArray(cat.turbines) ? cat.turbines : [],
    cables: Array.isArray(cat.cables) ? cat.cables : [],
    inverters: (Array.isArray(cat.inverters) && cat.inverters.length) ? cat.inverters : pickMat(/inversor|inverter/i),
    batteries: (Array.isArray(cat.batteries) && cat.batteries.length) ? cat.batteries : pickMat(/bateria|battery|lifepo4|armazenamento/i),
    structures: (Array.isArray(cat.structures) && cat.structures.length) ? cat.structures : pickMat(/estrutura|structure|fixa[cç][aã]o|telha|solo|tracker|torre/i),
    protections: (Array.isArray(cat.protections) && cat.protections.length) ? cat.protections : pickMat(/prote[cç][aã]o|protection|string\s*box|dps|disjuntor|fus[ií]vel|idr|spda|aterramento/i),
    accessories: (Array.isArray(cat.accessories) && cat.accessories.length) ? cat.accessories : pickMat(/acess[oó]rio|accessor|otimizador|controlador|meter|logger|wallbox|alicate|piran[oô]metro/i),
    materialIntensity: cat.materialIntensity || null
  };
}

function getItemPrice(item) {
  if (!item) return 0;
  const v = item.priceBrl ?? item.price ?? 0;
  return Number.isFinite(Number(v)) ? Number(v) : 0;
}

function getInverterEff(inv) {
  if (!inv) return 97;
  const v = Number(inv.efficiency ?? inv.efficiencyPct ?? 97);
  return Number.isFinite(v) && v > 50 && v <= 100 ? v : 97;
}

function getBatteryKwh(bat) {
  if (!bat) return 0;
  if (Number.isFinite(Number(bat.capacityKwh)) && Number(bat.capacityKwh) > 0) return Number(bat.capacityKwh);
  if (Number.isFinite(Number(bat.kwh)) && Number(bat.kwh) > 0) return Number(bat.kwh);
  const m = String(bat.name || bat.specs || '').match(/([0-9]+(?:[.,][0-9]+)?)\s*kWh/i);
  return m ? parseFloat(m[1].replace(',', '.')) : 5;
}

function getBatteryDod(bat) {
  if (!bat) return 80;
  if (Number.isFinite(Number(bat.dodPct)) && Number(bat.dodPct) > 0) return Number(bat.dodPct);
  const m = String(bat.specs || '').match(/([0-9]+(?:[.,][0-9]+)?)\s*%\s*DoD/i);
  return m ? parseFloat(m[1].replace(',', '.')) : 80;
}

function isAcCable(cable) {
  if (!cable) return false;
  return cable.subtype === 'ca' || /\bca\b|\bac\b|trif[aá]sic|flex[ií]vel\s*750v|1\s*kv\s*ca/i.test(`${cable.id || ''} ${cable.name || ''}`);
}

function computeCableMetrics({ panel, panelQty, turbine, turbineQty, cable, cableMeters }) {
  const solarKwp = (panel && panelQty > 0) ? (panel.watts * panelQty) / 1000 : 0;
  const turbineKw = (turbine && turbineQty > 0) ? turbine.ratedKw * turbineQty : 0;

  if (!cable || (solarKwp <= 0 && turbineKw <= 0)) {
    return { vNom: 0, currentA: 0, vDropPct: 0, powerLossW: 0, overCurrent: false, rLoopOhm: 0 };
  }

  const ac = isAcCable(cable);
  let vNom;
  let circuitPowerW;

  if (solarKwp > 0) {
    if (ac) {
      vNom = solarKwp >= 10 ? 380 : 220;
      circuitPowerW = solarKwp * 1000;
    } else {
      const panelsPerString = Math.max(1, Math.min(panelQty, 12));
      const vmp = Number(panel.vmpV) > 10 ? Number(panel.vmpV) : 38;
      vNom = panelsPerString * vmp;
      circuitPowerW = panel.watts * panelsPerString;
    }
  } else {
    vNom = turbineKw >= 10 ? 380 : 220;
    circuitPowerW = turbineKw * 1000;
  }

  const currentA = vNom > 0 ? circuitPowerW / vNom : 0;
  const rOhmKm = Number(cable.resistanceOhmKm) || 3.39;
  const rLoopOhm = rOhmKm * ((2 * cableMeters) / 1000);
  const vDrop = currentA * rLoopOhm;
  const vDropPct = vNom > 0 ? Math.min(50, (vDrop / vNom) * 100) : 0;
  const powerLossW = currentA * currentA * rLoopOhm;
  const maxA = Number(cable.maxCurrentA) || 55;
  const overCurrent = currentA > maxA;

  return { vNom, currentA, vDropPct, powerLossW, overCurrent, rLoopOhm };
}

function computeWindAnnualKwh(turbine, turbineQty, windSpeedMs) {
  if (!turbine || turbineQty <= 0) {
    return { annualKwh: 0, cf: 0, reason: 'Nenhum aerogerador selecionado' };
  }
  if (typeof windSpeedMs !== 'number' || !Number.isFinite(windSpeedMs) || windSpeedMs <= 0) {
    return { annualKwh: 0, cf: 0, reason: 'Sem dados de vento para esta coordenada' };
  }
  if (windSpeedMs < turbine.cutInMs) {
    return {
      annualKwh: 0,
      cf: 0,
      reason: `Vento médio (${fmtDec(windSpeedMs, 1)} m/s) abaixo da partida (${fmtDec(turbine.cutInMs, 1)} m/s)`
    };
  }
  const cutOut = turbine.cutOutMs || 25;
  if (windSpeedMs >= cutOut) {
    return {
      annualKwh: 0,
      cf: 0,
      reason: `Vento médio acima do corte de segurança (${cutOut} m/s)`
    };
  }

  let cf;
  if (windSpeedMs >= turbine.ratedMs) {
    cf = 0.45;
  } else {
    const ratio = (windSpeedMs - turbine.cutInMs) / Math.max(0.5, (turbine.ratedMs - turbine.cutInMs));
    cf = Math.min(0.45, Math.max(0.03, Math.pow(ratio, 3) * 0.52 + ratio * 0.08));
  }

  const annualKwh = turbine.ratedKw * turbineQty * SIM_HOURS_PER_YEAR * cf;
  return {
    annualKwh,
    cf,
    reason: `Fator de capacidade aprox. ${fmtDec(cf * 100, 1)}% a ${fmtDec(windSpeedMs, 1)} m/s`
  };
}

function getMonthlyWeights(loc) {
  if (Array.isArray(loc.monthlyGhi) && loc.monthlyGhi.length === 12) {
    const sum = loc.monthlyGhi.reduce((a, b) => a + b, 0);
    if (sum > 0) return loc.monthlyGhi.map((v) => v / sum);
  }
  const south = typeof loc.lat === 'number' ? loc.lat < 0 : true;
  const raw = south
    ? [1.14, 1.10, 1.04, 0.94, 0.84, 0.78, 0.82, 0.93, 1.00, 1.09, 1.14, 1.18]
    : [0.78, 0.86, 0.98, 1.08, 1.15, 1.18, 1.16, 1.10, 1.00, 0.92, 0.82, 0.77];
  const total = raw.reduce((a, b) => a + b, 0);
  return raw.map((v) => v / total);
}

function computeStructureCostItem(structure, panelQty, turbineQty, solarKwp) {
  if (!structure) return null;
  const price = getItemPrice(structure);
  const text = `${structure.id || ''} ${structure.subtype || ''} ${structure.name || ''}`;
  if (/torre|e[oó]lic/i.test(text)) {
    const qty = Math.max(1, turbineQty || 1);
    return {
      category: 'Estrutura',
      label: structure.name,
      detail: `${qty} torre(s) · ${structure.material || 'aço galvanizado'}`,
      subtotal: qty * price
    };
  }
  if (panelQty <= 0) return null;
  const kitMatch = String(structure.name || '').match(/(\d+)\s*(?:m[oó]dulos|placas)/i);
  if (kitMatch) {
    const perKit = Math.max(1, parseInt(kitMatch[1], 10));
    const kits = Math.max(1, Math.ceil(panelQty / perKit));
    return {
      category: 'Estrutura',
      label: structure.name,
      detail: `${kits} kit(s) para ${panelQty} módulos (${perKit} mód./kit)`,
      subtotal: kits * price
    };
  }
  if (/tracker|seguidor|carport|solo/i.test(text)) {
    const units = Math.max(1, Math.ceil(solarKwp / 10));
    return {
      category: 'Estrutura',
      label: structure.name,
      detail: `${units} conjunto(s) dimensionado(s) p/ ${fmtDec(solarKwp, 1)} kWp`,
      subtotal: units * price
    };
  }
  const kits = Math.max(1, Math.ceil(panelQty / 4));
  return {
    category: 'Estrutura',
    label: structure.name,
    detail: `${kits} kit(s) para ${panelQty} módulos`,
    subtotal: kits * price
  };
}

function computeMaterialFootprint(materialIntensity, solarKwp, turbineKw) {
  if (!materialIntensity || (solarKwp <= 0 && turbineKw <= 0)) return [];
  const rows = [];
  if (Array.isArray(materialIntensity)) {
    for (const entry of materialIntensity) {
      const name = entry.material || entry.name || 'Material';
      const pvKgPerKw = Number(entry.solarKgPerKw ?? entry.pvKgPerKw ?? (entry.solarKgPerMw ? entry.solarKgPerMw / 1000 : 0)) || 0;
      const windKgPerKw = Number(entry.windKgPerKw ?? (entry.windKgPerMw ? entry.windKgPerMw / 1000 : 0)) || 0;
      const kg = solarKwp * pvKgPerKw + turbineKw * windKgPerKw;
      if (kg > 0) {
        rows.push({ material: name, basis: `${fmtDec(solarKwp, 1)} kWp + ${fmtDec(turbineKw, 1)} kW eólico`, kg });
      }
    }
  } else if (typeof materialIntensity === 'object') {
    const pvMap = materialIntensity.solar || materialIntensity.pv || materialIntensity.solarPv || null;
    const windMap = materialIntensity.wind || materialIntensity.onshoreWind || null;
    if (pvMap || windMap) {
      const keys = new Set([...Object.keys(pvMap || {}), ...Object.keys(windMap || {})]);
      for (const mat of keys) {
        const pvVal = Number(pvMap?.[mat] || 0);
        const wVal = Number(windMap?.[mat] || 0);
        // Assume kg/MW if values are large (>500), else kg/kW
        const pvKgPerKw = pvVal > 500 ? pvVal / 1000 : pvVal;
        const wKgPerKw = wVal > 500 ? wVal / 1000 : wVal;
        const kg = solarKwp * pvKgPerKw + turbineKw * wKgPerKw;
        if (kg > 0) rows.push({ material: mat, basis: `${fmtDec(solarKwp, 1)} kWp + ${fmtDec(turbineKw, 1)} kW eólico`, kg });
      }
    }
  }
  return rows.sort((a, b) => b.kg - a.kg);
}

function runSimulationMath(input) {
  const {
    location,
    panel,
    panelQty,
    inverter,
    turbine,
    turbineQty,
    cable,
    cableMeters,
    battery,
    batteryQty,
    dailyLoadKwh,
    structure,
    protections = [],
    accessories = [],
    tariff,
    materialIntensity = null
  } = input;

  const ghiRef = (typeof location.climatologyGhi === 'number' && location.climatologyGhi > 0)
    ? location.climatologyGhi
    : ((typeof location.ghi === 'number' && location.ghi > 0) ? location.ghi : 0);
  const windRef = (typeof location.ws50m === 'number' && location.ws50m > 0)
    ? location.ws50m
    : ((typeof location.wind === 'number' && location.wind > 0) ? location.wind : 0);

  const solarKwp = (panel && panelQty > 0) ? (panel.watts * panelQty) / 1000 : 0;
  const totalAreaM2 = (panel && panelQty > 0) ? (Number(panel.areaM2) || 2.2) * panelQty : 0;
  const invEffPct = getInverterEff(inverter);
  const invEff = invEffPct / 100;

  const cableMetrics = computeCableMetrics({ panel, panelQty, turbine, turbineQty, cable, cableMeters });
  const cableFactor = Math.max(0.5, 1 - cableMetrics.vDropPct / 100);

  const solarGrossAnnualKwh = solarKwp * ghiRef * 365 * SIM_BASE_SOLAR_DERATE * invEff;
  const solarAnnualKwh = solarGrossAnnualKwh * cableFactor;
  const solarCableLossKwh = solarGrossAnnualKwh - solarAnnualKwh;

  // Eficiência / perdas em % sobre 100% da irradiação nominal
  const thermalLossPct = (1 - SIM_BASE_SOLAR_DERATE) * 100;
  const inverterLossPct = SIM_BASE_SOLAR_DERATE * (1 - invEff) * 100;
  const cableLossPct = SIM_BASE_SOLAR_DERATE * invEff * (1 - cableFactor) * 100;
  const netPrPct = Math.max(0, SIM_BASE_SOLAR_DERATE * invEff * cableFactor * 100);

  const turbineKw = (turbine && turbineQty > 0) ? turbine.ratedKw * turbineQty : 0;
  const windRes = computeWindAnnualKwh(turbine, turbineQty, windRef);
  const windAnnualKwh = windRes.annualKwh;
  const totalAnnualKwh = solarAnnualKwh + windAnnualKwh;

  const totalInstalledKw = solarKwp + turbineKw;
  const capacityFactorPct = totalInstalledKw > 0 ? (totalAnnualKwh / (totalInstalledKw * SIM_HOURS_PER_YEAR)) * 100 : 0;

  // Banco de baterias e autonomia
  const batUnitKwh = getBatteryKwh(battery);
  const batDodPct = getBatteryDod(battery);
  const batteryNominalKwh = (battery && batteryQty > 0) ? batUnitKwh * batteryQty : 0;
  const batteryUsableKwh = batteryNominalKwh * (batDodPct / 100);
  const safeDailyLoad = Math.max(0.5, Number(dailyLoadKwh) || 12);
  const autonomyHours = batteryUsableKwh > 0 ? (batteryUsableKwh / (safeDailyLoad / 24)) : 0;

  // Orçamento detalhado (BoM — 8 categorias)
  const costItems = [];
  if (panel && panelQty > 0) {
    costItems.push({
      category: 'Placas',
      label: panel.name,
      detail: `${panelQty} un. · ${fmtDec(solarKwp, 2)} kWp (${fmtDec(totalAreaM2, 1)} m²)`,
      subtotal: panelQty * getItemPrice(panel)
    });
  }
  if (inverter && solarKwp > 0) {
    const invCount = Math.max(1, Math.ceil(solarKwp / ((Number(inverter.ratedKw) || 5) * 1.25)));
    const mpptNote = inverter.mppt ? ` · ${inverter.mppt} MPPT` : '';
    costItems.push({
      category: 'Inversor',
      label: inverter.name,
      detail: `${invCount} un. · ${fmtDec(invEffPct, 1)}%${mpptNote}`,
      subtotal: invCount * getItemPrice(inverter)
    });
  }
  if (turbine && turbineQty > 0) {
    costItems.push({
      category: 'Eólico',
      label: turbine.name,
      detail: `${turbineQty} un. · ${fmtDec(turbineKw, 2)} kW nominais`,
      subtotal: turbineQty * getItemPrice(turbine)
    });
  }
  if (cable && cableMeters > 0 && (solarKwp > 0 || turbineKw > 0)) {
    const totalCableM = cableMeters * 2;
    const priceM = Number(cable.pricePerMBrl) || 0;
    costItems.push({
      category: 'Cabos',
      label: cable.name,
      detail: `${totalCableM} m (ida+volta de ${cableMeters} m) · R$ ${fmtDec(priceM, 2)}/m`,
      subtotal: totalCableM * priceM
    });
  }
  if (battery && batteryQty > 0) {
    costItems.push({
      category: 'Baterias',
      label: battery.name,
      detail: `${batteryQty} un. · ${fmtDec(batteryUsableKwh, 2)} kWh úteis (@ ${Math.round(batDodPct)}% DoD)`,
      subtotal: batteryQty * getItemPrice(battery)
    });
  }
  const structRow = computeStructureCostItem(structure, panelQty, turbineQty, solarKwp);
  if (structRow) costItems.push(structRow);

  for (const item of protections) {
    costItems.push({
      category: 'Proteção',
      label: item.name,
      detail: `1 un. · ${item.norm || item.voltageRating || 'CC/CA'}`,
      subtotal: getItemPrice(item)
    });
  }
  for (const item of accessories) {
    const isOpt = /otimizador/i.test(item.subtype || item.name || '');
    const qty = (isOpt && panelQty > 0) ? panelQty : 1;
    costItems.push({
      category: 'Acessório',
      label: item.name,
      detail: qty > 1 ? `${qty} un. (1 por módulo)` : '1 un.',
      subtotal: qty * getItemPrice(item)
    });
  }

  const totalCostBrl = costItems.reduce((sum, r) => sum + r.subtotal, 0);
  const annualSavingsBrl = totalAnnualKwh * tariff;
  const paybackYears = (totalCostBrl > 0 && annualSavingsBrl > 0) ? totalCostBrl / annualSavingsBrl : null;
  const co2KgYear = totalAnnualKwh * SIM_CO2_KG_PER_KWH;
  const co2TonsYear = co2KgYear / 1000;

  const weights = getMonthlyWeights(location);
  const monthlySolar = weights.map((w) => Math.round(solarAnnualKwh * w));
  const monthlyWind = MONTH_LABELS.map(() => Math.round(windAnnualKwh / 12));
  const materialFootprint = computeMaterialFootprint(materialIntensity, solarKwp, turbineKw);

  return {
    ghiRef,
    windRef,
    solarKwp,
    turbineKw,
    totalAreaM2,
    solarAnnualKwh,
    solarMonthlyKwh: solarAnnualKwh / 12,
    solarCableLossKwh,
    windAnnualKwh,
    windMonthlyKwh: windAnnualKwh / 12,
    windReason: windRes.reason,
    totalAnnualKwh,
    totalMonthlyKwh: totalAnnualKwh / 12,
    capacityFactorPct,
    cableMetrics,
    efficiency: { netPrPct, thermalLossPct, inverterLossPct, cableLossPct },
    batteryNominalKwh,
    batteryUsableKwh,
    autonomyHours,
    costItems,
    totalCostBrl,
    annualSavingsBrl,
    paybackYears,
    co2KgYear,
    co2TonsYear,
    monthlySolar,
    monthlyWind,
    materialFootprint
  };
}

function sanitizeCsvCell(v) {
  const raw = String(v ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function buildCsvContent(sim, sel) {
  const rows = [
    ['Categoria', 'Parâmetro', 'Valor', 'Unidade'],
    ['Região', 'Local', activeLocation.label || 'N/D', ''],
    ['Região', 'Latitude', activeLocation.lat != null ? activeLocation.lat.toFixed(4) : 'N/D', 'graus'],
    ['Região', 'Longitude', activeLocation.lon != null ? activeLocation.lon.toFixed(4) : 'N/D', 'graus'],
    ['Satélite', 'GHI de referência (NASA POWER)', sim.ghiRef ? sim.ghiRef.toFixed(2) : 'N/D', 'kWh/m²/dia'],
    ['Satélite', 'Vento de referência (50m/10m)', sim.windRef ? sim.windRef.toFixed(2) : 'N/D', 'm/s'],
    ['Sistema', 'Placa solar', sel.panel ? `${sel.panel.name} (x${sel.panelQty})` : 'Nenhuma', ''],
    ['Sistema', 'Potência fotovoltaica instalada', sim.solarKwp.toFixed(2), 'kWp'],
    ['Sistema', 'Área estimada dos módulos', sim.totalAreaM2.toFixed(1), 'm²'],
    ['Sistema', 'Inversor', sel.inverter ? sel.inverter.name : 'Nenhum', ''],
    ['Sistema', 'Aerogerador', sel.turbine && sel.turbineQty > 0 ? `${sel.turbine.name} (x${sel.turbineQty})` : 'Nenhum', ''],
    ['Sistema', 'Cabeamento', sel.cable ? `${sel.cable.name} (${sel.cableMeters} m)` : 'Nenhum', ''],
    ['Sistema', 'Baterias', sel.battery && sel.batteryQty > 0 ? `${sel.battery.name} (x${sel.batteryQty})` : 'Sem armazenamento', ''],
    ['Sistema', 'Estrutura', sel.structure ? sel.structure.name : 'Nenhuma', ''],
    ['Geração', 'Geração solar anual líquida', Math.round(sim.solarAnnualKwh), 'kWh/ano'],
    ['Geração', 'Geração eólica anual', Math.round(sim.windAnnualKwh), 'kWh/ano'],
    ['Geração', 'Geração total combinada', Math.round(sim.totalAnnualKwh), 'kWh/ano'],
    ['Geração', 'Fator de capacidade global', sim.capacityFactorPct.toFixed(1), '%'],
    ['Perdas', 'PR líquido solar', sim.efficiency.netPrPct.toFixed(1), '%'],
    ['Perdas', 'Queda de tensão nos cabos', sim.cableMetrics.vDropPct.toFixed(2), '%'],
    ['Perdas', 'Perda ôhmica instantânea', sim.cableMetrics.powerLossW.toFixed(1), 'W'],
    ['Perdas', 'Perda energética anual nos cabos', Math.round(sim.solarCableLossKwh), 'kWh/ano'],
    ['Armazenamento', 'Capacidade útil das baterias', sim.batteryUsableKwh.toFixed(2), 'kWh'],
    ['Armazenamento', 'Autonomia estimada', sim.autonomyHours.toFixed(1), 'horas'],
    ['Financeiro', 'Investimento estimado (BoM)', Math.round(sim.totalCostBrl), 'R$'],
    ['Financeiro', 'Economia anual estimada', Math.round(sim.annualSavingsBrl), 'R$/ano'],
    ['Financeiro', 'Payback simples estimado', sim.paybackYears ? sim.paybackYears.toFixed(1) : 'N/D', 'anos'],
    ['Sustentabilidade', 'CO₂ evitado (0,45 kg/kWh)', Math.round(sim.co2KgYear), 'kg/ano']
  ];

  rows.push(['', '', '', '']);
  rows.push(['BoM — Categoria', 'Componente', 'Detalhamento', 'Subtotal (R$)']);
  for (const item of sim.costItems) {
    rows.push([item.category, item.label, item.detail, Math.round(item.subtotal)]);
  }

  return '\uFEFF' + rows.map((r) => r.map(sanitizeCsvCell).join(',')).join('\r\n');
}

function initSimulatorPage() {
  const rawCatalog = window.RenewHubCatalog;
  if (!rawCatalog) return;
  const cats = resolveCatalogCategories(rawCatalog);

  const panelSelect = document.getElementById('sim-panel-select');
  const panelQtyInput = document.getElementById('sim-panel-qty');
  const inverterSelect = document.getElementById('sim-inverter-select');
  const turbineSelect = document.getElementById('sim-turbine-select');
  const turbineQtyInput = document.getElementById('sim-turbine-qty');
  const cableSelect = document.getElementById('sim-cable-select');
  const cableMetersInput = document.getElementById('sim-cable-meters');
  const batterySelect = document.getElementById('sim-battery-select');
  const batteryQtyInput = document.getElementById('sim-battery-qty');
  const dailyLoadInput = document.getElementById('sim-daily-load');
  const structureSelect = document.getElementById('sim-structure-select');
  const protectionsContainer = document.getElementById('sim-protections-list');
  const accessoriesContainer = document.getElementById('sim-accessories-list');
  const tariffInput = document.getElementById('sim-tariff');
  const searchInput = document.getElementById('sim-location-input');
  const searchBtn = document.getElementById('sim-search-btn');
  const exportBtn = document.getElementById('sim-export-btn');
  const resetBtn = document.getElementById('sim-reset-btn');
  const catalogBadge = document.getElementById('sim-catalog-badge');
  const presetBtns = Array.from(document.querySelectorAll('.sim-preset-btn'));

  const totalCatalogItems = cats.panels.length + cats.inverters.length + cats.turbines.length +
    cats.cables.length + cats.batteries.length + cats.structures.length +
    cats.protections.length + cats.accessories.length;
  if (catalogBadge) catalogBadge.textContent = `${totalCatalogItems} itens · 8 categorias`;

  // 1. Placas
  cats.panels.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `${p.name} (${p.watts}W · ${fmtBrl(getItemPrice(p))})`;
    panelSelect.appendChild(opt);
  });

  // 2. Inversores
  cats.inverters.forEach((inv) => {
    const opt = document.createElement('option');
    opt.value = inv.id;
    const kwLabel = inv.ratedKw ? `${inv.ratedKw} kW · ` : '';
    opt.textContent = `${inv.name} (${kwLabel}${fmtBrl(getItemPrice(inv))})`;
    inverterSelect.appendChild(opt);
  });

  // 3. Eólicos
  const noTurbine = document.createElement('option');
  noTurbine.value = '';
  noTurbine.textContent = 'Nenhum (somente solar)';
  turbineSelect.appendChild(noTurbine);
  cats.turbines.forEach((t) => {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = `${t.name} (${t.ratedKw} kW · ${fmtBrl(getItemPrice(t))})`;
    turbineSelect.appendChild(opt);
  });

  // 4. Cabos
  cats.cables.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = `${c.name} — R$ ${fmtDec(c.pricePerMBrl, 2)}/m`;
    cableSelect.appendChild(opt);
  });

  // 5. Baterias
  const noBat = document.createElement('option');
  noBat.value = '';
  noBat.textContent = 'Sem armazenamento (On-Grid puro)';
  batterySelect.appendChild(noBat);
  cats.batteries.forEach((b) => {
    const opt = document.createElement('option');
    opt.value = b.id;
    opt.textContent = `${b.name} (${fmtDec(getBatteryKwh(b), 1)} kWh · ${fmtBrl(getItemPrice(b))})`;
    batterySelect.appendChild(opt);
  });

  // 6. Estruturas
  const noStruct = document.createElement('option');
  noStruct.value = '';
  noStruct.textContent = 'Sem estrutura no orçamento';
  structureSelect.appendChild(noStruct);
  cats.structures.forEach((s) => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = `${s.name} (${fmtBrl(getItemPrice(s))})`;
    structureSelect.appendChild(opt);
  });

  // 7. Proteções (checkboxes)
  function renderCheckboxList(container, items, defaultCheckedIds, emptyMsg) {
    container.innerHTML = '';
    if (!items.length) {
      const p = document.createElement('p');
      p.className = 'sim-empty-note';
      p.textContent = emptyMsg;
      container.appendChild(p);
      return;
    }
    items.forEach((m) => {
      const label = document.createElement('label');
      label.className = 'sim-extra-item';
      const checked = defaultCheckedIds.includes(m.id);
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = m.id;
      cb.checked = checked;
      const meta = document.createElement('span');
      meta.className = 'sim-extra-meta';
      const strong = document.createElement('strong');
      strong.textContent = fmtBrl(getItemPrice(m));
      meta.append(document.createTextNode(`${m.name} · `), strong);
      if (m.specs || m.norm) {
        const sm = document.createElement('small');
        sm.textContent = m.specs || m.norm;
        meta.appendChild(sm);
      }
      label.append(cb, meta);
      container.appendChild(label);
    });
  }

  const defaultProtId = cats.protections.find((p) => /stringbox|dps/i.test(p.id + p.name))?.id || cats.protections[0]?.id;
  renderCheckboxList(
    protectionsContainer,
    cats.protections,
    defaultProtId ? [defaultProtId] : [],
    'Nenhum item de proteção no catálogo.'
  );
  renderCheckboxList(
    accessoriesContainer,
    cats.accessories,
    [],
    'Nenhum acessório adicional no catálogo.'
  );

  function pickId(list, preferredIds, predicate) {
    for (const id of preferredIds) {
      if (list.some((x) => x.id === id)) return id;
    }
    if (predicate) {
      const found = list.find(predicate);
      if (found) return found.id;
    }
    return list[0]?.id || '';
  }

  function applyPreset(presetKey) {
    presetBtns.forEach((b) => b.classList.toggle('active', b.dataset.preset === presetKey));

    if (presetKey === 'residencial-5kwp') {
      panelSelect.value = pickId(cats.panels, ['panel-550-perc', 'panel-555-longi-perc'], (p) => p.watts >= 540);
      panelQtyInput.value = '9';
      inverterSelect.value = pickId(cats.inverters, ['inv-string-5kw', 'inv-string-5kw-weg'], (i) => i.ratedKw >= 5 && i.ratedKw <= 6);
      turbineSelect.value = '';
      turbineQtyInput.value = '0';
      cableSelect.value = pickId(cats.cables, ['cable-solar-6mm', 'cable-solar-4mm'], (c) => c.gaugeMm2 === 6);
      cableMetersInput.value = '25';
      batterySelect.value = '';
      batteryQtyInput.value = '0';
      dailyLoadInput.value = '14';
      structureSelect.value = pickId(cats.structures, ['mat-estrutura-aluminio'], (s) => /telha|cer[aâ]mic/i.test(s.name));
      setCheckedBoxes(protectionsContainer, ['mat-stringbox-dps', 'prot-weg-mdw-c32']);
      setCheckedBoxes(accessoriesContainer, []);
      tariffInput.value = '0.85';
    } else if (presetKey === 'rural-hibrido') {
      panelSelect.value = pickId(cats.panels, ['panel-580-topcon', 'panel-550-perc'], (p) => p.watts >= 550);
      panelQtyInput.value = '12';
      inverterSelect.value = pickId(cats.inverters, ['inv-hibrido-8kw', 'inv-hibrido-6kw-fronius', 'inv-hibrido-12kw-deye'], (i) => /h[ií]brid/i.test(i.subtype + i.name));
      turbineSelect.value = pickId(cats.turbines, ['turbine-2kw', 'turbine-3.5kw-enair', 'turbine-600w'], (t) => t.ratedKw >= 1 && t.ratedKw <= 5);
      turbineQtyInput.value = turbineSelect.value ? '1' : '0';
      cableSelect.value = pickId(cats.cables, ['cable-solar-6mm', 'cable-solar-10mm'], (c) => c.gaugeMm2 >= 6);
      cableMetersInput.value = '35';
      batterySelect.value = pickId(cats.batteries, ['mat-bateria-lifepo4', 'bat-dyness-powerbox-10'], (b) => /lifepo4/i.test(b.subtype + b.name));
      batteryQtyInput.value = batterySelect.value ? '2' : '0';
      dailyLoadInput.value = '16';
      structureSelect.value = pickId(cats.structures, ['est-solargroup-fibrocimento', 'mat-estrutura-aluminio']);
      setCheckedBoxes(protectionsContainer, ['mat-stringbox-dps', 'prot-clamper-dps-ca-275v', 'prot-kit-aterramento-5419']);
      setCheckedBoxes(accessoriesContainer, ['acc-victron-mppt-150-85']);
      tariffInput.value = '0.92';
    } else if (presetKey === 'comercial-15kwp') {
      panelSelect.value = pickId(cats.panels, ['panel-585-cs-topcon', 'panel-600-bifacial', 'panel-580-topcon'], (p) => p.watts >= 580);
      panelQtyInput.value = '26';
      inverterSelect.value = pickId(cats.inverters, ['inv-string-15kw-growatt', 'inv-string-20kw-sungrow'], (i) => i.ratedKw >= 15);
      turbineSelect.value = '';
      turbineQtyInput.value = '0';
      cableSelect.value = pickId(cats.cables, ['cable-solar-10mm', 'cable-solar-6mm'], (c) => c.gaugeMm2 >= 6);
      cableMetersInput.value = '45';
      batterySelect.value = '';
      batteryQtyInput.value = '0';
      dailyLoadInput.value = '55';
      structureSelect.value = pickId(cats.structures, ['est-solargroup-minitrilho', 'mat-estrutura-aluminio']);
      setCheckedBoxes(protectionsContainer, ['mat-stringbox-dps', 'prot-schneider-ic60n-40a', 'prot-phoenix-dps-t1t2']);
      setCheckedBoxes(accessoriesContainer, ['acc-fronius-smartmeter']);
      tariffInput.value = '0.88';
    }
    updateSimulation();
  }

  function setCheckedBoxes(container, ids) {
    const boxes = Array.from(container.querySelectorAll('input[type="checkbox"]'));
    let anyMatched = false;
    boxes.forEach((cb) => {
      const match = ids.includes(cb.value);
      cb.checked = match;
      if (match) anyMatched = true;
    });
    if (!anyMatched && ids.length && boxes.length) {
      boxes[0].checked = true;
    }
  }

  // Aplica kit padrão inicial (Residencial 5 kWp On-Grid)
  applyPreset('residencial-5kwp');

  // Carrega localização do localStorage ou pré-carrega referência brasileira
  const savedLoc = readStorageJson('renewhub_location');
  if (savedLoc && typeof savedLoc.lat === 'number' && typeof savedLoc.lon === 'number') {
    activeLocation = { ...DEFAULT_LOCATION, ...savedLoc };
    setStatus('Região carregada do mapa');
  } else {
    activeLocation = { ...DEFAULT_LOCATION };
    setStatus('Referência inicial: São Paulo, SP — busque sua cidade ou escolha no mapa');
  }

  // Aplica kit pré-selecionado vindo da biblioteca (se houver)
  applySelectedKitFromStorage();

  renderLocationSummary();
  updateSimulation();

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });

  // Listeners de recálculo ao vivo
  [
    panelSelect, panelQtyInput, inverterSelect,
    turbineSelect, turbineQtyInput, cableSelect, cableMetersInput,
    batterySelect, batteryQtyInput, dailyLoadInput,
    structureSelect, tariffInput
  ].forEach((el) => {
    el.addEventListener('change', () => {
      if (el === turbineSelect && turbineSelect.value && Number(turbineQtyInput.value) === 0) {
        turbineQtyInput.value = '1';
      }
      if (el === turbineSelect && !turbineSelect.value) {
        turbineQtyInput.value = '0';
      }
      if (el === batterySelect && batterySelect.value && Number(batteryQtyInput.value) === 0) {
        batteryQtyInput.value = '1';
      }
      if (el === batterySelect && !batterySelect.value) {
        batteryQtyInput.value = '0';
      }
      presetBtns.forEach((b) => b.classList.remove('active'));
      updateSimulation();
    });
    el.addEventListener('input', updateSimulation);
  });

  protectionsContainer.addEventListener('change', updateSimulation);
  accessoriesContainer.addEventListener('change', updateSimulation);

  searchBtn.addEventListener('click', handleCitySearch);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleCitySearch();
    }
  });

  exportBtn.addEventListener('click', () => {
    if (!lastSimResult) return;
    const csv = buildCsvContent(lastSimResult.sim, lastSimResult.sel);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `renewhub-simulacao_${dateStamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  resetBtn.addEventListener('click', () => applyPreset('residencial-5kwp'));

  function setStatus(msg) {
    const el = document.getElementById('sim-location-status');
    if (el) el.textContent = msg;
  }

  function applySelectedKitFromStorage() {
    const kit = readStorageJson('renewhub_selected_kit');
    if (!kit || typeof kit !== 'object') return;
    presetBtns.forEach((b) => b.classList.remove('active'));

    const pId = kit.panelId || kit.panel;
    if (pId && cats.panels.some((p) => p.id === pId)) panelSelect.value = pId;
    if (Number.isFinite(Number(kit.panelQty)) && Number(kit.panelQty) >= 0) {
      panelQtyInput.value = String(Math.min(500, Math.round(Number(kit.panelQty))));
    }

    const invId = kit.inverterId || kit.inverter;
    if (invId && cats.inverters.some((i) => i.id === invId)) inverterSelect.value = invId;

    const tId = kit.turbineId || kit.turbine;
    if (tId && cats.turbines.some((t) => t.id === tId)) {
      turbineSelect.value = tId;
      const tQty = Number.isFinite(Number(kit.turbineQty)) ? Number(kit.turbineQty) : 1;
      turbineQtyInput.value = String(Math.max(1, Math.min(20, Math.round(tQty))));
    }

    const cId = kit.cableId || kit.cable;
    if (cId && cats.cables.some((c) => c.id === cId)) cableSelect.value = cId;
    if (Number.isFinite(Number(kit.cableMeters)) && Number(kit.cableMeters) >= 1) {
      cableMetersInput.value = String(Math.min(500, Math.round(Number(kit.cableMeters))));
    }

    const bId = kit.batteryId || kit.battery;
    if (bId && cats.batteries.some((b) => b.id === bId)) {
      batterySelect.value = bId;
      const bQty = Number.isFinite(Number(kit.batteryQty)) ? Number(kit.batteryQty) : 1;
      batteryQtyInput.value = String(Math.max(1, Math.min(50, Math.round(bQty))));
    }
    if (Number.isFinite(Number(kit.dailyLoadKwh)) && Number(kit.dailyLoadKwh) > 0) {
      dailyLoadInput.value = String(Number(kit.dailyLoadKwh));
    }

    const sId = kit.structureId || kit.structure;
    if (sId && cats.structures.some((s) => s.id === sId)) structureSelect.value = sId;

    const legacyExtras = Array.isArray(kit.extras) ? kit.extras : [];
    // Suporta IDs legados de bateria/estrutura vindos de kit.extras
    for (const exId of legacyExtras) {
      if (!bId && cats.batteries.some((b) => b.id === exId)) {
        batterySelect.value = exId;
        batteryQtyInput.value = '1';
      }
      if (!sId && cats.structures.some((s) => s.id === exId)) {
        structureSelect.value = exId;
      }
    }

    const protIds = [
      ...(Array.isArray(kit.protections) ? kit.protections : []),
      ...(kit.protectionId ? [kit.protectionId] : []),
      ...(kit.protection ? [kit.protection] : []),
      ...legacyExtras.filter((id) => cats.protections.some((p) => p.id === id))
    ];
    if (protIds.length) {
      protectionsContainer.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.checked = protIds.includes(cb.value);
      });
    }

    const accIds = [
      ...(Array.isArray(kit.accessories) ? kit.accessories : []),
      ...(kit.accessoryId ? [kit.accessoryId] : []),
      ...(kit.accessory ? [kit.accessory] : []),
      ...legacyExtras.filter((id) => cats.accessories.some((a) => a.id === id))
    ];
    if (accIds.length) {
      accessoriesContainer.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.checked = accIds.includes(cb.value);
      });
    }
  }

  function renderLocationSummary() {
    const loc = activeLocation;
    document.getElementById('sim-loc-label').textContent = loc.label || 'Ponto selecionado';
    document.getElementById('sim-loc-coords').textContent =
      (typeof loc.lat === 'number' && typeof loc.lon === 'number')
        ? `${loc.lat.toFixed(4)}, ${loc.lon.toFixed(4)}`
        : '—';

    const ghiVal = loc.climatologyGhi || loc.ghi;
    const ghiSrc = loc.climatologyGhi ? 'anual' : '30d';
    document.getElementById('sim-loc-ghi').textContent =
      ghiVal ? `${fmtDec(ghiVal, 2)} kWh/m²/dia (${ghiSrc})` : 'N/D';

    const windParts = [];
    if (typeof loc.ws50m === 'number' && loc.ws50m > 0) windParts.push(`${fmtDec(loc.ws50m, 1)} m/s (50m)`);
    if (typeof loc.wind === 'number' && loc.wind > 0) windParts.push(`${fmtDec(loc.wind, 1)} m/s (10m)`);
    document.getElementById('sim-loc-wind').textContent = windParts.length ? windParts.join(' · ') : 'N/D';
  }

  async function handleCitySearch() {
    const query = searchInput.value.trim();
    if (!query) return;
    setStatus('Buscando coordenadas e climatologia NASA POWER...');
    searchBtn.disabled = true;

    try {
      const geoRes = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`);
      if (!geoRes.ok) throw new Error('Falha ao consultar endereço');
      const geoData = await geoRes.json();
      if (!Array.isArray(geoData) || geoData.length === 0) {
        setStatus('Cidade não encontrada. Tente incluir estado ou país (ex.: Mossoró, RN).');
        return;
      }

      const lat = parseFloat(geoData[0].lat);
      const lon = parseFloat(geoData[0].lon);
      const shortLabel = (geoData[0].display_name || query).split(',').slice(0, 3).join(',').trim();

      const climUrl = `https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN,WS50M,WS10M&community=RE&longitude=${encodeURIComponent(lon)}&latitude=${encodeURIComponent(lat)}&format=JSON`;
      let climatologyGhi = null;
      let ws50m = null;
      let ws10m = null;
      let monthlyGhi = null;

      try {
        const climRes = await fetch(climUrl);
        if (climRes.ok) {
          const climData = await climRes.json();
          const params = climData?.properties?.parameter || {};
          climatologyGhi = parseNasaVal(params.ALLSKY_SFC_SW_DWN?.ANN, 100);
          ws50m = parseNasaVal(params.WS50M?.ANN, 100);
          ws10m = parseNasaVal(params.WS10M?.ANN, 100);
          const mVals = NASA_MONTH_KEYS.map((k) => parseNasaVal(params.ALLSKY_SFC_SW_DWN?.[k], 100));
          if (mVals.every((v) => v !== null)) monthlyGhi = mVals;
        }
      } catch (_) {}

      let ghi30d = climatologyGhi;
      if (climatologyGhi === null) {
        const end = new Date();
        const start = new Date();
        start.setDate(end.getDate() - 30);
        const fmtDate = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');
        const dailyUrl = `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=ALLSKY_SFC_SW_DWN,WS10M&community=RE&longitude=${encodeURIComponent(lon)}&latitude=${encodeURIComponent(lat)}&start=${fmtDate(start)}&end=${fmtDate(end)}&format=JSON`;
        const dRes = await fetch(dailyUrl);
        if (dRes.ok) {
          const dJson = await dRes.json();
          const p = dJson?.properties?.parameter || {};
          const gArr = Object.values(p.ALLSKY_SFC_SW_DWN || {}).map((v) => parseNasaVal(v, 100)).filter((v) => v !== null);
          const wArr = Object.values(p.WS10M || {}).map((v) => parseNasaVal(v, 100)).filter((v) => v !== null);
          if (gArr.length) ghi30d = parseFloat((gArr.reduce((a, b) => a + b, 0) / gArr.length).toFixed(2));
          if (wArr.length && ws10m === null) ws10m = parseFloat((wArr.reduce((a, b) => a + b, 0) / wArr.length).toFixed(2));
        }
      }

      const refGhi = climatologyGhi || ghi30d;
      activeLocation = {
        lat,
        lon,
        label: shortLabel,
        ghi: ghi30d !== null ? parseFloat(ghi30d.toFixed(2)) : null,
        climatologyGhi: climatologyGhi !== null ? parseFloat(climatologyGhi.toFixed(2)) : null,
        wind: ws10m !== null ? parseFloat(ws10m.toFixed(2)) : null,
        ws50m: ws50m !== null ? parseFloat(ws50m.toFixed(2)) : null,
        solarPotential: refGhi ? Math.round(refGhi * 365 * 0.85) : null,
        monthlyGhi
      };

      writeStorageJson('renewhub_location', {
        lat: activeLocation.lat,
        lon: activeLocation.lon,
        label: activeLocation.label,
        ghi: activeLocation.ghi,
        climatologyGhi: activeLocation.climatologyGhi,
        wind: activeLocation.wind,
        ws50m: activeLocation.ws50m,
        solarPotential: activeLocation.solarPotential
      });

      renderLocationSummary();
      updateSimulation();
      setStatus(`Dados atualizados via NASA POWER · ${shortLabel}`);
    } catch (err) {
      console.error('Erro na busca da cidade:', err);
      setStatus('Não foi possível consultar a API agora. Tente novamente.');
    } finally {
      searchBtn.disabled = false;
    }
  }

  function updateSimulation() {
    const panel = cats.panels.find((p) => p.id === panelSelect.value) || null;
    const panelQty = Math.max(0, Math.min(500, Math.round(Number(panelQtyInput.value) || 0)));
    const inverter = cats.inverters.find((i) => i.id === inverterSelect.value) || cats.inverters[0] || null;
    const turbine = cats.turbines.find((t) => t.id === turbineSelect.value) || null;
    const turbineQty = turbine ? Math.max(0, Math.min(20, Math.round(Number(turbineQtyInput.value) || 0))) : 0;
    const cable = cats.cables.find((c) => c.id === cableSelect.value) || null;
    const cableMeters = Math.max(1, Math.min(500, Math.round(Number(cableMetersInput.value) || 1)));
    const battery = cats.batteries.find((b) => b.id === batterySelect.value) || null;
    const batteryQty = battery ? Math.max(0, Math.min(50, Math.round(Number(batteryQtyInput.value) || 0))) : 0;
    const dailyLoadKwh = Math.max(1, Number(dailyLoadInput.value) || 14);
    const structure = cats.structures.find((s) => s.id === structureSelect.value) || null;
    const tariff = Math.max(0.1, Number(tariffInput.value) || 0.85);

    const checkedProtIds = Array.from(protectionsContainer.querySelectorAll('input[type="checkbox"]:checked')).map((el) => el.value);
    const protections = cats.protections.filter((m) => checkedProtIds.includes(m.id));
    const checkedAccIds = Array.from(accessoriesContainer.querySelectorAll('input[type="checkbox"]:checked')).map((el) => el.value);
    const accessories = cats.accessories.filter((m) => checkedAccIds.includes(m.id));

    // Specs inline
    if (panel) {
      const vocNote = panel.vocV ? ` · Voc ${fmtDec(panel.vocV, 1)}V` : '';
      document.getElementById('sim-panel-spec').textContent =
        `Efic. ${fmtDec(panel.efficiency, 1)}%${vocNote} · Coef. temp ${panel.tempCoeff}%/°C · ${panel.areaM2} m²/un · Garantia ${panel.warrantyYears} anos`;
    }
    if (inverter) {
      const mpptNote = inverter.mppt ? ` · ${inverter.mppt} MPPT` : '';
      const ipNote = inverter.ipRating ? ` · ${inverter.ipRating}` : '';
      document.getElementById('sim-inverter-spec').textContent =
        `Potência ${inverter.ratedKw || '—'} kW · Efic. ${fmtDec(getInverterEff(inverter), 1)}%${mpptNote}${ipNote}${inverter.voltageV ? ' · ' + inverter.voltageV : ''}`;
    }
    document.getElementById('sim-turbine-spec').textContent = turbine
      ? `Partida ${fmtDec(turbine.cutInMs, 1)} m/s · Nominal ${fmtDec(turbine.ratedMs, 1)} m/s · Corte ${turbine.cutOutMs || 25} m/s · Rotor ${turbine.rotorM} m`
      : 'Opcional: combine com eólica em regiões de vento médio > 4,5 m/s.';
    if (cable) {
      const normNote = cable.norm ? ` · ${cable.norm.split('/')[0].trim()}` : '';
      document.getElementById('sim-cable-spec').textContent =
        `${cable.gaugeMm2} mm²${normNote} · ${fmtDec(cable.resistanceOhmKm, 2)} Ω/km · Máx. ${cable.maxCurrentA} A · Ida+volta: ${cableMeters * 2} m`;
    }
    document.getElementById('sim-battery-spec').textContent = battery
      ? `${fmtDec(getBatteryKwh(battery), 2)} kWh/un · DoD ${Math.round(getBatteryDod(battery))}% · ${battery.cycles ? fmtInt(battery.cycles) + ' ciclos · ' : ''}${battery.voltageV ? battery.voltageV + 'V' : ''}`
      : 'Opcional: adicione baterias para estimar reserva útil (kWh) e autonomia em horas.';
    document.getElementById('sim-structure-spec').textContent = structure
      ? `${structure.material || structure.specs || ''}${structure.windLoadMs ? ' · Vento até ' + structure.windLoadMs + ' m/s' : ''}`
      : 'Nenhuma estrutura incluída no orçamento.';

    const sel = {
      panel, panelQty, inverter, turbine, turbineQty,
      cable, cableMeters, battery, batteryQty, dailyLoadKwh,
      structure, protections, accessories, tariff
    };
    const sim = runSimulationMath({ location: activeLocation, ...sel, materialIntensity: cats.materialIntensity });
    lastSimResult = { sim, sel };

    // Alerta de cabo (> 2% ou sobrecorrente)
    const warnEl = document.getElementById('sim-cable-warning');
    const warnings = [];
    if (sim.cableMetrics.vDropPct > 2) {
      warnings.push(`Queda de tensão de ${fmtDec(sim.cableMetrics.vDropPct, 2)}% (acima de 2% recomendado). Considere aumentar a bitola ou reduzir o trecho.`);
    }
    if (sim.cableMetrics.overCurrent) {
      warnings.push(`Corrente estimada (${fmtDec(sim.cableMetrics.currentA, 1)} A) excede a ampacidade do cabo (${cable.maxCurrentA} A).`);
    }
    if (warnings.length) {
      warnEl.textContent = warnings.join(' ');
      warnEl.classList.remove('hidden');
    } else {
      warnEl.textContent = '';
      warnEl.classList.add('hidden');
    }

    // KPIs
    document.getElementById('res-solar-annual').textContent = `${fmtInt(sim.solarAnnualKwh)} kWh/ano`;
    document.getElementById('res-solar-monthly').textContent =
      sim.solarKwp > 0
        ? `${fmtInt(sim.solarMonthlyKwh)} kWh/mês · ${fmtDec(sim.solarKwp, 2)} kWp (${fmtDec(sim.totalAreaM2, 1)} m²)`
        : 'Nenhuma placa configurada';

    document.getElementById('res-wind-annual').textContent = `${fmtInt(sim.windAnnualKwh)} kWh/ano`;
    document.getElementById('res-wind-monthly').textContent =
      sim.windAnnualKwh > 0
        ? `${fmtInt(sim.windMonthlyKwh)} kWh/mês · ${sim.windReason}`
        : sim.windReason;

    document.getElementById('res-total-annual').textContent = `${fmtInt(sim.totalAnnualKwh)} kWh/ano`;
    document.getElementById('res-total-monthly').textContent =
      `${fmtInt(sim.totalMonthlyKwh)} kWh/mês · FC global ${fmtDec(sim.capacityFactorPct, 1)}%`;

    document.getElementById('res-cable-drop').textContent = `${fmtDec(sim.cableMetrics.vDropPct, 2)}%`;
    document.getElementById('res-cable-loss-kwh').textContent =
      `${fmtDec(sim.cableMetrics.powerLossW, 1)} W · ${fmtInt(sim.solarCableLossKwh)} kWh/ano (${fmtDec(sim.cableMetrics.currentA, 1)} A)`;

    document.getElementById('res-battery-autonomy').textContent =
      sim.autonomyHours > 0 ? `${fmtDec(sim.autonomyHours, 1)} h` : 'Sem reserva';
    document.getElementById('res-battery-usable').textContent =
      sim.batteryUsableKwh > 0
        ? `${fmtDec(sim.batteryUsableKwh, 2)} kWh úteis p/ carga de ${fmtDec(dailyLoadKwh, 1)} kWh/dia`
        : 'Selecione uma bateria p/ calcular autonomia';

    document.getElementById('res-savings-annual').textContent = `${fmtBrl(sim.annualSavingsBrl)}/ano`;
    document.getElementById('res-payback').textContent = sim.paybackYears
      ? `Payback simples: ${fmtDec(sim.paybackYears, 1)} anos (BoM ${fmtBrl(sim.totalCostBrl)})`
      : 'Configure equipamentos para calcular payback';

    document.getElementById('res-co2-kg').textContent = `${fmtInt(sim.co2KgYear)} kg/ano`;
    document.getElementById('res-co2-tons').textContent = `${fmtDec(sim.co2TonsYear, 2)} t CO₂/ano (0,45 kg/kWh)`;

    // Resumo de Perdas & Eficiência
    const eff = sim.efficiency;
    document.getElementById('res-eff-pr-badge').textContent = `PR efetivo ${fmtDec(eff.netPrPct, 1)}%`;
    document.getElementById('eff-bar-net').style.width = `${eff.netPrPct.toFixed(2)}%`;
    document.getElementById('eff-bar-cable').style.width = `${eff.cableLossPct.toFixed(2)}%`;
    document.getElementById('eff-bar-inverter').style.width = `${eff.inverterLossPct.toFixed(2)}%`;
    document.getElementById('eff-bar-thermal').style.width = `${eff.thermalLossPct.toFixed(2)}%`;

    document.getElementById('eff-val-net').textContent = `${fmtDec(eff.netPrPct, 1)}%`;
    document.getElementById('eff-val-cable').textContent = `-${fmtDec(eff.cableLossPct, 2)}%`;
    document.getElementById('eff-val-inverter').textContent = `-${fmtDec(eff.inverterLossPct, 2)}%`;
    document.getElementById('eff-val-thermal').textContent = `-${fmtDec(eff.thermalLossPct, 1)}%`;

    // Tabela BoM
    const tbody = document.getElementById('sim-cost-tbody');
    tbody.innerHTML = '';
    if (sim.costItems.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.textContent = 'Nenhum equipamento selecionado.';
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      sim.costItems.forEach((row) => {
        const tr = document.createElement('tr');
        const tdCat = document.createElement('td');
        const badge = document.createElement('span');
        badge.className = 'sim-bom-cat';
        badge.textContent = row.category;
        tdCat.appendChild(badge);
        const tdLabel = document.createElement('td');
        tdLabel.textContent = row.label;
        const tdDet = document.createElement('td');
        tdDet.textContent = row.detail;
        const tdSub = document.createElement('td');
        tdSub.textContent = fmtBrl(row.subtotal);
        tr.append(tdCat, tdLabel, tdDet, tdSub);
        tbody.appendChild(tr);
      });
    }
    document.getElementById('sim-cost-total').textContent = fmtBrl(sim.totalCostBrl);
    const bomCountEl = document.getElementById('sim-bom-count');
    if (bomCountEl) bomCountEl.textContent = `${sim.costItems.length} item(ns)`;

    // Pegada de materiais (se catalog.materialIntensity existir)
    const fpCard = document.getElementById('sim-footprint-card');
    const fpTbody = document.getElementById('sim-footprint-tbody');
    if (sim.materialFootprint.length > 0) {
      fpTbody.innerHTML = '';
      sim.materialFootprint.forEach((r) => {
        const tr = document.createElement('tr');
        const tdM = document.createElement('td');
        tdM.textContent = r.material;
        const tdB = document.createElement('td');
        tdB.textContent = r.basis;
        const tdK = document.createElement('td');
        tdK.textContent = `${fmtDec(r.kg, 1)} kg`;
        tr.append(tdM, tdB, tdK);
        fpTbody.appendChild(tr);
      });
      fpCard.classList.remove('hidden');
    } else {
      fpCard.classList.add('hidden');
    }

    renderMonthlyChart(sim.monthlySolar, sim.monthlyWind);
  }

  function renderMonthlyChart(monthlySolar, monthlyWind) {
    const canvas = document.getElementById('sim-monthly-chart');
    if (!canvas || typeof Chart === 'undefined') return;

    if (simChart) {
      simChart.destroy();
      simChart = null;
    }

    try {
      const ctx = canvas.getContext('2d');
      simChart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: MONTH_LABELS,
          datasets: [
            {
              label: 'Solar (kWh)',
              data: monthlySolar,
              backgroundColor: 'rgba(0, 212, 255, 0.78)',
              borderColor: '#00d4ff',
              borderWidth: 1,
              borderRadius: 3
            },
            {
              label: 'Eólica (kWh)',
              data: monthlyWind,
              backgroundColor: 'rgba(0, 229, 160, 0.78)',
              borderColor: '#00e5a0',
              borderWidth: 1,
              borderRadius: 3
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              labels: { color: '#95a7c0', font: { size: 12 } }
            },
            tooltip: {
              backgroundColor: '#0b101b',
              borderColor: '#2c3d59',
              borderWidth: 1,
              titleColor: '#e7edf6',
              bodyColor: '#95a7c0'
            }
          },
          scales: {
            x: {
              stacked: true,
              ticks: { color: '#95a7c0' },
              grid: { color: 'rgba(29, 41, 62, 0.45)' }
            },
            y: {
              stacked: true,
              beginAtZero: true,
              ticks: { color: '#95a7c0' },
              grid: { color: 'rgba(29, 41, 62, 0.6)' }
            }
          }
        }
      });
    } catch (err) {
      console.error('Erro ao renderizar gráfico mensal:', err);
      if (simChart) {
        simChart.destroy();
        simChart = null;
      }
    }
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', initSimulatorPage);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    resolveCatalogCategories,
    computeCableMetrics,
    computeWindAnnualKwh,
    runSimulationMath,
    sanitizeCsvCell,
    buildCsvContent
  };
}
