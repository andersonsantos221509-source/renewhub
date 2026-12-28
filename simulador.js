// RenewHub — Simulador Técnico por Materiais e Região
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
const fmtDec = (n, d = 2) => n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtBrl = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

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

function computeCableMetrics({ panel, panelQty, turbine, turbineQty, cable, cableMeters }) {
  const solarKwp = (panel && panelQty > 0) ? (panel.watts * panelQty) / 1000 : 0;
  const turbineKw = (turbine && turbineQty > 0) ? turbine.ratedKw * turbineQty : 0;

  if (!cable || (solarKwp <= 0 && turbineKw <= 0)) {
    return { vNom: 0, currentA: 0, vDropPct: 0, overCurrent: false, rLoopOhm: 0 };
  }

  const isAc = cable.id === 'cable-ca-6mm';
  let vNom;
  let circuitPowerW;

  if (solarKwp > 0) {
    if (isAc) {
      vNom = 220;
      circuitPowerW = solarKwp * 1000;
    } else {
      const panelsPerString = Math.max(1, Math.min(panelQty, 12));
      vNom = panelsPerString * 38;
      circuitPowerW = panel.watts * panelsPerString;
    }
  } else {
    vNom = 220;
    circuitPowerW = turbineKw * 1000;
  }

  const currentA = circuitPowerW / vNom;
  const rLoopOhm = cable.resistanceOhmKm * ((2 * cableMeters) / 1000);
  const vDrop = currentA * rLoopOhm;
  const vDropPct = Math.min(50, (vDrop / vNom) * 100);
  const overCurrent = currentA > cable.maxCurrentA;

  return { vNom, currentA, vDropPct, overCurrent, rLoopOhm };
}

function computeWindAnnualKwh(turbine, turbineQty, windSpeedMs) {
  if (!turbine || turbineQty <= 0) {
    return { annualKwh: 0, reason: 'Nenhum aerogerador selecionado' };
  }
  if (typeof windSpeedMs !== 'number' || !Number.isFinite(windSpeedMs) || windSpeedMs <= 0) {
    return { annualKwh: 0, reason: 'Sem dados de vento para esta coordenada' };
  }
  if (windSpeedMs < turbine.cutInMs) {
    return {
      annualKwh: 0,
      reason: `Vento médio (${fmtDec(windSpeedMs, 1)} m/s) abaixo da partida (${fmtDec(turbine.cutInMs, 1)} m/s)`
    };
  }
  const cutOut = turbine.cutOutMs || 25;
  if (windSpeedMs >= cutOut) {
    return {
      annualKwh: 0,
      reason: `Vento médio acima do corte de segurança (${cutOut} m/s)`
    };
  }

  let cf;
  if (windSpeedMs >= turbine.ratedMs) {
    cf = 0.45;
  } else {
    const ratio = (windSpeedMs - turbine.cutInMs) / (turbine.ratedMs - turbine.cutInMs);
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
  // Perfil sazonal suave conforme hemisfério (lat < 0 = sul)
  const south = typeof loc.lat === 'number' ? loc.lat < 0 : true;
  const raw = south
    ? [1.14, 1.10, 1.04, 0.94, 0.84, 0.78, 0.82, 0.93, 1.00, 1.09, 1.14, 1.18]
    : [0.78, 0.86, 0.98, 1.08, 1.15, 1.18, 1.16, 1.10, 1.00, 0.92, 0.82, 0.77];
  const total = raw.reduce((a, b) => a + b, 0);
  return raw.map((v) => v / total);
}

function runSimulationMath(input) {
  const { location, panel, panelQty, inverter, turbine, turbineQty, cable, cableMeters, extras, tariff } = input;
  const ghiRef = (typeof location.climatologyGhi === 'number' && location.climatologyGhi > 0)
    ? location.climatologyGhi
    : ((typeof location.ghi === 'number' && location.ghi > 0) ? location.ghi : 0);
  const windRef = (typeof location.ws50m === 'number' && location.ws50m > 0)
    ? location.ws50m
    : ((typeof location.wind === 'number' && location.wind > 0) ? location.wind : 0);

  const solarKwp = (panel && panelQty > 0) ? (panel.watts * panelQty) / 1000 : 0;
  const totalAreaM2 = (panel && panelQty > 0) ? panel.areaM2 * panelQty : 0;
  const invEff = inverter ? (inverter.efficiency || 97) / 100 : 0.97;

  const cableMetrics = computeCableMetrics({ panel, panelQty, turbine, turbineQty, cable, cableMeters });
  const cableFactor = Math.max(0.5, 1 - cableMetrics.vDropPct / 100);

  const solarGrossAnnualKwh = solarKwp * ghiRef * 365 * SIM_BASE_SOLAR_DERATE * invEff;
  const solarAnnualKwh = solarGrossAnnualKwh * cableFactor;
  const solarCableLossKwh = solarGrossAnnualKwh - solarAnnualKwh;

  const windRes = computeWindAnnualKwh(turbine, turbineQty, windRef);
  const windAnnualKwh = windRes.annualKwh;
  const totalAnnualKwh = solarAnnualKwh + windAnnualKwh;

  // Orçamento detalhado
  const costItems = [];
  if (panel && panelQty > 0) {
    costItems.push({
      label: panel.name,
      detail: `${panelQty} un. · ${fmtDec(solarKwp, 2)} kWp (${fmtDec(totalAreaM2, 1)} m²)`,
      subtotal: panelQty * panel.priceBrl
    });
  }
  if (inverter && solarKwp > 0) {
    const invCount = Math.max(1, Math.ceil(solarKwp / ((inverter.ratedKw || 5) * 1.25)));
    costItems.push({
      label: inverter.name,
      detail: `${invCount} un. · eficiência ${fmtDec(inverter.efficiency, 1)}%`,
      subtotal: invCount * inverter.priceBrl
    });
  }
  if (turbine && turbineQty > 0) {
    costItems.push({
      label: turbine.name,
      detail: `${turbineQty} un. · ${fmtDec(turbine.ratedKw * turbineQty, 1)} kW nominais`,
      subtotal: turbineQty * turbine.priceBrl
    });
  }
  if (cable && cableMeters > 0 && (solarKwp > 0 || (turbine && turbineQty > 0))) {
    const totalCableM = cableMeters * 2;
    costItems.push({
      label: cable.name,
      detail: `${totalCableM} m (ida e volta de ${cableMeters} m) · R$ ${fmtDec(cable.pricePerMBrl, 2)}/m`,
      subtotal: totalCableM * cable.pricePerMBrl
    });
  }
  for (const item of extras) {
    if (item.id === 'mat-estrutura-aluminio') {
      if (panelQty > 0) {
        const kits = Math.max(1, Math.ceil(panelQty / 4));
        costItems.push({
          label: item.name,
          detail: `${kits} kit(s) para ${panelQty} placas`,
          subtotal: kits * item.priceBrl
        });
      }
    } else {
      costItems.push({
        label: item.name,
        detail: '1 un.',
        subtotal: item.priceBrl
      });
    }
  }

  const totalCostBrl = costItems.reduce((sum, r) => sum + r.subtotal, 0);
  const annualSavingsBrl = totalAnnualKwh * tariff;
  const paybackYears = (totalCostBrl > 0 && annualSavingsBrl > 0) ? totalCostBrl / annualSavingsBrl : null;
  const co2KgYear = totalAnnualKwh * SIM_CO2_KG_PER_KWH;
  const co2TonsYear = co2KgYear / 1000;

  const weights = getMonthlyWeights(location);
  const monthlySolar = weights.map((w) => Math.round(solarAnnualKwh * w));
  const monthlyWind = MONTH_LABELS.map(() => Math.round(windAnnualKwh / 12));

  return {
    ghiRef,
    windRef,
    solarKwp,
    totalAreaM2,
    solarAnnualKwh,
    solarMonthlyKwh: solarAnnualKwh / 12,
    solarCableLossKwh,
    windAnnualKwh,
    windMonthlyKwh: windAnnualKwh / 12,
    windReason: windRes.reason,
    totalAnnualKwh,
    totalMonthlyKwh: totalAnnualKwh / 12,
    cableMetrics,
    costItems,
    totalCostBrl,
    annualSavingsBrl,
    paybackYears,
    co2KgYear,
    co2TonsYear,
    monthlySolar,
    monthlyWind
  };
}

function buildCsvContent(sim, sel) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [
    ['Categoria', 'Parâmetro', 'Valor', 'Unidade'],
    ['Região', 'Local', activeLocation.label || 'N/D', ''],
    ['Região', 'Latitude', activeLocation.lat != null ? activeLocation.lat.toFixed(4) : 'N/D', 'graus'],
    ['Região', 'Longitude', activeLocation.lon != null ? activeLocation.lon.toFixed(4) : 'N/D', 'graus'],
    ['Satélite', 'GHI de referência (NASA POWER)', sim.ghiRef ? sim.ghiRef.toFixed(2) : 'N/D', 'kWh/m²/dia'],
    ['Satélite', 'Vento de referência (50m/10m)', sim.windRef ? sim.windRef.toFixed(2) : 'N/D', 'm/s'],
    ['Materiais', 'Placa solar', sel.panel ? `${sel.panel.name} (x${sel.panelQty})` : 'Nenhuma', ''],
    ['Materiais', 'Potência fotovoltaica instalada', sim.solarKwp.toFixed(2), 'kWp'],
    ['Materiais', 'Área estimada dos módulos', sim.totalAreaM2.toFixed(1), 'm²'],
    ['Materiais', 'Inversor', sel.inverter ? sel.inverter.name : 'Nenhum', ''],
    ['Materiais', 'Aerogerador', sel.turbine && sel.turbineQty > 0 ? `${sel.turbine.name} (x${sel.turbineQty})` : 'Nenhum', ''],
    ['Materiais', 'Cabo selecionado', sel.cable ? `${sel.cable.name} (${sel.cableMeters} m trecho)` : 'Nenhum', ''],
    ['Elétrica', 'Queda de tensão estimada nos cabos', sim.cableMetrics.vDropPct.toFixed(2), '%'],
    ['Elétrica', 'Perda anual estimada nos cabos', Math.round(sim.solarCableLossKwh), 'kWh/ano'],
    ['Geração', 'Geração solar anual', Math.round(sim.solarAnnualKwh), 'kWh/ano'],
    ['Geração', 'Geração solar mensal média', Math.round(sim.solarMonthlyKwh), 'kWh/mês'],
    ['Geração', 'Geração eólica anual', Math.round(sim.windAnnualKwh), 'kWh/ano'],
    ['Geração', 'Geração total combinada anual', Math.round(sim.totalAnnualKwh), 'kWh/ano'],
    ['Financeiro', 'Tarifa informada', sel.tariff.toFixed(2), 'R$/kWh'],
    ['Financeiro', 'Custo total estimado de materiais', Math.round(sim.totalCostBrl), 'R$'],
    ['Financeiro', 'Economia anual estimada', Math.round(sim.annualSavingsBrl), 'R$/ano'],
    ['Financeiro', 'Payback simples estimado', sim.paybackYears !== null ? sim.paybackYears.toFixed(1) : 'N/D', 'anos'],
    ['Ambiental', 'CO2 evitado anual (0,45 kg/kWh)', Math.round(sim.co2KgYear), 'kg CO2/ano'],
    ['Ambiental', 'CO2 evitado anual (toneladas)', sim.co2TonsYear.toFixed(2), 't CO2/ano']
  ];
  for (const item of sim.costItems) {
    rows.push(['Orçamento', item.label, Math.round(item.subtotal), `R$ (${item.detail})`]);
  }
  return '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
}

function initSimulatorPage() {
  const catalog = window.RenewHubCatalog;
  if (!catalog) return;

  const panelSelect = document.getElementById('sim-panel-select');
  const panelQtyInput = document.getElementById('sim-panel-qty');
  const inverterSelect = document.getElementById('sim-inverter-select');
  const turbineSelect = document.getElementById('sim-turbine-select');
  const turbineQtyInput = document.getElementById('sim-turbine-qty');
  const cableSelect = document.getElementById('sim-cable-select');
  const cableMetersInput = document.getElementById('sim-cable-meters');
  const extrasContainer = document.getElementById('sim-extras-list');
  const tariffInput = document.getElementById('sim-tariff');
  const searchInput = document.getElementById('sim-location-input');
  const searchBtn = document.getElementById('sim-search-btn');
  const exportBtn = document.getElementById('sim-export-btn');
  const resetBtn = document.getElementById('sim-reset-btn');

  const inverters = catalog.materials.filter((m) => m.category === 'inversor');
  const extraMaterials = catalog.materials.filter((m) => m.category !== 'inversor');

  // Popula selects
  catalog.panels.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `${p.name} — R$ ${fmtInt(p.priceBrl)}`;
    panelSelect.appendChild(opt);
  });
  panelSelect.value = 'panel-550-perc';

  inverters.forEach((inv) => {
    const opt = document.createElement('option');
    opt.value = inv.id;
    opt.textContent = `${inv.name} — R$ ${fmtInt(inv.priceBrl)}`;
    inverterSelect.appendChild(opt);
  });

  const noneOpt = document.createElement('option');
  noneOpt.value = '';
  noneOpt.textContent = 'Nenhum (apenas solar)';
  turbineSelect.appendChild(noneOpt);
  catalog.turbines.forEach((t) => {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = `${t.name} — R$ ${fmtInt(t.priceBrl)}`;
    turbineSelect.appendChild(opt);
  });

  catalog.cables.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = `${c.name} — R$ ${fmtDec(c.pricePerMBrl, 2)}/m`;
    cableSelect.appendChild(opt);
  });
  cableSelect.value = 'cable-solar-6mm';

  // Popula extras
  extrasContainer.innerHTML = '';
  extraMaterials.forEach((m) => {
    const label = document.createElement('label');
    label.className = 'sim-extra-item';
    const checked = m.id === 'mat-estrutura-aluminio' || m.id === 'mat-stringbox-dps';
    label.innerHTML = `
      <input type="checkbox" value="${m.id}" ${checked ? 'checked' : ''}>
      <span class="sim-extra-meta">
        ${m.name} · <strong>${fmtBrl(m.priceBrl)}</strong>
        <small>${m.specs}</small>
      </span>
    `;
    extrasContainer.appendChild(label);
  });

  // Carrega localização do localStorage
  const savedLoc = readStorageJson('renewhub_location');
  if (savedLoc && typeof savedLoc.lat === 'number' && typeof savedLoc.lon === 'number') {
    activeLocation = { ...DEFAULT_LOCATION, ...savedLoc };
    setStatus('Região carregada do mapa');
  } else {
    setStatus('Usando referência inicial (São Paulo, SP) — busque sua cidade ou escolha no mapa');
  }

  // Carrega kit pré-selecionado da biblioteca (se houver)
  applySelectedKitFromStorage();

  renderLocationSummary();
  updateSimulation();

  // Listeners de recálculo ao vivo
  [panelSelect, panelQtyInput, inverterSelect, turbineSelect, turbineQtyInput, cableSelect, cableMetersInput, tariffInput]
    .forEach((el) => {
      el.addEventListener('change', () => {
        if (el === turbineSelect && turbineSelect.value && Number(turbineQtyInput.value) === 0) {
          turbineQtyInput.value = '1';
        }
        if (el === turbineSelect && !turbineSelect.value) {
          turbineQtyInput.value = '0';
        }
        updateSimulation();
      });
      el.addEventListener('input', updateSimulation);
    });

  extrasContainer.addEventListener('change', updateSimulation);

  searchBtn.addEventListener('click', handleCitySearch);
  searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleCitySearch();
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

  resetBtn.addEventListener('click', () => {
    panelSelect.value = 'panel-550-perc';
    panelQtyInput.value = '8';
    inverterSelect.value = inverters[0]?.id || '';
    turbineSelect.value = '';
    turbineQtyInput.value = '0';
    cableSelect.value = 'cable-solar-6mm';
    cableMetersInput.value = '25';
    tariffInput.value = '0.85';
    extrasContainer.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.checked = cb.value === 'mat-estrutura-aluminio' || cb.value === 'mat-stringbox-dps';
    });
    updateSimulation();
  });

  function setStatus(msg) {
    const el = document.getElementById('sim-location-status');
    if (el) el.textContent = msg;
  }

  function applySelectedKitFromStorage() {
    const kit = readStorageJson('renewhub_selected_kit');
    if (!kit || typeof kit !== 'object') return;

    const pId = kit.panelId || kit.panel;
    if (pId && catalog.panels.some((p) => p.id === pId)) panelSelect.value = pId;
    if (Number.isFinite(Number(kit.panelQty)) && Number(kit.panelQty) >= 0) {
      panelQtyInput.value = String(Math.min(500, Math.round(Number(kit.panelQty))));
    }

    const invId = kit.inverterId || kit.inverter;
    if (invId && inverters.some((i) => i.id === invId)) inverterSelect.value = invId;

    const tId = kit.turbineId || kit.turbine;
    if (tId && catalog.turbines.some((t) => t.id === tId)) {
      turbineSelect.value = tId;
      const tQty = Number.isFinite(Number(kit.turbineQty)) ? Number(kit.turbineQty) : 1;
      turbineQtyInput.value = String(Math.max(1, Math.min(20, Math.round(tQty))));
    }

    const cId = kit.cableId || kit.cable;
    if (cId && catalog.cables.some((c) => c.id === cId)) cableSelect.value = cId;
    if (Number.isFinite(Number(kit.cableMeters)) && Number(kit.cableMeters) >= 1) {
      cableMetersInput.value = String(Math.min(500, Math.round(Number(kit.cableMeters))));
    }

    if (Array.isArray(kit.extras)) {
      extrasContainer.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.checked = kit.extras.includes(cb.value);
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
        setStatus('Cidade não encontrada. Tente incluir estado (ex.: Mossoró, RN).');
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

      // Fallback 30 dias caso a climatologia falhe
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
    const panel = catalog.panels.find((p) => p.id === panelSelect.value) || null;
    const panelQty = Math.max(0, Math.min(500, Math.round(Number(panelQtyInput.value) || 0)));
    const inverter = inverters.find((i) => i.id === inverterSelect.value) || inverters[0] || null;
    const turbine = catalog.turbines.find((t) => t.id === turbineSelect.value) || null;
    const turbineQty = turbine ? Math.max(0, Math.min(20, Math.round(Number(turbineQtyInput.value) || 0))) : 0;
    const cable = catalog.cables.find((c) => c.id === cableSelect.value) || null;
    const cableMeters = Math.max(1, Math.min(500, Math.round(Number(cableMetersInput.value) || 1)));
    const tariff = Math.max(0.1, Number(tariffInput.value) || 0.85);

    const checkedIds = Array.from(extrasContainer.querySelectorAll('input[type="checkbox"]:checked')).map((el) => el.value);
    const extras = extraMaterials.filter((m) => checkedIds.includes(m.id));

    // Specs inline
    if (panel) {
      document.getElementById('sim-panel-spec').textContent =
        `Efic. ${fmtDec(panel.efficiency, 1)}% · Coef. temp ${panel.tempCoeff}%/°C · ${panel.areaM2} m²/un · Garantia ${panel.warrantyYears} anos`;
    }
    if (inverter) {
      document.getElementById('sim-inverter-spec').textContent = inverter.specs;
    }
    document.getElementById('sim-turbine-spec').textContent = turbine
      ? `Partida ${fmtDec(turbine.cutInMs, 1)} m/s · Nominal ${fmtDec(turbine.ratedMs, 1)} m/s · Rotor ${turbine.rotorM} m`
      : 'Opcional: combine com eólica em regiões de vento médio > 4,5 m/s.';
    if (cable) {
      document.getElementById('sim-cable-spec').textContent =
        `Resistência ${fmtDec(cable.resistanceOhmKm, 2)} Ω/km · Corrente máx. ${cable.maxCurrentA} A · Trecho ida+volta: ${cableMeters * 2} m`;
    }

    const sel = { panel, panelQty, inverter, turbine, turbineQty, cable, cableMeters, extras, tariff };
    const sim = runSimulationMath({ location: activeLocation, ...sel });
    lastSimResult = { sim, sel };

    // Aviso de queda de tensão / corrente
    const warnEl = document.getElementById('sim-cable-warning');
    const warnings = [];
    if (sim.cableMetrics.vDropPct > 2.0) {
      warnings.push(`Queda de tensão de ${fmtDec(sim.cableMetrics.vDropPct, 2)}% (acima do limite recomendado de 2%). Considere aumentar a bitola do cabo ou reduzir a distância.`);
    }
    if (sim.cableMetrics.overCurrent) {
      warnings.push(`Corrente estimada (${fmtDec(sim.cableMetrics.currentA, 1)} A) excede a capacidade do cabo (${cable.maxCurrentA} A).`);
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
      `${fmtInt(sim.solarMonthlyKwh)} kWh/mês · ${fmtDec(sim.solarKwp, 2)} kWp · ${fmtDec(sim.totalAreaM2, 1)} m²`;

    document.getElementById('res-wind-annual').textContent = `${fmtInt(sim.windAnnualKwh)} kWh/ano`;
    document.getElementById('res-wind-monthly').textContent =
      sim.windAnnualKwh > 0
        ? `${fmtInt(sim.windMonthlyKwh)} kWh/mês · ${sim.windReason}`
        : sim.windReason;

    document.getElementById('res-total-annual').textContent = `${fmtInt(sim.totalAnnualKwh)} kWh/ano`;
    document.getElementById('res-total-monthly').textContent = `Média de ${fmtInt(sim.totalMonthlyKwh)} kWh/mês`;

    document.getElementById('res-cable-drop').textContent = `${fmtDec(sim.cableMetrics.vDropPct, 2)}%`;
    document.getElementById('res-cable-loss-kwh').textContent =
      `Perda solar estimada: ${fmtInt(sim.solarCableLossKwh)} kWh/ano (${fmtDec(sim.cableMetrics.currentA, 1)} A)`;

    document.getElementById('res-savings-annual').textContent = `${fmtBrl(sim.annualSavingsBrl)}/ano`;
    document.getElementById('res-payback').textContent = sim.paybackYears !== null
      ? `Payback estimado: ${fmtDec(sim.paybackYears, 1)} anos (materiais)`
      : 'Payback: informe ao menos um gerador';

    document.getElementById('res-co2-kg').textContent = `${fmtInt(sim.co2KgYear)} kg/ano`;
    document.getElementById('res-co2-tons').textContent = `${fmtDec(sim.co2TonsYear, 2)} t CO₂/ano (fator 0,45 kg/kWh)`;

    // Tabela de custos
    const tbody = document.getElementById('sim-cost-tbody');
    tbody.innerHTML = '';
    if (sim.costItems.length === 0) {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td colspan="3">Nenhum material selecionado.</td>';
      tbody.appendChild(tr);
    } else {
      sim.costItems.forEach((item) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${item.label}</td><td>${item.detail}</td><td>${fmtBrl(item.subtotal)}</td>`;
        tbody.appendChild(tr);
      });
    }
    document.getElementById('sim-cost-total').textContent = fmtBrl(sim.totalCostBrl);

    renderMonthlyChart(sim.monthlySolar, sim.monthlyWind);
  }

  function renderMonthlyChart(monthlySolar, monthlyWind) {
    const canvas = document.getElementById('sim-monthly-chart');
    if (!canvas || typeof Chart === 'undefined') return;

    if (simChart) simChart.destroy();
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
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', initSimulatorPage);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { computeCableMetrics, computeWindAnnualKwh, runSimulationMath, buildCsvContent };
}
