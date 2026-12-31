// RenewHub — Simulador Técnico por Materiais e Região (8 categorias)
// Integra window.RenewHubCatalog + localStorage (renewhub_location / renewhub_selected_kit) + NASA POWER

const SIM_CO2_KG_PER_KWH = 0.45;
const SIM_BASE_SOLAR_DERATE = 0.82;
const SIM_HOURS_PER_YEAR = 8760;
const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const NASA_MONTH_KEYS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const SCENARIO_A_STORAGE_KEY = 'renewhub_sim_scenario_a';

const DEFAULT_LOCATION = {
  lat: -23.5505,
  lon: -46.6333,
  label: 'São Paulo, SP (referência inicial)',
  ghi: 4.53,
  climatologyGhi: 4.53,
  wind: 3.1,
  ws50m: 4.98,
  solarPotential: 1405,
  monthlyGhi: null,
  monthlyWind: null
};

const fmtInt = (n) => Math.round(n).toLocaleString('pt-BR');
const fmtDec = (n, d = 2) => Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtBrl = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

let activeLocation = { ...DEFAULT_LOCATION };
let simChart = null;
let cashflowChart = null;
let sceeChart = null;
let lastSimResult = null;

const TARIFF_REGION_PRESETS = {
  br: { label: 'Média Brasil', tariff: 0.85 },
  sp: { label: 'SP · Enel / CPFL', tariff: 0.84 },
  rj: { label: 'RJ · Light / Enel RJ', tariff: 1.02 },
  mg: { label: 'MG · Cemig', tariff: 0.92 },
  ba: { label: 'BA · Coelba', tariff: 0.91 },
  pe: { label: 'PE · Neoenergia PE', tariff: 0.89 },
  ce: { label: 'CE · Enel Ceará', tariff: 0.90 },
  pr: { label: 'PR · Copel', tariff: 0.77 },
  rs: { label: 'RS · CEEE / RGE', tariff: 0.83 },
  sc: { label: 'SC · Celesc', tariff: 0.75 },
  go: { label: 'GO · Equatorial GO', tariff: 0.88 },
  df: { label: 'DF · Neoenergia DF', tariff: 0.81 },
  pa: { label: 'PA · Equatorial PA', tariff: 1.06 },
  am: { label: 'AM · Amazonas Energia', tariff: 0.98 }
};

const FIOB_RULES = {
  '2026': { label: '2026 (60% Fio B)', multiplier: 0.60 },
  '2027': { label: '2027 (75% Fio B)', multiplier: 0.75 },
  '2028': { label: '2028+ (90% Fio B)', multiplier: 0.90 },
  gd1: { label: 'GD I / Isento (0% Fio B)', multiplier: 0.00 }
};

function computeLei14300Metrics({
  annualKwh = 0,
  tariff = 0.85,
  totalCostBrl = 0,
  fioBYear = '2026',
  simultaneityPct = 35,
  fioBSharePct = 28
}) {
  const safeAnnualKwh = Math.max(0, Number(annualKwh) || 0);
  const safeTariff = Math.max(0, Number(tariff) || 0);
  const safeCost = Math.max(0, Number(totalCostBrl) || 0);
  const ruleKey = Object.prototype.hasOwnProperty.call(FIOB_RULES, String(fioBYear)) ? String(fioBYear) : '2026';
  const rule = FIOB_RULES[ruleKey];

  const rawSim = Number(simultaneityPct);
  const simultaneity = Number.isFinite(rawSim) ? Math.max(0, Math.min(100, rawSim)) : 35;
  const rawShare = Number(fioBSharePct);
  const fioBShare = Number.isFinite(rawShare) ? Math.max(10, Math.min(45, rawShare)) : 28;

  const selfConsumedKwh = safeAnnualKwh * (simultaneity / 100);
  const injectedKwh = safeAnnualKwh - selfConsumedKwh;
  const fioBCostPerKwh = safeTariff * (fioBShare / 100) * rule.multiplier;
  const annualFioBCost = injectedKwh * fioBCostPerKwh;
  const grossAnnualSavings = safeAnnualKwh * safeTariff;
  const netAnnualSavings = Math.max(0, grossAnnualSavings - annualFioBCost);

  const grossPaybackYears = (safeCost > 0 && grossAnnualSavings > 0) ? safeCost / grossAnnualSavings : null;
  const netPaybackYears = (safeCost > 0 && netAnnualSavings > 0) ? safeCost / netAnnualSavings : null;

  const calcYearPayback = (mult) => {
    const costY = injectedKwh * safeTariff * (fioBShare / 100) * mult;
    const netY = Math.max(0, grossAnnualSavings - costY);
    return (safeCost > 0 && netY > 0) ? safeCost / netY : null;
  };

  return {
    ruleKey,
    ruleLabel: rule.label,
    fioBMultiplier: rule.multiplier,
    simultaneityPct: simultaneity,
    fioBSharePct: fioBShare,
    selfConsumedKwh,
    injectedKwh,
    fioBCostPerKwh,
    annualFioBCost,
    grossAnnualSavings,
    netAnnualSavings,
    grossPaybackYears,
    netPaybackYears,
    escalationPayback: {
      y2026: calcYearPayback(0.60),
      y2027: calcYearPayback(0.75),
      y2028: calcYearPayback(0.90)
    }
  };
}


const DEFAULT_DEGRADATION_ANNUAL_PCT = 0.55;
const CASHFLOW_HORIZON_YEARS = 25;

const NREL_ATB_2024_FALLBACK = {
  meta: {
    currency: 'USD (2022 real — NREL ATB 2024 v3.0.0)',
    scenario: 'Moderate · R&D · CRP 30 anos'
  },
  atb: [
    { id: 'atb-res-pv', technology: 'Solar FV Residencial', atbClass: 'ResPV · Class 5', category: 'solar', lcoeUsdMwh: 135.49 },
    { id: 'atb-comm-pv', technology: 'Solar FV Comercial', atbClass: 'CommPV · Class 5', category: 'solar', lcoeUsdMwh: 89.14 },
    { id: 'atb-pv-batt', technology: 'Solar FV + Bateria', atbClass: 'PV+Storage · Class 5', category: 'hybrid', lcoeUsdMwh: 88.59 },
    { id: 'atb-dist-wind', technology: 'Eólica Distribuída Comercial', atbClass: 'DistributedWind · Class 7', category: 'wind', lcoeUsdMwh: 119.76 },
    { id: 'atb-land-wind', technology: 'Eólica Onshore (Utility)', atbClass: 'LandbasedWind · Class 4', category: 'wind', lcoeUsdMwh: 32.50 }
  ]
};

function getPanelDegradationPct(panel) {
  const raw = panel && panel.degradationAnnualPct != null ? Number(panel.degradationAnnualPct) : NaN;
  if (Number.isFinite(raw) && raw >= 0 && raw <= 5) return raw;
  return DEFAULT_DEGRADATION_ANNUAL_PCT;
}

function getFioBMultiplierForProjectYear(fioBYear, projectYearIndex) {
  const key = String(fioBYear || '2026');
  if (key === 'gd1') return 0.0;
  const startYear = key === '2028' ? 2028 : (key === '2027' ? 2027 : 2026);
  const calYear = startYear + (projectYearIndex - 1);
  if (calYear <= 2026) return 0.60;
  if (calYear === 2027) return 0.75;
  return 0.90;
}

function computeCashflow25y({
  annualKwh = 0,
  tariff = 0.85,
  capexBrl = 0,
  fioBYear = '2026',
  simultaneityPct = 35,
  fioBSharePct = 28,
  degradationAnnualPct = DEFAULT_DEGRADATION_ANNUAL_PCT,
  waccPct = 8.0,
  omPct = 1.0,
  fxBrlUsd = 5.50,
  tariffEscalationPct = 0.0,
  invRepEnabled = false,
  invRepYear = 12,
  invRepPct = 15,
  horizonYears = CASHFLOW_HORIZON_YEARS
}) {
  const safeAnnualKwh = Math.max(0, Number(annualKwh) || 0);
  const safeTariff = Math.max(0, Number(tariff) || 0);
  const safeCapex = Math.max(0, Number(capexBrl) || 0);
  const safeDeg = Number.isFinite(Number(degradationAnnualPct))
    ? Math.max(0, Math.min(5, Number(degradationAnnualPct)))
    : DEFAULT_DEGRADATION_ANNUAL_PCT;
  const safeWaccPct = Number.isFinite(Number(waccPct))
    ? Math.max(2, Math.min(20, Number(waccPct)))
    : 8.0;
  const safeOmPct = Number.isFinite(Number(omPct))
    ? Math.max(0, Math.min(5, Number(omPct)))
    : 1.0;
  const safeFx = Number.isFinite(Number(fxBrlUsd))
    ? Math.max(3, Math.min(10, Number(fxBrlUsd)))
    : 5.50;
  const safeSim = Number.isFinite(Number(simultaneityPct))
    ? Math.max(0, Math.min(100, Number(simultaneityPct)))
    : 35;
  const safeFioBShare = Number.isFinite(Number(fioBSharePct))
    ? Math.max(10, Math.min(45, Number(fioBSharePct)))
    : 28;
  const safeTariffEscPct = Number.isFinite(Number(tariffEscalationPct))
    ? Math.max(0, Math.min(20, Number(tariffEscalationPct)))
    : 0.0;
  const safeInvRepEnabled = Boolean(invRepEnabled);
  const safeInvRepYear = Number.isFinite(Number(invRepYear))
    ? Math.max(10, Math.min(15, Math.round(Number(invRepYear))))
    : 12;
  const safeInvRepPct = Number.isFinite(Number(invRepPct))
    ? Math.max(0, Math.min(40, Number(invRepPct)))
    : 15;
  const invRepCostBrl = (safeInvRepEnabled && safeCapex > 0 && safeInvRepPct > 0)
    ? safeCapex * (safeInvRepPct / 100)
    : 0;

  const wacc = safeWaccPct / 100;
  const annualOmBrl = safeCapex * (safeOmPct / 100);

  const years = [];
  let cumNominal = -safeCapex;
  let cumDiscounted = -safeCapex;
  const hasPositiveRevenuePotential = safeAnnualKwh > 0 && safeTariff > 0;
  let nominalPaybackYears = (safeCapex === 0 && hasPositiveRevenuePotential) ? 0 : null;
  let discountedPaybackYears = (safeCapex === 0 && hasPositiveRevenuePotential) ? 0 : null;
  let totalGenKwh = 0;
  let totalNetSavingsBrl = 0;
  let pvOmBrl = 0;
  let pvRepexBrl = 0;
  let pvGenMwh = 0;
  let pvNetCfBrl = 0;

  years.push({
    year: 0,
    genKwh: 0,
    netSavingsBrl: 0,
    omBrl: 0,
    repexBrl: 0,
    cfBrl: -safeCapex,
    discountedCfBrl: -safeCapex,
    cumNominalBrl: cumNominal,
    cumDiscountedBrl: cumDiscounted
  });

  for (let t = 1; t <= horizonYears; t++) {
    const degFactor = Math.max(0, 1 - (safeDeg / 100) * (t - 1));
    const genKwh = safeAnnualKwh * degFactor;
    const selfConsumedKwh = genKwh * (safeSim / 100);
    const injectedKwh = genKwh - selfConsumedKwh;
    const fioBMult = getFioBMultiplierForProjectYear(fioBYear, t);
    const escFactor = Math.pow(1 + (safeTariffEscPct / 100), t - 1);
    const effectiveTariff = safeTariff * escFactor;
    const fioBCostBrl = injectedKwh * effectiveTariff * (safeFioBShare / 100) * fioBMult;
    const grossSavingsBrl = genKwh * effectiveTariff;
    const netSavingsBrl = Math.max(0, grossSavingsBrl - fioBCostBrl);
    const repexBrl = (invRepCostBrl > 0 && t === safeInvRepYear) ? invRepCostBrl : 0;
    const cfBrl = netSavingsBrl - annualOmBrl - repexBrl;

    const discountFactor = Math.pow(1 + wacc, t);
    const discountedCfBrl = cfBrl / discountFactor;

    const prevNom = cumNominal;
    const prevDisc = cumDiscounted;
    cumNominal += cfBrl;
    cumDiscounted += discountedCfBrl;

    if (nominalPaybackYears === null && prevNom < 0 && cumNominal >= 0 && cfBrl > 0) {
      nominalPaybackYears = (t - 1) + (-prevNom / cfBrl);
    }
    if (discountedPaybackYears === null && prevDisc < 0 && cumDiscounted >= 0 && discountedCfBrl > 0) {
      discountedPaybackYears = (t - 1) + (-prevDisc / discountedCfBrl);
    }

    totalGenKwh += genKwh;
    totalNetSavingsBrl += cfBrl;
    pvOmBrl += annualOmBrl / discountFactor;
    pvRepexBrl += repexBrl / discountFactor;
    pvGenMwh += (genKwh / 1000) / discountFactor;
    pvNetCfBrl += discountedCfBrl;

    years.push({
      year: t,
      genKwh,
      netSavingsBrl,
      omBrl: annualOmBrl,
      repexBrl,
      cfBrl,
      discountedCfBrl,
      cumNominalBrl: cumNominal,
      cumDiscountedBrl: cumDiscounted
    });
  }

  if (invRepCostBrl > 0) {
    nominalPaybackYears = computeSustainedPayback(years, 'cumNominalBrl');
    discountedPaybackYears = computeSustainedPayback(years, 'cumDiscountedBrl');
  }

  const npv25yBrl = -safeCapex + pvNetCfBrl;
  const irrPct = computeIrrPct(years.map((y) => y.cfBrl));
  const totalGen25yMwh = totalGenKwh / 1000;
  const lcoeBrlMwh = pvGenMwh > 0 ? (safeCapex + pvOmBrl + pvRepexBrl) / pvGenMwh : null;
  const lcoeUsdMwh = (lcoeBrlMwh !== null && safeFx > 0) ? (lcoeBrlMwh / safeFx) : null;

  return {
    horizonYears,
    waccPct: safeWaccPct,
    tariffEscalationPct: safeTariffEscPct,
    omPct: safeOmPct,
    fxBrlUsd: safeFx,
    degradationAnnualPct: safeDeg,
    invRepEnabled: safeInvRepEnabled,
    invRepYear: safeInvRepYear,
    invRepPct: safeInvRepPct,
    invRepCostBrl,
    annualOmBrl,
    totalGen25yMwh,
    cumulativeSavings25yBrl: totalNetSavingsBrl,
    cumulativeNetCash25yBrl: cumNominal,
    npv25yBrl,
    irrPct,
    nominalPaybackYears,
    discountedPaybackYears,
    lcoeBrlMwh,
    lcoeUsdMwh,
    pvOmBrl,
    pvGenMwh,
    years
  };
}


const SOLAR_FINANCING_PRESETS = {
  cdc: {
    id: 'cdc',
    label: 'CDC Solar',
    system: 'price',
    downPct: 20,
    termMonths: 60,
    monthlyRatePct: 1.49,
    graceMonths: 3
  },
  fne: {
    id: 'fne',
    label: 'FNE Sol (BNB)',
    system: 'sac',
    downPct: 10,
    termMonths: 96,
    monthlyRatePct: 0.85,
    graceMonths: 6
  },
  pronaf: {
    id: 'pronaf',
    label: 'Pronaf Eco',
    system: 'sac',
    downPct: 0,
    termMonths: 120,
    monthlyRatePct: 0.50,
    graceMonths: 12
  }
};

function computeSustainedPayback(yearsArr, key) {
  if (!Array.isArray(yearsArr) || yearsArr.length === 0) return null;
  let lastNegIdx = -1;
  for (let i = 0; i < yearsArr.length; i++) {
    if (yearsArr[i][key] < 0) lastNegIdx = i;
  }
  if (lastNegIdx === -1) {
    const finalVal = yearsArr[yearsArr.length - 1][key];
    return (typeof finalVal === 'number' && finalVal > 0) ? 0 : null;
  }
  if (lastNegIdx >= yearsArr.length - 1) return null;
  const prevVal = yearsArr[lastNegIdx][key];
  const nextVal = yearsArr[lastNegIdx + 1][key];
  const step = nextVal - prevVal;
  if (!Number.isFinite(step) || step <= 0) return null;
  return yearsArr[lastNegIdx].year + (-prevVal / step);
}

function computeSolarFinancing({
  capexBrl = 0,
  enabled = false,
  system = 'price',
  downPct = 20,
  termMonths = 60,
  monthlyRatePct = 1.49,
  graceMonths = 3,
  annualNetSavingsYear1 = 0,
  cashflow25y = null,
  waccPct = 8.0
} = {}) {
  const safeCapex = Number.isFinite(Number(capexBrl)) ? Math.max(0, Number(capexBrl)) : 0;
  const safeSystem = String(system || '').toLowerCase() === 'sac' ? 'sac' : 'price';
  const safeDownPct = Number.isFinite(Number(downPct))
    ? Math.max(0, Math.min(100, Number(downPct)))
    : 20;
  const rawTerm = Number(termMonths);
  const termAdjusted = !Number.isFinite(rawTerm) || rawTerm < 1 || rawTerm > 240;
  const safeTermMonths = Number.isFinite(rawTerm)
    ? Math.max(1, Math.min(240, Math.round(rawTerm)))
    : 1;
  const safeRatePct = Number.isFinite(Number(monthlyRatePct))
    ? Math.max(0, Math.min(5, Number(monthlyRatePct)))
    : 1.49;
  const safeGraceMonths = Number.isFinite(Number(graceMonths))
    ? Math.max(0, Math.min(24, Math.round(Number(graceMonths))))
    : 0;
  const safeWaccPct = Number.isFinite(Number(waccPct))
    ? Math.max(2, Math.min(20, Number(waccPct)))
    : 8.0;
  const safeYear1Savings = Number.isFinite(Number(annualNetSavingsYear1))
    ? Math.max(0, Number(annualNetSavingsYear1))
    : 0;
  const monthlyNetSavingsYear1 = safeYear1Savings / 12;

  const cashYears = (cashflow25y && Array.isArray(cashflow25y.years)) ? cashflow25y.years : [];
  const horizonYears = cashYears.length > 1 ? cashYears.length - 1 : CASHFLOW_HORIZON_YEARS;
  const cashNpv25yBrl = (cashflow25y && Number.isFinite(Number(cashflow25y.npv25yBrl)))
    ? Number(cashflow25y.npv25yBrl)
    : -safeCapex;
  const cashNominalPaybackYears = (cashflow25y && cashflow25y.nominalPaybackYears !== undefined)
    ? cashflow25y.nominalPaybackYears
    : (safeCapex === 0 ? 0 : null);
  const cashDiscountedPaybackYears = (cashflow25y && cashflow25y.discountedPaybackYears !== undefined)
    ? cashflow25y.discountedPaybackYears
    : (safeCapex === 0 ? 0 : null);

  const isEnabled = Boolean(enabled);
  const emptyDebt = new Array(horizonYears + 1).fill(0);

  if (!isEnabled || safeCapex <= 0) {
    return {
      enabled: isEnabled,
      active: false,
      system: safeSystem,
      systemLabel: safeSystem === 'sac' ? 'SAC' : 'Price',
      capexBrl: safeCapex,
      downPct: safeDownPct,
      termMonths: safeTermMonths,
      monthlyRatePct: safeRatePct,
      graceMonths: safeGraceMonths,
      downPaymentBrl: 0,
      principalBrl: 0,
      graceMonthlyPaymentBrl: 0,
      firstInstallmentBrl: 0,
      avgInstallmentBrl: 0,
      lastInstallmentBrl: 0,
      totalInterestBrl: 0,
      totalPaidBrl: safeCapex,
      monthlyNetSavingsYear1,
      monthlyBalanceYear1: monthlyNetSavingsYear1,
      selfSustaining: false,
      npv25yBrl: cashNpv25yBrl,
      nominalPaybackYears: cashNominalPaybackYears,
      discountedPaybackYears: cashDiscountedPaybackYears,
      annualDebtService: emptyDebt,
      years: [],
      notes: [],
      badgeText: isEnabled && safeCapex <= 0 ? 'Sem CAPEX' : 'Opcional · Desativado'
    };
  }

  const downPaymentBrl = safeCapex * (safeDownPct / 100);
  const principalBrl = Math.max(0, safeCapex - downPaymentBrl);
  const monthlyRate = safeRatePct / 100;
  const annualDebtService = new Array(horizonYears + 1).fill(0);
  const notes = [];

  if (termAdjusted) {
    notes.push('Prazo inválido ajustado automaticamente para o intervalo permitido (1 a 240 meses).');
  }

  let graceMonthlyPaymentBrl = 0;
  let firstInstallmentBrl = 0;
  let avgInstallmentBrl = 0;
  let lastInstallmentBrl = 0;
  let totalInterestBrl = 0;
  let totalDebtServiceBrl = 0;

  if (principalBrl <= 0) {
    notes.push('Entrada de 100% — equivalente à compra à vista.');
  } else {
    let monthIdx = 0;
    if (safeGraceMonths > 0) {
      graceMonthlyPaymentBrl = principalBrl * monthlyRate;
      for (let g = 1; g <= safeGraceMonths; g++) {
        monthIdx += 1;
        const yearIdx = Math.ceil(monthIdx / 12);
        if (yearIdx <= horizonYears) {
          annualDebtService[yearIdx] += graceMonthlyPaymentBrl;
        }
        totalInterestBrl += graceMonthlyPaymentBrl;
        totalDebtServiceBrl += graceMonthlyPaymentBrl;
      }
      notes.push(`Carência de ${safeGraceMonths} ${safeGraceMonths === 1 ? 'mês' : 'meses'} com pagamento apenas de juros (${fmtBrl(graceMonthlyPaymentBrl)}/mês) antes das ${safeTermMonths} parcelas de amortização.`);
    }

    if (safeRatePct === 0) {
      notes.push('Taxa de 0,00% a.m. aplicada (sem juros — amortização linear do saldo financiado).');
    }

    let balance = principalBrl;
    let sumAmortPayments = 0;
    const pricePmt = monthlyRate === 0
      ? (principalBrl / safeTermMonths)
      : principalBrl * (monthlyRate * Math.pow(1 + monthlyRate, safeTermMonths)) / (Math.pow(1 + monthlyRate, safeTermMonths) - 1);
    const sacAmort = principalBrl / safeTermMonths;

    for (let k = 1; k <= safeTermMonths; k++) {
      monthIdx += 1;
      const interest = balance * monthlyRate;
      let payment = 0;
      let amort = 0;
      if (safeSystem === 'price') {
        payment = pricePmt;
        amort = payment - interest;
      } else {
        amort = sacAmort;
        payment = amort + interest;
      }
      balance = Math.max(0, balance - amort);
      if (k === 1) firstInstallmentBrl = payment;
      if (k === safeTermMonths) lastInstallmentBrl = payment;
      sumAmortPayments += payment;
      totalInterestBrl += interest;
      totalDebtServiceBrl += payment;

      const yearIdx = Math.ceil(monthIdx / 12);
      if (yearIdx <= horizonYears) {
        annualDebtService[yearIdx] += payment;
      }
    }
    avgInstallmentBrl = sumAmortPayments / safeTermMonths;
  }

  const totalPaidBrl = downPaymentBrl + totalDebtServiceBrl;
  const wacc = safeWaccPct / 100;
  const years = [];
  let cumNominal = -downPaymentBrl;
  let cumDiscounted = -downPaymentBrl;
  let pvNetCfBrl = 0;

  years.push({
    year: 0,
    baseCfBrl: 0,
    debtServiceBrl: 0,
    cfBrl: -downPaymentBrl,
    discountedCfBrl: -downPaymentBrl,
    cumNominalBrl: cumNominal,
    cumDiscountedBrl: cumDiscounted
  });

  for (let t = 1; t <= horizonYears; t++) {
    const baseRow = cashYears[t];
    const baseCfBrl = (baseRow && Number.isFinite(Number(baseRow.cfBrl))) ? Number(baseRow.cfBrl) : 0;
    const debtBrl = annualDebtService[t] || 0;
    const cfBrl = baseCfBrl - debtBrl;
    const discountFactor = Math.pow(1 + wacc, t);
    const discountedCfBrl = cfBrl / discountFactor;
    cumNominal += cfBrl;
    cumDiscounted += discountedCfBrl;
    pvNetCfBrl += discountedCfBrl;

    years.push({
      year: t,
      baseCfBrl,
      debtServiceBrl: debtBrl,
      cfBrl,
      discountedCfBrl,
      cumNominalBrl: cumNominal,
      cumDiscountedBrl: cumDiscounted
    });
  }

  const npv25yBrl = -downPaymentBrl + pvNetCfBrl;
  const financedIrrPct = computeIrrPct(years.map((y) => y.cfBrl));
  const noInitialOutlay = downPaymentBrl <= 0 && years.slice(1).every((y) => y.cfBrl >= 0);
  const nominalPaybackYears = principalBrl <= 0
    ? cashNominalPaybackYears
    : computeSustainedPayback(years, 'cumNominalBrl');
  const discountedPaybackYears = principalBrl <= 0
    ? cashDiscountedPaybackYears
    : computeSustainedPayback(years, 'cumDiscountedBrl');

  const monthlyBalanceYear1 = monthlyNetSavingsYear1 - firstInstallmentBrl;
  const selfSustaining = monthlyBalanceYear1 >= 0;
  const systemLabel = safeSystem === 'sac' ? 'SAC' : 'Price';
  const badgeText = principalBrl <= 0
    ? 'Entrada 100% (À vista)'
    : `${systemLabel} · ${safeTermMonths}x · ${fmtDec(safeRatePct, 2)}% a.m.`;

  return {
    enabled: true,
    active: true,
    system: safeSystem,
    systemLabel,
    capexBrl: safeCapex,
    downPct: safeDownPct,
    termMonths: safeTermMonths,
    monthlyRatePct: safeRatePct,
    graceMonths: safeGraceMonths,
    downPaymentBrl,
    principalBrl,
    graceMonthlyPaymentBrl,
    firstInstallmentBrl,
    avgInstallmentBrl,
    lastInstallmentBrl,
    totalInterestBrl,
    totalPaidBrl,
    monthlyNetSavingsYear1,
    monthlyBalanceYear1,
    selfSustaining,
    financedIrrPct,
    noInitialOutlay,
    npv25yBrl,
    nominalPaybackYears,
    discountedPaybackYears,
    annualDebtService,
    years,
    notes,
    badgeText
  };
}


const P90_Z_SCORES = { p50: 0, p75: 0.6745, p90: 1.2816 };
const DSCR_BANKABLE_THRESHOLD = 1.25;

function computeBankabilityP50P75P90({
  baseAnnualKwh = 0,
  baseAnnualSavingsYear1 = 0,
  capexBrl = 0,
  omAnnualPct = 1.0,
  degradationAnnualPct = DEFAULT_DEGRADATION_ANNUAL_PCT,
  waccPct = 8.0,
  tariffEscalationPct = 0.0,
  sigmaPct = 5.0,
  lidPct = 1.0,
  fioBYear = '2026',
  simultaneityPct = 35,
  fioBSharePct = 28,
  tariff = null,
  fxBrlUsd = 5.50,
  invRepEnabled = false,
  invRepYear = 12,
  invRepPct = 15,
  financingInput = null
} = {}) {
  const safeBaseAnnualKwh = (Number.isFinite(Number(baseAnnualKwh)) && Number(baseAnnualKwh) > 0)
    ? Number(baseAnnualKwh)
    : 0;
  const safeBaseSavingsY1 = (Number.isFinite(Number(baseAnnualSavingsYear1)) && Number(baseAnnualSavingsYear1) > 0)
    ? Number(baseAnnualSavingsYear1)
    : 0;
  const safeCapex = (Number.isFinite(Number(capexBrl)) && Number(capexBrl) > 0)
    ? Number(capexBrl)
    : 0;
  const safeSigmaPct = Number.isFinite(Number(sigmaPct))
    ? Math.max(0, Math.min(20, Number(sigmaPct)))
    : 5.0;
  const safeLidPct = Number.isFinite(Number(lidPct))
    ? Math.max(0, Math.min(3, Number(lidPct)))
    : 1.0;
  const safeSim = Number.isFinite(Number(simultaneityPct))
    ? Math.max(0, Math.min(100, Number(simultaneityPct)))
    : 35;
  const safeFioBShare = Number.isFinite(Number(fioBSharePct))
    ? Math.max(10, Math.min(45, Number(fioBSharePct)))
    : 28;

  let effectiveTariff = 0;
  if (tariff !== null && tariff !== undefined && Number.isFinite(Number(tariff))) {
    effectiveTariff = Math.max(0, Number(tariff));
  } else if (safeBaseAnnualKwh > 0 && safeBaseSavingsY1 > 0) {
    const fioBMult1 = getFioBMultiplierForProjectYear(fioBYear, 1);
    const netRatio1 = Math.max(0.01, 1 - (1 - safeSim / 100) * (safeFioBShare / 100) * fioBMult1);
    effectiveTariff = (safeBaseSavingsY1 / safeBaseAnnualKwh) / netRatio1;
  }

  const lidFactor = 1 - safeLidPct / 100;
  const sigma = safeSigmaPct / 100;
  const financingRequested = Boolean(financingInput && financingInput.enabled);

  const buildScenario = (key, label, zScore) => {
    const rawFactor = (1 - zScore * sigma) * lidFactor;
    const factor = zScore === 0 ? lidFactor : Math.max(0.1, rawFactor);
    const annualKwh = safeBaseAnnualKwh * factor;
    const annualSavingsYear1 = safeBaseSavingsY1 * factor;

    const cashflow25y = computeCashflow25y({
      annualKwh,
      tariff: effectiveTariff,
      capexBrl: safeCapex,
      fioBYear,
      simultaneityPct: safeSim,
      fioBSharePct: safeFioBShare,
      degradationAnnualPct,
      waccPct,
      omPct: omAnnualPct,
      fxBrlUsd,
      tariffEscalationPct,
      invRepEnabled,
      invRepYear,
      invRepPct
    });

    let financing = null;
    let dscrMin = null;
    let dscrAvg = null;
    let isBankable = null;

    if (financingRequested && safeCapex > 0) {
      financing = computeSolarFinancing({
        ...financingInput,
        enabled: true,
        capexBrl: safeCapex,
        annualNetSavingsYear1: annualSavingsYear1,
        cashflow25y,
        waccPct: cashflow25y.waccPct
      });
      const dscrValues = [];
      const debtArr = Array.isArray(financing.annualDebtService) ? financing.annualDebtService : [];
      const cfYears = Array.isArray(cashflow25y.years) ? cashflow25y.years : [];
      for (let y = 1; y < cfYears.length; y++) {
        const debt = Number(debtArr[y]) || 0;
        if (debt > 0) {
          const cfads = Number(cfYears[y] && cfYears[y].cfBrl);
          if (Number.isFinite(cfads)) {
            dscrValues.push(cfads / debt);
          }
        }
      }
      if (dscrValues.length > 0) {
        let minVal = dscrValues[0];
        let sumVal = 0;
        for (let i = 0; i < dscrValues.length; i++) {
          if (dscrValues[i] < minVal) minVal = dscrValues[i];
          sumVal += dscrValues[i];
        }
        const avgVal = sumVal / dscrValues.length;
        if (Number.isFinite(minVal) && Number.isFinite(avgVal)) {
          dscrMin = minVal;
          dscrAvg = avgVal;
          isBankable = dscrMin >= DSCR_BANKABLE_THRESHOLD;
        }
      }
    }

    return {
      key,
      label,
      zScore,
      factor,
      annualKwh,
      annualSavingsYear1,
      paybackYears: cashflow25y.nominalPaybackYears,
      discountedPaybackYears: cashflow25y.discountedPaybackYears,
      npv25y: cashflow25y.npv25yBrl,
      irrPct: cashflow25y.irrPct,
      dscrMin,
      dscrAvg,
      isBankable,
      cashflow25y,
      financing
    };
  };

  const p50 = buildScenario('p50', 'P50 (Base)', P90_Z_SCORES.p50);
  const p75 = buildScenario('p75', 'P75 (Conservador)', P90_Z_SCORES.p75);
  const p90 = buildScenario('p90', 'P90 (Financiável)', P90_Z_SCORES.p90);

  return {
    sigmaPct: safeSigmaPct,
    lidPct: safeLidPct,
    lidFactor,
    invRepEnabled: p50.cashflow25y.invRepEnabled,
    invRepYear: p50.cashflow25y.invRepYear,
    invRepPct: p50.cashflow25y.invRepPct,
    invRepCostBrl: p50.cashflow25y.invRepCostBrl,
    financingActive: financingRequested && safeCapex > 0 && p90.dscrMin !== null,
    dscrThreshold: DSCR_BANKABLE_THRESHOLD,
    p50,
    p75,
    p90
  };
}

function computeNrelAtbComparison({
  lcoeBrlMwh,
  lcoeUsdMwh,
  fxBrlUsd = 5.50,
  waccPct = 8.0,
  solarKwp = 0,
  turbineKw = 0,
  hasBattery = false,
  benchmarksSource = null
}) {
  const source = (benchmarksSource && Array.isArray(benchmarksSource.atb) && benchmarksSource.atb.length)
    ? benchmarksSource
    : ((typeof window !== 'undefined' && window.RenewHubBenchmarks && Array.isArray(window.RenewHubBenchmarks.atb))
      ? window.RenewHubBenchmarks
      : NREL_ATB_2024_FALLBACK);

  const byId = new Map(source.atb.map((item) => [item.id, item]));
  const pickAtb = (id, fallbackId) => byId.get(id) || NREL_ATB_2024_FALLBACK.atb.find((x) => x.id === (fallbackId || id));

  let primaryId = 'atb-res-pv';
  if (solarKwp <= 0 && turbineKw > 0) {
    primaryId = 'atb-dist-wind';
  } else if (hasBattery) {
    primaryId = 'atb-pv-batt';
  } else if (solarKwp >= 12) {
    primaryId = 'atb-comm-pv';
  }

  const primaryRef = pickAtb(primaryId, primaryId);
  const safeFx = Math.max(3, Math.min(10, Number(fxBrlUsd) || 5.50));
  const refUsd = primaryRef ? Number(primaryRef.lcoeUsdMwh) : 135.49;
  const refBrl = refUsd * safeFx;

  let deltaPct = null;
  let statusClass = 'mid';
  let statusLabel = '● Sem geração';
  let explanation = 'Configure painéis ou aerogeradores para comparar o LCOE simulado ao benchmark NREL ATB 2024.';

  if (lcoeUsdMwh !== null && refUsd > 0) {
    deltaPct = ((lcoeUsdMwh - refUsd) / refUsd) * 100;
    if (deltaPct <= 0) {
      statusClass = 'good';
      statusLabel = '✓ Abaixo do benchmark';
      explanation = `LCOE simulado (${fmtDec(lcoeUsdMwh, 1)} US$/MWh · R$ ${fmtInt(Math.round(lcoeBrlMwh))}/MWh) está ${fmtDec(Math.abs(deltaPct), 1)}% abaixo da referência NREL ATB 2024 (${primaryRef.technology}, ${fmtDec(refUsd, 1)} US$/MWh) com WACC ${fmtDec(waccPct, 1)}% a.a. e câmbio R$ ${fmtDec(safeFx, 2)}/US$.`;
    } else if (deltaPct <= 15) {
      statusClass = 'mid';
      statusLabel = '● Alinhado ao benchmark';
      explanation = `LCOE simulado (${fmtDec(lcoeUsdMwh, 1)} US$/MWh · R$ ${fmtInt(Math.round(lcoeBrlMwh))}/MWh) está +${fmtDec(deltaPct, 1)}% próximo à referência NREL ATB 2024 (${primaryRef.technology}, ${fmtDec(refUsd, 1)} US$/MWh) com WACC ${fmtDec(waccPct, 1)}% a.a. e câmbio R$ ${fmtDec(safeFx, 2)}/US$.`;
    } else {
      statusClass = 'risk';
      statusLabel = '▲ Acima do benchmark';
      explanation = `LCOE simulado (${fmtDec(lcoeUsdMwh, 1)} US$/MWh · R$ ${fmtInt(Math.round(lcoeBrlMwh))}/MWh) está +${fmtDec(deltaPct, 1)}% acima da referência NREL ATB 2024 (${primaryRef.technology}, ${fmtDec(refUsd, 1)} US$/MWh). Avalie CAPEX, armazenamento ou recurso local.`;
    }
  }

  const compareIds = ['atb-res-pv', 'atb-comm-pv', 'atb-pv-batt', 'atb-dist-wind'];
  const rows = compareIds.map((id) => {
    const item = pickAtb(id, id);
    const usd = Number(item.lcoeUsdMwh);
    const brl = usd * safeFx;
    const diff = (lcoeUsdMwh !== null && usd > 0) ? ((lcoeUsdMwh - usd) / usd) * 100 : null;
    return {
      id: item.id,
      technology: item.technology,
      atbClass: item.atbClass,
      lcoeUsdMwh: usd,
      lcoeBrlMwh: brl,
      deltaPct: diff,
      isPrimary: item.id === primaryId
    };
  });

  return {
    metaCurrency: (source.meta && source.meta.currency) || NREL_ATB_2024_FALLBACK.meta.currency,
    metaScenario: (source.meta && source.meta.scenario) || NREL_ATB_2024_FALLBACK.meta.scenario,
    primaryRef,
    primaryRefUsdMwh: refUsd,
    primaryRefBrlMwh: refBrl,
    deltaPct,
    statusClass,
    statusLabel,
    explanation,
    rows
  };
}

function classifySensitivityCell(npv25yBrl, discountedPaybackYears) {
  if (npv25yBrl > 0 && discountedPaybackYears !== null && discountedPaybackYears <= 7) {
    return { statusClass: 'good', symbol: '✓', label: 'Atrativo', badgeText: '✓ Atrativo' };
  }
  if (npv25yBrl > 0 && discountedPaybackYears !== null) {
    return { statusClass: 'mid', symbol: '●', label: 'Moderado', badgeText: '● Moderado' };
  }
  return { statusClass: 'risk', symbol: '▲', label: 'Risco', badgeText: '▲ Risco' };
}

function computeSensitivityMatrix({
  annualKwh = 0,
  tariff = 0.85,
  capexBrl = 0,
  fioBYear = '2026',
  simultaneityPct = 35,
  fioBSharePct = 28,
  degradationAnnualPct = DEFAULT_DEGRADATION_ANNUAL_PCT,
  waccPct = 8.0,
  omPct = 1.0,
  fxBrlUsd = 5.50,
  tariffEscalationPct = 0.0,
  invRepEnabled = false,
  invRepYear = 12,
  invRepPct = 15
}) {
  const capexFactors = [
    { key: 'low', label: 'CAPEX -15%', factor: 0.85 },
    { key: 'base', label: 'CAPEX Base', factor: 1.00 },
    { key: 'high', label: 'CAPEX +15%', factor: 1.15 }
  ];
  const tariffFactors = [
    { key: 'low', label: 'Tarifa -15%', factor: 0.85 },
    { key: 'base', label: 'Tarifa Base', factor: 1.00 },
    { key: 'high', label: 'Tarifa +15%', factor: 1.15 }
  ];

  const cols = tariffFactors.map((tf) => ({
    ...tf,
    tariffBrl: Math.max(0, Number(tariff) || 0) * tf.factor
  }));

  const rows = capexFactors.map((cf) => {
    const scenarioCapex = Math.max(0, Number(capexBrl) || 0) * cf.factor;
    const cells = cols.map((col) => {
      const lei = computeLei14300Metrics({
        annualKwh,
        tariff: col.tariffBrl,
        totalCostBrl: scenarioCapex,
        fioBYear,
        simultaneityPct,
        fioBSharePct
      });
      const cf25 = computeCashflow25y({
        annualKwh,
        tariff: col.tariffBrl,
        capexBrl: scenarioCapex,
        fioBYear,
        simultaneityPct,
        fioBSharePct,
        degradationAnnualPct,
        waccPct,
        omPct,
        fxBrlUsd,
        tariffEscalationPct,
        invRepEnabled,
        invRepYear,
        invRepPct
      });
      const cls = classifySensitivityCell(cf25.npv25yBrl, cf25.discountedPaybackYears);
      return {
        capexKey: cf.key,
        tariffKey: col.key,
        isBase: cf.key === 'base' && col.key === 'base',
        capexBrl: scenarioCapex,
        tariffBrl: col.tariffBrl,
        paybackYears: lei.netPaybackYears,
        discountedPaybackYears: cf25.discountedPaybackYears,
        npv25yBrl: cf25.npv25yBrl,
        lcoeBrlMwh: cf25.lcoeBrlMwh,
        lcoeUsdMwh: cf25.lcoeUsdMwh,
        ...cls
      };
    });
    return {
      ...cf,
      capexBrl: scenarioCapex,
      cells
    };
  });

  return { cols, rows };
}

function normalizeTempCoeffPerC(raw, fallback) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n === 0) return fallback;
  return Math.abs(n) > 0.05 ? n / 100 : n;
}

function computeMpptValidation({ panel, panelQty, inverter }) {
  const qty = Math.max(0, Math.round(Number(panelQty) || 0));
  if (!panel || qty === 0 || !inverter) {
    return {
      status: 'idle',
      badgeText: 'Sem módulos',
      summary: 'Configure módulos fotovoltaicos e inversor para validar compatibilidade MPPT / ABNT NBR 16690.',
      invCount: 0,
      modulesPerSeries: 0,
      stringsPerMppt: 0,
      dcAcRatio: 0,
      checks: []
    };
  }

  const solarKwp = ((Number(panel.watts) || 550) * qty) / 1000;
  const ratedKw = Number(inverter.ratedKw) || 5;
  const invCount = Math.max(1, Math.ceil(solarKwp / (ratedKw * 1.25)));
  const dcAcRatio = solarKwp / (ratedKw * invCount);

  const voc = Number(panel.vocV) || 49.5;
  const vmp = Number(panel.vmpV) || Number((voc * 0.82).toFixed(1));
  const isc = Number(panel.iscA) || 13.8;
  const imp = Number(panel.impA) || Number((isc * 0.94).toFixed(2));
  const betaVoc = normalizeTempCoeffPerC(panel.tempCoeffVoc ?? panel.tempCoeff, -0.0028);
  const betaVmp = normalizeTempCoeffPerC(panel.tempCoeffVmp ?? panel.tempCoeff, -0.0034);

  const hasMppt = inverter.mpptMinV != null && inverter.mpptMaxV != null;
  const mpptMinV = hasMppt ? Number(inverter.mpptMinV) : null;
  const mpptMaxV = hasMppt ? Number(inverter.mpptMaxV) : null;
  const maxInputV = inverter.maxInputV != null ? Number(inverter.maxInputV) : null;
  const maxInputCurrentA = inverter.maxInputCurrentA != null ? Number(inverter.maxInputCurrentA) : null;
  const maxIscA = inverter.maxShortCircuitCurrentA != null
    ? Number(inverter.maxShortCircuitCurrentA)
    : (maxInputCurrentA != null ? Number((maxInputCurrentA * 1.25).toFixed(1)) : null);

  const isMicro = inverter.subtype === 'micro' || (maxInputV != null && maxInputV <= 80);
  const totalMppts = Math.max(1, invCount * (Number(inverter.mppt) || 1));

  let modulesPerSeries = 1;
  let stringsPerMppt = 1;
  if (!isMicro) {
    modulesPerSeries = Math.max(1, Math.ceil(qty / totalMppts));
    const vocColdUnit = voc * (1 + (0 - 25) * betaVoc);
    if (maxInputV && modulesPerSeries * vocColdUnit > maxInputV && maxInputCurrentA && maxInputCurrentA >= imp * 1.9) {
      stringsPerMppt = 2;
      modulesPerSeries = Math.max(1, Math.ceil(qty / (totalMppts * stringsPerMppt)));
    }
  }

  const vocColdV = voc * (1 + (0 - 25) * betaVoc) * modulesPerSeries;
  const vmpStcV = vmp * modulesPerSeries;
  const vmpHotV = vmp * (1 + (65 - 25) * betaVmp) * modulesPerSeries;
  const arrayImpA = imp * stringsPerMppt;
  const arrayIscA = isc * stringsPerMppt;

  const checks = [];

  // 1. Voc a frio (0°C) vs maxInputV
  if (maxInputV != null) {
    const vocStatus = vocColdV > maxInputV ? 'error' : (vocColdV > maxInputV * 0.95 ? 'warn' : 'ok');
    checks.push({
      id: 'voc',
      label: 'Tensão Voc a frio (0 °C)',
      status: vocStatus,
      value: `${fmtDec(vocColdV, 1)} V / máx. ${fmtInt(maxInputV)} V`,
      detail: vocStatus === 'error'
        ? `Excede Vmáx do inversor (${fmtInt(maxInputV)} V). Reduza módulos em série ou use inversor de maior tensão.`
        : (vocStatus === 'warn'
          ? 'Margem de segurança < 5% em 0 °C (ABNT NBR 16690).'
          : `Dentro do limite CC com ${modulesPerSeries} mód./série.`)
    });
  } else {
    checks.push({
      id: 'voc',
      label: 'Tensão Voc a frio (0 °C)',
      status: 'warn',
      value: `${fmtDec(vocColdV, 1)} V`,
      detail: 'Inversor sem Vmáx CC especificado; confirme no datasheet.'
    });
  }

  // 2. Janela MPPT vs String Vmp
  if (hasMppt) {
    let mpptStatus = 'ok';
    let mpptDetail = `Vmp STC ${fmtDec(vmpStcV, 1)} V (65 °C: ${fmtDec(vmpHotV, 1)} V) dentro da janela MPPT.`;
    if (vmpStcV < mpptMinV || vmpStcV > mpptMaxV) {
      mpptStatus = 'error';
      mpptDetail = `Vmp (${fmtDec(vmpStcV, 1)} V) fora da janela MPPT (${fmtInt(mpptMinV)}–${fmtInt(mpptMaxV)} V).`;
    } else if (vmpHotV < mpptMinV) {
      mpptStatus = 'warn';
      mpptDetail = `Em calor (65 °C), Vmp cai para ${fmtDec(vmpHotV, 1)} V (< ${fmtInt(mpptMinV)} V mínimo MPPT).`;
    }
    checks.push({
      id: 'mppt',
      label: 'Janela MPPT (Vmp string)',
      status: mpptStatus,
      value: `${fmtDec(vmpStcV, 1)} V (${fmtInt(mpptMinV)}–${fmtInt(mpptMaxV)} V)`,
      detail: mpptDetail
    });
  } else {
    checks.push({
      id: 'mppt',
      label: 'Janela MPPT (Vmp string)',
      status: 'warn',
      value: 'Sem MPPT integrado',
      detail: 'Inversor off-grid sem MPPT FV integrado; requer controlador MPPT externo.'
    });
  }

  // 3. Corrente Imp/Isc vs maxInputCurrentA / maxShortCircuitCurrentA
  if (maxInputCurrentA != null) {
    let curStatus = 'ok';
    let curDetail = `Imp ${fmtDec(arrayImpA, 1)} A / Isc ${fmtDec(arrayIscA, 1)} A dentro do limite por MPPT.`;
    if (maxIscA != null && arrayIscA > maxIscA) {
      curStatus = 'error';
      curDetail = `Isc (${fmtDec(arrayIscA, 1)} A) excede limite de curto-circuito do inversor (${fmtDec(maxIscA, 1)} A).`;
    } else if (arrayImpA > maxInputCurrentA) {
      curStatus = 'warn';
      curDetail = `Imp (${fmtDec(arrayImpA, 1)} A) > Imáx MPPT (${fmtDec(maxInputCurrentA, 1)} A): haverá limitação (clipping) em pico.`;
    }
    checks.push({
      id: 'current',
      label: 'Corrente por entrada MPPT',
      status: curStatus,
      value: `${fmtDec(arrayImpA, 1)} A / máx. ${fmtDec(maxInputCurrentA, 1)} A`,
      detail: curDetail
    });
  } else {
    checks.push({
      id: 'current',
      label: 'Corrente por entrada MPPT',
      status: 'warn',
      value: `Imp ${fmtDec(arrayImpA, 1)} A`,
      detail: 'Corrente máxima por MPPT não informada; valide no datasheet.'
    });
  }

  // 4. Oversizing CC/CA (ideal 1.00–1.35x)
  let ratioStatus = 'ok';
  let ratioDetail = `Relação CC/CA ideal (1,00–1,35×) para ${invCount}× ${fmtDec(ratedKw, 1)} kW.`;
  if (dcAcRatio > 1.50) {
    ratioStatus = 'error';
    ratioDetail = `Sobredimensionamento elevado (${fmtDec(dcAcRatio, 2)}× > 1,50×): risco de clipping severo.`;
  } else if (dcAcRatio > 1.35) {
    ratioStatus = 'warn';
    ratioDetail = `Acima da faixa ideal (1,00–1,35×): pode haver clipping nos horários de pico.`;
  } else if (dcAcRatio < 0.80) {
    ratioStatus = 'warn';
    ratioDetail = `Inversor subaproveitado (${fmtDec(dcAcRatio, 2)}× < 0,80×); avalie modelo de menor potência.`;
  }
  checks.push({
    id: 'dcac',
    label: 'Relação CC/CA (Oversizing)',
    status: ratioStatus,
    value: `${fmtDec(dcAcRatio, 2)}× (${fmtDec(solarKwp, 2)} kWp / ${fmtDec(ratedKw * invCount, 1)} kW)`,
    detail: ratioDetail
  });

  const hasError = checks.some((c) => c.status === 'error');
  const hasWarn = checks.some((c) => c.status === 'warn');
  const status = hasError ? 'error' : (hasWarn ? 'warn' : 'ok');
  const badgeText = hasError ? 'Incompatível' : (hasWarn ? 'Atenção' : 'Conforme NBR 16690');
  const topoLabel = isMicro
    ? `Arranjo MLPE (1 módulo/entrada · ${invCount} un.)`
    : `Arranjo estimado: ${modulesPerSeries} mód./série × ${stringsPerMppt} string/MPPT · ${invCount} inversor(es)`;

  return {
    status,
    badgeText,
    summary: topoLabel,
    invCount,
    modulesPerSeries,
    stringsPerMppt,
    dcAcRatio,
    vocColdV,
    vmpStcV,
    vmpHotV,
    arrayImpA,
    arrayIscA,
    checks
  };
}



function computeLossWaterfallAndOrientation({
  lat = -15,
  ghiRef = 0,
  solarKwp = 0,
  solarAnnualKwh = 0,
  windAnnualKwh = 0,
  capexBrl = 0,
  panel = null,
  inverter = null,
  cableMetrics = null,
  avgTempC = null,
  shadingPct = 3.0,
  soilingPct = 3.5,
  unavailPct = 1.0,
  trackerCapexPct = 14,
  tempLossPctOverride = null,
  tariff = 0.85,
  fioBYear = '2026',
  simultaneityPct = 40,
  fioBSharePct = 28,
  degradationAnnualPct = 0.55,
  waccPct = 8.0,
  omPct = 1.0,
  fxBrlUsd = 5.5,
  tariffEscalationPct = 0.0,
  invRepEnabled = false,
  invRepYear = 12,
  invRepPct = 15
} = {}) {
  const clampVal = (v, min, max, fallback) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };

  const safeLat = clampVal(lat, -90, 90, -15);
  const absLat = Math.abs(safeLat);
  const safeGhi = clampVal(ghiRef, 0, 12, 0);
  const safeSolarKwp = clampVal(solarKwp, 0, 100000, 0);
  const safeSolarKwh = clampVal(solarAnnualKwh, 0, 1e9, 0);
  const safeWindKwh = clampVal(windAnnualKwh, 0, 1e9, 0);
  const safeCapex = clampVal(capexBrl, 0, 1e11, 0);

  const safeShading = clampVal(shadingPct, 0, 30, 3.0);
  const safeSoiling = clampVal(soilingPct, 0, 15, 3.5);
  const safeUnavail = clampVal(unavailPct, 0, 3, 1.0);
  const safeTrackerCapexPct = clampVal(trackerCapexPct, 0, 40, 14);

  // 1. Temperature loss (derived from avgTempC or latitude climate reference + panel tempCoeff)
  let safeTempLoss;
  if (tempLossPctOverride != null && Number.isFinite(Number(tempLossPctOverride))) {
    safeTempLoss = clampVal(tempLossPctOverride, 2, 16, 7.0);
  } else {
    const ambientC = (avgTempC != null && Number.isFinite(Number(avgTempC)))
      ? clampVal(avgTempC, -10, 45, 24)
      : clampVal(28 - absLat * 0.28, 12, 30, 23);
    const cellTempC = ambientC + 22;
    const deltaT = Math.max(5, cellTempC - 25);
    const gammaPerC = Math.abs(normalizeTempCoeffPerC(panel && panel.tempCoeff, -0.0034));
    safeTempLoss = clampVal(gammaPerC * deltaT * 100, 2, 16, 7.0);
  }

  // 2. Cable loss synced with cableMetrics.vDropPct / voltageDropPct (clamped [1, 4]%, fallback 2.0%)
  const rawCableDrop = cableMetrics != null
    ? (cableMetrics.vDropPct != null ? cableMetrics.vDropPct : cableMetrics.voltageDropPct)
    : null;
  const safeCableLoss = (rawCableDrop != null && Number.isFinite(Number(rawCableDrop)) && Number(rawCableDrop) > 0)
    ? clampVal(rawCableDrop, 1, 4, 2.0)
    : 2.0;

  // 3. Inverter loss synced with 100 - inverter.efficiency (clamped [2, 5]%, fallback 3.0%)
  const rawInvEff = inverter && inverter.efficiency != null ? Number(inverter.efficiency) : null;
  const safeInverterLoss = (rawInvEff != null && Number.isFinite(rawInvEff) && rawInvEff > 50 && rawInvEff <= 100)
    ? clampVal(100 - rawInvEff, 2, 5, 3.0)
    : 3.0;

  const rawSteps = [
    { key: 'temp', label: 'Temperatura', lossPct: safeTempLoss },
    { key: 'shading', label: 'Sombreamento', lossPct: safeShading },
    { key: 'soiling', label: 'Sujeira / Soiling', lossPct: safeSoiling },
    { key: 'cables', label: 'Cabos CC/CA', lossPct: safeCableLoss },
    { key: 'inverter', label: 'Inversor', lossPct: safeInverterLoss },
    { key: 'unavail', label: 'Indisponibilidade', lossPct: safeUnavail }
  ];

  let runningPr = 100;
  const steps = rawSteps.map((s) => {
    const prBeforePct = runningPr;
    const factor = 1 - s.lossPct / 100;
    runningPr = runningPr * factor;
    return {
      key: s.key,
      label: s.label,
      lossPct: Number(s.lossPct.toFixed(2)),
      dropPp: Number((prBeforePct - runningPr).toFixed(2)),
      prBeforePct: Number(prBeforePct.toFixed(2)),
      prAfterPct: Number(runningPr.toFixed(2))
    };
  });

  const netPrPct = Number(runningPr.toFixed(2));
  const totalLossPct = Number((100 - netPrPct).toFixed(2));
  const specificYieldKwhPerKwp = (safeSolarKwp > 0)
    ? (safeGhi > 0 ? safeGhi * 365 * (netPrPct / 100) : (safeSolarKwh / safeSolarKwp))
    : 0;

  // Base annual solar kWh for orientation comparator
  const baseSolarKwh = safeSolarKwh > 0
    ? safeSolarKwh
    : (safeSolarKwp > 0 && safeGhi > 0 ? safeSolarKwp * safeGhi * 365 * (netPrPct / 100) : 0);

  const hemisphereDir = safeLat <= 0 ? 'Norte' : 'Sul';
  const optimalTiltDeg = Math.min(45, Math.max(10, Math.round(absLat)));
  const eastWestGainFactor = Number(Math.max(0.90, Math.min(0.94, 0.94 - absLat * 0.001)).toFixed(4));
  const trackerGainFactor = Number(Math.max(1.10, Math.min(1.26, 1.25 - absLat * 0.0022)).toFixed(4));

  const orientSpecs = [
    {
      key: 'optimal',
      shortLabel: 'Fixo ' + hemisphereDir + ' Ótimo',
      label: 'Fixo ' + hemisphereDir + ' Ótimo (' + optimalTiltDeg + '°)',
      tiltLabel: optimalTiltDeg + '° ' + hemisphereDir,
      gainFactor: 1.0,
      capexMultiplier: 1.0
    },
    {
      key: 'eastWest',
      shortLabel: 'Duas Águas Leste-Oeste',
      label: 'Duas Águas Leste-Oeste (12° · −4% CAPEX ref.)',
      tiltLabel: '12° Leste/Oeste',
      gainFactor: eastWestGainFactor,
      capexMultiplier: 0.96
    },
    {
      key: 'tracker1Axis',
      shortLabel: 'Tracker 1 Eixo',
      label: 'Tracker 1 Eixo N-S (±55° · +' + Math.round(safeTrackerCapexPct) + '% CAPEX)',
      tiltLabel: '±55° Eixo N-S',
      gainFactor: trackerGainFactor,
      capexMultiplier: 1 + safeTrackerCapexPct / 100
    }
  ];

  const orientations = orientSpecs.map((spec) => {
    const annualKwh = baseSolarKwh * spec.gainFactor;
    const totalAnnualForCf = annualKwh + safeWindKwh;
    const optCapex = safeCapex * spec.capexMultiplier;
    const cf = computeCashflow25y({
      annualKwh: totalAnnualForCf,
      tariff,
      capexBrl: optCapex,
      fioBYear,
      simultaneityPct,
      fioBSharePct,
      degradationAnnualPct,
      waccPct,
      omPct,
      fxBrlUsd,
      tariffEscalationPct,
      invRepEnabled,
      invRepYear,
      invRepPct
    });
    const lcoeBrlMwh = (cf.lcoeBrlMwh != null && Number.isFinite(cf.lcoeBrlMwh)) ? cf.lcoeBrlMwh : null;
    const paybackYears = (cf.nominalPaybackYears != null && Number.isFinite(cf.nominalPaybackYears))
      ? cf.nominalPaybackYears
      : null;
    return {
      key: spec.key,
      shortLabel: spec.shortLabel,
      label: spec.label,
      tiltLabel: spec.tiltLabel,
      gainFactor: spec.gainFactor,
      gainPct: Number((spec.gainFactor * 100).toFixed(1)),
      capexMultiplier: Number(spec.capexMultiplier.toFixed(4)),
      annualKwh,
      prPct: netPrPct,
      capexBrl: optCapex,
      lcoeBrlMwh,
      paybackYears,
      npv25yBrl: Number.isFinite(cf.npv25yBrl) ? cf.npv25yBrl : 0,
      isBestLcoe: false
    };
  });

  const validLcoe = orientations.filter((o) => o.lcoeBrlMwh !== null && Number.isFinite(o.lcoeBrlMwh));
  let bestLcoeOption = null;
  if (validLcoe.length > 0) {
    bestLcoeOption = validLcoe.reduce((best, cur) => (cur.lcoeBrlMwh < best.lcoeBrlMwh ? cur : best), validLcoe[0]);
    bestLcoeOption.isBestLcoe = true;
  }

  return {
    lat: safeLat,
    hemisphereDir,
    optimalTiltDeg,
    inputs: {
      shadingPct: safeShading,
      soilingPct: safeSoiling,
      unavailPct: safeUnavail,
      trackerCapexPct: safeTrackerCapexPct
    },
    steps,
    netPrPct,
    totalLossPct,
    specificYieldKwhPerKwp: Number.isFinite(specificYieldKwhPerKwp) ? specificYieldKwhPerKwp : 0,
    orientations,
    bestLcoeOption
  };
}

const GROUP_A_DEFAULTS = {
  contractedKw: 150,
  measuredKw: 162,
  kwhPeak: 9000,
  kwhOffPeak: 36000,
  tDemFp: 28.50,
  tDemP: 68.00,
  tEnVp: 1.65,
  tEnAp: 0.78,
  tEnFp: 0.48,
  aclDiscountPct: 25,
  aclFeeMonthly: 1200
};

const GROUP_A_PRESETS = {
  comercio: {
    id: 'comercio',
    label: 'Comércio / Galpão 150 kW',
    contractedKw: 150,
    measuredKw: 162,
    kwhPeak: 9000,
    kwhOffPeak: 36000,
    aclDiscountPct: 25,
    aclFeeMonthly: 1200
  },
  industria: {
    id: 'industria',
    label: 'Indústria Leve 350 kW',
    contractedKw: 350,
    measuredKw: 360,
    kwhPeak: 35000,
    kwhOffPeak: 85000,
    aclDiscountPct: 28,
    aclFeeMonthly: 1800
  },
  supermercado: {
    id: 'supermercado',
    label: 'Supermercado / Frio 500 kW',
    contractedKw: 500,
    measuredKw: 540,
    kwhPeak: 60000,
    kwhOffPeak: 140000,
    aclDiscountPct: 30,
    aclFeeMonthly: 2200
  }
};

/**
 * Pure deterministic comparison for Brazil Group A (High Voltage) Enterprise Mode:
 * - Cativo Tarifa Verde vs. Tarifa Azul (REN ANEEL 1000/2021 Art. 303: >5% overrun = 2x demand tariff on excess)
 * - Free Market ACL (Portaria MME 50/2022: editable energy discount + monthly CCEE/management fee)
 * - Own PV Generation (using simulator's CAPEX, annual kWh, degradation, O&M, WACC, tariff escalation)
 */
function computeGroupAAclComparison(raw = {}) {
  const safeClamp = (v, fallback, min, max) => {
    if (v === null || v === undefined || v === '') return fallback;
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };

  const enabled = Boolean(raw && raw.enabled);
  const contractedKw = safeClamp(raw.contractedKw, GROUP_A_DEFAULTS.contractedKw, 0, 50000);
  const measuredKw = safeClamp(raw.measuredKw, GROUP_A_DEFAULTS.measuredKw, 0, 50000);
  const kwhPeak = safeClamp(raw.kwhPeak, GROUP_A_DEFAULTS.kwhPeak, 0, 5000000);
  const kwhOffPeak = safeClamp(raw.kwhOffPeak, GROUP_A_DEFAULTS.kwhOffPeak, 0, 5000000);
  const tDemFp = safeClamp(raw.tDemFp, GROUP_A_DEFAULTS.tDemFp, 0, 500);
  const tDemP = safeClamp(raw.tDemP, GROUP_A_DEFAULTS.tDemP, 0, 500);
  const tEnVp = safeClamp(raw.tEnVp, GROUP_A_DEFAULTS.tEnVp, 0, 10);
  const tEnAp = safeClamp(raw.tEnAp, GROUP_A_DEFAULTS.tEnAp, 0, 10);
  const tEnFp = safeClamp(raw.tEnFp, GROUP_A_DEFAULTS.tEnFp, 0, 10);
  const aclDiscountPct = safeClamp(raw.aclDiscountPct, GROUP_A_DEFAULTS.aclDiscountPct, 0, 60);
  const aclFeeMonthly = safeClamp(raw.aclFeeMonthly, GROUP_A_DEFAULTS.aclFeeMonthly, 0, 50000);

  const capexBrl = safeClamp(raw.capexBrl, 0, 0, 1e10);
  const solarAnnualKwh = safeClamp(raw.solarAnnualKwh, 0, 0, 1e9);
  const degradationAnnualPct = safeClamp(raw.degradationAnnualPct, 0.5, 0, 5);
  const omAnnualPct = safeClamp(raw.omAnnualPct, 1.0, 0, 10);
  const waccPct = safeClamp(raw.waccPct, 8.0, 0.1, 30);
  const tariffEscalationPct = safeClamp(raw.tariffEscalationPct, 0.0, 0, 20);

  // REN ANEEL 1000/2021 Art. 303: 5% tolerance on contracted demand; overrun >5% penalized at 2x demand tariff on excess
  const toleranceLimitKw = contractedKw * 1.05;
  const hasOverrun = contractedKw > 0 && measuredKw > toleranceLimitKw;
  const excessKw = hasOverrun ? (measuredKw - contractedKw) : 0;
  const overrunPct = (contractedKw > 0 && measuredKw > contractedKw)
    ? ((measuredKw - contractedKw) / contractedKw) * 100
    : 0;
  const billedDemandKw = Math.max(contractedKw, measuredKw);
  const recommendedContractKw = hasOverrun ? Math.ceil(measuredKw) : contractedKw;

  const overrunPenaltyMonthlyVerde = excessKw * (2 * tDemFp);
  // In Tarifa Azul, peak demand overrun penalty applies 2x peak demand tariff (tDemP) on excess kW
  const overrunPenaltyMonthlyAzul = excessKw * (2 * tDemP);

  // 1) Cativo — Tarifa Verde
  const verdeDemandMonthly = billedDemandKw * tDemFp;
  const verdeEnergyMonthly = (kwhPeak * tEnVp) + (kwhOffPeak * tEnFp);
  const verdeMonthly = verdeDemandMonthly + overrunPenaltyMonthlyVerde + verdeEnergyMonthly;
  const verdeAnnual = verdeMonthly * 12;

  // 2) Cativo — Tarifa Azul (billed peak + off-peak demand + peak/off-peak energy)
  const azulDemandMonthly = (billedDemandKw * tDemP) + (billedDemandKw * tDemFp);
  const azulEnergyMonthly = (kwhPeak * tEnAp) + (kwhOffPeak * tEnFp);
  const azulMonthly = azulDemandMonthly + overrunPenaltyMonthlyAzul + azulEnergyMonthly;
  const azulAnnual = azulMonthly * 12;

  const bestCaptiveKey = azulAnnual < verdeAnnual ? 'azul' : 'verde';
  const bestCaptiveLabel = bestCaptiveKey === 'azul' ? 'Tarifa Azul' : 'Tarifa Verde';
  const bestCaptiveMonthly = Math.min(verdeMonthly, azulMonthly);
  const bestCaptiveAnnual = bestCaptiveMonthly * 12;
  const bestCaptiveDemandAndPenaltyMonthly = bestCaptiveKey === 'azul'
    ? (azulDemandMonthly + overrunPenaltyMonthlyAzul)
    : (verdeDemandMonthly + overrunPenaltyMonthlyVerde);
  const bestCaptiveEnergyMonthly = bestCaptiveKey === 'azul' ? azulEnergyMonthly : verdeEnergyMonthly;

  // 3) Mercado Livre (ACL — Portaria MME 50/2022)
  // Wire/demand (TUSD) + any overrun penalty remain regulated; energy gets editable ACL discount; plus CCEE/management fee
  const aclEnergyDiscountMonthly = bestCaptiveEnergyMonthly * (aclDiscountPct / 100);
  const aclEnergyMonthly = bestCaptiveEnergyMonthly - aclEnergyDiscountMonthly;
  const aclMonthly = bestCaptiveDemandAndPenaltyMonthly + aclEnergyMonthly + aclFeeMonthly;
  const aclAnnual = aclMonthly * 12;
  const aclAnnualSavings = bestCaptiveAnnual - aclAnnual;

  // 4) Geração Própria FV (using current simulator PV system)
  const totalMonthlyKwh = kwhPeak + kwhOffPeak;
  const peakSharePct = totalMonthlyKwh > 0 ? (kwhPeak / totalMonthlyKwh) * 100 : 0;
  const weightedEnergyTariff = totalMonthlyKwh > 0 ? (bestCaptiveEnergyMonthly / totalMonthlyKwh) : 0;
  const fvHasSystem = solarAnnualKwh > 0;
  const fvMonthlyGenY1 = solarAnnualKwh / 12;
  const fvOffsetMonthlyKwhY1 = Math.min(totalMonthlyKwh, fvMonthlyGenY1);
  const fvEnergyOffsetAnnualY1 = fvOffsetMonthlyKwhY1 * 12 * weightedEnergyTariff;
  const fvOmAnnual = capexBrl * (omAnnualPct / 100);
  const fvAnnualSavingsY1 = fvHasSystem ? (fvEnergyOffsetAnnualY1 - fvOmAnnual) : 0;
  const fvMonthly = fvHasSystem
    ? Math.max(0, bestCaptiveMonthly - (fvAnnualSavingsY1 / 12))
    : bestCaptiveMonthly;
  const fvAnnual = fvMonthly * 12;
  const fvCoveragePct = totalMonthlyKwh > 0 ? Math.min(100, (fvMonthlyGenY1 / totalMonthlyKwh) * 100) : 0;

  // 25-year NPV vs. Best Captive Baseline (discounted at waccPct with tariffEscalationPct)
  const waccDec = waccPct / 100;
  const escDec = tariffEscalationPct / 100;
  const degDec = degradationAnnualPct / 100;

  let verdeNpv25y = 0;
  let azulNpv25y = 0;
  let aclNpv25y = 0;
  let fvNpv25y = fvHasSystem ? -capexBrl : 0;

  for (let y = 1; y <= 25; y++) {
    const disc = Math.pow(1 + waccDec, y);
    const escFactor = Math.pow(1 + escDec, y - 1);
    const degFactor = Math.pow(1 - degDec, y - 1);

    verdeNpv25y += ((bestCaptiveAnnual - verdeAnnual) * escFactor) / disc;
    azulNpv25y += ((bestCaptiveAnnual - azulAnnual) * escFactor) / disc;

    const aclYearSavings = (aclEnergyDiscountMonthly * 12 * escFactor) - (aclFeeMonthly * 12);
    aclNpv25y += aclYearSavings / disc;

    if (fvHasSystem) {
      const genMonthlyY = (solarAnnualKwh * degFactor) / 12;
      const offsetMonthlyY = Math.min(totalMonthlyKwh, genMonthlyY);
      const pvYearSavings = (offsetMonthlyY * 12 * weightedEnergyTariff * escFactor) - fvOmAnnual;
      fvNpv25y += pvYearSavings / disc;
    }
  }

  const scenarios = {
    verde: {
      key: 'verde',
      label: 'Cativo — Tarifa Verde',
      shortLabel: 'Tarifa Verde',
      monthlyBrl: verdeMonthly,
      annualBrl: verdeAnnual,
      annualSavingsVsCaptiveBrl: bestCaptiveAnnual - verdeAnnual,
      npv25yBrl: verdeNpv25y
    },
    azul: {
      key: 'azul',
      label: 'Cativo — Tarifa Azul',
      shortLabel: 'Tarifa Azul',
      monthlyBrl: azulMonthly,
      annualBrl: azulAnnual,
      annualSavingsVsCaptiveBrl: bestCaptiveAnnual - azulAnnual,
      npv25yBrl: azulNpv25y
    },
    acl: {
      key: 'acl',
      label: 'Mercado Livre (ACL)',
      shortLabel: 'Mercado Livre ACL',
      monthlyBrl: aclMonthly,
      annualBrl: aclAnnual,
      annualSavingsVsCaptiveBrl: aclAnnualSavings,
      npv25yBrl: aclNpv25y
    },
    fv: {
      key: 'fv',
      label: 'Geração Própria FV (Simulador)',
      shortLabel: 'Geração Própria FV',
      available: fvHasSystem,
      monthlyBrl: fvMonthly,
      annualBrl: fvAnnual,
      annualSavingsVsCaptiveBrl: fvHasSystem ? (bestCaptiveAnnual - fvAnnual) : 0,
      npv25yBrl: fvNpv25y,
      coveragePct: fvCoveragePct
    }
  };

  // Deterministic recommendation: highest 25-year NPV (tie-break: bestCaptiveKey -> acl -> fv)
  const candidates = [scenarios[bestCaptiveKey], scenarios.acl];
  if (fvHasSystem) candidates.push(scenarios.fv);
  let best = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    if (candidates[i].npv25yBrl > best.npv25yBrl + 1e-6) {
      best = candidates[i];
    }
  }

  const alerts = [];
  if (hasOverrun) {
    alerts.push({
      level: 'warn',
      text: '⚠ Ultrapassagem >5% (REN ANEEL 1000/2021 Art. 303): demanda medida ' +
        measuredKw.toFixed(0) + ' kW supera o limite de tolerância de ' + toleranceLimitKw.toFixed(1) +
        ' kW (+' + overrunPct.toFixed(1) + '%). Multa estimada: ' +
        fmtBrl(overrunPenaltyMonthlyVerde) + '/mês (Verde) ou ' +
        fmtBrl(overrunPenaltyMonthlyAzul) + '/mês (Azul). Recomendado ajustar demanda contratada para ' +
        recommendedContractKw + ' kW.'
    });
  }
  if (totalMonthlyKwh <= 0 && contractedKw <= 0) {
    alerts.push({
      level: 'info',
      text: 'Informe demanda contratada e consumo mensal (Ponta / Fora-Ponta) para comparar os cenários do Grupo A.'
    });
  }
  if (totalMonthlyKwh > 0 && aclAnnualSavings <= 0) {
    alerts.push({
      level: 'info',
      text: 'No ACL, a taxa mensal de gestão/CCEE (' + fmtBrl(aclFeeMonthly) + '/mês) supera o desconto estimado de energia para este consumo.'
    });
  }
  if (!fvHasSystem) {
    alerts.push({
      level: 'info',
      text: 'Configure painéis no simulador principal para avaliar o VPL da Geração Própria FV frente ao Grupo A / ACL.'
    });
  }

  const hasLoadOrDemand = totalMonthlyKwh > 0 || contractedKw > 0 || measuredKw > 0;
  const active = enabled && hasLoadOrDemand;
  const badgeText = !enabled
    ? 'Opcional · Grupo A / Alta Tensão'
    : (active ? ('✓ ' + best.shortLabel + (hasOverrun ? ' · ⚠ Multa >5%' : '')) : 'Ativo · Informe demanda/consumo');

  return {
    enabled,
    active,
    badgeText,
    inputs: {
      contractedKw, measuredKw, kwhPeak, kwhOffPeak, totalMonthlyKwh, peakSharePct,
      tDemFp, tDemP, tEnVp, tEnAp, tEnFp, aclDiscountPct, aclFeeMonthly,
      capexBrl, solarAnnualKwh, waccPct, tariffEscalationPct
    },
    overrun: {
      toleranceLimitKw,
      hasOverrun,
      excessKw,
      overrunPct,
      billedDemandKw,
      recommendedContractKw,
      penaltyMonthlyVerdeBrl: overrunPenaltyMonthlyVerde,
      penaltyMonthlyAzulBrl: overrunPenaltyMonthlyAzul
    },
    bestCaptiveKey,
    bestCaptiveLabel,
    bestCaptiveMonthlyBrl: bestCaptiveMonthly,
    bestCaptiveAnnualBrl: bestCaptiveAnnual,
    weightedEnergyTariff,
    scenarios,
    recommendation: {
      key: best.key,
      label: best.label,
      shortLabel: best.shortLabel,
      monthlyBrl: best.monthlyBrl,
      annualBrl: best.annualBrl,
      annualSavingsVsCaptiveBrl: best.annualSavingsVsCaptiveBrl,
      npv25yBrl: best.npv25yBrl
    },
    alerts
  };
}

const SHARE_PARAM_KEYS = [
  'lat', 'lon', 'loc', 'ghi', 'wind',
  'panel', 'pqty', 'turb', 'tqty', 'inv',
  'cable', 'cdist', 'bat', 'bqty', 'load',
  'str', 'prot', 'acc', 'tar', 'treg', 'fby', 'sim', 'fbs', 'wacc', 'tesc', 'fx', 'om',
  'kwp', 'tilt', 'bprof', 'ckw', 'tbp', 'tbi', 'tbf', 'tbd',
  'fin', 'fsys', 'fdown', 'fmon', 'frat', 'fgrc',
  'ga', 'gadc', 'gadm', 'gakp', 'gakf', 'gadf', 'gadp', 'gavp', 'gaap', 'gafp', 'gaad', 'gaaf',
  'p90s', 'p90l', 'irep', 'irepy', 'irepp',
  'lshd', 'lsoil', 'lunav', 'trkc',
  'mg', 'mgld', 'mgau', 'mgdp', 'mgsf', 'mgod',
  'pcl', 'pct', 'put', 'pen', 'pval',
  'irec',
  'subd', 'subh',
  'exp1', 'expy', 'expd', 'expm',
  'cmw', 'crc', 'cbr', 'crg',
  'fltv', 'fltk', 'fltd', 'flti', 'fltf', 'flte', 'flts', 'fltc',
  'pspk', 'pssh', 'pshr', 'psdt', 'pssp', 'pscx',
  'cmu', 'cms', 'cmp',
  'ppat', 'ppay', 'ppae', 'ppax',
  'omsi', 'omsl', 'omsd', 'omso',
  'crte', 'crtm', 'crts',
  'txrg', 'txrt', 'txdp', 'txic',
  'hvit', 'hvpu', 'hvtr', 'hvcp', 'hvhr',
  'sswg', 'sacx', 'sagn', 'satf',
  'eflq', 'eflo', 'efln', 'eflh', 'efmq', 'efmc', 'efml', 'efmo', 'efmn', 'efmh', 'efcx',
  'cpsp', 'cpar', 'cppr', 'cpeq', 'cpep',
  'llar', 'lltc', 'llmd', 'llfx', 'llrv', 'llpp', 'lltm', 'llci', 'llds'
];

function derivePanelQtyFromKwp(kwp, panel) {
  const num = Number(kwp);
  if (!Number.isFinite(num) || num <= 0) return null;
  const clampedKwp = Math.max(0.5, Math.min(500, num));
  const watts = Math.max(100, Number(panel && panel.watts) || 550);
  return Math.max(1, Math.min(500, Math.round((clampedKwp * 1000) / watts)));
}

function serializeSimulationParams(state) {
  const params = new URLSearchParams();
  if (state.lat != null && Number.isFinite(Number(state.lat))) params.set('lat', Number(state.lat).toFixed(4));
  if (state.lon != null && Number.isFinite(Number(state.lon))) params.set('lon', Number(state.lon).toFixed(4));
  if (state.loc) params.set('loc', String(state.loc));
  if (state.ghi != null && Number.isFinite(Number(state.ghi))) params.set('ghi', Number(state.ghi).toFixed(2));
  if (state.wind != null && Number.isFinite(Number(state.wind))) params.set('wind', Number(state.wind).toFixed(2));
  if (state.panel) params.set('panel', String(state.panel));
  if (state.pqty != null) params.set('pqty', String(state.pqty));
  if (state.turb != null) params.set('turb', String(state.turb));
  if (state.tqty != null) params.set('tqty', String(state.tqty));
  if (state.inv) params.set('inv', String(state.inv));
  if (state.cable) params.set('cable', String(state.cable));
  if (state.cdist != null) params.set('cdist', String(state.cdist));
  if (state.bat != null) params.set('bat', String(state.bat));
  if (state.bqty != null) params.set('bqty', String(state.bqty));
  if (state.load != null) params.set('load', String(state.load));
  if (state.str != null) params.set('str', String(state.str));
  if (Array.isArray(state.prot)) params.set('prot', state.prot.join(','));
  if (Array.isArray(state.acc)) params.set('acc', state.acc.join(','));
  if (state.tar != null) params.set('tar', Number(state.tar).toFixed(2));
  if (state.treg) params.set('treg', String(state.treg));
  if (state.fby) params.set('fby', String(state.fby));
  if (state.sim != null) params.set('sim', String(state.sim));
  if (state.fbs != null) params.set('fbs', String(state.fbs));
  if (state.wacc != null && Number.isFinite(Number(state.wacc))) params.set('wacc', Number(state.wacc).toFixed(1));
  if (state.tesc != null && state.tesc !== '' && Number.isFinite(Number(state.tesc))) params.set('tesc', Math.max(0, Math.min(20, Number(state.tesc))).toFixed(1));
  if (state.fx != null && Number.isFinite(Number(state.fx))) params.set('fx', Number(state.fx).toFixed(2));
  if (state.om != null && Number.isFinite(Number(state.om))) params.set('om', Number(state.om).toFixed(2));
  if (state.tilt != null && state.tilt !== '' && Number.isFinite(Number(state.tilt))) params.set('tilt', String(Math.max(0, Math.min(90, Math.round(Number(state.tilt))))));
  if (state.bprof && ['residential', 'commercial', 'rural'].includes(String(state.bprof))) params.set('bprof', String(state.bprof));
  if (state.ckw != null && Number.isFinite(Number(state.ckw))) params.set('ckw', Number(state.ckw).toFixed(1));
  if (state.tbp != null && Number.isFinite(Number(state.tbp))) params.set('tbp', Number(state.tbp).toFixed(2));
  if (state.tbi != null && Number.isFinite(Number(state.tbi))) params.set('tbi', Number(state.tbi).toFixed(2));
  if (state.tbf != null && Number.isFinite(Number(state.tbf))) params.set('tbf', Number(state.tbf).toFixed(2));
  if (state.tbd != null && Number.isFinite(Number(state.tbd))) params.set('tbd', String(Math.round(Number(state.tbd))));
  const finEnabled = state.fin === true || state.fin === 1 || state.fin === '1' || state.fin === 'true';
  if (finEnabled) {
    params.set('fin', '1');
    if (state.fsys === 'price' || state.fsys === 'sac') params.set('fsys', state.fsys);
    if (state.fdown != null && Number.isFinite(Number(state.fdown))) params.set('fdown', String(Math.max(0, Math.min(100, Number(state.fdown)))));
    if (state.fmon != null && Number.isFinite(Number(state.fmon))) params.set('fmon', String(Math.max(1, Math.min(240, Math.round(Number(state.fmon))))));
    if (state.frat != null && Number.isFinite(Number(state.frat))) params.set('frat', Math.max(0, Math.min(5, Number(state.frat))).toFixed(2));
    if (state.fgrc != null && Number.isFinite(Number(state.fgrc))) params.set('fgrc', String(Math.max(0, Math.min(24, Math.round(Number(state.fgrc))))));
  }
  const gaEnabled = state.ga === true || state.ga === 1 || state.ga === '1' || state.ga === 'true';
  if (gaEnabled) {
    params.set('ga', '1');
    if (state.gadc != null && Number.isFinite(Number(state.gadc))) params.set('gadc', String(Math.max(0, Math.min(50000, Math.round(Number(state.gadc))))));
    if (state.gadm != null && Number.isFinite(Number(state.gadm))) params.set('gadm', String(Math.max(0, Math.min(50000, Math.round(Number(state.gadm))))));
    if (state.gakp != null && Number.isFinite(Number(state.gakp))) params.set('gakp', String(Math.max(0, Math.min(5000000, Math.round(Number(state.gakp))))));
    if (state.gakf != null && Number.isFinite(Number(state.gakf))) params.set('gakf', String(Math.max(0, Math.min(5000000, Math.round(Number(state.gakf))))));
    if (state.gadf != null && Number.isFinite(Number(state.gadf))) params.set('gadf', Math.max(0, Math.min(500, Number(state.gadf))).toFixed(2));
    if (state.gadp != null && Number.isFinite(Number(state.gadp))) params.set('gadp', Math.max(0, Math.min(500, Number(state.gadp))).toFixed(2));
    if (state.gavp != null && Number.isFinite(Number(state.gavp))) params.set('gavp', Math.max(0, Math.min(10, Number(state.gavp))).toFixed(2));
    if (state.gaap != null && Number.isFinite(Number(state.gaap))) params.set('gaap', Math.max(0, Math.min(10, Number(state.gaap))).toFixed(2));
    if (state.gafp != null && Number.isFinite(Number(state.gafp))) params.set('gafp', Math.max(0, Math.min(10, Number(state.gafp))).toFixed(2));
    if (state.gaad != null && Number.isFinite(Number(state.gaad))) params.set('gaad', Math.max(0, Math.min(60, Number(state.gaad))).toFixed(1));
    if (state.gaaf != null && Number.isFinite(Number(state.gaaf))) params.set('gaaf', String(Math.max(0, Math.min(50000, Math.round(Number(state.gaaf))))));
  }
  if (state.p90s != null && state.p90s !== '' && Number.isFinite(Number(state.p90s))) {
    params.set('p90s', Math.max(0, Math.min(20, Number(state.p90s))).toFixed(1));
  }
  if (state.p90l != null && state.p90l !== '' && Number.isFinite(Number(state.p90l))) {
    params.set('p90l', Math.max(0, Math.min(3, Number(state.p90l))).toFixed(1));
  }
  const invRepEnabled = state.irep === true || state.irep === 1 || state.irep === '1' || state.irep === 'true';
  if (invRepEnabled) {
    params.set('irep', '1');
    if (state.irepy != null && Number.isFinite(Number(state.irepy))) {
      params.set('irepy', String(Math.max(10, Math.min(15, Math.round(Number(state.irepy))))));
    }
    if (state.irepp != null && Number.isFinite(Number(state.irepp))) {
      params.set('irepp', String(Math.max(0, Math.min(40, Math.round(Number(state.irepp))))));
    }
  }
  if (state.lshd != null && state.lshd !== '' && Number.isFinite(Number(state.lshd))) {
    params.set('lshd', Math.max(0, Math.min(30, Number(state.lshd))).toFixed(1));
  }
  if (state.lsoil != null && state.lsoil !== '' && Number.isFinite(Number(state.lsoil))) {
    params.set('lsoil', Math.max(0, Math.min(15, Number(state.lsoil))).toFixed(1));
  }
  if (state.lunav != null && state.lunav !== '' && Number.isFinite(Number(state.lunav))) {
    params.set('lunav', Math.max(0, Math.min(3, Number(state.lunav))).toFixed(1));
  }
  if (state.trkc != null && state.trkc !== '' && Number.isFinite(Number(state.trkc))) {
    params.set('trkc', String(Math.max(0, Math.min(40, Math.round(Number(state.trkc))))));
  }
  const mgEnabled = state.mg === true || state.mg === 1 || state.mg === '1' || state.mg === 'true';
  if (mgEnabled) {
    params.set('mg', '1');
    if (state.mgld != null && state.mgld !== '' && Number.isFinite(Number(state.mgld))) {
      params.set('mgld', String(Math.max(1, Math.min(100000, Math.round(Number(state.mgld))))));
    }
    if (state.mgau != null && state.mgau !== '' && Number.isFinite(Number(state.mgau))) {
      params.set('mgau', Math.max(1, Math.min(5, Number(state.mgau))).toFixed(1));
    }
    if (state.mgdp != null && state.mgdp !== '' && Number.isFinite(Number(state.mgdp))) {
      params.set('mgdp', Math.max(1, Math.min(30, Number(state.mgdp))).toFixed(2));
    }
    if (state.mgsf != null && state.mgsf !== '' && Number.isFinite(Number(state.mgsf))) {
      params.set('mgsf', Math.max(0.20, Math.min(0.60, Number(state.mgsf))).toFixed(2));
    }
    if (state.mgod != null && state.mgod !== '' && Number.isFinite(Number(state.mgod))) {
      params.set('mgod', String(Math.max(1, Math.min(365, Math.round(Number(state.mgod))))));
    }
  }
  if (state.subd != null && state.subd !== '' && Number.isFinite(Number(state.subd))) {
    params.set('subd', Math.max(0, Math.min(40, Number(state.subd))).toFixed(1));
  }
  if (state.subh != null && state.subh !== '' && Number.isFinite(Number(state.subh))) {
    params.set('subh', String(Math.max(1, Math.min(25, Math.round(Number(state.subh))))));
  }
  if (state.exp1 != null && state.exp1 !== '' && Number.isFinite(Number(state.exp1))) {
    params.set('exp1', String(Math.max(20, Math.min(80, Math.round(Number(state.exp1))))));
  }
  if (state.expy != null && state.expy !== '' && Number.isFinite(Number(state.expy))) {
    params.set('expy', String(Math.max(2, Math.min(10, Math.round(Number(state.expy))))));
  }
  if (state.expd != null && state.expd !== '' && Number.isFinite(Number(state.expd))) {
    params.set('expd', Math.max(0, Math.min(8, Number(state.expd))).toFixed(1));
  }
  if (state.expm != null && state.expm !== '' && Number.isFinite(Number(state.expm))) {
    params.set('expm', String(Math.max(0, Math.min(50000, Math.round(Number(state.expm))))));
  }
  if (state.cmw != null && state.cmw !== '' && Number.isFinite(Number(state.cmw))) {
    params.set('cmw', Math.max(10, Math.min(45, Number(state.cmw))).toFixed(1));
  }
  if (state.crc != null && state.crc !== '' && Number.isFinite(Number(state.crc))) {
    params.set('crc', String(Math.max(0, Math.min(300, Math.round(Number(state.crc))))));
  }
  if (state.cbr != null && state.cbr !== '' && Number.isFinite(Number(state.cbr))) {
    params.set('cbr', String(Math.max(15, Math.min(60, Math.round(Number(state.cbr))))));
  }
  if (state.crg != null && state.crg !== '' && Number.isFinite(Number(state.crg))) {
    params.set('crg', String(Math.max(0, Math.min(40, Math.round(Number(state.crg))))));
  }
  if (state.fltv != null && state.fltv !== '' && Number.isFinite(Number(state.fltv))) {
    params.set('fltv', String(Math.max(1, Math.min(500, Math.round(Number(state.fltv))))));
  }
  if (state.fltk != null && state.fltk !== '' && Number.isFinite(Number(state.fltk))) {
    params.set('fltk', String(Math.max(10, Math.min(1000, Math.round(Number(state.fltk))))));
  }
  if (state.fltd != null && state.fltd !== '' && Number.isFinite(Number(state.fltd))) {
    params.set('fltd', String(Math.max(1, Math.min(31, Math.round(Number(state.fltd))))));
  }
  if (state.flti != null && state.flti !== '' && Number.isFinite(Number(state.flti))) {
    params.set('flti', Math.max(2, Math.min(30, Number(state.flti))).toFixed(1));
  }
  if (state.fltf != null && state.fltf !== '' && Number.isFinite(Number(state.fltf))) {
    params.set('fltf', Math.max(1, Math.min(20, Number(state.fltf))).toFixed(2));
  }
  if (state.flte != null && state.flte !== '' && Number.isFinite(Number(state.flte))) {
    params.set('flte', Math.max(8, Math.min(150, Number(state.flte))).toFixed(1));
  }
  if (state.flts != null && state.flts !== '' && Number.isFinite(Number(state.flts))) {
    params.set('flts', String(Math.max(0, Math.min(100, Math.round(Number(state.flts))))));
  }
  if (state.fltc != null && state.fltc !== '' && Number.isFinite(Number(state.fltc))) {
    params.set('fltc', String(Math.max(0, Math.min(150000, Math.round(Number(state.fltc))))));
  }
  if (state.pspk != null && state.pspk !== '' && Number.isFinite(Number(state.pspk))) {
    params.set('pspk', String(Math.max(10, Math.min(10000, Math.round(Number(state.pspk))))));
  }
  if (state.pssh != null && state.pssh !== '' && Number.isFinite(Number(state.pssh))) {
    params.set('pssh', String(Math.max(5, Math.min(80, Math.round(Number(state.pssh))))));
  }
  if (state.pshr != null && state.pshr !== '' && Number.isFinite(Number(state.pshr))) {
    params.set('pshr', Math.max(1, Math.min(4, Number(state.pshr))).toFixed(1));
  }
  if (state.psdt != null && state.psdt !== '' && Number.isFinite(Number(state.psdt))) {
    params.set('psdt', Math.max(0, Math.min(300, Number(state.psdt))).toFixed(2));
  }
  if (state.pssp != null && state.pssp !== '' && Number.isFinite(Number(state.pssp))) {
    params.set('pssp', Math.max(0, Math.min(5, Number(state.pssp))).toFixed(2));
  }
  if (state.pscx != null && state.pscx !== '' && Number.isFinite(Number(state.pscx))) {
    params.set('pscx', String(Math.max(500, Math.min(10000, Math.round(Number(state.pscx))))));
  }
  if (state.cmu != null && state.cmu !== '' && Number.isFinite(Number(state.cmu))) {
    params.set('cmu', String(Math.max(20, Math.min(2000, Math.round(Number(state.cmu))))));
  }
  if (state.cms != null && state.cms !== '' && Number.isFinite(Number(state.cms))) {
    params.set('cms', String(Math.max(0, Math.min(100, Math.round(Number(state.cms))))));
  }
  if (state.cmp != null && state.cmp !== '' && Number.isFinite(Number(state.cmp))) {
    params.set('cmp', String(Math.max(1, Math.min(1000, Math.round(Number(state.cmp))))));
  }
  if (state.ppat != null && state.ppat !== '' && Number.isFinite(Number(state.ppat))) {
    params.set('ppat', String(Math.max(100, Math.min(1200, Math.round(Number(state.ppat))))));
  }
  if (state.ppay != null && state.ppay !== '' && Number.isFinite(Number(state.ppay))) {
    params.set('ppay', String(Math.max(10, Math.min(20, Math.round(Number(state.ppay))))));
  }
  if (state.ppae != null && state.ppae !== '' && Number.isFinite(Number(state.ppae))) {
    params.set('ppae', Math.max(0, Math.min(12, Number(state.ppae))).toFixed(1));
  }
  if (state.ppax !== null && state.ppax !== undefined && state.ppax !== '') {
    const ppaxBool = state.ppax === true || state.ppax === 1 || state.ppax === '1' || state.ppax === 'true';
    params.set('ppax', ppaxBool ? '1' : '0');
  }
  if (state.omsi != null && state.omsi !== '' && Number.isFinite(Number(state.omsi))) {
    params.set('omsi', Math.max(0, Math.min(5, Number(state.omsi))).toFixed(2));
  }
  if (state.omsl != null && state.omsl !== '' && Number.isFinite(Number(state.omsl))) {
    params.set('omsl', Math.max(80, Math.min(100, Number(state.omsl))).toFixed(1));
  }
  if (state.omsd != null && state.omsd !== '' && Number.isFinite(Number(state.omsd))) {
    params.set('omsd', String(Math.max(0, Math.min(180, Math.round(Number(state.omsd))))));
  }
  if (state.omso != null && state.omso !== '' && Number.isFinite(Number(state.omso))) {
    params.set('omso', Math.max(0, Math.min(5, Number(state.omso))).toFixed(2));
  }
  if (state.crte != null && state.crte !== '' && Number.isFinite(Number(state.crte))) {
    params.set('crte', String(Math.max(0, Math.min(100, Math.round(Number(state.crte))))));
  }
  if (state.crtm != null && state.crtm !== '' && Number.isFinite(Number(state.crtm))) {
    params.set('crtm', String(Math.max(0, Math.min(50, Math.round(Number(state.crtm))))));
  }
  if (state.crts != null && state.crts !== '' && Number.isFinite(Number(state.crts))) {
    params.set('crts', String(Math.max(20, Math.min(95, Math.round(Number(state.crts))))));
  }
  if (state.txrg === 'lucro_real' || state.txrg === 'simples_presumido') {
    params.set('txrg', state.txrg);
  }
  if (state.txrt != null && state.txrt !== '' && Number.isFinite(Number(state.txrt))) {
    params.set('txrt', String(Math.max(0, Math.min(40, Number(state.txrt)))));
  }
  if (state.txdp != null && state.txdp !== '' && Number.isFinite(Number(state.txdp))) {
    params.set('txdp', String(Math.max(5, Math.min(25, Math.round(Number(state.txdp))))));
  }
  if (state.txic === 'exempt' || state.txic === 'partial_tusd' || state.txic === 'full_icms') {
    params.set('txic', state.txic);
  }
  if (state.hvit != null && state.hvit !== '' && Number.isFinite(Number(state.hvit))) {
    params.set('hvit', String(Math.max(0, Math.min(10000, Number(state.hvit)))));
  }
  if (state.hvpu != null && state.hvpu !== '' && Number.isFinite(Number(state.hvpu))) {
    params.set('hvpu', Number(Math.max(1.05, Math.min(3.5, Number(state.hvpu)))).toFixed(2));
  }
  if (state.hvtr != null && state.hvtr !== '' && Number.isFinite(Number(state.hvtr))) {
    params.set('hvtr', String(Math.max(0, Math.min(5000, Number(state.hvtr)))));
  }
  if (state.hvcp != null && state.hvcp !== '' && Number.isFinite(Number(state.hvcp))) {
    params.set('hvcp', Number(Math.max(1.5, Math.min(6.5, Number(state.hvcp)))).toFixed(1));
  }
  if (state.hvhr != null && state.hvhr !== '' && Number.isFinite(Number(state.hvhr))) {
    params.set('hvhr', Number(Math.max(1, Math.min(16, Number(state.hvhr)))).toFixed(1));
  }
  if (state.sswg != null && state.sswg !== '' && Number.isFinite(Number(state.sswg))) {
    params.set('sswg', String(Math.round(Math.max(5, Math.min(50, Number(state.sswg))))));
  }
  if (state.sacx != null && state.sacx !== '' && Number.isFinite(Number(state.sacx))) {
    params.set('sacx', String(Math.round(Math.max(0, Math.min(50, Number(state.sacx))))));
  }
  if (state.sagn != null && state.sagn !== '' && Number.isFinite(Number(state.sagn))) {
    params.set('sagn', String(Math.round(Math.max(0, Math.min(50, Number(state.sagn))))));
  }
  if (state.satf != null && state.satf !== '' && Number.isFinite(Number(state.satf))) {
    params.set('satf', String(Math.round(Math.max(0, Math.min(50, Number(state.satf))))));
  }
  if (state.eflq != null && state.eflq !== '' && Number.isFinite(Number(state.eflq))) {
    params.set('eflq', String(Math.round(Math.max(0, Math.min(50000, Number(state.eflq))))));
  }
  if (state.eflo != null && state.eflo !== '' && Number.isFinite(Number(state.eflo))) {
    params.set('eflo', String(Math.round(Math.max(0, Math.min(2000, Number(state.eflo))))));
  }
  if (state.efln != null && state.efln !== '' && Number.isFinite(Number(state.efln))) {
    params.set('efln', String(Math.round(Math.max(0, Math.min(2000, Number(state.efln))))));
  }
  if (state.eflh != null && state.eflh !== '' && Number.isFinite(Number(state.eflh))) {
    params.set('eflh', Number(Math.max(0, Math.min(24, Number(state.eflh)))).toFixed(1));
  }
  if (state.efmq != null && state.efmq !== '' && Number.isFinite(Number(state.efmq))) {
    params.set('efmq', String(Math.round(Math.max(0, Math.min(1000, Number(state.efmq))))));
  }
  if (state.efmc != null && state.efmc !== '' && Number.isFinite(Number(state.efmc))) {
    params.set('efmc', Number(Math.max(0, Math.min(2000, Number(state.efmc)))).toFixed(1));
  }
  if (state.efml != null && state.efml !== '' && Number.isFinite(Number(state.efml))) {
    params.set('efml', String(Math.round(Math.max(10, Math.min(100, Number(state.efml))))));
  }
  if (state.efmo != null && state.efmo !== '' && Number.isFinite(Number(state.efmo))) {
    params.set('efmo', Number(Math.max(0.50, Math.min(0.97, Number(state.efmo)))).toFixed(2));
  }
  if (state.efmn != null && state.efmn !== '' && Number.isFinite(Number(state.efmn))) {
    params.set('efmn', Number(Math.max(0.51, Math.min(0.98, Number(state.efmn)))).toFixed(2));
  }
  if (state.efmh != null && state.efmh !== '' && Number.isFinite(Number(state.efmh))) {
    params.set('efmh', Number(Math.max(0, Math.min(24, Number(state.efmh)))).toFixed(1));
  }
  if (state.efcx != null && state.efcx !== '' && Number.isFinite(Number(state.efcx))) {
    params.set('efcx', String(Math.round(Math.max(0, Math.min(10000000, Number(state.efcx))))));
  }
  if (state.cpsp != null && state.cpsp !== '' && Number.isFinite(Number(state.cpsp))) {
    params.set('cpsp', String(Math.round(Math.max(1, Math.min(5000, Number(state.cpsp))))));
  }
  if (state.cpar != null && state.cpar !== '' && Number.isFinite(Number(state.cpar))) {
    params.set('cpar', Number(Math.max(10, Math.min(25, Number(state.cpar)))).toFixed(1));
  }
  if (state.cppr != null && state.cppr !== '' && Number.isFinite(Number(state.cppr))) {
    params.set('cppr', String(Math.round(Math.max(0, Math.min(100, Number(state.cppr))))));
  }
  if (state.cpeq != null && state.cpeq !== '' && Number.isFinite(Number(state.cpeq))) {
    params.set('cpeq', Number(Math.max(0, Math.min(100, Number(state.cpeq)))).toFixed(1));
  }
  if (state.cpep != null && state.cpep !== '' && Number.isFinite(Number(state.cpep))) {
    params.set('cpep', Number(Math.max(0, Math.min(10, Number(state.cpep)))).toFixed(2));
  }
  if (state.llar != null && state.llar !== '' && Number.isFinite(Number(state.llar))) {
    params.set('llar', String(Math.round(Math.max(1, Math.min(5000, Number(state.llar))))));
  }
  if (state.lltc === 'solar' || state.lltc === 'wind') {
    params.set('lltc', state.lltc);
  }
  if (state.llmd === 'fixed' || state.llmd === 'revshare') {
    params.set('llmd', state.llmd);
  }
  if (state.llfx != null && state.llfx !== '' && Number.isFinite(Number(state.llfx))) {
    params.set('llfx', String(Math.round(Math.max(0, Math.min(50000, Number(state.llfx))))));
  }
  if (state.llrv != null && state.llrv !== '' && Number.isFinite(Number(state.llrv))) {
    params.set('llrv', Number(Math.max(0, Math.min(25, Number(state.llrv)))).toFixed(2));
  }
  if (state.llpp != null && state.llpp !== '' && Number.isFinite(Number(state.llpp))) {
    params.set('llpp', String(Math.round(Math.max(50, Math.min(1000, Number(state.llpp))))));
  }
  if (state.lltm != null && state.lltm !== '' && Number.isFinite(Number(state.lltm))) {
    params.set('lltm', String(Math.round(Math.max(5, Math.min(35, Number(state.lltm))))));
  }
  if (state.llci != null && state.llci !== '' && Number.isFinite(Number(state.llci))) {
    params.set('llci', String(Math.round(Math.max(0, Math.min(50000, Number(state.llci))))));
  }
  if (state.llds != null && state.llds !== '' && Number.isFinite(Number(state.llds))) {
    params.set('llds', Number(Math.max(0, Math.min(30, Number(state.llds)))).toFixed(1));
  }
  return params;
}

function parseSimulationParams(search) {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const hasKnown = SHARE_PARAM_KEYS.some((k) => params.has(k));
  if (!hasKnown) return null;

  const numOrNull = (k) => {
    if (!params.has(k) || params.get(k) === '') return null;
    const n = Number(params.get(k));
    return Number.isFinite(n) ? n : null;
  };
  const listOrNull = (k) => {
    if (!params.has(k)) return null;
    const raw = params.get(k).trim();
    return raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [];
  };

  const rawLat = numOrNull('lat');
  const rawLon = numOrNull('lon');
  const rawLoc = params.has('loc') ? String(params.get('loc')).slice(0, 120) : null;
  const rawKwp = numOrNull('kwp');
  const rawTilt = numOrNull('tilt');
  const rawCkw = numOrNull('ckw');
  const rawTbp = numOrNull('tbp');
  const rawTbi = numOrNull('tbi');
  const rawTbf = numOrNull('tbf');
  const rawTbd = numOrNull('tbd');
  const rawBprof = params.has('bprof') ? String(params.get('bprof')).toLowerCase().trim() : null;
  const rawFin = params.has('fin') ? String(params.get('fin')).toLowerCase().trim() : null;
  const rawFsys = params.has('fsys') ? String(params.get('fsys')).toLowerCase().trim() : null;
  const rawFdown = numOrNull('fdown');
  const rawFmon = numOrNull('fmon');
  const rawFrat = numOrNull('frat');
  const rawFgrc = numOrNull('fgrc');
  const rawGa = params.has('ga') ? String(params.get('ga')).toLowerCase().trim() : null;
  const rawGadc = numOrNull('gadc');
  const rawGadm = numOrNull('gadm');
  const rawGakp = numOrNull('gakp');
  const rawGakf = numOrNull('gakf');
  const rawGadf = numOrNull('gadf');
  const rawGadp = numOrNull('gadp');
  const rawGavp = numOrNull('gavp');
  const rawGaap = numOrNull('gaap');
  const rawGafp = numOrNull('gafp');
  const rawGaad = numOrNull('gaad');
  const rawGaaf = numOrNull('gaaf');
  const rawP90s = numOrNull('p90s');
  const rawP90l = numOrNull('p90l');
  const rawIrep = params.has('irep') ? String(params.get('irep') || '').toLowerCase() : null;
  const rawIrepy = numOrNull('irepy');
  const rawIrepp = numOrNull('irepp');
  const rawLshd = numOrNull('lshd');
  const rawLsoil = numOrNull('lsoil');
  const rawLunav = numOrNull('lunav');
  const rawTrkc = numOrNull('trkc');
  const rawMg = params.has('mg') ? params.get('mg') : null;
  const rawMgld = numOrNull('mgld');
  const rawMgau = numOrNull('mgau');
  const rawMgdp = numOrNull('mgdp');
  const rawMgsf = numOrNull('mgsf');
  const rawMgod = numOrNull('mgod');
  const rawIrec = numOrNull('irec');
  const rawSubd = numOrNull('subd');
  const rawSubh = numOrNull('subh');
  const rawExp1 = numOrNull('exp1');
  const rawExpy = numOrNull('expy');
  const rawExpd = numOrNull('expd');
  const rawExpm = numOrNull('expm');
  const rawCmw = numOrNull('cmw');
  const rawCrc = numOrNull('crc');
  const rawCbr = numOrNull('cbr');
  const rawCrg = numOrNull('crg');
  const rawFltv = numOrNull('fltv');
  const rawFltk = numOrNull('fltk');
  const rawFltd = numOrNull('fltd');
  const rawFlti = numOrNull('flti');
  const rawFltf = numOrNull('fltf');
  const rawFlte = numOrNull('flte');
  const rawFlts = numOrNull('flts');
  const rawFltc = numOrNull('fltc');
  const rawPspk = numOrNull('pspk');
  const rawPssh = numOrNull('pssh');
  const rawPshr = numOrNull('pshr');
  const rawPsdt = numOrNull('psdt');
  const rawPssp = numOrNull('pssp');
  const rawPscx = numOrNull('pscx');
  const rawCmu = numOrNull('cmu');
  const rawCms = numOrNull('cms');
  const rawCmp = numOrNull('cmp');
  const rawPpat = numOrNull('ppat');
  const rawPpay = numOrNull('ppay');
  const rawPpae = numOrNull('ppae');
  const rawPpax = params.has('ppax') ? String(params.get('ppax') || '').toLowerCase() : null;
  const rawOmsi = numOrNull('omsi');
  const rawOmsl = numOrNull('omsl');
  const rawOmsd = numOrNull('omsd');
  const rawOmso = numOrNull('omso');
  const rawCrte = numOrNull('crte');
  const rawCrtm = numOrNull('crtm');
  const rawCrts = numOrNull('crts');
  const rawTxrg = params.has('txrg') ? String(params.get('txrg') || '').toLowerCase() : null;
  const rawTxrt = numOrNull('txrt');
  const rawTxdp = numOrNull('txdp');
  const rawTxic = params.has('txic') ? String(params.get('txic') || '').toLowerCase() : null;
  const rawHvit = numOrNull('hvit');
  const rawHvpu = numOrNull('hvpu');
  const rawHvtr = numOrNull('hvtr');
  const rawHvcp = numOrNull('hvcp');
  const rawHvhr = numOrNull('hvhr');
  const rawSswg = numOrNull('sswg');
  const rawSacx = numOrNull('sacx');
  const rawSagn = numOrNull('sagn');
  const rawSatf = numOrNull('satf');
  const rawEflq = numOrNull('eflq');
  const rawEflo = numOrNull('eflo');
  const rawEfln = numOrNull('efln');
  const rawEflh = numOrNull('eflh');
  const rawEfmq = numOrNull('efmq');
  const rawEfmc = numOrNull('efmc');
  const rawEfml = numOrNull('efml');
  const rawEfmo = numOrNull('efmo');
  const rawEfmn = numOrNull('efmn');
  const rawEfmh = numOrNull('efmh');
  const rawEfcx = numOrNull('efcx');
  const rawCpsp = numOrNull('cpsp');
  const rawCpar = numOrNull('cpar');
  const rawCppr = numOrNull('cppr');
  const rawCpeq = numOrNull('cpeq');
  const rawCpep = numOrNull('cpep');
  const rawLlar = numOrNull('llar');
  const rawLltc = params.has('lltc') ? String(params.get('lltc')).toLowerCase() : null;
  const rawLlmd = params.has('llmd') ? String(params.get('llmd')).toLowerCase() : null;
  const rawLlfx = numOrNull('llfx');
  const rawLlrv = numOrNull('llrv');
  const rawLlpp = numOrNull('llpp');
  const rawLltm = numOrNull('lltm');
  const rawLlci = numOrNull('llci');
  const rawLlds = numOrNull('llds');

  return {
    lat: rawLat !== null ? Math.max(-90, Math.min(90, rawLat)) : null,
    lon: rawLon !== null ? Math.max(-180, Math.min(180, rawLon)) : null,
    loc: rawLoc,
    ghi: numOrNull('ghi'),
    wind: numOrNull('wind'),
    panel: params.has('panel') ? params.get('panel') : null,
    pqty: numOrNull('pqty'),
    turb: params.has('turb') ? params.get('turb') : null,
    tqty: numOrNull('tqty'),
    inv: params.has('inv') ? params.get('inv') : null,
    cable: params.has('cable') ? params.get('cable') : null,
    cdist: numOrNull('cdist'),
    bat: params.has('bat') ? params.get('bat') : null,
    bqty: numOrNull('bqty'),
    load: numOrNull('load'),
    str: params.has('str') ? params.get('str') : null,
    prot: listOrNull('prot'),
    acc: listOrNull('acc'),
    tar: numOrNull('tar'),
    treg: params.has('treg') ? params.get('treg') : null,
    fby: params.has('fby') ? params.get('fby') : null,
    sim: numOrNull('sim'),
    fbs: numOrNull('fbs'),
    wacc: numOrNull('wacc'),
    tesc: numOrNull('tesc') !== null ? Math.max(0, Math.min(20, numOrNull('tesc'))) : null,
    fx: numOrNull('fx'),
    om: numOrNull('om'),
    kwp: rawKwp !== null ? Math.max(0.5, Math.min(500, rawKwp)) : null,
    tilt: rawTilt !== null ? Math.max(0, Math.min(90, rawTilt)) : null,
    bprof: (rawBprof === 'residential' || rawBprof === 'commercial' || rawBprof === 'rural') ? rawBprof : null,
    ckw: rawCkw !== null ? Math.max(0.1, Math.min(100, rawCkw)) : null,
    tbp: rawTbp !== null ? Math.max(0.1, Math.min(6, rawTbp)) : null,
    tbi: rawTbi !== null ? Math.max(0.1, Math.min(6, rawTbi)) : null,
    tbf: rawTbf !== null ? Math.max(0.05, Math.min(5, rawTbf)) : null,
    tbd: rawTbd !== null ? Math.max(100, Math.min(365, Math.round(rawTbd))) : null,
    fin: rawFin === null ? null : (rawFin === '1' || rawFin === 'true'),
    fsys: (rawFsys === 'price' || rawFsys === 'sac') ? rawFsys : null,
    fdown: rawFdown !== null ? Math.max(0, Math.min(100, rawFdown)) : null,
    fmon: rawFmon !== null ? Math.max(1, Math.min(240, Math.round(rawFmon))) : null,
    frat: rawFrat !== null ? Math.max(0, Math.min(5, rawFrat)) : null,
    fgrc: rawFgrc !== null ? Math.max(0, Math.min(24, Math.round(rawFgrc))) : null,
    ga: rawGa === null ? null : (rawGa === '1' || rawGa === 'true'),
    gadc: rawGadc !== null ? Math.max(0, Math.min(50000, Math.round(rawGadc))) : null,
    gadm: rawGadm !== null ? Math.max(0, Math.min(50000, Math.round(rawGadm))) : null,
    gakp: rawGakp !== null ? Math.max(0, Math.min(5000000, Math.round(rawGakp))) : null,
    gakf: rawGakf !== null ? Math.max(0, Math.min(5000000, Math.round(rawGakf))) : null,
    gadf: rawGadf !== null ? Math.max(0, Math.min(500, rawGadf)) : null,
    gadp: rawGadp !== null ? Math.max(0, Math.min(500, rawGadp)) : null,
    gavp: rawGavp !== null ? Math.max(0, Math.min(10, rawGavp)) : null,
    gaap: rawGaap !== null ? Math.max(0, Math.min(10, rawGaap)) : null,
    gafp: rawGafp !== null ? Math.max(0, Math.min(10, rawGafp)) : null,
    gaad: rawGaad !== null ? Math.max(0, Math.min(60, rawGaad)) : null,
    gaaf: rawGaaf !== null ? Math.max(0, Math.min(50000, Math.round(rawGaaf))) : null,
    p90s: rawP90s !== null ? Math.max(0, Math.min(20, rawP90s)) : null,
    p90l: rawP90l !== null ? Math.max(0, Math.min(3, rawP90l)) : null,
    irep: rawIrep === null ? null : (rawIrep === '1' || rawIrep === 'true'),
    irepy: rawIrepy !== null ? Math.max(10, Math.min(15, Math.round(rawIrepy))) : null,
    irepp: rawIrepp !== null ? Math.max(0, Math.min(40, rawIrepp)) : null,
    lshd: rawLshd !== null ? Math.max(0, Math.min(30, rawLshd)) : null,
    lsoil: rawLsoil !== null ? Math.max(0, Math.min(15, rawLsoil)) : null,
    lunav: rawLunav !== null ? Math.max(0, Math.min(3, rawLunav)) : null,
    trkc: rawTrkc !== null ? Math.max(0, Math.min(40, Math.round(rawTrkc))) : null,
    mg: rawMg === null ? null : (rawMg === '1' || rawMg === 'true'),
    mgld: rawMgld !== null ? Math.max(1, Math.min(100000, Math.round(rawMgld))) : null,
    mgau: rawMgau !== null ? Math.max(1, Math.min(5, rawMgau)) : null,
    mgdp: rawMgdp !== null ? Math.max(1, Math.min(30, rawMgdp)) : null,
    mgsf: rawMgsf !== null ? Math.max(0.20, Math.min(0.60, rawMgsf)) : null,
    mgod: rawMgod !== null ? Math.max(1, Math.min(365, Math.round(rawMgod))) : null,
    irec: rawIrec !== null ? Math.max(0, Math.min(500, rawIrec)) : null,
    subd: rawSubd !== null ? Math.max(0, Math.min(40, rawSubd)) : null,
    subh: rawSubh !== null ? Math.max(1, Math.min(25, Math.round(rawSubh))) : null,
    exp1: rawExp1 !== null ? Math.max(20, Math.min(80, Math.round(rawExp1))) : null,
    expy: rawExpy !== null ? Math.max(2, Math.min(10, Math.round(rawExpy))) : null,
    expd: rawExpd !== null ? Math.max(0, Math.min(8, rawExpd)) : null,
    expm: rawExpm !== null ? Math.max(0, Math.min(50000, Math.round(rawExpm))) : null,
    cmw: rawCmw !== null ? Math.max(10, Math.min(45, rawCmw)) : null,
    crc: rawCrc !== null ? Math.max(0, Math.min(300, Math.round(rawCrc))) : null,
    cbr: rawCbr !== null ? Math.max(15, Math.min(60, Math.round(rawCbr))) : null,
    crg: rawCrg !== null ? Math.max(0, Math.min(40, Math.round(rawCrg))) : null,
    fltv: rawFltv !== null ? Math.max(1, Math.min(500, Math.round(rawFltv))) : null,
    fltk: rawFltk !== null ? Math.max(10, Math.min(1000, rawFltk)) : null,
    fltd: rawFltd !== null ? Math.max(1, Math.min(31, Math.round(rawFltd))) : null,
    flti: rawFlti !== null ? Math.max(2, Math.min(30, rawFlti)) : null,
    fltf: rawFltf !== null ? Math.max(1, Math.min(20, rawFltf)) : null,
    flte: rawFlte !== null ? Math.max(8, Math.min(150, rawFlte)) : null,
    flts: rawFlts !== null ? Math.max(0, Math.min(100, Math.round(rawFlts))) : null,
    fltc: rawFltc !== null ? Math.max(0, Math.min(150000, Math.round(rawFltc))) : null,
    pspk: rawPspk !== null ? Math.max(10, Math.min(10000, Math.round(rawPspk))) : null,
    pssh: rawPssh !== null ? Math.max(5, Math.min(80, Math.round(rawPssh))) : null,
    pshr: rawPshr !== null ? Math.max(1, Math.min(4, rawPshr)) : null,
    psdt: rawPsdt !== null ? Math.max(0, Math.min(300, rawPsdt)) : null,
    pssp: rawPssp !== null ? Math.max(0, Math.min(5, rawPssp)) : null,
    pscx: rawPscx !== null ? Math.max(500, Math.min(10000, Math.round(rawPscx))) : null,
    cmu: rawCmu !== null ? Math.max(20, Math.min(2000, Math.round(rawCmu))) : null,
    cms: rawCms !== null ? Math.max(0, Math.min(100, Math.round(rawCms))) : null,
    cmp: rawCmp !== null ? Math.max(1, Math.min(1000, Math.round(rawCmp))) : null,
    ppat: rawPpat !== null ? Math.max(100, Math.min(1200, Math.round(rawPpat))) : null,
    ppay: rawPpay !== null ? Math.max(10, Math.min(20, Math.round(rawPpay))) : null,
    ppae: rawPpae !== null ? Math.max(0, Math.min(12, rawPpae)) : null,
    ppax: rawPpax === null ? null : (rawPpax === '1' || rawPpax === 'true'),
    omsi: rawOmsi !== null ? Math.max(0, Math.min(5, rawOmsi)) : null,
    omsl: rawOmsl !== null ? Math.max(80, Math.min(100, rawOmsl)) : null,
    omsd: rawOmsd !== null ? Math.max(0, Math.min(180, Math.round(rawOmsd))) : null,
    omso: rawOmso !== null ? Math.max(0, Math.min(5, rawOmso)) : null,
    crte: rawCrte !== null ? Math.max(0, Math.min(100, Math.round(rawCrte))) : null,
    crtm: rawCrtm !== null ? Math.max(0, Math.min(50, Math.round(rawCrtm))) : null,
    crts: rawCrts !== null ? Math.max(20, Math.min(95, Math.round(rawCrts))) : null,
    txrg: (rawTxrg === 'lucro_real' || rawTxrg === 'simples_presumido') ? rawTxrg : null,
    txrt: rawTxrt !== null ? Math.max(0, Math.min(40, rawTxrt)) : null,
    txdp: rawTxdp !== null ? Math.max(5, Math.min(25, Math.round(rawTxdp))) : null,
    txic: (rawTxic === 'exempt' || rawTxic === 'partial_tusd' || rawTxic === 'full_icms') ? rawTxic : null,
    hvit: rawHvit !== null ? Math.max(0, Math.min(10000, rawHvit)) : null,
    hvpu: rawHvpu !== null ? Math.max(1.05, Math.min(3.5, rawHvpu)) : null,
    hvtr: rawHvtr !== null ? Math.max(0, Math.min(5000, rawHvtr)) : null,
    hvcp: rawHvcp !== null ? Math.max(1.5, Math.min(6.5, rawHvcp)) : null,
    hvhr: rawHvhr !== null ? Math.max(1, Math.min(16, rawHvhr)) : null,
    sswg: rawSswg !== null ? Math.max(5, Math.min(50, Math.round(rawSswg))) : null,
    sacx: rawSacx !== null ? Math.max(0, Math.min(50, Math.round(rawSacx))) : null,
    sagn: rawSagn !== null ? Math.max(0, Math.min(50, Math.round(rawSagn))) : null,
    satf: rawSatf !== null ? Math.max(0, Math.min(50, Math.round(rawSatf))) : null,
    eflq: rawEflq !== null ? Math.max(0, Math.min(50000, Math.round(rawEflq))) : null,
    eflo: rawEflo !== null ? Math.max(0, Math.min(2000, Math.round(rawEflo))) : null,
    efln: rawEfln !== null ? Math.max(0, Math.min(2000, Math.round(rawEfln))) : null,
    eflh: rawEflh !== null ? Math.max(0, Math.min(24, rawEflh)) : null,
    efmq: rawEfmq !== null ? Math.max(0, Math.min(1000, Math.round(rawEfmq))) : null,
    efmc: rawEfmc !== null ? Math.max(0, Math.min(2000, rawEfmc)) : null,
    efml: rawEfml !== null ? Math.max(10, Math.min(100, Math.round(rawEfml))) : null,
    efmo: rawEfmo !== null ? Math.max(0.50, Math.min(0.97, rawEfmo)) : null,
    efmn: rawEfmn !== null ? Math.max(0.51, Math.min(0.98, rawEfmn)) : null,
    efmh: rawEfmh !== null ? Math.max(0, Math.min(24, rawEfmh)) : null,
    efcx: rawEfcx !== null ? Math.max(0, Math.min(10000000, Math.round(rawEfcx))) : null,
    cpsp: rawCpsp !== null ? Math.max(1, Math.min(5000, Math.round(rawCpsp))) : null,
    cpar: rawCpar !== null ? Math.max(10, Math.min(25, rawCpar)) : null,
    cppr: rawCppr !== null ? Math.max(0, Math.min(100, Math.round(rawCppr))) : null,
    cpeq: rawCpeq !== null ? Math.max(0, Math.min(100, rawCpeq)) : null,
    cpep: rawCpep !== null ? Math.max(0, Math.min(10, rawCpep)) : null,
    llar: rawLlar !== null ? Math.max(1, Math.min(5000, Math.round(rawLlar))) : null,
    lltc: (rawLltc === 'solar' || rawLltc === 'wind') ? rawLltc : null,
    llmd: (rawLlmd === 'fixed' || rawLlmd === 'revshare') ? rawLlmd : null,
    llfx: rawLlfx !== null ? Math.max(0, Math.min(50000, Math.round(rawLlfx))) : null,
    llrv: rawLlrv !== null ? Math.max(0, Math.min(25, rawLlrv)) : null,
    llpp: rawLlpp !== null ? Math.max(50, Math.min(1000, Math.round(rawLlpp))) : null,
    lltm: rawLltm !== null ? Math.max(5, Math.min(35, Math.round(rawLltm))) : null,
    llci: rawLlci !== null ? Math.max(0, Math.min(50000, Math.round(rawLlci))) : null,
    llds: rawLlds !== null ? Math.max(0, Math.min(30, rawLlds)) : null
  };
}

const PROJECT_JSON_SCHEMA = 'renewhub-sim-v1';
const PROJECT_JSON_MAX_BYTES = 256 * 1024;
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeLocationLabel(raw) {
  if (raw == null) return '';
  return String(raw)
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

const PROPOSAL_DEFAULTS = {
  client: '',
  city: '',
  utility: '',
  engineer: '',
  validityDays: 15
};

function sanitizeProposalText(value, maxLen = 120) {
  if (value == null) return '';
  const limit = Math.max(1, Math.min(500, Math.round(Number(maxLen) || 120)));
  return String(value)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

const ESG_DEFAULTS = {
  years: 25,
  irecPriceBrlPerMwh: 8,
  avoidedFactorKgPerKwh: 0.2870,
  inventoryFactorKgPerKwh: 0.0461,
  kgCo2PerTreeYear: 22,
  kgCo2PerKmGasoline: 0.192
};

function computeEsgAndCarbonCredits(params) {
  const p = (params && typeof params === 'object') ? params : {};
  const rawKwh = Number(p.annualKwh);
  const annualKwh = (Number.isFinite(rawKwh) && rawKwh > 0) ? rawKwh : 0;

  const rawDeg = Number(p.annualDegradationPct);
  const annualDegradationPct = Number.isFinite(rawDeg) ? Math.max(0, Math.min(10, rawDeg)) : 0.5;

  const rawYears = Number(p.years);
  const years = Number.isFinite(rawYears)
    ? Math.max(1, Math.min(40, Math.round(rawYears)))
    : ESG_DEFAULTS.years;

  const rawIrecPrice = Number(p.irecPriceBrlPerMwh);
  const irecPriceBrlPerMwh = Number.isFinite(rawIrecPrice)
    ? Math.max(0, Math.min(500, rawIrecPrice))
    : ESG_DEFAULTS.irecPriceBrlPerMwh;

  const rawAvoided = Number(p.avoidedFactorKgPerKwh);
  const avoidedFactorKgPerKwh = (Number.isFinite(rawAvoided) && rawAvoided > 0)
    ? rawAvoided
    : ESG_DEFAULTS.avoidedFactorKgPerKwh;

  const rawInventory = Number(p.inventoryFactorKgPerKwh);
  const inventoryFactorKgPerKwh = (Number.isFinite(rawInventory) && rawInventory > 0)
    ? rawInventory
    : ESG_DEFAULTS.inventoryFactorKgPerKwh;

  const annualMwh = annualKwh / 1000;
  const degRate = annualDegradationPct / 100;
  let totalKwh25y = 0;
  for (let y = 0; y < years; y += 1) {
    totalKwh25y += annualKwh * Math.pow(1 - degRate, y);
  }
  const totalMwh25y = totalKwh25y / 1000;

  const avoidedTco2eYear1 = (annualKwh * avoidedFactorKgPerKwh) / 1000;
  const avoidedTco2e25y = (totalKwh25y * avoidedFactorKgPerKwh) / 1000;
  const inventoryTco2eYear1 = (annualKwh * inventoryFactorKgPerKwh) / 1000;
  const inventoryTco2e25y = (totalKwh25y * inventoryFactorKgPerKwh) / 1000;

  const irecEligibleYear1 = Math.floor(annualMwh);
  const irecEligible25y = Math.floor(totalMwh25y);
  const irecRevenueYear1 = irecEligibleYear1 * irecPriceBrlPerMwh;
  const irecRevenue25y = irecEligible25y * irecPriceBrlPerMwh;

  const uncoveredMwhYear1 = annualMwh > 0 ? Math.max(0, annualMwh - irecEligibleYear1) : 0;
  const uncoveredMwh25y = totalMwh25y > 0 ? Math.max(0, totalMwh25y - irecEligible25y) : 0;
  const marketBasedScope2Tco2eYear1 = uncoveredMwhYear1 * inventoryFactorKgPerKwh;
  const marketBasedScope2Tco2e25y = uncoveredMwh25y * inventoryFactorKgPerKwh;
  const irecCoveragePctYear1 = annualMwh > 0 ? Math.min(100, (irecEligibleYear1 / annualMwh) * 100) : 0;
  const irecCoveragePct25y = totalMwh25y > 0 ? Math.min(100, (irecEligible25y / totalMwh25y) * 100) : 0;

  const kgPerTree = ESG_DEFAULTS.kgCo2PerTreeYear;
  const kgPerKm = ESG_DEFAULTS.kgCo2PerKmGasoline;

  const treesAvoidedYear1 = (avoidedTco2eYear1 * 1000) / kgPerTree;
  const treesAvoided25y = (avoidedTco2e25y * 1000) / kgPerTree;
  const treesInventoryYear1 = (inventoryTco2eYear1 * 1000) / kgPerTree;
  const treesInventory25y = (inventoryTco2e25y * 1000) / kgPerTree;

  const kmGasolineAvoidedYear1 = (avoidedTco2eYear1 * 1000) / kgPerKm;
  const kmGasolineAvoided25y = (avoidedTco2e25y * 1000) / kgPerKm;
  const kmGasolineInventoryYear1 = (inventoryTco2eYear1 * 1000) / kgPerKm;
  const kmGasolineInventory25y = (inventoryTco2e25y * 1000) / kgPerKm;

  return {
    years,
    annualKwh,
    annualMwh,
    totalKwh25y,
    totalMwh25y,
    annualDegradationPct,
    irecPriceBrlPerMwh,
    avoidedFactorKgPerKwh,
    inventoryFactorKgPerKwh,
    avoidedTco2eYear1,
    avoidedTco2e25y,
    inventoryTco2eYear1,
    inventoryTco2e25y,
    irecEligibleYear1,
    irecEligible25y,
    irecRevenueYear1,
    irecRevenue25y,
    uncoveredMwhYear1,
    uncoveredMwh25y,
    marketBasedScope2Tco2eYear1,
    marketBasedScope2Tco2e25y,
    irecCoveragePctYear1,
    irecCoveragePct25y,
    treesAvoidedYear1,
    treesAvoided25y,
    treesInventoryYear1,
    treesInventory25y,
    kmGasolineAvoidedYear1,
    kmGasolineAvoided25y,
    kmGasolineInventoryYear1,
    kmGasolineInventory25y,
    factors: {
      avoidedFactorKgPerKwh,
      inventoryFactorKgPerKwh,
      kgCo2PerTreeYear: kgPerTree,
      kgCo2PerKmGasoline: kgPerKm
    }
  };
}

function computeAneelHomologationSchedule(kwp) {
  const raw = Number(kwp);
  const hasValidKwp = Number.isFinite(raw) && raw > 0;
  const safeKwp = hasValidKwp ? raw : 0;
  const isMinigeneration = safeKwp > 75;
  const tier = isMinigeneration ? 'mini' : 'micro';
  const tierLabel = isMinigeneration
    ? 'Minigeração Distribuída (> 75 kW até 3 MW / 5 MW)'
    : 'Microgeração Distribuída (≤ 75 kW)';
  const tierShortLabel = isMinigeneration ? 'Minigeração > 75 kW' : 'Microgeração ≤ 75 kW';

  const epcDays = isMinigeneration
    ? (safeKwp > 300 ? 60 : 30)
    : (safeKwp > 15 ? 10 : 5);

  const stages = [
    {
      id: 'parecer',
      step: '1. Parecer de Acesso / Orçamento de Conexão',
      owner: 'Distribuidora',
      minDays: isMinigeneration ? 45 : 15,
      maxDays: isMinigeneration ? 45 : 30,
      deadlineLabel: isMinigeneration ? '45 dias' : '15 dias (até 30 dias c/ obras)',
      note: isMinigeneration
        ? 'REN ANEEL 1000/2021 Art. 64: análise de acesso em média tensão e estudo de fluxo de potência.'
        : 'REN ANEEL 1000/2021 Art. 64: 15 dias sem obras na rede; até 30 dias caso haja melhoria/reforço.'
    },
    {
      id: 'obra',
      step: '2. Obra e Instalação Física (EPC)',
      owner: 'Integrador / EPC',
      minDays: epcDays,
      maxDays: epcDays,
      deadlineLabel: epcDays + ' dias (estimativa campo)',
      note: isMinigeneration
        ? 'Montagem mecânica, cabeamento CC/CA, cabine/proteção de interface e comissionamento.'
        : 'Fixação dos módulos, instalação do inversor, stringbox/DPS e comissionamento elétrico.'
    },
    {
      id: 'solic_vistoria',
      step: '3. Solicitação de Vistoria',
      owner: 'Integrador / RT',
      minDays: 2,
      maxDays: 2,
      deadlineLabel: '2 dias',
      note: 'Protocolo digital no portal da distribuidora após conclusão da obra e testes de isolação.'
    },
    {
      id: 'vistoria',
      step: '4. Vistoria Técnica da Distribuidora',
      owner: 'Distribuidora',
      minDays: 7,
      maxDays: 7,
      deadlineLabel: '7 dias úteis',
      note: 'REN ANEEL 1000/2021 Art. 91: verificação de proteção anti-ilhamento, padrão de entrada e aterramento.'
    },
    {
      id: 'medidor',
      step: '5. Troca do Medidor Bidirecional e Liberação',
      owner: 'Distribuidora',
      minDays: 7,
      maxDays: 7,
      deadlineLabel: '7 dias úteis',
      note: 'REN ANEEL 1000/2021 Art. 91: instalação do medidor bidirecional e ativação da compensação SCEE após vistoria aprovada.'
    }
  ];

  const totalMinDays = stages.reduce((acc, st) => acc + st.minDays, 0);
  const totalMaxDays = stages.reduce((acc, st) => acc + st.maxDays, 0);
  const totalLabel = totalMinDays === totalMaxDays
    ? ('~' + totalMinDays + ' dias')
    : ('~' + totalMinDays + ' a ' + totalMaxDays + ' dias');

  const checklist = [
    'ART (CREA) ou TRT (CFT) de projeto e execução assinada pelo Responsável Técnico',
    'Diagrama Unifilar completo (CC/CA, proteções DPS/disjuntores e ponto de conexão) assinado',
    'Datasheets técnicos e Certificado / Registro INMETRO dos módulos fotovoltaicos e inversores',
    'Formulário de Solicitação de Acesso de Micro/Minigeração Distribuída (padrão da distribuidora)',
    'Última fatura de energia elétrica, documento do titular e procuração (quando aplicável)'
  ];

  if (isMinigeneration) {
    checklist.push(
      'Estudo de Fluxo de Potência, Curto-Circuito e Coordenação de Proteção (Média Tensão)',
      'Diagrama de Proteção de Interface (relé secundário ANSI 27/59/81/32) e memorial descritivo completo'
    );
  }

  return {
    kwp: safeKwp,
    hasValidKwp,
    isMinigeneration,
    tier,
    tierLabel,
    tierShortLabel,
    stages,
    totalMinDays,
    totalMaxDays,
    totalLabel,
    badgeText: tierShortLabel + ' · ' + totalLabel,
    fallbackNote: hasValidKwp
      ? ('Enquadramento calculado para ' + fmtDec(safeKwp, 2) + ' kWp conforme REN ANEEL 1000/2021 e Lei 14.300/2022.')
      : 'Potência FV não informada ou zerada: exibindo referência padrão de Microgeração (≤ 75 kW).',
    checklist
  };
}

const SUBSCRIPTION_DEFAULTS = {
  discountPct: 15,
  horizonYears: 5,
  minDiscountPct: 0,
  maxDiscountPct: 40,
  minHorizonYears: 1,
  maxHorizonYears: 25
};

function extractCumulativeCashflowSeries(cfObj) {
  if (!cfObj || typeof cfObj !== 'object') return null;
  if (Array.isArray(cfObj.years) && cfObj.years.length > 1) {
    const out = new Array(26).fill(0);
    const byYear = new Map();
    for (let i = 0; i < cfObj.years.length; i++) {
      const row = cfObj.years[i];
      if (!row || typeof row !== 'object') continue;
      const y = Number(row.year);
      if (Number.isInteger(y) && y >= 0 && y <= 25) {
        const val = Number.isFinite(Number(row.cumNominalBrl))
          ? Number(row.cumNominalBrl)
          : (Number.isFinite(Number(row.cumulative)) ? Number(row.cumulative) : null);
        if (val !== null) byYear.set(y, val);
      }
    }
    if (byYear.size === 0) return null;
    let last = byYear.has(0) ? byYear.get(0) : 0;
    out[0] = last;
    for (let y = 1; y <= 25; y++) {
      if (byYear.has(y)) last = byYear.get(y);
      out[y] = Number.isFinite(last) ? last : 0;
    }
    return out;
  }
  if (Array.isArray(cfObj.cumulativeCashflow) && cfObj.cumulativeCashflow.length >= 25) {
    const arr = cfObj.cumulativeCashflow;
    const hasYear0 = arr.length >= 26;
    const out = new Array(26).fill(0);
    out[0] = hasYear0 && Number.isFinite(Number(arr[0])) ? Number(arr[0]) : 0;
    for (let y = 1; y <= 25; y++) {
      const raw = hasYear0 ? arr[y] : arr[y - 1];
      out[y] = Number.isFinite(Number(raw)) ? Number(raw) : out[y - 1];
    }
    return out;
  }
  return null;
}

function findSubscriptionCrossover(pvCum, subCum) {
  if (!Array.isArray(pvCum) || pvCum.length < 26) {
    return { year: null, exactYears: null };
  }
  for (let y = 1; y <= 25; y++) {
    const diff = pvCum[y] - subCum[y];
    if (Number.isFinite(diff) && diff >= 0) {
      const prevDiff = pvCum[y - 1] - subCum[y - 1];
      let exactYears = y;
      if (Number.isFinite(prevDiff) && prevDiff < 0 && (diff - prevDiff) > 0) {
        const frac = (-prevDiff) / (diff - prevDiff);
        exactYears = Number(Math.max(0, Math.min(25, (y - 1) + frac)).toFixed(2));
      }
      return { year: y, exactYears };
    }
  }
  return { year: null, exactYears: null };
}

function computeSubscriptionVsOwnPv(params) {
  const p = params || {};
  const rawAnnualBill = Number(p.annualBillBaseBrl);
  const annualBillBaseBrl = (Number.isFinite(rawAnnualBill) && rawAnnualBill > 0) ? rawAnnualBill : 0;

  const rawEsc = Number(p.tariffEscalationPct);
  const tariffEscalationPct = Number.isFinite(rawEsc) ? Math.max(0, Math.min(20, rawEsc)) : 0;

  const rawDisc = p.discountPct === '' || p.discountPct === null || p.discountPct === undefined
    ? SUBSCRIPTION_DEFAULTS.discountPct
    : Number(p.discountPct);
  const discountPct = Number.isFinite(rawDisc)
    ? Math.max(SUBSCRIPTION_DEFAULTS.minDiscountPct, Math.min(SUBSCRIPTION_DEFAULTS.maxDiscountPct, rawDisc))
    : SUBSCRIPTION_DEFAULTS.discountPct;

  const rawHoriz = p.horizonYears === '' || p.horizonYears === null || p.horizonYears === undefined
    ? SUBSCRIPTION_DEFAULTS.horizonYears
    : Number(p.horizonYears);
  const horizonYears = Number.isFinite(rawHoriz)
    ? Math.max(SUBSCRIPTION_DEFAULTS.minHorizonYears, Math.min(SUBSCRIPTION_DEFAULTS.maxHorizonYears, Math.round(rawHoriz)))
    : SUBSCRIPTION_DEFAULTS.horizonYears;

  const cashSeries = extractCumulativeCashflowSeries(p.cashflowCash) || new Array(26).fill(0);
  const finEnabled = Boolean(
    p.cashflowFinanced &&
    p.cashflowFinanced.active !== false &&
    extractCumulativeCashflowSeries(p.cashflowFinanced)
  );
  const finSeries = finEnabled ? extractCumulativeCashflowSeries(p.cashflowFinanced) : null;
  const financedSystemLabel = finEnabled && p.cashflowFinanced && p.cashflowFinanced.systemLabel
    ? String(p.cashflowFinanced.systemLabel)
    : 'Price/SAC';
  const financedOptionLabel = finEnabled
    ? ('FV Próprio — Financiado (' + financedSystemLabel + ')')
    : 'FV Próprio — Financiado';

  const subCum = new Array(26).fill(0);
  const yearlyRows = [];
  let subAnnualYear1 = 0;

  for (let y = 1; y <= 25; y++) {
    const escFactor = Math.pow(1 + (tariffEscalationPct / 100), y - 1);
    const subAnnual = annualBillBaseBrl * (discountPct / 100) * escFactor;
    const safeSubAnnual = Number.isFinite(subAnnual) ? subAnnual : 0;
    if (y === 1) subAnnualYear1 = safeSubAnnual;
    subCum[y] = subCum[y - 1] + safeSubAnnual;
    yearlyRows.push({
      year: y,
      subscriptionAnnualBrl: safeSubAnnual,
      subscriptionCumBrl: subCum[y],
      cashCumBrl: cashSeries[y],
      financedCumBrl: finSeries ? finSeries[y] : null
    });
  }

  const cashCross = findSubscriptionCrossover(cashSeries, subCum);
  const finCross = finSeries ? findSubscriptionCrossover(finSeries, subCum) : { year: null, exactYears: null };

  const makeMilestone = (y) => {
    const subVal = subCum[y];
    const cashVal = cashSeries[y];
    const finVal = finSeries ? finSeries[y] : null;
    let bestKey = 'subscription';
    let bestLabel = 'Assinatura GD';
    let bestVal = subVal;
    if (cashVal > bestVal) {
      bestKey = 'cash';
      bestLabel = 'FV Próprio (À Vista)';
      bestVal = cashVal;
    }
    if (finVal !== null && finVal > bestVal) {
      bestKey = 'financed';
      bestLabel = 'FV Próprio (' + financedSystemLabel + ')';
      bestVal = finVal;
    }
    return {
      year: y,
      isSelectedHorizon: y === horizonYears,
      subscriptionBrl: subVal,
      cashBrl: cashVal,
      financedBrl: finVal,
      bestKey,
      bestLabel
    };
  };

  const milestoneYears = [5, 10, 25];
  if (!milestoneYears.includes(horizonYears)) {
    milestoneYears.push(horizonYears);
    milestoneYears.sort((a, b) => a - b);
  }
  const comparisonRows = milestoneYears.map(makeMilestone);
  const milestones = {
    y5: makeMilestone(5),
    y10: makeMilestone(10),
    y25: makeMilestone(25),
    horizon: makeMilestone(horizonYears)
  };

  const hSub = milestones.horizon.subscriptionBrl;
  const hCash = milestones.horizon.cashBrl;
  const hFin = milestones.horizon.financedBrl;
  const winnerKey = milestones.horizon.bestKey;

  const bestPvAtHorizon = hFin !== null ? Math.max(hCash, hFin) : hCash;
  const advantageAtHorizonBrl = winnerKey === 'subscription'
    ? Math.max(0, hSub - bestPvAtHorizon)
    : Math.max(0, (winnerKey === 'financed' && hFin !== null ? hFin : hCash) - hSub);

  const crossoverCashText = cashCross.year !== null
    ? ('Ano ' + cashCross.year + ' (' + fmtDec(cashCross.exactYears, 1) + ' anos)')
    : 'Sem cruzamento em 25 anos';
  const crossoverFinancedText = !finEnabled
    ? 'Ative o Financiamento Solar acima'
    : (finCross.year !== null
      ? ('Ano ' + finCross.year + ' (' + fmtDec(finCross.exactYears, 1) + ' anos)')
      : 'Sem cruzamento em 25 anos');

  let recommendationHeadline = '';
  let recommendationDetail = '';
  const anoStr = horizonYears === 1 ? '1 ano' : (horizonYears + ' anos');

  if (winnerKey === 'subscription') {
    recommendationHeadline = 'Energia por Assinatura (0 CAPEX)';
    const crossHint = cashCross.year !== null
      ? ('O FV Próprio à vista só ultrapassa a assinatura no Ano ' + cashCross.year + '.')
      : 'Com estes parâmetros, o FV Próprio não supera a assinatura em 25 anos.';
    recommendationDetail =
      'Para permanência de ' + anoStr + ' no imóvel, a Energia por Assinatura gera ' +
      fmtBrl(advantageAtHorizonBrl) + ' a mais em caixa líquido que o melhor cenário de FV Próprio, sem desembolso inicial nem vínculo com telhado próprio. ' +
      crossHint;
  } else if (winnerKey === 'financed') {
    recommendationHeadline = financedOptionLabel;
    recommendationDetail =
      'Para permanência de ' + anoStr + ', o ' + financedOptionLabel + ' supera a Energia por Assinatura em ' +
      fmtBrl(advantageAtHorizonBrl) + ' acumulados (cruzamento no ' + crossoverFinancedText +
      '). Para inquilinos, confirme autorização do proprietário ou portabilidade dos créditos GD antes de instalar.';
  } else {
    recommendationHeadline = 'FV Próprio — À Vista';
    recommendationDetail =
      'Para permanência de ' + anoStr + ', o FV Próprio à vista supera a Energia por Assinatura em ' +
      fmtBrl(advantageAtHorizonBrl) + ' acumulados (cruzamento no ' + crossoverCashText +
      '). Para imóveis alugados, avalie contrato de longo prazo ou cláusula de portabilidade/indenização.';
  }

  return {
    annualBillBaseBrl,
    tariffEscalationPct,
    discountPct,
    horizonYears,
    financedActive: finEnabled,
    financedSystemLabel,
    financedOptionLabel,
    subscriptionYear1Brl: subAnnualYear1,
    subscription25yBrl: subCum[25],
    cash25yBrl: cashSeries[25],
    financed25yBrl: finSeries ? finSeries[25] : null,
    crossoverCashYear: cashCross.year,
    crossoverCashExactYears: cashCross.exactYears,
    crossoverCashText,
    crossoverFinancedYear: finCross.year,
    crossoverFinancedExactYears: finCross.exactYears,
    crossoverFinancedText,
    milestones,
    comparisonRows,
    yearlyRows,
    recommendation: {
      winnerKey,
      winnerLabel: recommendationHeadline,
      horizonYears,
      advantageAtHorizonBrl,
      headline: recommendationHeadline,
      detail: recommendationDetail
    }
  };
}

function slugifyProjectName(label) {
  const clean = sanitizeLocationLabel(label)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return clean || 'projeto';
}

function computeTiltFactor(tiltDeg, lat) {
  const optimalTiltDeg = Math.max(0, Math.min(45, Math.abs(Number(lat) || 0)));
  if (tiltDeg === null || tiltDeg === undefined || tiltDeg === '') {
    return { tiltDeg: null, optimalTiltDeg, tiltFactor: 1 };
  }
  const num = Number(tiltDeg);
  if (!Number.isFinite(num)) {
    return { tiltDeg: null, optimalTiltDeg, tiltFactor: 1 };
  }
  const clampedTilt = Math.max(0, Math.min(90, num));
  const deltaDeg = Math.abs(clampedTilt - optimalTiltDeg);
  const factor = Math.max(0.55, Math.cos((deltaDeg * Math.PI) / 180));
  return { tiltDeg: clampedTilt, optimalTiltDeg, tiltFactor: Number(factor.toFixed(4)) };
}

function computeIrrPct(cashflowsOrCapex, maybeYears) {
  let flows = null;
  if (Array.isArray(cashflowsOrCapex)) {
    flows = cashflowsOrCapex.map((v) => (v && typeof v === 'object' ? Number(v.cfBrl) : Number(v)));
  } else if (Array.isArray(maybeYears) && maybeYears.length) {
    if (maybeYears[0] && typeof maybeYears[0] === 'object' && Number(maybeYears[0].year) === 0) {
      flows = maybeYears.map((y) => Number(y && y.cfBrl));
    } else {
      const capex = Number(cashflowsOrCapex);
      if (!Number.isFinite(capex) || capex <= 0) return null;
      flows = [-capex, ...maybeYears.map((y) => Number(y && y.cfBrl))];
    }
  }
  if (!Array.isArray(flows) || flows.length < 2) return null;
  if (flows.some((f) => !Number.isFinite(f))) return null;

  const hasNeg = flows.some((f) => f < 0);
  const hasPos = flows.some((f) => f > 0);
  if (!hasNeg || !hasPos) return null;

  const npvAt = (r) => {
    if (r <= -1) return Number.NaN;
    let val = 0;
    for (let t = 0; t < flows.length; t++) {
      val += flows[t] / Math.pow(1 + r, t);
    }
    return val;
  };

  const fZero = npvAt(0);
  if (Number.isFinite(fZero) && Math.abs(fZero) < 1e-9) return 0;

  const posGrid = [0, 0.02, 0.05, 0.1, 0.15, 0.25, 0.4, 0.65, 1.0, 1.5, 2.5, 3.75, 5.0];
  const negGrid = [-0.95, -0.85, -0.7, -0.5, -0.35, -0.2, -0.1, -0.05, 0];

  const findBracket = (grid) => {
    for (let i = 0; i < grid.length - 1; i++) {
      const a = grid[i];
      const b = grid[i + 1];
      const fa = npvAt(a);
      const fb = npvAt(b);
      if (!Number.isFinite(fa) || !Number.isFinite(fb)) continue;
      if (Math.abs(fa) < 1e-9) return [a, a];
      if (Math.abs(fb) < 1e-9) return [b, b];
      if ((fa > 0 && fb < 0) || (fa < 0 && fb > 0)) return [a, b];
    }
    return null;
  };

  const bracket = findBracket(posGrid) || findBracket(negGrid);
  if (!bracket) return null;

  let lo = bracket[0];
  let hi = bracket[1];
  if (lo === hi) return lo * 100;

  let fLo = npvAt(lo);
  if (!Number.isFinite(fLo)) return null;

  for (let iter = 0; iter < 80; iter++) {
    const mid = (lo + hi) / 2;
    const fMid = npvAt(mid);
    if (!Number.isFinite(fMid)) return null;
    if (Math.abs(fMid) < 1e-9) {
      lo = mid;
      hi = mid;
      break;
    }
    if ((fLo > 0 && fMid > 0) || (fLo < 0 && fMid < 0)) {
      lo = mid;
      fLo = fMid;
    } else {
      hi = mid;
    }
  }
  const irrPct = ((lo + hi) / 2) * 100;
  return Number.isFinite(irrPct) ? irrPct : null;
}


const EXPANSION_DEFAULTS = {
  phase1Pct: 60,
  phase2Year: 4,
  priceDropPct: 3.0,
  mobCostBrl: 2500,
  minPhase1Pct: 20,
  maxPhase1Pct: 80,
  minPhase2Year: 2,
  maxPhase2Year: 10,
  minPriceDropPct: 0,
  maxPriceDropPct: 8,
  minMobCostBrl: 0,
  maxMobCostBrl: 50000
};

function computePhasedExpansion(params) {
  const p = params || {};
  const clamp = (val, min, max, fallback, isInt) => {
    if (val === '' || val === null || val === undefined) return fallback;
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    const clamped = Math.max(min, Math.min(max, n));
    return isInt ? Math.round(clamped) : clamped;
  };

  const totalCapexRaw = p.totalCapex !== undefined ? p.totalCapex : p.capexBrl;
  const totalCapex = (Number.isFinite(Number(totalCapexRaw)) && Number(totalCapexRaw) > 0) ? Number(totalCapexRaw) : 0;

  const totalKwpRaw = p.totalKwp !== undefined ? p.totalKwp : p.solarKwp;
  const totalKwp = (Number.isFinite(Number(totalKwpRaw)) && Number(totalKwpRaw) > 0) ? Number(totalKwpRaw) : 0;

  const totalAnnualKwhRaw = p.totalAnnualKwh !== undefined ? p.totalAnnualKwh : p.annualKwh;
  const totalAnnualKwh = (Number.isFinite(Number(totalAnnualKwhRaw)) && Number(totalAnnualKwhRaw) > 0) ? Number(totalAnnualKwhRaw) : 0;

  const safeTariff = (Number.isFinite(Number(p.tariff)) && Number(p.tariff) >= 0) ? Number(p.tariff) : 0.85;
  const fioBYearKey = String(p.fioBYear || '2026');
  const safeSim = clamp(p.simultaneityPct, 0, 100, 35, false);
  const safeFioBShare = clamp(p.fioBSharePct, 10, 45, 28, false);
  const safeDeg = clamp(p.degradationAnnualPct, 0, 5, DEFAULT_DEGRADATION_ANNUAL_PCT, false);
  const safeWaccPct = clamp(p.waccPct, 2, 20, 8.0, false);
  const safeOmPct = clamp(p.omPct, 0, 5, 1.0, false);
  const safeFx = clamp(p.fxBrlUsd, 3, 10, 5.50, false);
  const safeTariffEscPct = clamp(p.tariffEscalationPct, 0, 20, 0.0, false);
  const safeInvRepEnabled = Boolean(p.invRepEnabled);
  const safeInvRepYear = clamp(p.invRepYear, 10, 15, 12, true);
  const safeInvRepPct = clamp(p.invRepPct, 0, 40, 15, false);

  const phase1Pct = clamp(
    p.phase1Pct,
    EXPANSION_DEFAULTS.minPhase1Pct,
    EXPANSION_DEFAULTS.maxPhase1Pct,
    EXPANSION_DEFAULTS.phase1Pct,
    true
  );
  const phase2Pct = 100 - phase1Pct;
  const phase2Year = clamp(
    p.phase2Year,
    EXPANSION_DEFAULTS.minPhase2Year,
    EXPANSION_DEFAULTS.maxPhase2Year,
    EXPANSION_DEFAULTS.phase2Year,
    true
  );
  const priceDropPct = clamp(
    p.priceDropPct,
    EXPANSION_DEFAULTS.minPriceDropPct,
    EXPANSION_DEFAULTS.maxPriceDropPct,
    EXPANSION_DEFAULTS.priceDropPct,
    false
  );
  const mobCostBrl = clamp(
    p.mobCostBrl,
    EXPANSION_DEFAULTS.minMobCostBrl,
    EXPANSION_DEFAULTS.maxMobCostBrl,
    EXPANSION_DEFAULTS.mobCostBrl,
    false
  );

  const baseStartYear = fioBYearKey === '2028' ? 2028 : (fioBYearKey === '2027' ? 2027 : 2026);
  const phase2CalYear = baseStartYear + phase2Year;
  const phase2FioBYear = phase2CalYear <= 2026 ? '2026' : (phase2CalYear === 2027 ? '2027' : '2028');
  const fioBYear0Pct = Math.round(getFioBMultiplierForProjectYear(fioBYearKey, 1) * 100);
  const fioBYearNPct = Math.round(getFioBMultiplierForProjectYear(phase2FioBYear, 1) * 100);

  const singleCf = (p.singlePhaseCashflow && Array.isArray(p.singlePhaseCashflow.years) && p.singlePhaseCashflow.years.length >= 26)
    ? p.singlePhaseCashflow
    : computeCashflow25y({
      annualKwh: totalAnnualKwh,
      tariff: safeTariff,
      capexBrl: totalCapex,
      fioBYear: fioBYearKey,
      simultaneityPct: safeSim,
      fioBSharePct: safeFioBShare,
      degradationAnnualPct: safeDeg,
      waccPct: safeWaccPct,
      omPct: safeOmPct,
      fxBrlUsd: safeFx,
      tariffEscalationPct: safeTariffEscPct,
      invRepEnabled: safeInvRepEnabled,
      invRepYear: safeInvRepYear,
      invRepPct: safeInvRepPct,
      horizonYears: 25
    });

  const share1 = phase1Pct / 100;
  const share2 = phase2Pct / 100;
  const kwp1 = totalKwp * share1;
  const kwp2 = totalKwp * share2;
  const capex1 = totalCapex * share1;
  const annualKwh1 = totalAnnualKwh * share1;
  const annualKwh2 = totalAnnualKwh * share2;

  const phase1Cf = computeCashflow25y({
    annualKwh: annualKwh1,
    tariff: safeTariff,
    capexBrl: capex1,
    fioBYear: fioBYearKey,
    simultaneityPct: safeSim,
    fioBSharePct: safeFioBShare,
    degradationAnnualPct: safeDeg,
    waccPct: safeWaccPct,
    omPct: safeOmPct,
    fxBrlUsd: safeFx,
    tariffEscalationPct: safeTariffEscPct,
    invRepEnabled: safeInvRepEnabled,
    invRepYear: safeInvRepYear,
    invRepPct: safeInvRepPct,
    horizonYears: 25
  });

  const wacc = safeWaccPct / 100;
  const capex2EquipmentNominal = totalCapex * share2 * Math.pow(1 - (priceDropPct / 100), phase2Year);
  const capex2Nominal = capex2EquipmentNominal + mobCostBrl;
  const capex2Pv = capex2Nominal / Math.pow(1 + wacc, phase2Year);

  const phase2Horizon = Math.max(1, 25 - phase2Year);
  const phase2Tariff = safeTariff * Math.pow(1 + (safeTariffEscPct / 100), phase2Year);
  const phase2Cf = computeCashflow25y({
    annualKwh: annualKwh2,
    tariff: phase2Tariff,
    capexBrl: capex2Nominal,
    fioBYear: phase2FioBYear,
    simultaneityPct: safeSim,
    fioBSharePct: safeFioBShare,
    degradationAnnualPct: safeDeg,
    waccPct: safeWaccPct,
    omPct: safeOmPct,
    fxBrlUsd: safeFx,
    tariffEscalationPct: safeTariffEscPct,
    invRepEnabled: safeInvRepEnabled,
    invRepYear: safeInvRepYear,
    invRepPct: safeInvRepPct,
    horizonYears: phase2Horizon
  });

  const combinedYears = [];
  let cumNominal = 0;
  let cumDiscounted = 0;

  for (let y = 0; y <= 25; y++) {
    let cfBrl = 0;
    if (y === 0) {
      cfBrl = -capex1;
    } else if (y < phase2Year) {
      cfBrl = phase1Cf.years[y] ? (Number(phase1Cf.years[y].cfBrl) || 0) : 0;
    } else if (y === phase2Year) {
      const p1Cf = phase1Cf.years[y] ? (Number(phase1Cf.years[y].cfBrl) || 0) : 0;
      cfBrl = p1Cf - capex2Nominal;
    } else {
      const p1Cf = phase1Cf.years[y] ? (Number(phase1Cf.years[y].cfBrl) || 0) : 0;
      const p2Idx = y - phase2Year;
      const p2Cf = phase2Cf.years[p2Idx] ? (Number(phase2Cf.years[p2Idx].cfBrl) || 0) : 0;
      cfBrl = p1Cf + p2Cf;
    }
    const safeCf = Number.isFinite(cfBrl) ? cfBrl : 0;
    const discCf = safeCf / Math.pow(1 + wacc, y);
    cumNominal += safeCf;
    cumDiscounted += discCf;
    combinedYears.push({
      year: y,
      cfBrl: safeCf,
      discountedCfBrl: discCf,
      cumNominalBrl: cumNominal,
      cumDiscountedBrl: cumDiscounted
    });
  }

  const phasedPaybackYears = (capex1 === 0 && capex2Nominal === 0)
    ? 0
    : computeSustainedPayback(combinedYears, 'cumNominalBrl');
  const phasedDiscountedPaybackYears = (capex1 === 0 && capex2Nominal === 0)
    ? 0
    : computeSustainedPayback(combinedYears, 'cumDiscountedBrl');

  const singleNpv25y = Number.isFinite(Number(singleCf.npv25yBrl)) ? Number(singleCf.npv25yBrl) : 0;
  const phasedNpv25y = Number.isFinite(cumDiscounted) ? cumDiscounted : 0;

  const single = {
    capexNominal: totalCapex,
    capexPv: totalCapex,
    npv25y: singleNpv25y,
    paybackYears: singleCf.nominalPaybackYears !== undefined ? singleCf.nominalPaybackYears : null,
    discountedPaybackYears: singleCf.discountedPaybackYears !== undefined ? singleCf.discountedPaybackYears : null
  };

  const phased = {
    capex1Nominal: capex1,
    capex2Nominal,
    capex2Pv,
    capexNominal: capex1 + capex2Nominal,
    capexPv: capex1 + capex2Pv,
    npv25y: phasedNpv25y,
    paybackYears: phasedPaybackYears,
    discountedPaybackYears: phasedDiscountedPaybackYears
  };

  const npvDeltaBrl = phased.npv25y - single.npv25y;
  const capexPvSavingsBrl = single.capexPv - phased.capexPv;
  const capexNominalDeltaBrl = phased.capexNominal - single.capexNominal;
  const paybackDeltaYears = (phased.paybackYears !== null && single.paybackYears !== null)
    ? (phased.paybackYears - single.paybackYears)
    : null;

  let recommendation;
  if (npvDeltaBrl > 100) {
    recommendation = {
      winner: 'phased',
      headline: 'Expansão em 2 Fases (Ano 0 + Ano ' + phase2Year + ')',
      detail: 'A estratégia escalonada supera a fase única em +' + fmtBrl(npvDeltaBrl) +
        ' de VPL em 25 anos, com economia de ' + fmtBrl(Math.max(0, capexPvSavingsBrl)) +
        ' no CAPEX a valor presente (WACC ' + fmtDec(safeWaccPct, 1) + '%/ano e queda FV de ' +
        fmtDec(priceDropPct, 1) + '%/ano), preservando caixa no Ano 0.'
    };
  } else if (npvDeltaBrl < -100) {
    const drivers = ['geração não capturada nos Anos 1–' + phase2Year];
    if (mobCostBrl > 0) drivers.push('custo extra de mobilização/homologação (' + fmtBrl(mobCostBrl) + ')');
    if (fioBYearNPct > fioBYear0Pct) drivers.push('Fio B maior na Fase 2 (' + fioBYear0Pct + '% → ' + fioBYearNPct + '%)');
    recommendation = {
      winner: 'single',
      headline: 'Fase Única (100% Hoje)',
      detail: 'Instalar 100% hoje entrega +' + fmtBrl(Math.abs(npvDeltaBrl)) +
        ' de VPL em 25 anos frente à expansão escalonada: ' + drivers.join(', ') +
        ' superam a redução de preço FV de ' + fmtDec(priceDropPct, 1) + '%/ano.'
    };
  } else {
    recommendation = {
      winner: 'tie',
      headline: 'Empate financeiro (< R$ 100)',
      detail: 'Diferença de VPL inferior a R$ 100 (' + fmtBrl(npvDeltaBrl) +
        '). A expansão escalonada preserva liquidez inicial (Fase 1 de ' + phase1Pct +
        '%), enquanto a fase única simplifica a obra e a homologação em um único parecer na distribuidora.'
    };
  }

  return {
    phase1Pct,
    phase2Pct,
    phase2Year,
    priceDropPct,
    mobCostBrl,
    totalKwp,
    kwp1,
    kwp2,
    waccPct: safeWaccPct,
    tariffEscalationPct: safeTariffEscPct,
    fioBYearKey,
    phase2FioBYear,
    fioBYear0Pct,
    fioBYearNPct,
    single,
    phased,
    npvDeltaBrl,
    capexPvSavingsBrl,
    capexNominalDeltaBrl,
    paybackDeltaYears,
    recommendation,
    combinedYears
  };
}

const CIRCULAR_DEFAULTS = {
  moduleWeightKg: 25,
  minModuleWeightKg: 10,
  maxModuleWeightKg: 45,
  recycleCostPerModuleBrl: 45,
  minRecycleCostPerModuleBrl: 0,
  maxRecycleCostPerModuleBrl: 300,
  bosReusePct: 35,
  minBosReusePct: 15,
  maxBosReusePct: 60,
  repowerGainPct: 20,
  minRepowerGainPct: 0,
  maxRepowerGainPct: 40,
  fallbackModuleWatts: 550,
  materials: [
    { key: 'glass', name: 'Vidro solar', sharePct: 76.0, refPriceBrlPerKg: 0.25 },
    { key: 'aluminum', name: 'Alumínio (moldura)', sharePct: 10.0, refPriceBrlPerKg: 9.00 },
    { key: 'silicon', name: 'Silício (células)', sharePct: 3.0, refPriceBrlPerKg: 12.00 },
    { key: 'copper', name: 'Cobre (barramentos/cabos)', sharePct: 1.0, refPriceBrlPerKg: 42.00 },
    { key: 'silver', name: 'Prata (contatos)', sharePct: 0.1, refPriceBrlPerKg: 4500.00 }
  ]
};

function computeCircularEconomyAndRepowering(params) {
  const p = (params && typeof params === 'object') ? params : {};
  const clamp = (val, min, max, fallback, isInt) => {
    if (val === '' || val === null || val === undefined) return fallback;
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    const clamped = Math.max(min, Math.min(max, n));
    return isInt ? Math.round(clamped) : clamped;
  };
  const safeNonNeg = (val) => {
    const n = Number(val);
    return (Number.isFinite(n) && n > 0) ? n : 0;
  };

  const kwp = safeNonNeg(p.kwp);
  const rawModuleCount = Number(p.moduleCount);
  const moduleCount = (Number.isFinite(rawModuleCount) && rawModuleCount > 0)
    ? Math.round(rawModuleCount)
    : (kwp > 0 ? Math.max(0, Math.round((kwp * 1000) / CIRCULAR_DEFAULTS.fallbackModuleWatts)) : 0);

  const catalogWeightFallback = (p.catalogModuleWeightKg != null && Number.isFinite(Number(p.catalogModuleWeightKg)) && Number(p.catalogModuleWeightKg) >= CIRCULAR_DEFAULTS.minModuleWeightKg && Number(p.catalogModuleWeightKg) <= CIRCULAR_DEFAULTS.maxModuleWeightKg)
    ? Number(p.catalogModuleWeightKg)
    : CIRCULAR_DEFAULTS.moduleWeightKg;

  const moduleWeightKg = clamp(
    p.moduleWeightKg,
    CIRCULAR_DEFAULTS.minModuleWeightKg,
    CIRCULAR_DEFAULTS.maxModuleWeightKg,
    catalogWeightFallback,
    false
  );
  const recycleCostPerModuleBrl = clamp(
    p.recycleCostPerModuleBrl,
    CIRCULAR_DEFAULTS.minRecycleCostPerModuleBrl,
    CIRCULAR_DEFAULTS.maxRecycleCostPerModuleBrl,
    CIRCULAR_DEFAULTS.recycleCostPerModuleBrl,
    false
  );
  const bosReusePct = clamp(
    p.bosReusePct,
    CIRCULAR_DEFAULTS.minBosReusePct,
    CIRCULAR_DEFAULTS.maxBosReusePct,
    CIRCULAR_DEFAULTS.bosReusePct,
    true
  );
  const repowerGainPct = clamp(
    p.repowerGainPct,
    CIRCULAR_DEFAULTS.minRepowerGainPct,
    CIRCULAR_DEFAULTS.maxRepowerGainPct,
    CIRCULAR_DEFAULTS.repowerGainPct,
    true
  );

  const totalCapex = safeNonNeg(p.totalCapex !== undefined ? p.totalCapex : p.capexBrl);
  const annualKwh = safeNonNeg(p.annualKwh);
  const year1SavingsBrl = safeNonNeg(p.year1SavingsBrl);
  const annualDegradationPct = clamp(p.annualDegradationPct, 0, 5, DEFAULT_DEGRADATION_ANNUAL_PCT, false);
  const tariffEscalationPct = clamp(p.tariffEscalationPct, 0, 20, 0, false);
  const waccPct = clamp(p.waccPct !== undefined ? p.waccPct : p.wacc, 0, 40, 8.0, false);

  const totalMassKg = moduleCount * moduleWeightKg;
  const totalMassTonnes = totalMassKg / 1000;

  let recoverableSharePct = 0;
  let recoverableMassKg = 0;
  let residualValueBrl = 0;

  const materials = CIRCULAR_DEFAULTS.materials.map((m) => {
    const massKg = totalMassKg * (m.sharePct / 100);
    const valBrl = massKg * m.refPriceBrlPerKg;
    recoverableSharePct += m.sharePct;
    recoverableMassKg += massKg;
    residualValueBrl += valBrl;
    return {
      key: m.key,
      name: m.name,
      sharePct: m.sharePct,
      refPriceBrlPerKg: m.refPriceBrlPerKg,
      massKg,
      residualValueBrl: valBrl
    };
  });

  recoverableSharePct = Math.round(recoverableSharePct * 10) / 10;
  const recoverableMassTonnes = recoverableMassKg / 1000;
  const nonRecoverableMassKg = Math.max(0, totalMassKg - recoverableMassKg);
  const recyclingCostBrl = moduleCount * recycleCostPerModuleBrl;
  const netEndOfLifeBalanceBrl = residualValueBrl - recyclingCostBrl;
  const netEndOfLifeCostBrl = recyclingCostBrl - residualValueBrl;

  const degRate = annualDegradationPct / 100;
  const year25DegradationFactor = Math.pow(1 - degRate, 24);
  const degradedAnnualKwh = annualKwh * year25DegradationFactor;
  const degradedAnnualSavingsBrl = year1SavingsBrl * year25DegradationFactor;

  const repowerAnnualKwh = annualKwh * (1 + repowerGainPct / 100);
  const repowerAnnualSavingsBrl = year1SavingsBrl * (1 + repowerGainPct / 100);
  const deltaAnnualKwh = repowerAnnualKwh - degradedAnnualKwh;
  const deltaAnnualSavingsBrl = repowerAnnualSavingsBrl - degradedAnnualSavingsBrl;

  const repowerBaseCapexBrl = totalCapex * (1 - bosReusePct / 100);
  const bosSavingsBrl = totalCapex - repowerBaseCapexBrl;
  const repowerCapexBrl = Math.max(0, repowerBaseCapexBrl + netEndOfLifeCostBrl);

  const repowerPaybackYears = (repowerCapexBrl > 0 && repowerAnnualSavingsBrl > 0)
    ? (repowerCapexBrl / repowerAnnualSavingsBrl)
    : null;
  const incrementalPaybackYears = (repowerCapexBrl > 0 && deltaAnnualSavingsBrl > 0)
    ? (repowerCapexBrl / deltaAnnualSavingsBrl)
    : null;

  let recommendation;
  if (moduleCount === 0 || totalCapex === 0 || repowerPaybackYears === null) {
    recommendation = {
      tier: 'insufficient',
      headline: 'Defina um sistema FV',
      detail: 'Selecione módulos fotovoltaicos com geração e CAPEX válidos para estimar a reciclagem PNRS e a viabilidade do Repowering no Ano 25.'
    };
  } else if (repowerPaybackYears <= 5) {
    recommendation = {
      tier: 'recommended',
      headline: 'Repowering recomendado (reuso BOS)',
      detail: 'O Repowering no Ano 25 aproveita ' + bosReusePct + '% de redução no CAPEX (reuso de estrutura, obra civil e conexão) e se paga em ' +
        fmtDec(repowerPaybackYears, 1) + ' anos, ampliando a geração em +' + fmtInt(Math.round(deltaAnnualKwh)) +
        ' kWh/ano sobre a usina degradada.'
    };
  } else if (repowerPaybackYears <= 10) {
    recommendation = {
      tier: 'viable',
      headline: 'Repowering viável (avaliar tarifa)',
      detail: 'Com payback simples de ' + fmtDec(repowerPaybackYears, 1) +
        ' anos (reuso de ' + bosReusePct + '% do BOS), o Repowering no Ano 25 é tecnicamente viável e tende a se valorizar caso a tarifa de energia suba acima da inflação.'
    };
  } else {
    recommendation = {
      tier: 'keep',
      headline: 'Avaliar manter usina degradada',
      detail: 'O payback estimado do Repowering (' + fmtDec(repowerPaybackYears, 1) +
        ' anos) supera 10 anos sob as premissas atuais. Se os custos de O&M permanecerem baixos, manter a usina operando degradada (' +
        fmtInt(Math.round(degradedAnnualKwh)) + ' kWh/ano) preserva caixa até nova queda no preço dos módulos.'
    };
  }

  return {
    kwp,
    moduleCount,
    moduleWeightKg,
    recycleCostPerModuleBrl,
    bosReusePct,
    repowerGainPct,
    annualDegradationPct,
    tariffEscalationPct,
    waccPct,
    totalCapex,
    totalMassKg,
    totalMassTonnes,
    recoverableSharePct,
    recoverableMassKg,
    recoverableMassTonnes,
    nonRecoverableMassKg,
    materials,
    residualValueBrl,
    recyclingCostBrl,
    netEndOfLifeBalanceBrl,
    netEndOfLifeCostBrl,
    year25DegradationFactor,
    degradedAnnualKwh,
    degradedAnnualSavingsBrl,
    repowerAnnualKwh,
    repowerAnnualSavingsBrl,
    deltaAnnualKwh,
    deltaAnnualSavingsBrl,
    repowerBaseCapexBrl,
    bosSavingsBrl,
    repowerCapexBrl,
    repowerPaybackYears,
    incrementalPaybackYears,
    recommendation
  };
}


const FLEET_DEFAULTS = {
  vehicles: 3,
  kmPerDay: 120,
  daysPerMonth: 22,
  iceKmPerLiter: 8.5,
  fuelPriceBrlPerLiter: 6.2,
  evKwhPer100Km: 22,
  solarChargePct: 70,
  chargerCapexPerVehicleBrl: 6500,
  specificYieldKwhPerKwpYear: 1450,
  capexPerKwpBrl: 3800,
  tariffBrlPerKwh: 0.85,
  gridCo2KgPerKwh: 0.0461,
  fuelCo2KgPerLiter: 2.28
};

function computeEvFleetSolarCharging(params) {
  const p = (params && typeof params === 'object') ? params : {};

  const rawVehicles = Number(p.vehicles);
  const vehicles = Number.isFinite(rawVehicles)
    ? Math.max(1, Math.min(500, Math.round(rawVehicles)))
    : FLEET_DEFAULTS.vehicles;

  const rawKmDay = Number(p.kmPerDay);
  const kmPerDay = Number.isFinite(rawKmDay)
    ? Math.max(10, Math.min(1000, rawKmDay))
    : FLEET_DEFAULTS.kmPerDay;

  const rawDaysMonth = Number(p.daysPerMonth);
  const daysPerMonth = Number.isFinite(rawDaysMonth)
    ? Math.max(1, Math.min(31, Math.round(rawDaysMonth)))
    : FLEET_DEFAULTS.daysPerMonth;

  const rawIceKml = Number(p.iceKmPerLiter);
  const iceKmPerLiter = Number.isFinite(rawIceKml)
    ? Math.max(2, Math.min(30, rawIceKml))
    : FLEET_DEFAULTS.iceKmPerLiter;

  const rawFuelPrice = Number(p.fuelPriceBrlPerLiter);
  const fuelPriceBrlPerLiter = Number.isFinite(rawFuelPrice)
    ? Math.max(1, Math.min(20, rawFuelPrice))
    : FLEET_DEFAULTS.fuelPriceBrlPerLiter;

  const rawEvKwh100 = Number(p.evKwhPer100Km);
  const evKwhPer100Km = Number.isFinite(rawEvKwh100)
    ? Math.max(8, Math.min(150, rawEvKwh100))
    : FLEET_DEFAULTS.evKwhPer100Km;

  const rawSolarPct = Number(p.solarChargePct);
  const solarChargePct = Number.isFinite(rawSolarPct)
    ? Math.max(0, Math.min(100, rawSolarPct))
    : FLEET_DEFAULTS.solarChargePct;

  const rawChargerCapex = Number(p.chargerCapexPerVehicleBrl);
  const chargerCapexPerVehicleBrl = Number.isFinite(rawChargerCapex)
    ? Math.max(0, Math.min(150000, rawChargerCapex))
    : FLEET_DEFAULTS.chargerCapexPerVehicleBrl;

  const rawYield = Number(p.specificYieldKwhPerKwpYear);
  const specificYieldKwhPerKwpYear = (Number.isFinite(rawYield) && rawYield > 0)
    ? rawYield
    : FLEET_DEFAULTS.specificYieldKwhPerKwpYear;

  const rawCapexPerKwp = Number(p.capexPerKwpBrl);
  const capexPerKwpBrl = (Number.isFinite(rawCapexPerKwp) && rawCapexPerKwp >= 0)
    ? rawCapexPerKwp
    : FLEET_DEFAULTS.capexPerKwpBrl;

  const rawTariff = Number(p.tariffBrlPerKwh);
  const tariffBrlPerKwh = (Number.isFinite(rawTariff) && rawTariff >= 0)
    ? rawTariff
    : FLEET_DEFAULTS.tariffBrlPerKwh;

  const rawGridCo2 = Number(p.gridCo2KgPerKwh);
  const gridCo2KgPerKwh = (Number.isFinite(rawGridCo2) && rawGridCo2 >= 0)
    ? rawGridCo2
    : FLEET_DEFAULTS.gridCo2KgPerKwh;

  const rawFuelCo2 = Number(p.fuelCo2KgPerLiter);
  const fuelCo2KgPerLiter = (Number.isFinite(rawFuelCo2) && rawFuelCo2 > 0)
    ? rawFuelCo2
    : FLEET_DEFAULTS.fuelCo2KgPerLiter;

  const annualKmTotal = vehicles * kmPerDay * daysPerMonth * 12;
  const annualLitersReplaced = annualKmTotal / iceKmPerLiter;
  const annualFuelCostBrl = annualLitersReplaced * fuelPriceBrlPerLiter;
  const annualEvKwhTotal = (annualKmTotal / 100) * evKwhPer100Km;

  const solarShare = solarChargePct / 100;
  const gridShare = 1 - solarShare;
  const annualSolarKwh = annualEvKwhTotal * solarShare;
  const annualGridKwh = annualEvKwhTotal * gridShare;

  const additionalKwp = specificYieldKwhPerKwpYear > 0
    ? (annualSolarKwh / specificYieldKwhPerKwpYear)
    : 0;
  const annualGridChargeCostBrl = annualGridKwh * tariffBrlPerKwh;
  const annualNetSavingsBrl = annualFuelCostBrl - annualGridChargeCostBrl;

  const incrementalSolarCapexBrl = additionalKwp * capexPerKwpBrl;
  const chargersCapexBrl = vehicles * chargerCapexPerVehicleBrl;
  const incrementalTotalCapexBrl = incrementalSolarCapexBrl + chargersCapexBrl;
  const incrementalPaybackYears = (annualNetSavingsBrl > 0 && incrementalTotalCapexBrl > 0)
    ? (incrementalTotalCapexBrl / annualNetSavingsBrl)
    : null;

  const fossilTco2AvoidedYear = (annualLitersReplaced * fuelCo2KgPerLiter) / 1000;
  const gridChargeTco2Year = (annualGridKwh * gridCo2KgPerKwh) / 1000;
  const netTco2AvoidedYear = fossilTco2AvoidedYear - gridChargeTco2Year;

  return {
    vehicles,
    kmPerDay,
    daysPerMonth,
    iceKmPerLiter,
    fuelPriceBrlPerLiter,
    evKwhPer100Km,
    solarChargePct,
    chargerCapexPerVehicleBrl,
    specificYieldKwhPerKwpYear,
    capexPerKwpBrl,
    tariffBrlPerKwh,
    gridCo2KgPerKwh,
    fuelCo2KgPerLiter,
    annualKmTotal,
    annualLitersReplaced,
    annualFuelCostBrl,
    annualEvKwhTotal,
    solarShare,
    gridShare,
    annualSolarKwh,
    annualGridKwh,
    additionalKwp,
    annualGridChargeCostBrl,
    annualNetSavingsBrl,
    incrementalSolarCapexBrl,
    chargersCapexBrl,
    incrementalTotalCapexBrl,
    incrementalPaybackYears,
    fossilTco2AvoidedYear,
    gridChargeTco2Year,
    netTco2AvoidedYear,
    paybackScopeNote: 'O payback refere-se exclusivamente ao CAPEX incremental de geração solar + infraestrutura de recarga (não inclui o CAPEX de aquisição dos veículos elétricos).'
  };
}

const PEAKSHAVING_DEFAULTS = {
  peakKw: 200,
  shavePct: 30,
  peakHours: 3,
  demandTariffBrlPerKwMonth: 68,
  spreadBrlPerKwh: 0.75,
  bessCapexPerKwhBrl: 2200,
  dod: 0.85,
  roundTripEff: 0.90,
  businessDaysPerMonth: 22,
  years: 10,
  wacc: 0.08,
  tariffEscalationPct: 0,
  annualBessOmPct: 1.5,
  annualBessDegPct: 2.0
};

function computePeakShavingBess(params) {
  const p = params || {};
  const clamp = (val, def, min, max, roundInt) => {
    if (val === null || val === undefined || val === '' || !Number.isFinite(Number(val))) {
      return def;
    }
    const n = Math.max(min, Math.min(max, Number(val)));
    return roundInt ? Math.round(n) : n;
  };

  const peakKw = clamp(p.peakKw, PEAKSHAVING_DEFAULTS.peakKw, 10, 10000, false);
  const hasExplicitShaveKw =
    p.shaveKw !== null && p.shaveKw !== undefined && p.shaveKw !== '' && Number.isFinite(Number(p.shaveKw));
  let shavePct;
  let shaveKw;
  if (hasExplicitShaveKw) {
    shaveKw = Math.max(0, Math.min(peakKw, Number(p.shaveKw)));
    shavePct = peakKw > 0 ? (shaveKw / peakKw) * 100 : 0;
  } else {
    shavePct = clamp(p.shavePct, PEAKSHAVING_DEFAULTS.shavePct, 5, 80, false);
    shaveKw = (peakKw * shavePct) / 100;
  }

  const peakHours = clamp(p.peakHours, PEAKSHAVING_DEFAULTS.peakHours, 1, 4, false);
  const demandTariffBrlPerKwMonth = clamp(
    p.demandTariffBrlPerKwMonth,
    PEAKSHAVING_DEFAULTS.demandTariffBrlPerKwMonth,
    0,
    300,
    false
  );
  const spreadBrlPerKwh = clamp(p.spreadBrlPerKwh, PEAKSHAVING_DEFAULTS.spreadBrlPerKwh, 0, 5, false);
  const bessCapexPerKwhBrl = clamp(p.bessCapexPerKwhBrl, PEAKSHAVING_DEFAULTS.bessCapexPerKwhBrl, 500, 10000, false);
  const dod = clamp(p.dod, PEAKSHAVING_DEFAULTS.dod, 0.5, 0.95, false);
  const roundTripEff = clamp(p.roundTripEff, PEAKSHAVING_DEFAULTS.roundTripEff, 0.6, 0.99, false);
  const businessDaysPerMonth = clamp(p.businessDaysPerMonth, PEAKSHAVING_DEFAULTS.businessDaysPerMonth, 1, 31, true);
  const years = clamp(p.years, PEAKSHAVING_DEFAULTS.years, 1, 20, true);
  const wacc =
    p.wacc !== null && p.wacc !== undefined && p.wacc !== '' && Number.isFinite(Number(p.wacc))
      ? Math.max(0, Math.min(0.5, Number(p.wacc)))
      : (p.waccPct !== null && p.waccPct !== undefined && p.waccPct !== '' && Number.isFinite(Number(p.waccPct))
          ? Math.max(0, Math.min(0.5, Number(p.waccPct) / 100))
          : PEAKSHAVING_DEFAULTS.wacc);
  const tariffEscalationPct = clamp(p.tariffEscalationPct, PEAKSHAVING_DEFAULTS.tariffEscalationPct, 0, 20, false);
  const annualBessOmPct = clamp(p.annualBessOmPct, PEAKSHAVING_DEFAULTS.annualBessOmPct, 0, 15, false);
  const annualBessDegPct = clamp(p.annualBessDegPct, PEAKSHAVING_DEFAULTS.annualBessDegPct, 0, 10, false);

  const usefulKwh = shaveKw * peakHours;
  const nominalKwh = dod > 0 ? (usefulKwh / dod) : 0;
  const minInverterKw = shaveKw;
  const bessCapexBrl = nominalKwh * bessCapexPerKwhBrl;

  const annualDemandSavingsBrl = shaveKw * demandTariffBrlPerKwMonth * 12;
  const annualArbitrageKwh = usefulKwh * businessDaysPerMonth * 12;
  const annualArbitrageSavingsBrl = annualArbitrageKwh * spreadBrlPerKwh * roundTripEff;
  const annualGrossSavingsBrl = annualDemandSavingsBrl + annualArbitrageSavingsBrl;
  const annualOmCostBrl = bessCapexBrl * (annualBessOmPct / 100);
  const annualNetSavingsYear1Brl = annualGrossSavingsBrl - annualOmCostBrl;

  const simplePaybackYears =
    annualNetSavingsYear1Brl > 0 && bessCapexBrl > 0
      ? (bessCapexBrl / annualNetSavingsYear1Brl)
      : null;

  let npv10yBrl = -bessCapexBrl;
  for (let y = 1; y <= years; y++) {
    const degFactor = Math.pow(1 - annualBessDegPct / 100, y - 1);
    const escFactor = Math.pow(1 + tariffEscalationPct / 100, y - 1);
    const yearCf = (annualDemandSavingsBrl + annualArbitrageSavingsBrl * degFactor) * escFactor - annualOmCostBrl;
    npv10yBrl += yearCf / Math.pow(1 + wacc, y);
  }
  if (!Number.isFinite(npv10yBrl)) npv10yBrl = 0;

  let recommendation;
  if (npv10yBrl > 0 && simplePaybackYears !== null && simplePaybackYears <= 6) {
    recommendation = {
      verdict: 'viable',
      headline: 'Peak shaving com BESS atrativo',
      detail: 'VPL em ' + years + ' anos positivo e payback simples em até 6 anos, combinando corte de demanda na ponta e arbitragem.'
    };
  } else if (npv10yBrl > 0) {
    recommendation = {
      verdict: 'moderate',
      headline: 'Viável com retorno moderado',
      detail: 'VPL em ' + years + ' anos positivo, porém com payback acima de 6 anos; avalie renegociar o CAPEX do BESS ou priorizar o corte nos picos mais agudos.'
    };
  } else {
    recommendation = {
      verdict: 'unviable',
      headline: 'Inviável nas tarifas/CAPEX atuais',
      detail: 'VPL em ' + years + ' anos negativo ou nulo nas premissas atuais — avalie otimização da demanda contratada e deslocamento de cargas antes de investir no BESS.'
    };
  }

  return {
    peakKw,
    shavePct,
    shaveKw,
    peakHours,
    demandTariffBrlPerKwMonth,
    spreadBrlPerKwh,
    bessCapexPerKwhBrl,
    dod,
    roundTripEff,
    businessDaysPerMonth,
    years,
    wacc,
    tariffEscalationPct,
    annualBessOmPct,
    annualBessDegPct,
    usefulKwh,
    nominalKwh,
    minInverterKw,
    bessCapexBrl,
    annualDemandSavingsBrl,
    annualArbitrageKwh,
    annualArbitrageSavingsBrl,
    annualGrossSavingsBrl,
    annualOmCostBrl,
    annualNetSavingsYear1Brl,
    simplePaybackYears,
    npv10yBrl,
    recommendation
  };
}

const COMMUNITY_DEFAULTS = {
  unitMonthlyKwh: 150,
  communitySharePct: 100,
  sponsors: 5,
  avoidedCo2KgPerKwh: 0.2870,
  inventoryCo2KgPerKwh: 0.0461
};

function computeCommunitySolarImpact(params) {
  const p = params || {};
  const safeNum = (val, fallback) => {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  };
  const unitMonthlyKwh = Math.max(
    20,
    Math.min(2000, Math.round(safeNum(p.unitMonthlyKwh, COMMUNITY_DEFAULTS.unitMonthlyKwh)))
  );
  const communitySharePct = Math.max(
    0,
    Math.min(100, safeNum(p.communitySharePct, COMMUNITY_DEFAULTS.communitySharePct))
  );
  const sponsors = Math.max(
    1,
    Math.min(1000, Math.round(safeNum(p.sponsors, COMMUNITY_DEFAULTS.sponsors)))
  );
  const annualKwh = Math.max(0, safeNum(p.annualKwh, 0));
  const totalCapex = Math.max(0, safeNum(p.totalCapex, 0));
  const tariffBrlPerKwh = Math.max(0, safeNum(p.tariffBrlPerKwh, 0));
  const avoidedCo2KgPerKwh = Math.max(
    0,
    safeNum(p.avoidedCo2KgPerKwh, COMMUNITY_DEFAULTS.avoidedCo2KgPerKwh)
  );
  const inventoryCo2KgPerKwh = Math.max(
    0,
    safeNum(p.inventoryCo2KgPerKwh, COMMUNITY_DEFAULTS.inventoryCo2KgPerKwh)
  );

  const communityAnnualKwh = annualKwh * (communitySharePct / 100);
  const communityMonthlyKwh = communityAnnualKwh / 12;
  const beneficiaryUnitsExact = communityMonthlyKwh / unitMonthlyKwh;
  const beneficiaryUnitsServed = Math.floor(beneficiaryUnitsExact);

  const monthlySavingsPerUnitBrl = communityAnnualKwh <= 0
    ? 0
    : (beneficiaryUnitsServed >= 1
      ? unitMonthlyKwh * tariffBrlPerKwh
      : communityMonthlyKwh * tariffBrlPerKwh);
  const annualSavingsPerUnitBrl = monthlySavingsPerUnitBrl * 12;
  const totalCommunityAnnualSavingsBrl = communityAnnualKwh * tariffBrlPerKwh;

  const communityCapexAllocatedBrl = totalCapex * (communitySharePct / 100);
  const capexPerBeneficiaryBrl = beneficiaryUnitsServed > 0
    ? (communityCapexAllocatedBrl / beneficiaryUnitsServed)
    : null;
  const capexPerSponsorBrl = communityCapexAllocatedBrl / sponsors;
  const annualKwhPerSponsor = communityAnnualKwh / sponsors;

  const avoidedTco2Year = (communityAnnualKwh * avoidedCo2KgPerKwh) / 1000;
  const inventoryTco2Year = (communityAnnualKwh * inventoryCo2KgPerKwh) / 1000;

  const tseeNote = 'Tarifa Social B1 (Lei 12.212/2010): descontos cumulativos de 65% até 30 kWh/mês, 40% de 31–100 kWh/mês e 10% de 101–220 kWh/mês (0% acima de 220 kWh/mês); calibrar créditos da geração compartilhada (Lei 14.300/2022) à fatura efetiva.';

  return {
    unitMonthlyKwh,
    communitySharePct,
    sponsors,
    annualKwh,
    totalCapex,
    tariffBrlPerKwh,
    avoidedCo2KgPerKwh,
    inventoryCo2KgPerKwh,
    communityAnnualKwh,
    communityMonthlyKwh,
    beneficiaryUnitsExact,
    beneficiaryUnitsServed,
    monthlySavingsPerUnitBrl,
    annualSavingsPerUnitBrl,
    totalCommunityAnnualSavingsBrl,
    communityCapexAllocatedBrl,
    capexPerBeneficiaryBrl,
    capexPerSponsorBrl,
    annualKwhPerSponsor,
    avoidedTco2Year,
    inventoryTco2Year,
    tseeNote
  };
}

const PPA_DEFAULTS = {
  ppaTariffBrlPerMwh: 420,
  termYears: 15,
  ppaEscalationPct: 0.0,
  transferAtEnd: true,
  waccPct: 8.0
};

function computeCorporatePpaVsCapex(params) {
  const p = params || {};
  const safeNum = (val, fallback) => {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  };
  const ppaTariffBrlPerMwh = Math.max(
    100,
    Math.min(1200, Math.round(safeNum(p.ppaTariffBrlPerMwh, PPA_DEFAULTS.ppaTariffBrlPerMwh)))
  );
  const termYears = Math.max(
    10,
    Math.min(20, Math.round(safeNum(p.termYears, PPA_DEFAULTS.termYears)))
  );
  const ppaEscalationPct = Math.max(
    0,
    Math.min(12, safeNum(p.ppaEscalationPct, PPA_DEFAULTS.ppaEscalationPct))
  );
  const transferAtEnd = (p.transferAtEnd === undefined || p.transferAtEnd === null)
    ? PPA_DEFAULTS.transferAtEnd
    : !(p.transferAtEnd === false || p.transferAtEnd === 0 || p.transferAtEnd === '0' || String(p.transferAtEnd).toLowerCase() === 'false');

  const ownCashflow = (p.ownCashflow && Array.isArray(p.ownCashflow.years))
    ? p.ownCashflow
    : computeCashflow25y({
        annualKwh: Math.max(0, safeNum(p.annualKwh, 0)),
        tariff: Math.max(0, safeNum(p.tariff, 0.85)),
        capexBrl: Math.max(0, safeNum(p.totalCapex, 0)),
        fioBYear: p.fioBYear || '2026',
        simultaneityPct: p.simultaneityPct !== undefined ? p.simultaneityPct : 35,
        fioBSharePct: p.fioBSharePct !== undefined ? p.fioBSharePct : 28,
        degradationAnnualPct: p.degradationAnnualPct !== undefined ? p.degradationAnnualPct : DEFAULT_DEGRADATION_ANNUAL_PCT,
        waccPct: p.waccPct !== undefined ? p.waccPct : PPA_DEFAULTS.waccPct,
        omPct: p.omPct !== undefined ? p.omPct : 1.0,
        fxBrlUsd: p.fxBrlUsd !== undefined ? p.fxBrlUsd : 5.50,
        tariffEscalationPct: p.tariffEscalationPct !== undefined ? p.tariffEscalationPct : 0.0,
        invRepEnabled: Boolean(p.invRepEnabled),
        invRepYear: p.invRepYear !== undefined ? p.invRepYear : 12,
        invRepPct: p.invRepPct !== undefined ? p.invRepPct : 15
      });

  const waccPct = Math.max(
    2,
    Math.min(20, safeNum(ownCashflow && ownCashflow.waccPct, safeNum(p.waccPct, PPA_DEFAULTS.waccPct)))
  );
  const wacc = waccPct / 100;

  const ownYearsMap = new Map();
  if (Array.isArray(ownCashflow.years)) {
    ownCashflow.years.forEach((row) => {
      if (row && Number.isFinite(Number(row.year))) {
        ownYearsMap.set(Number(row.year), row);
      }
    });
  }
  const ownYear0 = ownYearsMap.get(0);
  const ownCapexBrl = ownYear0 && Number.isFinite(Number(ownYear0.cfBrl))
    ? Math.max(0, -Number(ownYear0.cfBrl))
    : Math.max(0, safeNum(p.totalCapex, 0));

  const ppaYears = [{
    year: 0,
    genKwh: 0,
    avoidedBillBrl: 0,
    costBrl: 0,
    netCashflowBrl: 0,
    cumNominalBrl: 0
  }];

  let ppaCum = 0;
  let ppaNpv25yBrl = 0;
  let pvPpaCostsBrl = 0;
  let pvPpaDeliveredMwh = 0;
  let totalPpaDeliveredMwh = 0;
  let ppaCum10yBrl = 0;
  let ppaCum15yBrl = 0;
  let ppaCum25yBrl = 0;

  let ownCumRunning = -ownCapexBrl;
  let ownCum10yBrl = ownCumRunning;
  let ownCum15yBrl = ownCumRunning;
  let ownCum25yBrl = ownCumRunning;

  for (let y = 1; y <= CASHFLOW_HORIZON_YEARS; y++) {
    const ownRow = ownYearsMap.get(y);
    const genKwh = ownRow ? Math.max(0, safeNum(ownRow.genKwh, 0)) : 0;
    const avoidedBillBrl = ownRow ? Math.max(0, safeNum(ownRow.netSavingsBrl, 0)) : 0;
    const omBrl = ownRow ? Math.max(0, safeNum(ownRow.omBrl, 0)) : 0;
    if (ownRow && Number.isFinite(Number(ownRow.cumNominalBrl))) {
      ownCumRunning = Number(ownRow.cumNominalBrl);
    }

    let netCashflowY = 0;
    let costY = 0;
    let deliveredMwhY = 0;

    if (y <= termYears) {
      const ppaRateBrlPerKwh = (ppaTariffBrlPerMwh / 1000) * Math.pow(1 + (ppaEscalationPct / 100), y - 1);
      const ppaPaymentBrl = genKwh * ppaRateBrlPerKwh;
      netCashflowY = avoidedBillBrl - ppaPaymentBrl;
      costY = ppaPaymentBrl;
      deliveredMwhY = genKwh / 1000;
    } else if (transferAtEnd) {
      netCashflowY = avoidedBillBrl - omBrl;
      costY = omBrl;
      deliveredMwhY = genKwh / 1000;
    } else {
      netCashflowY = 0;
      costY = 0;
      deliveredMwhY = 0;
    }

    const discountFactor = Math.pow(1 + wacc, y);
    ppaCum += netCashflowY;
    ppaNpv25yBrl += netCashflowY / discountFactor;
    pvPpaCostsBrl += costY / discountFactor;
    pvPpaDeliveredMwh += deliveredMwhY / discountFactor;
    totalPpaDeliveredMwh += deliveredMwhY;

    if (y === 10) {
      ppaCum10yBrl = ppaCum;
      ownCum10yBrl = ownCumRunning;
    }
    if (y === 15) {
      ppaCum15yBrl = ppaCum;
      ownCum15yBrl = ownCumRunning;
    }
    if (y === 25) {
      ppaCum25yBrl = ppaCum;
      ownCum25yBrl = ownCumRunning;
    }

    ppaYears.push({
      year: y,
      genKwh,
      avoidedBillBrl,
      costBrl: costY,
      netCashflowBrl: netCashflowY,
      cumNominalBrl: ppaCum
    });
  }

  const ownNpv25yBrl = Number.isFinite(Number(ownCashflow && ownCashflow.npv25yBrl))
    ? Number(ownCashflow.npv25yBrl)
    : 0;
  const ownLcoeBrlMwh = (ownCashflow && ownCashflow.lcoeBrlMwh !== null && ownCashflow.lcoeBrlMwh !== undefined && Number.isFinite(Number(ownCashflow.lcoeBrlMwh)))
    ? Number(ownCashflow.lcoeBrlMwh)
    : null;
  const ppaLcoePerMwh = pvPpaDeliveredMwh > 0
    ? (pvPpaCostsBrl / pvPpaDeliveredMwh)
    : null;

  const npvDeltaBrl = ownNpv25yBrl - ppaNpv25yBrl;
  let recommendationKey = 'tie';
  let recommendationTitle = 'Empate financeiro em VPL';
  let recommendationText = '';

  const fmtBrlLocal = (v) => {
    const abs = Math.abs(Number(v) || 0);
    return (v < 0 ? '-R$ ' : 'R$ ') + abs.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  };

  if (ppaNpv25yBrl <= 0 && ownNpv25yBrl <= 0) {
    recommendationKey = 'low_attractiveness';
    recommendationTitle = 'Baixa atratividade na tarifa atual';
    recommendationText = 'Tanto a Usina Própria (VPL ' + fmtBrlLocal(ownNpv25yBrl) +
      ') quanto o PPA/Leasing (VPL ' + fmtBrlLocal(ppaNpv25yBrl) +
      ') apresentam VPL não positivo nas premissas atuais; revise a tarifa da distribuidora, o CAPEX ou a tarifa PPA contratada.';
  } else if (ownNpv25yBrl > ppaNpv25yBrl + 100) {
    recommendationKey = 'own_capex';
    recommendationTitle = 'Usina Própria (CAPEX)';
    recommendationText = 'Usina Própria entrega o maior VPL em 25 anos (+' + fmtBrlLocal(npvDeltaBrl) +
      ' sobre o PPA) para empresas com capital disponível. O PPA/Leasing preserva 100% do CAPEX inicial (' +
      fmtBrlLocal(ownCapexBrl) + ') com VPL de ' + fmtBrlLocal(ppaNpv25yBrl) + '.';
  } else if (ppaNpv25yBrl > ownNpv25yBrl + 100) {
    recommendationKey = 'ppa_leasing';
    recommendationTitle = 'PPA Corporativo / Leasing (0 CAPEX)';
    recommendationText = 'PPA Corporativo / Leasing supera a Usina Própria em VPL em 25 anos (+' +
      fmtBrlLocal(Math.abs(npvDeltaBrl)) + ') preservando 100% do CAPEX inicial (' + fmtBrlLocal(ownCapexBrl) +
      ') e transferindo O&M ao fornecedor durante os ' + termYears + ' anos de contrato.';
  } else {
    recommendationKey = 'tie';
    recommendationTitle = 'Empate financeiro em VPL';
    recommendationText = 'Empate financeiro em VPL em 25 anos (diferença <= R$ 100): o PPA/Leasing vence em liquidez e preservação de caixa (0 CAPEX), enquanto a Usina Própria vence em controle direto do ativo desde o Ano 0.';
  }

  return {
    ppaTariffBrlPerMwh,
    termYears,
    ppaEscalationPct,
    transferAtEnd,
    waccPct,
    ownCapexBrl,
    ppaCapexBrl: 0,
    ownCum10yBrl,
    ownCum15yBrl,
    ownCum25yBrl,
    ppaCum10yBrl,
    ppaCum15yBrl,
    ppaCum25yBrl,
    ownNpv25yBrl,
    ppaNpv25yBrl,
    npvDeltaBrl,
    ownLcoeBrlMwh,
    ppaLcoePerMwh,
    totalPpaDeliveredMwh,
    recommendationKey,
    recommendationTitle,
    recommendationText,
    ppaYears
  };
}

const OM_SLA_DEFAULTS = {
  insurancePct: 0.75,
  slaPct: 98.5,
  downtimeDays: 10,
  omPct: 1.0
};

function computeInsuranceAndOmSla(params) {
  const p = params && typeof params === 'object' ? params : {};
  const safeNum = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const cf = p.cashflow25y && typeof p.cashflow25y === 'object' ? p.cashflow25y : null;
  const cfYears = cf && Array.isArray(cf.years) ? cf.years : [];

  const cfCapex = (cfYears[0] && Number.isFinite(Number(cfYears[0].cfBrl)))
    ? Math.max(0, -Number(cfYears[0].cfBrl))
    : 0;
  const totalCapex = Math.max(0, safeNum(p.totalCapex !== undefined ? p.totalCapex : cfCapex, 0));

  const annualKwh = Math.max(0, safeNum(p.annualKwh, 0));
  const tariffBrlPerKwh = Math.max(0, safeNum(p.tariffBrlPerKwh, 0));
  const fallbackYear1 = (cfYears[1] && Number.isFinite(Number(cfYears[1].netSavingsBrl)))
    ? Math.max(0, Number(cfYears[1].netSavingsBrl))
    : (annualKwh * tariffBrlPerKwh);
  const year1GrossSavingsBrl = Math.max(
    0,
    safeNum(p.year1GrossSavingsBrl !== undefined ? p.year1GrossSavingsBrl : fallbackYear1, 0)
  );

  let cfSum25y = 0;
  if (cfYears.length > 1) {
    for (let i = 1; i < cfYears.length; i++) {
      const y = cfYears[i];
      if (y && Number.isFinite(Number(y.netSavingsBrl))) {
        cfSum25y += Math.max(0, Number(y.netSavingsBrl));
      }
    }
  }
  const fallbackTotal25y = cfYears.length > 1 ? cfSum25y : (year1GrossSavingsBrl * 25);
  const totalGrossSavings25yBrl = Math.max(
    0,
    safeNum(p.totalGrossSavings25yBrl !== undefined ? p.totalGrossSavings25yBrl : fallbackTotal25y, 0)
  );
  const npv25yBrl = (cf && Number.isFinite(Number(cf.npv25yBrl))) ? Number(cf.npv25yBrl) : null;

  const insurancePct = Math.max(0, Math.min(5, safeNum(p.insurancePct, OM_SLA_DEFAULTS.insurancePct)));
  const slaPct = Math.max(80, Math.min(100, safeNum(p.slaPct, OM_SLA_DEFAULTS.slaPct)));
  const downtimeDays = Math.max(0, Math.min(180, Math.round(safeNum(p.downtimeDays, OM_SLA_DEFAULTS.downtimeDays))));
  const omPct = Math.max(0, Math.min(5, safeNum(p.omPct, OM_SLA_DEFAULTS.omPct)));

  const unavailabilityFloorFrac = Math.max(0, (100 - slaPct) / 100);
  const revenuePerDayBrl = year1GrossSavingsBrl / 365;
  const simulatedDowntimeLossBrl = revenuePerDayBrl * downtimeDays;
  const slaAllowedDowntimeDaysPerYear = 365 * unavailabilityFloorFrac;
  const slaAnnualExposureBrl = year1GrossSavingsBrl * unavailabilityFloorFrac;
  const onePctUnavailability25yBrl = totalGrossSavings25yBrl * 0.01;
  const slaUnavailability25yBrl = totalGrossSavings25yBrl * unavailabilityFloorFrac;

  const annualInsuranceCostBrl = totalCapex * (insurancePct / 100);
  const annualOmCostBrl = totalCapex * (omPct / 100);
  const annualProtectionTotalBrl = annualInsuranceCostBrl + annualOmCostBrl;
  const protection25yTotalBrl = annualProtectionTotalBrl * 25;

  const breakevenDaysPerYear = revenuePerDayBrl > 0 ? (annualProtectionTotalBrl / revenuePerDayBrl) : null;
  const breakevenAvailabilityGainPct = year1GrossSavingsBrl > 0 ? ((annualProtectionTotalBrl / year1GrossSavingsBrl) * 100) : null;
  const insuranceOnlyBreakevenDays = revenuePerDayBrl > 0 ? (annualInsuranceCostBrl / revenuePerDayBrl) : null;
  const netProtectionVsDowntimeBrl = simulatedDowntimeLossBrl - annualProtectionTotalBrl;

  let recommendationKey;
  let recommendationTitle;
  let recommendationText;

  if (revenuePerDayBrl <= 0) {
    recommendationKey = 'no-generation';
    recommendationTitle = 'Sem geração ativa para precificar parada';
    recommendationText =
      'Configure uma usina com geração anual e tarifa positivas para dimensionar o custo de parada (R$/dia), a exposição ao SLA e o breakeven de Seguro + O&M.';
  } else if (annualProtectionTotalBrl <= 0) {
    recommendationKey = 'unprotected';
    recommendationTitle = 'Sem verba alocada para Seguro / O&M';
    recommendationText =
      'Com taxas de Seguro FV e O&M zeradas, uma parada simulada de ' + fmtInt(downtimeDays) +
      ' dias gera perda de ' + fmtBrl(simulatedDowntimeLossBrl) + ' (' + fmtBrl(revenuePerDayBrl) +
      '/dia). Defina percentuais de referência para calcular o breakeven de proteção.';
  } else if (breakevenDaysPerYear <= 15) {
    recommendationKey = 'high-value';
    recommendationTitle = 'Alta relação custo-benefício (O&M + Seguro)';
    recommendationText =
      'O pacote anual (' + fmtBrl(annualProtectionTotalBrl) + '/ano) se paga evitando apenas ' +
      fmtDec(breakevenDaysPerYear, 1) + ' dias/ano de parada (' + fmtDec(breakevenAvailabilityGainPct, 2) +
      '% de disponibilidade). ' +
      (simulatedDowntimeLossBrl >= annualProtectionTotalBrl
        ? 'A parada simulada de ' + fmtInt(downtimeDays) + ' dias (' + fmtBrl(simulatedDowntimeLossBrl) + ') já supera o custo anual de proteção.'
        : 'Cada 1% de indisponibilidade custa ' + fmtBrl(onePctUnavailability25yBrl) + ' em 25 anos.');
  } else if (breakevenDaysPerYear <= 30) {
    recommendationKey = 'balanced';
    recommendationTitle = 'Proteção equilibrada — negociar franquia e SLA';
    recommendationText =
      'O pacote anual (' + fmtBrl(annualProtectionTotalBrl) + '/ano) exige evitar ' +
      fmtDec(breakevenDaysPerYear, 1) + ' dias/ano (' + fmtDec(breakevenAvailabilityGainPct, 2) +
      '% de disponibilidade) para se pagar. ' +
      (simulatedDowntimeLossBrl >= annualProtectionTotalBrl
        ? 'Na parada simulada de ' + fmtInt(downtimeDays) + ' dias (' + fmtBrl(simulatedDowntimeLossBrl) + '), a proteção já se compensa no próprio ano.'
        : 'Negocie cláusula de SLA mínimo (' + fmtDec(slaPct, 1) + '%) e franquia compatível com o perfil de risco.');
  } else {
    recommendationKey = 'optimize-cost';
    recommendationTitle = 'Otimizar escopo de O&M, franquia e SLA';
    recommendationText =
      'O breakeven de ' + fmtDec(breakevenDaysPerYear, 1) + ' dias/ano (' +
      fmtDec(breakevenAvailabilityGainPct, 2) + '% de disponibilidade) está elevado frente à receita diária (' +
      fmtBrl(revenuePerDayBrl) + '/dia). Avalie franquia do seguro e escopo preventivo para reduzir o custo anual.';
  }

  return {
    totalCapex,
    year1GrossSavingsBrl,
    totalGrossSavings25yBrl,
    npv25yBrl,
    insurancePct,
    slaPct,
    downtimeDays,
    omPct,
    revenuePerDayBrl,
    simulatedDowntimeLossBrl,
    slaAllowedDowntimeDaysPerYear,
    slaAnnualExposureBrl,
    onePctUnavailability25yBrl,
    slaUnavailability25yBrl,
    annualInsuranceCostBrl,
    annualOmCostBrl,
    annualProtectionTotalBrl,
    protection25yTotalBrl,
    breakevenDaysPerYear,
    breakevenAvailabilityGainPct,
    insuranceOnlyBreakevenDays,
    netProtectionVsDowntimeBrl,
    recommendationKey,
    recommendationTitle,
    recommendationText
  };
}

const CURTAILMENT_DEFAULTS = {
  exportLimitPct: 50,
  monthlyCutPct: 10,
  selfConsumptionPct: 45,
  dod: 0.85
};

function computeCurtailmentAndZeroGrid(params) {
  const p = params && typeof params === 'object' ? params : {};
  const safeNum = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };

  const exportLimitPct = Math.max(0, Math.min(100, Math.round(safeNum(p.exportLimitPct, CURTAILMENT_DEFAULTS.exportLimitPct))));
  const monthlyCutPct = Math.max(0, Math.min(50, Math.round(safeNum(p.monthlyCutPct, CURTAILMENT_DEFAULTS.monthlyCutPct))));
  const selfConsumptionPct = Math.max(20, Math.min(95, Math.round(safeNum(p.selfConsumptionPct, CURTAILMENT_DEFAULTS.selfConsumptionPct))));
  const dod = Math.max(0.5, Math.min(0.98, safeNum(p.dod, CURTAILMENT_DEFAULTS.dod)));

  const baseParamsIn = p.cashflowBaseParams && typeof p.cashflowBaseParams === 'object' ? p.cashflowBaseParams : {};
  const annualKwh = Math.max(0, safeNum(p.annualKwh !== undefined ? p.annualKwh : baseParamsIn.annualKwh, 0));
  const tariffBrlPerKwh = Math.max(0, safeNum(p.tariffBrlPerKwh !== undefined ? p.tariffBrlPerKwh : baseParamsIn.tariff, 0.85));

  const baseCfInput = p.baseCashflow && typeof p.baseCashflow === 'object' ? p.baseCashflow : null;
  const cfCapexFromBase = (baseCfInput && Array.isArray(baseCfInput.years) && baseCfInput.years[0] && Number.isFinite(Number(baseCfInput.years[0].cfBrl)))
    ? Math.max(0, -Number(baseCfInput.years[0].cfBrl))
    : 0;
  const capexBrl = Math.max(
    0,
    safeNum(
      p.totalCapex !== undefined
        ? p.totalCapex
        : (baseParamsIn.capexBrl !== undefined ? baseParamsIn.capexBrl : cfCapexFromBase),
      0
    )
  );

  const selfConsShare = selfConsumptionPct / 100;
  const selfConsumedKwh = annualKwh * selfConsShare;
  const surplusKwh = Math.max(0, annualKwh - selfConsumedKwh);

  const exportCapShare = exportLimitPct / 100;
  const exportedBeforeCutKwh = surplusKwh * exportCapShare;
  const curtailedByExportLimitKwh = Math.max(0, surplusKwh - exportedBeforeCutKwh);

  const usableBeforeMonthlyCutKwh = selfConsumedKwh + exportedBeforeCutKwh;
  const curtailedByMonthlyCutKwh = usableBeforeMonthlyCutKwh * (monthlyCutPct / 100);

  const curtailedAnnualKwh = curtailedByExportLimitKwh + curtailedByMonthlyCutKwh;
  const effectiveAnnualKwh = Math.max(0, annualKwh - curtailedAnnualKwh);
  const curtailedPctOfGen = annualKwh > 0 ? Math.min(100, (curtailedAnnualKwh / annualKwh) * 100) : 0;
  const effectiveSelfConsPct = effectiveAnnualKwh > 0
    ? Math.min(100, ((selfConsumedKwh * (1 - monthlyCutPct / 100)) / effectiveAnnualKwh) * 100)
    : 0;

  const cfCommon = {
    tariff: tariffBrlPerKwh,
    capexBrl,
    fioBYear: baseParamsIn.fioBYear || '2026',
    fioBSharePct: baseParamsIn.fioBSharePct != null ? baseParamsIn.fioBSharePct : 28,
    degradationAnnualPct: baseParamsIn.degradationAnnualPct != null
      ? baseParamsIn.degradationAnnualPct
      : (baseCfInput && baseCfInput.degradationAnnualPct != null ? baseCfInput.degradationAnnualPct : DEFAULT_DEGRADATION_ANNUAL_PCT),
    waccPct: baseParamsIn.waccPct != null
      ? baseParamsIn.waccPct
      : (baseCfInput && baseCfInput.waccPct != null ? baseCfInput.waccPct : 8.0),
    omPct: baseParamsIn.omPct != null
      ? baseParamsIn.omPct
      : (baseCfInput && baseCfInput.omPct != null ? baseCfInput.omPct : 1.0),
    fxBrlUsd: baseParamsIn.fxBrlUsd != null
      ? baseParamsIn.fxBrlUsd
      : (baseCfInput && baseCfInput.fxBrlUsd != null ? baseCfInput.fxBrlUsd : 5.50),
    tariffEscalationPct: baseParamsIn.tariffEscalationPct != null
      ? baseParamsIn.tariffEscalationPct
      : (baseCfInput && baseCfInput.tariffEscalationPct != null ? baseCfInput.tariffEscalationPct : 0.0),
    invRepEnabled: baseParamsIn.invRepEnabled != null
      ? Boolean(baseParamsIn.invRepEnabled)
      : Boolean(baseCfInput && baseCfInput.invRepEnabled),
    invRepYear: baseParamsIn.invRepYear != null
      ? baseParamsIn.invRepYear
      : (baseCfInput && baseCfInput.invRepYear != null ? baseCfInput.invRepYear : 12),
    invRepPct: baseParamsIn.invRepPct != null
      ? baseParamsIn.invRepPct
      : (baseCfInput && baseCfInput.invRepPct != null ? baseCfInput.invRepPct : 15),
    horizonYears: baseParamsIn.horizonYears != null
      ? baseParamsIn.horizonYears
      : (baseCfInput && baseCfInput.horizonYears != null ? baseCfInput.horizonYears : CASHFLOW_HORIZON_YEARS)
  };

  const baseCashflow = computeCashflow25y({
    ...cfCommon,
    annualKwh,
    simultaneityPct: selfConsumptionPct
  });
  const curtailedCashflow = curtailedAnnualKwh <= 0
    ? baseCashflow
    : computeCashflow25y({
        ...cfCommon,
        annualKwh: effectiveAnnualKwh,
        simultaneityPct: effectiveSelfConsPct
      });

  const baseYear1SavingsBrl = (baseCashflow.years && baseCashflow.years[1] && Number.isFinite(Number(baseCashflow.years[1].netSavingsBrl)))
    ? Math.max(0, Number(baseCashflow.years[1].netSavingsBrl))
    : 0;
  const curtailedYear1SavingsBrl = (curtailedCashflow.years && curtailedCashflow.years[1] && Number.isFinite(Number(curtailedCashflow.years[1].netSavingsBrl)))
    ? Math.max(0, Number(curtailedCashflow.years[1].netSavingsBrl))
    : 0;
  const annualFinancialLossBrl = Math.max(0, baseYear1SavingsBrl - curtailedYear1SavingsBrl);

  const baseNpv25yBrl = Number.isFinite(Number(baseCashflow.npv25yBrl)) ? Number(baseCashflow.npv25yBrl) : 0;
  const curtailedNpv25yBrl = Number.isFinite(Number(curtailedCashflow.npv25yBrl)) ? Number(curtailedCashflow.npv25yBrl) : 0;
  const npvDelta25yBrl = curtailedAnnualKwh <= 0 ? 0 : Math.min(0, curtailedNpv25yBrl - baseNpv25yBrl);

  const basePaybackYears = (baseCashflow.nominalPaybackYears != null && Number.isFinite(Number(baseCashflow.nominalPaybackYears)))
    ? Number(baseCashflow.nominalPaybackYears)
    : null;
  const curtailedPaybackYears = (curtailedCashflow.nominalPaybackYears != null && Number.isFinite(Number(curtailedCashflow.nominalPaybackYears)))
    ? Number(curtailedCashflow.nominalPaybackYears)
    : null;
  const paybackDelayYears = (basePaybackYears !== null && curtailedPaybackYears !== null)
    ? Math.max(0, curtailedPaybackYears - basePaybackYears)
    : null;

  const dailyCurtailedKwh = curtailedAnnualKwh / 365;
  const bessUsefulKwh = dailyCurtailedKwh;
  const bessNominalKwh = dailyCurtailedKwh / dod;

  let modeKey;
  let modeLabel;
  if (exportLimitPct === 0) {
    modeKey = 'zero-grid';
    modeLabel = 'Zero-Grid (0% injeção)';
  } else if (exportLimitPct < 100) {
    modeKey = 'limited-export';
    modeLabel = 'Injeção limitada (' + fmtInt(exportLimitPct) + '% CA)';
  } else if (monthlyCutPct > 0) {
    modeKey = 'free-export-curtailment';
    modeLabel = 'Injeção livre + curtailment ' + fmtInt(monthlyCutPct) + '%';
  } else {
    modeKey = 'unrestricted';
    modeLabel = 'Sem restrição de fluxo';
  }

  let recommendationKey;
  let recommendationTitle;
  let recommendationText;
  if (annualKwh <= 0) {
    recommendationKey = 'no-generation';
    recommendationTitle = 'Sem geração ativa para avaliar curtailment';
    recommendationText =
      'Configure uma usina com geração anual positiva para dimensionar perdas por inversão de fluxo, impacto no VPL/Payback em 25 anos e o BESS necessário.';
  } else if (curtailedPctOfGen <= 0) {
    recommendationKey = 'no-curtailment';
    recommendationTitle = 'Sem perdas por inversão de fluxo';
    recommendationText =
      'Com injeção liberada (100% CA) e corte mensal zerado, 100% da geração estimada (' + fmtInt(annualKwh) +
      ' kWh/ano) é aproveitada sem impacto no VPL ou payback.';
  } else if (curtailedPctOfGen <= 10) {
    recommendationKey = 'moderate';
    recommendationTitle = 'Impacto moderado — otimizar deslocamento de cargas diurnas';
    recommendationText =
      'O corte estimado de ' + fmtDec(curtailedPctOfGen, 1) + '% (' + fmtInt(curtailedAnnualKwh) +
      ' kWh/ano; ' + fmtBrl(annualFinancialLossBrl) + '/ano) pode ser mitigado priorizando cargas diurnas (climatização, bombeamento, recarga EV) antes de investir em baterias.';
  } else {
    recommendationKey = 'relevant';
    recommendationTitle = 'Impacto relevante — considerar BESS ou redimensionamento (REN 1000/1059 Art. 73)';
    recommendationText =
      'O corte de ' + fmtDec(curtailedPctOfGen, 1) + '% (' + fmtInt(curtailedAnnualKwh) +
      ' kWh/ano; ' + fmtBrl(annualFinancialLossBrl) + '/ano; ΔVPL ' + fmtBrl(npvDelta25yBrl) +
      ') justifica avaliar um BESS de ~' + fmtDec(bessNominalKwh, 1) +
      ' kWh nominais (DoD ' + fmtInt(dod * 100) + '%) ou redimensionamento/Zero-Grid conforme alternativas da ANEEL REN 1000/2021 Art. 73 e REN 1059/2023.';
  }

  return {
    exportLimitPct,
    monthlyCutPct,
    selfConsumptionPct,
    dod,
    annualKwh,
    selfConsumedKwh,
    surplusKwh,
    exportedBeforeCutKwh,
    curtailedByExportLimitKwh,
    curtailedByMonthlyCutKwh,
    curtailedAnnualKwh,
    effectiveAnnualKwh,
    curtailedPctOfGen,
    effectiveSelfConsPct,
    baseYear1SavingsBrl,
    curtailedYear1SavingsBrl,
    annualFinancialLossBrl,
    baseNpv25yBrl,
    curtailedNpv25yBrl,
    npvDelta25yBrl,
    basePaybackYears,
    curtailedPaybackYears,
    paybackDelayYears,
    dailyCurtailedKwh,
    bessUsefulKwh,
    bessNominalKwh,
    modeKey,
    modeLabel,
    recommendationKey,
    recommendationTitle,
    recommendationText
  };
}

const B2B_TAX_DEFAULTS = {
  regime: 'lucro_real',
  taxRatePct: 34,
  depYears: 10,
  icmsMode: 'exempt'
};

const B2B_TAX_ICMS_MODES = {
  exempt: {
    id: 'exempt',
    haircutPct: 0,
    label: 'Isento (Convênio ICMS 16/15)'
  },
  partial_tusd: {
    id: 'partial_tusd',
    haircutPct: 10,
    label: 'ICMS parcial sobre TUSD/Fio B (10%)'
  },
  full_icms: {
    id: 'full_icms',
    haircutPct: 18,
    label: 'ICMS integral sobre economia (18%)'
  }
};

function computeB2bAfterTaxCashflow(params) {
  const p = params && typeof params === 'object' ? params : {};
  const safeNum = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };

  const regime = String(p.regime || '').toLowerCase() === 'simples_presumido'
    ? 'simples_presumido'
    : B2B_TAX_DEFAULTS.regime;
  const taxRatePct = Math.max(0, Math.min(40, safeNum(p.taxRatePct, B2B_TAX_DEFAULTS.taxRatePct)));
  const depYears = Math.max(5, Math.min(25, Math.round(safeNum(p.depYears, B2B_TAX_DEFAULTS.depYears))));
  const icmsKey = String(p.icmsMode || '').toLowerCase();
  const icmsInfo = B2B_TAX_ICMS_MODES[icmsKey] || B2B_TAX_ICMS_MODES[B2B_TAX_DEFAULTS.icmsMode];
  const icmsMode = icmsInfo.id;
  const icmsHaircutPct = icmsInfo.haircutPct;

  let baseCashflow = (p.baseCashflow && Array.isArray(p.baseCashflow.years) && p.baseCashflow.years.length >= 2)
    ? p.baseCashflow
    : null;

  const baseParamsIn = p.cashflowBaseParams && typeof p.cashflowBaseParams === 'object'
    ? p.cashflowBaseParams
    : {};

  const annualKwh = Math.max(0, safeNum(p.annualKwh, safeNum(baseParamsIn.annualKwh, 0)));
  const explicitCapex = p.totalCapex !== undefined
    ? p.totalCapex
    : (p.capexBrl !== undefined ? p.capexBrl : baseParamsIn.capexBrl);

  if (!baseCashflow) {
    baseCashflow = computeCashflow25y({
      annualKwh,
      tariff: Math.max(0, safeNum(p.tariffBrlPerKwh, safeNum(baseParamsIn.tariff, 0.85))),
      capexBrl: Math.max(0, safeNum(explicitCapex, 0)),
      fioBYear: baseParamsIn.fioBYear != null ? baseParamsIn.fioBYear : '2026',
      simultaneityPct: baseParamsIn.simultaneityPct != null ? baseParamsIn.simultaneityPct : 35,
      fioBSharePct: baseParamsIn.fioBSharePct != null ? baseParamsIn.fioBSharePct : 28,
      degradationAnnualPct: baseParamsIn.degradationAnnualPct != null ? baseParamsIn.degradationAnnualPct : DEFAULT_DEGRADATION_ANNUAL_PCT,
      waccPct: p.waccPct != null ? safeNum(p.waccPct, 8.0) : (baseParamsIn.waccPct != null ? baseParamsIn.waccPct : 8.0),
      omPct: baseParamsIn.omPct != null ? baseParamsIn.omPct : 1.0,
      fxBrlUsd: baseParamsIn.fxBrlUsd != null ? baseParamsIn.fxBrlUsd : 5.50,
      tariffEscalationPct: baseParamsIn.tariffEscalationPct != null ? baseParamsIn.tariffEscalationPct : 0.0,
      invRepEnabled: Boolean(baseParamsIn.invRepEnabled),
      invRepYear: baseParamsIn.invRepYear != null ? baseParamsIn.invRepYear : 12,
      invRepPct: baseParamsIn.invRepPct != null ? baseParamsIn.invRepPct : 15,
      horizonYears: baseParamsIn.horizonYears != null ? baseParamsIn.horizonYears : CASHFLOW_HORIZON_YEARS
    });
  }

  const inferredCapex = (baseCashflow.years[0] && Number.isFinite(Number(baseCashflow.years[0].cfBrl)))
    ? Math.max(0, -Number(baseCashflow.years[0].cfBrl))
    : 0;
  const totalCapex = explicitCapex !== undefined
    ? Math.max(0, safeNum(explicitCapex, inferredCapex))
    : inferredCapex;

  const waccPct = Math.max(0, safeNum(p.waccPct, safeNum(baseCashflow.waccPct, 8.0)));
  const wacc = waccPct / 100;
  const horizonYears = Math.max(1, Math.round(safeNum(baseCashflow.horizonYears, baseCashflow.years.length - 1 || CASHFLOW_HORIZON_YEARS)));
  const isLucroReal = regime === 'lucro_real';
  const effectiveTaxRate = isLucroReal ? (taxRatePct / 100) : 0;

  const years = [];
  const preTaxFlows = [-totalCapex];
  const afterTaxFlows = [-totalCapex];

  let cumPreTaxNominal = -totalCapex;
  let cumAfterTaxNominal = -totalCapex;
  let cumAfterTaxDiscounted = -totalCapex;
  let pvAfterTaxNetCfBrl = 0;

  let totalDepreciation25yBrl = 0;
  let totalTaxShield25yBrl = 0;
  let totalIrpjCsllOnSavings25yBrl = 0;
  let totalIcmsLoss25yBrl = 0;

  years.push({
    year: 0,
    preTaxCfBrl: -totalCapex,
    afterTaxCfBrl: -totalCapex,
    cfBrl: -totalCapex,
    depreciationBrl: 0,
    taxShieldBrl: 0,
    irpjCsllBrl: 0,
    icmsLossBrl: 0,
    cumPreTaxNominalBrl: cumPreTaxNominal,
    cumNominalBrl: cumAfterTaxNominal,
    cumDiscountedBrl: cumAfterTaxDiscounted
  });

  for (let y = 1; y <= horizonYears; y++) {
    const row = baseCashflow.years[y] || {};
    const preTaxNetY = Number.isFinite(Number(row.cfBrl)) ? Number(row.cfBrl) : 0;
    const grossSavingsY = Number.isFinite(Number(row.netSavingsBrl))
      ? Math.max(0, Number(row.netSavingsBrl))
      : Math.max(0, preTaxNetY);

    const icmsLossY = grossSavingsY * (icmsHaircutPct / 100);
    const operatingCashAfterIcmsY = preTaxNetY - icmsLossY;

    let depreciationY = 0;
    let taxShieldY = 0;
    let taxOnOperatingY = 0;
    let afterTaxCashflowY = operatingCashAfterIcmsY;

    if (isLucroReal && effectiveTaxRate > 0) {
      depreciationY = (y <= depYears && totalCapex > 0) ? (totalCapex / depYears) : 0;
      taxShieldY = depreciationY * effectiveTaxRate;
      taxOnOperatingY = Math.max(0, operatingCashAfterIcmsY) * effectiveTaxRate;
      afterTaxCashflowY = operatingCashAfterIcmsY - taxOnOperatingY + taxShieldY;
    }

    const discountFactor = Math.pow(1 + wacc, y);
    const discountedAfterTaxY = afterTaxCashflowY / discountFactor;

    cumPreTaxNominal += preTaxNetY;
    cumAfterTaxNominal += afterTaxCashflowY;
    cumAfterTaxDiscounted += discountedAfterTaxY;
    pvAfterTaxNetCfBrl += discountedAfterTaxY;

    totalDepreciation25yBrl += depreciationY;
    totalTaxShield25yBrl += taxShieldY;
    totalIrpjCsllOnSavings25yBrl += taxOnOperatingY;
    totalIcmsLoss25yBrl += icmsLossY;

    preTaxFlows.push(preTaxNetY);
    afterTaxFlows.push(afterTaxCashflowY);

    years.push({
      year: y,
      preTaxCfBrl: preTaxNetY,
      afterTaxCfBrl: afterTaxCashflowY,
      cfBrl: afterTaxCashflowY,
      depreciationBrl: depreciationY,
      taxShieldBrl: taxShieldY,
      irpjCsllBrl: taxOnOperatingY,
      icmsLossBrl: icmsLossY,
      cumPreTaxNominalBrl: cumPreTaxNominal,
      cumNominalBrl: cumAfterTaxNominal,
      cumDiscountedBrl: cumAfterTaxDiscounted
    });
  }

  const preTaxNpvBrl = Number.isFinite(Number(baseCashflow.npv25yBrl)) ? Number(baseCashflow.npv25yBrl) : 0;
  const afterTaxNpvBrl = -totalCapex + pvAfterTaxNetCfBrl;
  const npvDeltaBrl = afterTaxNpvBrl - preTaxNpvBrl;

  const preTaxIrrPct = computeIrrPct(preTaxFlows);
  const afterTaxIrrPct = computeIrrPct(afterTaxFlows);
  const irrDeltaPct = (preTaxIrrPct !== null && afterTaxIrrPct !== null)
    ? (afterTaxIrrPct - preTaxIrrPct)
    : null;

  const preTaxPaybackYears = (totalCapex > 0 && Number.isFinite(Number(baseCashflow.nominalPaybackYears)))
    ? Number(baseCashflow.nominalPaybackYears)
    : null;
  const afterTaxPaybackYears = totalCapex > 0
    ? computeSustainedPayback(years, 'cumNominalBrl')
    : null;
  const afterTaxDiscountedPaybackYears = totalCapex > 0
    ? computeSustainedPayback(years, 'cumDiscountedBrl')
    : null;
  const paybackDeltaYears = (preTaxPaybackYears !== null && afterTaxPaybackYears !== null)
    ? (afterTaxPaybackYears - preTaxPaybackYears)
    : null;

  const preTaxCumulativeCash25yBrl = Number.isFinite(Number(baseCashflow.cumulativeNetCash25yBrl))
    ? Number(baseCashflow.cumulativeNetCash25yBrl)
    : cumPreTaxNominal;
  const afterTaxCumulativeCash25yBrl = cumAfterTaxNominal;
  const cumulativeCashDeltaBrl = afterTaxCumulativeCash25yBrl - preTaxCumulativeCash25yBrl;

  const regimeLabel = isLucroReal ? 'Lucro Real' : 'Simples / Lucro Presumido';
  const annualDepreciationBrl = (isLucroReal && effectiveTaxRate > 0 && totalCapex > 0)
    ? (totalCapex / depYears)
    : 0;
  const annualTaxShieldBrl = annualDepreciationBrl * effectiveTaxRate;

  return {
    regime,
    regimeLabel,
    taxRatePct,
    depYears,
    icmsMode,
    icmsModeLabel: icmsInfo.label,
    icmsHaircutPct,
    horizonYears,
    waccPct,
    totalCapex,
    annualDepreciationBrl,
    annualTaxShieldBrl,
    totalDepreciation25yBrl,
    totalTaxShield25yBrl,
    totalIrpjCsllOnSavings25yBrl,
    totalIcmsLoss25yBrl,
    preTaxNpvBrl,
    afterTaxNpvBrl,
    npvDeltaBrl,
    preTaxIrrPct,
    afterTaxIrrPct,
    irrDeltaPct,
    preTaxPaybackYears,
    afterTaxPaybackYears,
    afterTaxDiscountedPaybackYears,
    paybackDeltaYears,
    preTaxCumulativeCash25yBrl,
    afterTaxCumulativeCash25yBrl,
    cumulativeCashDeltaBrl,
    years
  };
}

const HVAC_DC_DEFAULTS = {
  itKw: 10,
  pue: 1.60,
  hvacTr: 20,
  cop: 3.2,
  dayHours: 8
};

const HVAC_TR_TO_BTUH = 12000;
const HVAC_TR_TO_KW_THERMAL = 3.517;
const HVAC_FALLBACK_SPECIFIC_YIELD = 1480;

function computeHvacAndDataCenterSolar(params) {
  const p = params || {};
  const safeNum = (v, fb) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fb;
  };

  const itKw = Math.max(0, Math.min(10000, safeNum(p.itKw, HVAC_DC_DEFAULTS.itKw)));
  const pue = Math.max(1.05, Math.min(3.5, safeNum(p.pue, HVAC_DC_DEFAULTS.pue)));
  const hvacTr = Math.max(0, Math.min(5000, safeNum(p.hvacTr, HVAC_DC_DEFAULTS.hvacTr)));
  const cop = Math.max(1.5, Math.min(6.5, safeNum(p.cop, HVAC_DC_DEFAULTS.cop)));
  const dayHours = Math.max(1, Math.min(16, safeNum(p.dayHours, HVAC_DC_DEFAULTS.dayHours)));

  const btuh = hvacTr * HVAC_TR_TO_BTUH;
  const hvacThermalKw = hvacTr * HVAC_TR_TO_KW_THERMAL;
  const hvacElectricKw = hvacThermalKw / cop;

  const dcTotalKw = itKw * pue;
  const dcOverheadKw = Math.max(0, dcTotalKw - itKw);
  const totalElectricKw = dcTotalKw + hvacElectricKw;

  const dcMonthlyKwh = dcTotalKw * dayHours * 30;
  const hvacMonthlyKwh = hvacElectricKw * dayHours * 30;
  const coincidentMonthlyKwh = totalElectricKw * dayHours * 30;
  const coincidentAnnualKwh = coincidentMonthlyKwh * 12;

  const pvAnnualKwh = Math.max(0, safeNum(p.annualKwh, 0));
  const solarKwp = Math.max(0, safeNum(p.solarKwp, 0));
  const tariff = Math.max(0, safeNum(p.tariffBrlPerKwh, 0));
  const baseSimultaneityPct = Math.max(0, Math.min(100, safeNum(p.baseSimultaneityPct, 35)));
  const fioBYear = p.fioBYear != null ? String(p.fioBYear) : '2026';
  const fioBSharePct = Math.max(10, Math.min(45, safeNum(p.fioBSharePct, 28)));

  let effectiveSelfConsumptionPct = baseSimultaneityPct;
  if (pvAnnualKwh > 0 && coincidentAnnualKwh > 0) {
    const baseSelfKwh = pvAnnualKwh * (baseSimultaneityPct / 100);
    const boostedSelfKwh = Math.min(pvAnnualKwh, baseSelfKwh + coincidentAnnualKwh);
    effectiveSelfConsumptionPct = Math.min(100, (boostedSelfKwh / pvAnnualKwh) * 100);
  }
  effectiveSelfConsumptionPct = Math.max(0, Math.min(100, effectiveSelfConsumptionPct));
  const selfConsumptionGainPp = Math.max(0, effectiveSelfConsumptionPct - baseSimultaneityPct);

  const leiBase = computeLei14300Metrics({
    annualKwh: pvAnnualKwh,
    tariff,
    totalCost: 0,
    fioBYear,
    simultaneityPct: baseSimultaneityPct,
    fioBSharePct
  });
  const leiEffective = computeLei14300Metrics({
    annualKwh: pvAnnualKwh,
    tariff,
    totalCost: 0,
    fioBYear,
    simultaneityPct: effectiveSelfConsumptionPct,
    fioBSharePct
  });
  const avoidedFioBAnnualBrl = Math.max(0, leiBase.annualFioBCost - leiEffective.annualFioBCost);

  let specificYieldKwhPerKwpYear = HVAC_FALLBACK_SPECIFIC_YIELD;
  if (solarKwp > 0 && pvAnnualKwh > 0) {
    specificYieldKwhPerKwpYear = pvAnnualKwh / solarKwp;
  } else if (safeNum(p.ghiRef, 0) > 0) {
    specificYieldKwhPerKwpYear = safeNum(p.ghiRef, 5.2) * 365 * 0.78;
  }
  if (!Number.isFinite(specificYieldKwhPerKwpYear) || specificYieldKwhPerKwpYear <= 0) {
    specificYieldKwhPerKwpYear = HVAC_FALLBACK_SPECIFIC_YIELD;
  }

  const suggestedKwp = coincidentAnnualKwh > 0 ? (coincidentAnnualKwh / specificYieldKwhPerKwpYear) : 0;
  const directEnergySavingsAnnualBrl = coincidentAnnualKwh * tariff;
  const annualSavingsBrl = directEnergySavingsAnnualBrl;

  const sinCo2 = resolveSinCo2Factor();
  const rawCo2 = Number(p.co2FactorKgPerKwh);
  const fallbackCo2 = (sinCo2 && Number.isFinite(Number(sinCo2.factorKgPerKwh)) && Number(sinCo2.factorKgPerKwh) > 0) ? Number(sinCo2.factorKgPerKwh) : 0.35;
  const co2FactorKgPerKwh = (Number.isFinite(rawCo2) && rawCo2 > 0) ? rawCo2 : fallbackCo2;
  const co2AvoidedTonsYear = (coincidentAnnualKwh * co2FactorKgPerKwh) / 1000;

  return {
    itKw,
    pue,
    hvacTr,
    cop,
    dayHours,
    btuh,
    hvacThermalKw,
    hvacElectricKw,
    dcTotalKw,
    dcOverheadKw,
    totalElectricKw,
    dcMonthlyKwh,
    hvacMonthlyKwh,
    coincidentMonthlyKwh,
    coincidentAnnualKwh,
    baseSimultaneityPct,
    effectiveSelfConsumptionPct,
    selfConsumptionGainPp,
    fioBYear,
    fioBSharePct,
    fioBMultiplier: leiBase.fioBMultiplier,
    fioBCostPerKwh: leiBase.fioBCostPerKwh,
    baseAnnualFioBCostBrl: leiBase.annualFioBCost,
    effectiveAnnualFioBCostBrl: leiEffective.annualFioBCost,
    avoidedFioBAnnualBrl,
    specificYieldKwhPerKwpYear,
    suggestedKwp,
    tariffBrlPerKwh: tariff,
    directEnergySavingsAnnualBrl,
    annualSavingsBrl,
    co2FactorKgPerKwh,
    co2AvoidedTonsYear
  };
}

const SENSITIVITY_DEFAULTS = {
  swingPct: 20,
  advCapexPct: 15,
  advGenPct: 10,
  advTariffPct: 10
};

function computeSensitivityStressTest(params) {
  const p = params || {};
  const safeNum = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const swingPct = Math.max(5, Math.min(50, safeNum(p.swingPct, SENSITIVITY_DEFAULTS.swingPct)));
  const advCapexPct = Math.max(0, Math.min(50, safeNum(p.advCapexPct, SENSITIVITY_DEFAULTS.advCapexPct)));
  const advGenPct = Math.max(0, Math.min(50, safeNum(p.advGenPct, SENSITIVITY_DEFAULTS.advGenPct)));
  const advTariffPct = Math.max(0, Math.min(50, safeNum(p.advTariffPct, SENSITIVITY_DEFAULTS.advTariffPct)));

  const src = p.cashflowParams && typeof p.cashflowParams === 'object' ? p.cashflowParams : p;
  const baseAnnualKwh = Math.max(0, safeNum(src.annualKwh, 0));
  const baseTariff = Math.max(0, safeNum(src.tariff, 0.85));
  const baseCapexBrl = Math.max(0, safeNum(src.capexBrl, 0));
  const baseWaccPct = Math.max(0, safeNum(src.waccPct, 8.0));

  const commonParams = {
    annualKwh: baseAnnualKwh,
    tariff: baseTariff,
    capexBrl: baseCapexBrl,
    fioBYear: src.fioBYear || '2026',
    simultaneityPct: safeNum(src.simultaneityPct, 35),
    fioBSharePct: safeNum(src.fioBSharePct, 28),
    degradationAnnualPct: safeNum(src.degradationAnnualPct, DEFAULT_DEGRADATION_ANNUAL_PCT),
    waccPct: baseWaccPct,
    omPct: safeNum(src.omPct, 1.0),
    fxBrlUsd: safeNum(src.fxBrlUsd, 5.50),
    tariffEscalationPct: safeNum(src.tariffEscalationPct, 0.0),
    invRepEnabled: Boolean(src.invRepEnabled),
    invRepYear: safeNum(src.invRepYear, 12),
    invRepPct: safeNum(src.invRepPct, 15),
    horizonYears: safeNum(src.horizonYears, CASHFLOW_HORIZON_YEARS)
  };

  function evalScenario(overrides) {
    const cf = computeCashflow25y(Object.assign({}, commonParams, overrides || {}));
    const npv = (cf && Number.isFinite(cf.npv25yBrl)) ? cf.npv25yBrl : 0;
    const irrPct = (cf && cf.irrPct !== null && cf.irrPct !== undefined && Number.isFinite(cf.irrPct))
      ? cf.irrPct
      : null;
    const paybackYears = (cf && cf.discountedPaybackYears !== null && cf.discountedPaybackYears !== undefined && Number.isFinite(cf.discountedPaybackYears))
      ? cf.discountedPaybackYears
      : null;
    const nominalPaybackYears = (cf && cf.nominalPaybackYears !== null && cf.nominalPaybackYears !== undefined && Number.isFinite(cf.nominalPaybackYears))
      ? cf.nominalPaybackYears
      : null;
    return {
      npv,
      irrPct,
      paybackYears,
      nominalPaybackYears,
      isResilient: npv > 0
    };
  }

  const base = evalScenario({});
  const swing = swingPct / 100;

  const rawDrivers = [
    {
      key: 'tariff',
      label: 'Tarifa',
      unfavLabel: '-' + swingPct.toFixed(0) + '%',
      favLabel: '+' + swingPct.toFixed(0) + '%',
      unfavorable: evalScenario({ tariff: Math.max(0, baseTariff * (1 - swing)) }),
      favorable: evalScenario({ tariff: Math.max(0, baseTariff * (1 + swing)) }),
      order: 0
    },
    {
      key: 'capex',
      label: 'CAPEX',
      unfavLabel: '+' + swingPct.toFixed(0) + '%',
      favLabel: '-' + swingPct.toFixed(0) + '%',
      unfavorable: evalScenario({ capexBrl: Math.max(0, baseCapexBrl * (1 + swing)) }),
      favorable: evalScenario({ capexBrl: Math.max(0, baseCapexBrl * (1 - swing)) }),
      order: 1
    },
    {
      key: 'generation',
      label: 'Geração',
      unfavLabel: '-' + swingPct.toFixed(0) + '%',
      favLabel: '+' + swingPct.toFixed(0) + '%',
      unfavorable: evalScenario({ annualKwh: Math.max(0, baseAnnualKwh * (1 - swing)) }),
      favorable: evalScenario({ annualKwh: Math.max(0, baseAnnualKwh * (1 + swing)) }),
      order: 2
    },
    {
      key: 'tma',
      label: 'TMA',
      unfavLabel: '+' + swingPct.toFixed(0) + '%',
      favLabel: '-' + swingPct.toFixed(0) + '%',
      unfavorable: evalScenario({ waccPct: Math.max(0, baseWaccPct * (1 + swing)) }),
      favorable: evalScenario({ waccPct: Math.max(0, baseWaccPct * (1 - swing)) }),
      order: 3
    }
  ];

  const drivers = rawDrivers
    .map((d) => {
      const deltaUnfavorable = d.unfavorable.npv - base.npv;
      const deltaFavorable = d.favorable.npv - base.npv;
      const spreadNpv = Math.abs(d.favorable.npv - d.unfavorable.npv);
      return {
        key: d.key,
        label: d.label,
        unfavLabel: d.unfavLabel,
        favLabel: d.favLabel,
        unfavorable: d.unfavorable,
        favorable: d.favorable,
        deltaUnfavorable: Number.isFinite(deltaUnfavorable) ? deltaUnfavorable : 0,
        deltaFavorable: Number.isFinite(deltaFavorable) ? deltaFavorable : 0,
        spreadNpv: Number.isFinite(spreadNpv) ? spreadNpv : 0,
        order: d.order
      };
    })
    .sort((a, b) => (b.spreadNpv - a.spreadNpv) || (a.order - b.order))
    .map((d, idx) => ({
      rank: idx + 1,
      key: d.key,
      label: d.label,
      unfavLabel: d.unfavLabel,
      favLabel: d.favLabel,
      unfavorable: d.unfavorable,
      favorable: d.favorable,
      deltaUnfavorable: d.deltaUnfavorable,
      deltaFavorable: d.deltaFavorable,
      spreadNpv: d.spreadNpv
    }));

  const topDriver = drivers[0] || null;
  let maxAbsDelta = 0;
  for (let i = 0; i < drivers.length; i++) {
    const d = drivers[i];
    const m = Math.max(Math.abs(d.deltaUnfavorable), Math.abs(d.deltaFavorable));
    if (m > maxAbsDelta) maxAbsDelta = m;
  }

  const advEval = evalScenario({
    capexBrl: Math.max(0, baseCapexBrl * (1 + advCapexPct / 100)),
    annualKwh: Math.max(0, baseAnnualKwh * (1 - advGenPct / 100)),
    tariff: Math.max(0, baseTariff * (1 - advTariffPct / 100))
  });
  const deltaVsBaseNpv = advEval.npv - base.npv;
  const adverse = {
    npv: advEval.npv,
    irrPct: advEval.irrPct,
    paybackYears: advEval.paybackYears,
    nominalPaybackYears: advEval.nominalPaybackYears,
    deltaVsBaseNpv: Number.isFinite(deltaVsBaseNpv) ? deltaVsBaseNpv : 0,
    isResilient: advEval.isResilient,
    resilienceLabel: advEval.isResilient ? 'Resiliente (VPL > 0)' : 'Sensível (VPL ≤ 0)'
  };

  return {
    swingPct,
    advCapexPct,
    advGenPct,
    advTariffPct,
    base,
    drivers,
    topDriver,
    maxAbsDelta,
    adverse
  };
}

const EFFICIENCY_FIRST_CV_TO_KW = 0.7355;
const EFFICIENCY_FIRST_FALLBACK_KWH_PER_KWP_MONTH = 125;
const EFFICIENCY_FIRST_DEFAULTS = {
  ledQty: 40,
  ledOldW: 80,
  ledNewW: 32,
  ledHours: 10,
  motQty: 2,
  motCv: 10,
  motLoadPct: 75,
  motEtaOld: 0.84,
  motEtaNew: 0.92,
  motHours: 12,
  retrofitCapex: 12000
};

function computeEnergyEfficiencyFirst(params) {
  const p = params || {};
  const safeNum = (v, fb) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fb;
  };

  const ledQty = Math.max(0, Math.min(50000, Math.round(safeNum(p.ledQty, EFFICIENCY_FIRST_DEFAULTS.ledQty))));
  const ledOldW = Math.max(0, Math.min(2000, safeNum(p.ledOldW, EFFICIENCY_FIRST_DEFAULTS.ledOldW)));
  const ledNewW = Math.max(0, Math.min(2000, safeNum(p.ledNewW, EFFICIENCY_FIRST_DEFAULTS.ledNewW)));
  const ledHours = Math.max(0, Math.min(24, safeNum(p.ledHours, EFFICIENCY_FIRST_DEFAULTS.ledHours)));

  const ledDeltaW = Math.max(0, ledOldW - ledNewW);
  const ledSavedKw = (ledQty * ledDeltaW) / 1000;
  const ledMonthlyKwh = ledSavedKw * ledHours * 30;
  const ledAnnualKwh = ledMonthlyKwh * 12;

  const motQty = Math.max(0, Math.min(1000, Math.round(safeNum(p.motQty, EFFICIENCY_FIRST_DEFAULTS.motQty))));
  const motCv = Math.max(0, Math.min(2000, safeNum(p.motCv, EFFICIENCY_FIRST_DEFAULTS.motCv)));
  const motLoadPct = Math.max(10, Math.min(100, safeNum(p.motLoadPct, EFFICIENCY_FIRST_DEFAULTS.motLoadPct)));
  const motHours = Math.max(0, Math.min(24, safeNum(p.motHours, EFFICIENCY_FIRST_DEFAULTS.motHours)));

  const rawEtaOld = safeNum(p.motEtaOld, EFFICIENCY_FIRST_DEFAULTS.motEtaOld);
  const rawEtaNew = safeNum(p.motEtaNew, EFFICIENCY_FIRST_DEFAULTS.motEtaNew);
  let etaOld = Math.max(0.50, Math.min(0.97, rawEtaOld));
  let etaNew = Math.max(0.51, Math.min(0.98, rawEtaNew));
  let etaAdjusted = (Math.abs(etaOld - rawEtaOld) > 1e-9) || (Math.abs(etaNew - rawEtaNew) > 1e-9);
  if (etaNew <= etaOld) {
    etaAdjusted = true;
    if (etaOld >= 0.97) {
      etaOld = 0.97;
      etaNew = 0.98;
    } else {
      etaNew = Math.min(0.98, Number((etaOld + 0.01).toFixed(2)));
    }
  }

  const shaftKwPerMotor = motCv * EFFICIENCY_FIRST_CV_TO_KW * (motLoadPct / 100);
  const motorSavedKw = motQty * shaftKwPerMotor * ((1 / etaOld) - (1 / etaNew));
  const motorMonthlyKwh = motorSavedKw * motHours * 30;
  const motorAnnualKwh = motorMonthlyKwh * 12;

  const totalSavedKw = ledSavedKw + motorSavedKw;
  const totalSavedMonthlyKwh = ledMonthlyKwh + motorMonthlyKwh;
  const totalSavedAnnualKwh = totalSavedMonthlyKwh * 12;

  const baseKwp = Math.max(0, safeNum(p.baseKwp, 0));
  const baseMonthlyGenKwh = Math.max(0, safeNum(p.baseMonthlyGenKwh, 0));
  const baseAnnualGenKwh = baseMonthlyGenKwh * 12;
  const baseCapex = Math.max(0, safeNum(p.baseCapex, 0));
  const rawCostPerKwp = safeNum(p.costPerKwp, 0);
  const costPerKwp = rawCostPerKwp > 0
    ? rawCostPerKwp
    : (baseKwp > 0 && baseCapex > 0 ? (baseCapex / baseKwp) : 0);
  const tariff = Math.max(0, safeNum(p.tariffBrlPerKwh, 0));
  const retrofitCapex = Math.max(0, Math.min(10000000, safeNum(p.retrofitCapex, EFFICIENCY_FIRST_DEFAULTS.retrofitCapex)));

  const ghiRef = safeNum(p.ghiRef, 0);
  let kwhPerKwpMonth = EFFICIENCY_FIRST_FALLBACK_KWH_PER_KWP_MONTH;
  if (baseKwp > 0 && baseMonthlyGenKwh > 0) {
    kwhPerKwpMonth = baseMonthlyGenKwh / baseKwp;
  } else if (ghiRef > 0) {
    kwhPerKwpMonth = ghiRef * 30.4375 * 0.78;
  }
  if (!Number.isFinite(kwhPerKwpMonth) || kwhPerKwpMonth <= 0) {
    kwhPerKwpMonth = EFFICIENCY_FIRST_FALLBACK_KWH_PER_KWP_MONTH;
  }

  const rawKwpReduced = (baseKwp > 0 && kwhPerKwpMonth > 0) ? (totalSavedMonthlyKwh / kwhPerKwpMonth) : 0;
  const kwpReduced = Math.max(0, Math.min(baseKwp, rawKwpReduced));
  const leanKwp = Math.max(0, baseKwp - kwpReduced);
  const solarCapexAvoided = kwpReduced * costPerKwp;
  const leanSolarCapex = Math.max(0, baseCapex - solarCapexAvoided);
  const combinedCapex = leanSolarCapex + retrofitCapex;
  const netCapexDelta = combinedCapex - baseCapex;

  const ledAnnualSavings = ledAnnualKwh * tariff;
  const motorAnnualSavings = motorAnnualKwh * tariff;
  const efficiencyAnnualSavings = totalSavedAnnualKwh * tariff;

  const rawSolarAnnualSavings = safeNum(p.solarAnnualSavingsBrl, NaN);
  const solarAloneAnnualSavings = (Number.isFinite(rawSolarAnnualSavings) && rawSolarAnnualSavings >= 0)
    ? rawSolarAnnualSavings
    : (baseAnnualGenKwh * tariff);
  const leanSolarFraction = baseKwp > 0 ? Math.max(0, Math.min(1, leanKwp / baseKwp)) : 0;
  const leanSolarAnnualSavings = solarAloneAnnualSavings * leanSolarFraction;
  const combinedAnnualSavings = efficiencyAnnualSavings + leanSolarAnnualSavings;

  const solarAlonePaybackYears = (solarAloneAnnualSavings > 0 && baseCapex >= 0)
    ? (baseCapex / solarAloneAnnualSavings)
    : null;
  const retrofitPaybackYears = (efficiencyAnnualSavings > 0 && retrofitCapex >= 0)
    ? (retrofitCapex / efficiencyAnnualSavings)
    : null;
  const combinedPaybackYears = (combinedAnnualSavings > 0 && combinedCapex >= 0)
    ? (combinedCapex / combinedAnnualSavings)
    : null;
  const paybackGainYears = (solarAlonePaybackYears != null && combinedPaybackYears != null)
    ? (solarAlonePaybackYears - combinedPaybackYears)
    : null;

  const sinCo2 = resolveSinCo2Factor();
  const rawCo2 = Number(p.co2FactorKgPerKwh);
  const fallbackCo2 = (sinCo2 && Number.isFinite(Number(sinCo2.factorKgPerKwh)) && Number(sinCo2.factorKgPerKwh) > 0)
    ? Number(sinCo2.factorKgPerKwh)
    : 0.35;
  const co2FactorKgPerKwh = (Number.isFinite(rawCo2) && rawCo2 > 0) ? rawCo2 : fallbackCo2;

  const ledCo2TonYear = (ledAnnualKwh * co2FactorKgPerKwh) / 1000;
  const motorCo2TonYear = (motorAnnualKwh * co2FactorKgPerKwh) / 1000;
  const efficiencyCo2TonYear = (totalSavedAnnualKwh * co2FactorKgPerKwh) / 1000;
  const solarAloneCo2TonYear = (baseAnnualGenKwh * co2FactorKgPerKwh) / 1000;
  const combinedCo2TonYear = efficiencyCo2TonYear + (solarAloneCo2TonYear * leanSolarFraction);

  return {
    ledQty,
    ledOldW,
    ledNewW,
    ledHours,
    ledDeltaW,
    ledSavedKw,
    ledMonthlyKwh,
    ledAnnualKwh,
    ledAnnualSavings,
    ledCo2TonYear,
    motQty,
    motCv,
    motLoadPct,
    motHours,
    etaOld,
    etaNew,
    etaAdjusted,
    shaftKwPerMotor,
    motorSavedKw,
    motorMonthlyKwh,
    motorAnnualKwh,
    motorAnnualSavings,
    motorCo2TonYear,
    totalSavedKw,
    totalSavedMonthlyKwh,
    totalSavedAnnualKwh,
    efficiencyAnnualSavings,
    efficiencyCo2TonYear,
    baseKwp,
    baseMonthlyGenKwh,
    baseCapex,
    costPerKwp,
    kwhPerKwpMonth,
    kwpReduced,
    leanKwp,
    solarCapexAvoided,
    leanSolarCapex,
    retrofitCapex,
    combinedCapex,
    netCapexDelta,
    solarAloneAnnualSavings,
    leanSolarAnnualSavings,
    combinedAnnualSavings,
    solarAlonePaybackYears,
    retrofitPaybackYears,
    combinedPaybackYears,
    paybackGainYears,
    co2FactorKgPerKwh,
    co2Source: (sinCo2 && sinCo2.source) ? sinCo2.source : 'SIN Brasil',
    solarAloneCo2TonYear,
    combinedCo2TonYear
  };
}

const CARPORT_FALLBACK_M2_PER_KWP = 5.2;
const CARPORT_FALLBACK_KWH_PER_KWP_YEAR = 1500;
const CARPORT_DEFAULTS = {
  spaces: 40,
  areaPerSpaceM2: 12.5,
  structuralPremiumPct: 25,
  evKwhPerSpaceDay: 4,
  evPricePerKwh: 1.80
};

function computeSolarCarport(params) {
  const p = params || {};
  const safeNum = (v, fb) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fb;
  };

  const spaces = Math.max(1, Math.min(5000, Math.round(safeNum(p.spaces, CARPORT_DEFAULTS.spaces))));
  const areaPerSpaceM2 = Math.max(10, Math.min(25, safeNum(p.areaPerSpaceM2, CARPORT_DEFAULTS.areaPerSpaceM2)));
  const structuralPremiumPct = Math.max(0, Math.min(100, safeNum(p.structuralPremiumPct, CARPORT_DEFAULTS.structuralPremiumPct)));
  const evKwhPerSpaceDay = Math.max(0, Math.min(100, safeNum(p.evKwhPerSpaceDay, CARPORT_DEFAULTS.evKwhPerSpaceDay)));
  const evPricePerKwh = Math.max(0, Math.min(10, safeNum(p.evPricePerKwh, CARPORT_DEFAULTS.evPricePerKwh)));

  const shadedAreaM2 = spaces * areaPerSpaceM2;
  const rawM2PerKwp = safeNum(p.m2PerKwp, 0);
  const m2PerKwp = rawM2PerKwp > 0
    ? Math.max(3.0, Math.min(12.0, rawM2PerKwp))
    : CARPORT_FALLBACK_M2_PER_KWP;
  const carportKwp = shadedAreaM2 / m2PerKwp;

  const baseKwp = Math.max(0, safeNum(p.baseKwp, 0));
  const baseAnnualGenKwh = Math.max(0, safeNum(p.baseAnnualGenKwh, 0));
  const baseCapex = Math.max(0, safeNum(p.baseCapex, 0));
  const ghiRef = Math.max(0, safeNum(p.ghiRef, 0));

  const rawYield = safeNum(p.kwhPerKwpYear, 0);
  let kwhPerKwpYear = CARPORT_FALLBACK_KWH_PER_KWP_YEAR;
  if (rawYield > 0) {
    kwhPerKwpYear = rawYield;
  } else if (baseKwp > 0 && baseAnnualGenKwh > 0) {
    kwhPerKwpYear = baseAnnualGenKwh / baseKwp;
  } else if (ghiRef > 0) {
    kwhPerKwpYear = ghiRef * 365 * SIM_BASE_SOLAR_DERATE;
  }

  const annualGenKwh = carportKwp * kwhPerKwpYear;
  const annualGenMwh = annualGenKwh / 1000;

  const rawCostPerKwp = safeNum(p.costPerKwp, 0);
  const costPerKwp = rawCostPerKwp > 0
    ? rawCostPerKwp
    : (baseKwp > 0 && baseCapex > 0 ? (baseCapex / baseKwp) : 0);
  const gridTariff = Math.max(0, safeNum(p.gridTariff !== undefined ? p.gridTariff : p.tariffBrlPerKwh, 0));

  const roofCapex = carportKwp * costPerKwp;
  const carportCapex = roofCapex * (1 + structuralPremiumPct / 100);
  const structuralPremiumBrl = carportCapex - roofCapex;

  const evAnnualDemandKwh = spaces * evKwhPerSpaceDay * 365;
  const evSolarSuppliedKwh = Math.min(evAnnualDemandKwh, annualGenKwh);
  const surplusPvKwh = Math.max(0, annualGenKwh - evAnnualDemandKwh);
  const evGridImportKwh = Math.max(0, evAnnualDemandKwh - annualGenKwh);
  const evExceedsPv = evGridImportKwh > 0;

  const evGrossRevenueYear = evAnnualDemandKwh * evPricePerKwh;
  const evGridImportCostYear = evGridImportKwh * gridTariff;
  const surplusEnergySavingsYear = surplusPvKwh * gridTariff;
  const carportWithEvNetAnnualCash = evGrossRevenueYear - evGridImportCostYear + surplusEnergySavingsYear;
  const carportNoEvAnnualCash = annualGenKwh * gridTariff;
  const roofAnnualCash = annualGenKwh * gridTariff;

  const roofPaybackYears = (roofCapex > 0 && roofAnnualCash > 0)
    ? (roofCapex / roofAnnualCash)
    : null;
  const carportNoEvPaybackYears = (carportCapex > 0 && carportNoEvAnnualCash > 0)
    ? (carportCapex / carportNoEvAnnualCash)
    : null;
  const carportWithEvPaybackYears = (carportCapex > 0 && carportWithEvNetAnnualCash > 0)
    ? (carportCapex / carportWithEvNetAnnualCash)
    : null;
  const paybackDeltaVsRoofYears = (carportWithEvPaybackYears !== null && roofPaybackYears !== null)
    ? (carportWithEvPaybackYears - roofPaybackYears)
    : null;

  const sinCo2 = resolveSinCo2Factor();
  const rawCo2 = Number(p.co2FactorKgPerKwh);
  const fallbackCo2 = (sinCo2 && Number.isFinite(Number(sinCo2.factorKgPerKwh)) && Number(sinCo2.factorKgPerKwh) > 0)
    ? Number(sinCo2.factorKgPerKwh)
    : 0.35;
  const co2FactorKgPerKwh = (Number.isFinite(rawCo2) && rawCo2 > 0) ? rawCo2 : fallbackCo2;
  const co2AvoidedTonYear = annualGenMwh * co2FactorKgPerKwh;

  return {
    spaces,
    areaPerSpaceM2,
    structuralPremiumPct,
    evKwhPerSpaceDay,
    evPricePerKwh,
    shadedAreaM2,
    m2PerKwp,
    carportKwp,
    kwhPerKwpYear,
    annualGenKwh,
    annualGenMwh,
    costPerKwp,
    gridTariff,
    roofCapex,
    carportCapex,
    structuralPremiumBrl,
    evAnnualDemandKwh,
    evSolarSuppliedKwh,
    surplusPvKwh,
    evGridImportKwh,
    evExceedsPv,
    evGrossRevenueYear,
    evGridImportCostYear,
    surplusEnergySavingsYear,
    carportWithEvNetAnnualCash,
    carportNoEvAnnualCash,
    roofAnnualCash,
    roofPaybackYears,
    carportNoEvPaybackYears,
    carportWithEvPaybackYears,
    paybackDeltaVsRoofYears,
    co2FactorKgPerKwh,
    co2AvoidedTonYear
  };
}

const LAND_LEASE_FALLBACK_SOLAR_YIELD_MWH_PER_MWP = 1650;
const LAND_LEASE_TECH_SPECS = {
  solar: {
    key: 'solar',
    label: 'Solar Solo (UFV)',
    unit: 'MWp',
    densityMwPerHa: 0.50,
    freeAreaPct: 15,
    directFootprintPct: 85
  },
  wind: {
    key: 'wind',
    label: 'Eólica Onshore (EOL)',
    unit: 'MW',
    densityMwPerHa: 0.08,
    freeAreaPct: 95,
    directFootprintPct: 5,
    capacityFactor: 0.42
  }
};
const LAND_LEASE_DEFAULTS = {
  areaHa: 50,
  tech: 'solar',
  payModel: 'fixed',
  fixedRatePerHaYear: 3500,
  revSharePct: 2.5,
  energyPriceMwh: 220,
  termYears: 25,
  currentIncomePerHaYear: 1200,
  discountRatePct: 10
};

function computeLandLeaseB2b(params) {
  const p = params || {};
  const safeNum = (v, fb) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fb;
  };

  const areaHa = Math.max(1, Math.min(5000, safeNum(p.areaHa, LAND_LEASE_DEFAULTS.areaHa)));
  const rawTech = typeof p.tech === 'string' ? p.tech.toLowerCase() : LAND_LEASE_DEFAULTS.tech;
  const tech = rawTech === 'wind' ? 'wind' : 'solar';
  const rawPayModel = typeof p.payModel === 'string' ? p.payModel.toLowerCase() : LAND_LEASE_DEFAULTS.payModel;
  const payModel = rawPayModel === 'revshare' ? 'revshare' : 'fixed';
  const fixedRatePerHaYear = Math.max(0, Math.min(50000, safeNum(p.fixedRatePerHaYear, LAND_LEASE_DEFAULTS.fixedRatePerHaYear)));
  const revSharePct = Math.max(0, Math.min(25, safeNum(p.revSharePct, LAND_LEASE_DEFAULTS.revSharePct)));
  const energyPriceMwh = Math.max(50, Math.min(1000, safeNum(p.energyPriceMwh, LAND_LEASE_DEFAULTS.energyPriceMwh)));
  const termYears = Math.max(5, Math.min(35, Math.round(safeNum(p.termYears, LAND_LEASE_DEFAULTS.termYears))));
  const currentIncomePerHaYear = Math.max(0, Math.min(50000, safeNum(p.currentIncomePerHaYear, LAND_LEASE_DEFAULTS.currentIncomePerHaYear)));
  const discountRatePct = Math.max(0, Math.min(30, safeNum(p.discountRatePct, LAND_LEASE_DEFAULTS.discountRatePct)));

  const baseKwp = Math.max(0, safeNum(p.baseKwp, 0));
  const baseAnnualGenKwh = Math.max(0, safeNum(p.baseAnnualGenKwh, 0));
  const explicitSolarYield = safeNum(p.solarSpecificYieldMwhPerMwpYear, 0);
  let solarSpecificYieldMwhPerMwpYear = LAND_LEASE_FALLBACK_SOLAR_YIELD_MWH_PER_MWP;
  if (explicitSolarYield > 0) {
    solarSpecificYieldMwhPerMwpYear = Math.max(500, Math.min(3000, explicitSolarYield));
  } else if (baseKwp > 0 && baseAnnualGenKwh > 0) {
    const derived = baseAnnualGenKwh / baseKwp;
    if (Number.isFinite(derived) && derived > 0) {
      solarSpecificYieldMwhPerMwpYear = Math.max(500, Math.min(3000, derived));
    }
  }

  const sinCo2 = resolveSinCo2Factor();
  const rawCo2 = Number(p.co2FactorKgPerKwh);
  const fallbackCo2 = (sinCo2 && Number.isFinite(Number(sinCo2.factorKgPerKwh)) && Number(sinCo2.factorKgPerKwh) > 0)
    ? Number(sinCo2.factorKgPerKwh)
    : 0.35;
  const co2FactorKgPerKwh = (Number.isFinite(rawCo2) && rawCo2 > 0) ? rawCo2 : fallbackCo2;

  const r = discountRatePct / 100;
  const pvFactor = r > 0 ? ((1 - Math.pow(1 + r, -termYears)) / r) : termYears;

  const currentTotalAnnualIncome = areaHa * currentIncomePerHaYear;
  const currentIncomeNpv = currentTotalAnnualIncome * pvFactor;
  const currentIncomeTotalNominal = currentTotalAnnualIncome * termYears;

  const evalModality = (modKey) => {
    const spec = LAND_LEASE_TECH_SPECS[modKey];
    const capacityMw = areaHa * spec.densityMwPerHa;
    const annualGenMwh = modKey === 'solar'
      ? (capacityMw * solarSpecificYieldMwhPerMwpYear)
      : (capacityMw * 8760 * spec.capacityFactor);
    const annualGenGwh = annualGenMwh / 1000;
    const plantGrossRevenueYear = annualGenMwh * energyPriceMwh;
    const leaseAnnualRevenue = payModel === 'revshare'
      ? (plantGrossRevenueYear * (revSharePct / 100))
      : (areaHa * fixedRatePerHaYear);
    const leasePerHaYear = leaseAnnualRevenue / areaHa;
    const freeAreaPct = spec.freeAreaPct;
    const directFootprintPct = spec.directFootprintPct;
    const freeAreaHa = areaHa * (freeAreaPct / 100);
    const occupiedAreaHa = areaHa - freeAreaHa;
    const retainedAgriIncomeYear = currentTotalAnnualIncome * (freeAreaPct / 100);
    const incrementalAnnualGain = leaseAnnualRevenue - currentTotalAnnualIncome;
    const incrementalGainPct = currentTotalAnnualIncome > 0
      ? ((incrementalAnnualGain / currentTotalAnnualIncome) * 100)
      : null;
    const incrementalWithCoexistenceGain = leaseAnnualRevenue + retainedAgriIncomeYear - currentTotalAnnualIncome;
    const contractNpv = leaseAnnualRevenue * pvFactor;
    const incrementalNpv = incrementalAnnualGain * pvFactor;
    const incrementalWithCoexistenceNpv = incrementalWithCoexistenceGain * pvFactor;
    const totalNominalRevenue = leaseAnnualRevenue * termYears;
    const co2AvoidedTonYear = annualGenMwh * co2FactorKgPerKwh;
    return {
      tech: spec.key,
      label: spec.label,
      unit: spec.unit,
      densityMwPerHa: spec.densityMwPerHa,
      capacityMw,
      annualGenMwh,
      annualGenGwh,
      plantGrossRevenueYear,
      leaseAnnualRevenue,
      leasePerHaYear,
      freeAreaPct,
      directFootprintPct,
      freeAreaHa,
      occupiedAreaHa,
      retainedAgriIncomeYear,
      incrementalAnnualGain,
      incrementalGainPct,
      incrementalWithCoexistenceGain,
      contractNpv,
      incrementalNpv,
      incrementalWithCoexistenceNpv,
      totalNominalRevenue,
      co2AvoidedTonYear
    };
  };

  const selected = evalModality(tech);
  const altModality = evalModality(tech === 'solar' ? 'wind' : 'solar');

  return {
    areaHa,
    tech,
    techLabel: selected.label,
    capacityUnit: selected.unit,
    payModel,
    fixedRatePerHaYear,
    revSharePct,
    energyPriceMwh,
    termYears,
    currentIncomePerHaYear,
    discountRatePct,
    pvFactor,
    solarSpecificYieldMwhPerMwpYear,
    windCapacityFactor: LAND_LEASE_TECH_SPECS.wind.capacityFactor,
    co2FactorKgPerKwh,
    currentTotalAnnualIncome,
    currentIncomeNpv,
    currentIncomeTotalNominal,
    densityMwPerHa: selected.densityMwPerHa,
    capacityMw: selected.capacityMw,
    annualGenMwh: selected.annualGenMwh,
    annualGenGwh: selected.annualGenGwh,
    plantGrossRevenueYear: selected.plantGrossRevenueYear,
    leaseAnnualRevenue: selected.leaseAnnualRevenue,
    leasePerHaYear: selected.leasePerHaYear,
    freeAreaPct: selected.freeAreaPct,
    directFootprintPct: selected.directFootprintPct,
    freeAreaHa: selected.freeAreaHa,
    occupiedAreaHa: selected.occupiedAreaHa,
    retainedAgriIncomeYear: selected.retainedAgriIncomeYear,
    incrementalAnnualGain: selected.incrementalAnnualGain,
    incrementalGainPct: selected.incrementalGainPct,
    incrementalWithCoexistenceGain: selected.incrementalWithCoexistenceGain,
    contractNpv: selected.contractNpv,
    incrementalNpv: selected.incrementalNpv,
    incrementalWithCoexistenceNpv: selected.incrementalWithCoexistenceNpv,
    totalNominalRevenue: selected.totalNominalRevenue,
    co2AvoidedTonYear: selected.co2AvoidedTonYear,
    altModality
  };
}

function buildExecutiveSummary(sim, sel, location, shareUrl) {
  if (!sim || !sel) return '';
  const loc = location || { label: 'Localização personalizada', lat: null, lon: null };
  const locName = sanitizeLocationLabel(loc.label) || 'Localização personalizada';
  const coordsStr = (Number.isFinite(Number(loc.lat)) && Number.isFinite(Number(loc.lon)))
    ? ' (' + Number(loc.lat).toFixed(4) + ', ' + Number(loc.lon).toFixed(4) + ')'
    : '';
  const solarKwp = Number.isFinite(Number(sim.solarKwp)) ? Number(sim.solarKwp) : 0;
  const panelQty = Math.max(0, Math.round(Number(sel.panelQty) || 0));
  const invCount = (sel.inverter && solarKwp > 0)
    ? Math.max(1, Math.ceil(solarKwp / ((Number(sel.inverter.ratedKw) || 5) * 1.25)))
    : (sel.inverter ? 1 : 0);
  const sysParts = [];
  if (sel.panel && panelQty > 0) {
    const tiltNote = (sim.tiltDeg != null && Number.isFinite(Number(sim.tiltDeg))) ? ', inclinação ' + Math.round(Number(sim.tiltDeg)) + '°' : '';
    sysParts.push(fmtDec(solarKwp, 2) + ' kWp (' + panelQty + 'x ' + sel.panel.name + tiltNote + ')');
  }
  if (sel.inverter && invCount > 0) {
    sysParts.push('Inversor: ' + invCount + 'x ' + sel.inverter.name);
  }
  if (sel.turbine && Number(sel.turbineQty) > 0) {
    sysParts.push('Eólico: ' + Math.round(Number(sel.turbineQty)) + 'x ' + sel.turbine.name);
  }
  if (sel.battery && Number(sel.batteryQty) > 0) {
    const usable = Number.isFinite(Number(sim.batteryUsableKwh)) ? fmtDec(sim.batteryUsableKwh, 1) : '0,0';
    sysParts.push('BESS: ' + Math.round(Number(sel.batteryQty)) + 'x ' + sel.battery.name + ' (' + usable + ' kWh úteis)');
  }
  const totalKwh = Number.isFinite(Number(sim.totalAnnualKwh)) ? fmtInt(Math.round(sim.totalAnnualKwh)) : '0';
  const cfPct = Number.isFinite(Number(sim.capacityFactorPct)) ? fmtDec(sim.capacityFactorPct, 1) : '0,0';
  const capexStr = fmtBrl(Number(sim.totalCostBrl) || 0);
  const annualSavStr = fmtBrl(Number(sim.annualSavingsBrl) || 0);
  const ruleLabel = (sim.lei14300 && sim.lei14300.ruleLabel) ? sim.lei14300.ruleLabel : 'Lei 14.300 / Fio B';
  const pbStr = (sim.paybackYears != null && Number.isFinite(Number(sim.paybackYears)))
    ? fmtDec(sim.paybackYears, 1) + ' anos'
    : 'N/D';
  const cf25 = sim.cashflow25y || {};
  const npvStr = Number.isFinite(Number(cf25.npv25yBrl)) ? fmtBrl(cf25.npv25yBrl) : 'N/D';
  const irrPct = (cf25.irrPct !== undefined) ? cf25.irrPct : computeIrrPct(cf25.years);
  const irrStr = (irrPct != null && Number.isFinite(irrPct)) ? fmtDec(irrPct, 1) + '% a.a.' : 'N/A';
  const tescNote = Number.isFinite(Number(cf25.tariffEscalationPct))
    ? ' | Reajuste tarifário ' + fmtDec(cf25.tariffEscalationPct, 1) + '% a.a.'
    : '';
  const lcoeStr = (cf25.lcoeBrlMwh != null && Number.isFinite(Number(cf25.lcoeBrlMwh)))
    ? 'R$ ' + fmtInt(Math.round(cf25.lcoeBrlMwh)) + '/MWh'
    : 'N/D';
  const co2Tons = Number.isFinite(Number(sim.co2TonsYear)) ? fmtDec(sim.co2TonsYear, 2) : '0,00';
  const co2Factor = Number.isFinite(Number(sim.co2FactorKgPerKwh))
    ? fmtDec(sim.co2FactorKgPerKwh, 4)
    : fmtDec(SIM_CO2_KG_PER_KWH, 4);
  const lines = [
    'Resumo Executivo — Simulador RenewHub',
    'Localização: ' + locName + coordsStr,
    'Sistema: ' + (sysParts.length ? sysParts.join(' | ') : 'Nenhum equipamento selecionado'),
    'Geração anual: ' + totalKwh + ' kWh/ano | Fator de capacidade: ' + cfPct + '%',
    'Financeiro (' + ruleLabel + '): CAPEX ' + capexStr + ' | Economia líq. ' + annualSavStr + '/ano | Payback simples ' + pbStr + ' | VPL (25a) ' + npvStr + ' | TIR (25a) ' + irrStr + ' | LCOE ' + lcoeStr + tescNote
  ];
  if (sim.bessWhiteTariff && sim.bessWhiteTariff.hasBess) {
    const b = sim.bessWhiteTariff;
    const arbStr = fmtBrl(Number(b.annualArbitrageBrl) || 0);
    const bakH = Number.isFinite(Number(b.backupHours)) ? fmtDec(b.backupHours, 1) : '0,0';
    const critKw = Number.isFinite(Number(b.criticalLoadKw)) ? fmtDec(b.criticalLoadKw, 1) : '1,5';
    lines.push('BESS / Tarifa Branca: Arbitragem ' + arbStr + '/ano | Backup ' + bakH + ' h (carga crítica ' + critKw + ' kW)');
  }
  if (sim.financing && sim.financing.active) {
    const f = sim.financing;
    const finPbStr = (f.nominalPaybackYears != null && Number.isFinite(Number(f.nominalPaybackYears)))
      ? fmtDec(f.nominalPaybackYears, 1) + ' anos'
      : '> 25 anos';
    const finBalTag = f.selfSustaining ? 'Autossustentável' : 'Desembolso mensal';
    const finIrrStr = (f.financedIrrPct != null && Number.isFinite(Number(f.financedIrrPct)))
      ? fmtDec(f.financedIrrPct, 1) + '% a.a.'
      : (f.noInitialOutlay ? 'Sem desembolso inicial' : 'N/A');
    lines.push(
      'Financiamento (' + f.systemLabel + ' ' + f.termMonths + 'x · ' + fmtDec(f.monthlyRatePct, 2) + '% a.m., entrada ' +
      fmtDec(f.downPct, 0) + '%): 1ª parcela ' + fmtBrl(f.firstInstallmentBrl) + '/mês vs economia ' +
      fmtBrl(f.monthlyNetSavingsYear1) + '/mês (' + finBalTag + ') | Payback ' + finPbStr + ' | VPL (25a) ' + fmtBrl(f.npv25yBrl) + ' | TIR (25a) ' + finIrrStr
    );
  }
  if (sim.groupAAcl && sim.groupAAcl.active) {
    const g = sim.groupAAcl;
    const rec = g.recommendation;
    const ovNote = g.overrun.hasOverrun
      ? (' | ⚠ Ultrapassagem >5%: multa ' + fmtBrl(g.overrun.penaltyMonthlyVerdeBrl) + '/mês Verde (ajustar p/ ' + g.overrun.recommendedContractKw + ' kW)')
      : '';
    lines.push(
      'Grupo A / ACL (REN ANEEL 1000/2021 · Port. MME 50/2022): Melhor opção ' + rec.shortLabel +
      ' | Custo ' + fmtBrl(rec.monthlyBrl) + '/mês | Economia vs. ' + g.bestCaptiveLabel + ' ' +
      fmtBrl(rec.annualSavingsVsCaptiveBrl) + '/ano | VPL (25a) ' + fmtBrl(rec.npv25yBrl) + ovNote
    );
  }
  if (sim.bankability && sim.bankability.p90) {
    const bk = sim.bankability;
    const p90 = bk.p90;
    const p90IrrStr = (p90.irrPct != null && Number.isFinite(Number(p90.irrPct)))
      ? fmtDec(p90.irrPct, 1) + '% a.a.'
      : 'N/A';
    const dscrStr = (p90.dscrMin != null && Number.isFinite(p90.dscrMin))
      ? (' | DSCR P90 ' + fmtDec(p90.dscrMin, 2) + 'x mín. (' + (p90.isBankable ? 'Financiável >=1,25x' : 'Abaixo de 1,25x') + ')')
      : '';
    const repStr = bk.invRepEnabled && bk.invRepCostBrl > 0
      ? (' | Reposição inversor Ano ' + bk.invRepYear + ': ' + fmtDec(bk.invRepPct, 0) + '% CAPEX (' + fmtBrl(bk.invRepCostBrl) + ')')
      : '';
    lines.push(
      'Bancabilidade P90 (σ ' + fmtDec(bk.sigmaPct, 1) + '% · LID ' + fmtDec(bk.lidPct, 1) + '%): ' +
      fmtInt(p90.annualKwh) + ' kWh/ano | VPL (25a) ' + fmtBrl(p90.npv25y) + ' | TIR (25a) ' + p90IrrStr + dscrStr + repStr
    );
  }
  if (sim.lossesAndOrientation && Number.isFinite(sim.lossesAndOrientation.netPrPct)) {
    const lo = sim.lossesAndOrientation;
    const best = lo.bestLcoeOption;
    const bestStr = (best && best.lcoeBrlMwh != null)
      ? (' | Melhor LCOE: ' + best.shortLabel + ' (R$ ' + fmtInt(Math.round(best.lcoeBrlMwh)) + '/MWh)')
      : '';
    lines.push(
      'Perdas & Arranjo (PR Waterfall): PR Líquido ' + fmtDec(lo.netPrPct, 1) + '% | Yield ' +
      fmtInt(lo.specificYieldKwhPerKwp) + ' kWh/kWp·ano' + bestStr
    );
  }
  if (sim.hybridMicrogrid && sim.hybridMicrogrid.enabled) {
    const mg = sim.hybridMicrogrid;
    lines.push(
      'Microgrid Híbrido (FV + BESS + Diesel): -' + fmtDec(mg.dieselDisplacementPct, 1) + '% diesel (' +
      fmtInt(mg.savedDieselLitersYear) + ' L/ano) | Economia ' + fmtBrl(mg.annualDieselSavingsBrl) +
      '/ano | LCOE R$ ' + fmtInt(Math.round(mg.lcoeHybridBrlPerMwh)) + '/MWh vs. R$ ' +
      fmtInt(Math.round(mg.lcoeDiesel100BrlPerMwh)) + '/MWh (100% Diesel) | ' +
      fmtDec(mg.co2AvoidedTonsYear, 1) + ' tCO₂/ano evitadas | BESS nec. ' +
      fmtDec(mg.requiredUsableKwh, 1) + ' kWh úteis'
    );
  }
  const propMeta = (sel && sel.proposalMeta && typeof sel.proposalMeta === 'object') ? sel.proposalMeta : null;
  if (propMeta) {
    const pClient = sanitizeProposalText(propMeta.client, 120);
    const pCity = sanitizeProposalText(propMeta.city, 120);
    const pUtil = sanitizeProposalText(propMeta.utility, 120);
    const pEng = sanitizeProposalText(propMeta.engineer, 120);
    const pVal = Math.max(1, Math.min(180, Math.round(Number(propMeta.validityDays) || PROPOSAL_DEFAULTS.validityDays)));
    if (pClient || pUtil || pCity || pEng) {
      const propParts = [];
      if (pClient) propParts.push('Cliente: ' + pClient);
      if (pCity) propParts.push('Cidade/UF: ' + pCity);
      if (pUtil) propParts.push('Distribuidora: ' + pUtil);
      if (pEng) propParts.push('RT: ' + pEng);
      propParts.push('Validade: ' + pVal + ' dias');
      lines.push('Proposta Comercial: ' + propParts.join(' | '));
    }
  }
  const propSched = sim.proposalSchedule || computeAneelHomologationSchedule(solarKwp);
  if (propSched) {
    lines.push(
      'Homologação ANEEL (REN 1000/2021): ' + propSched.tierLabel +
      ' | Prazo estimado ' + propSched.totalLabel + ' (' + propSched.stages.length + ' etapas)'
    );
  }
  const esg = sim.esgCarbon || computeEsgAndCarbonCredits({
    annualKwh: Number(sim.totalAnnualKwh) || 0,
    annualDegradationPct: Number(sim.degradationAnnualPct),
    years: 25,
    irecPriceBrlPerMwh: sel && sel.irecPriceBrlPerMwh != null ? sel.irecPriceBrlPerMwh : ESG_DEFAULTS.irecPriceBrlPerMwh,
    avoidedFactorKgPerKwh: sim.co2FactorKgPerKwh,
    inventoryFactorKgPerKwh: sim.co2InventoryFactorKgPerKwh
  });
  lines.push(
    'ESG & I-REC (MCTI/SIRENE 2025): Escopo 2 ' + fmtDec(esg.inventoryTco2eYear1, 2) +
    ' tCO₂e/ano (' + fmtDec(esg.inventoryTco2e25y, 1) + ' tCO₂e em 25a) | Evitadas ' +
    fmtDec(esg.avoidedTco2eYear1, 2) + ' tCO₂e/ano (' + fmtDec(esg.avoidedTco2e25y, 1) +
    ' tCO₂e em 25a) | I-REC: ' + fmtInt(esg.irecEligibleYear1) + '/ano (' +
    fmtInt(esg.irecEligible25y) + ' em 25a, receita est. ' + fmtBrl(esg.irecRevenue25y) +
    ' a ' + fmtBrl(esg.irecPriceBrlPerMwh) + '/MWh)'
  );
  const subCmp = sim.subscriptionComparison || computeSubscriptionVsOwnPv({
    annualBillBaseBrl: (Number(sim.totalAnnualKwh) || 0) * (Number(sel && sel.tariff) || 0),
    tariffEscalationPct: sim.cashflow25y ? sim.cashflow25y.tariffEscalationPct : 0,
    discountPct: sel && sel.subDiscountPct != null ? sel.subDiscountPct : SUBSCRIPTION_DEFAULTS.discountPct,
    horizonYears: sel && sel.subHorizonYears != null ? sel.subHorizonYears : SUBSCRIPTION_DEFAULTS.horizonYears,
    cashflowCash: sim.cashflow25y || null,
    cashflowFinanced: sim.financing && sim.financing.active ? sim.financing : null
  });
  lines.push(
    'Assinatura GD (' + fmtDec(subCmp.discountPct, 1) + '% desc., 0 CAPEX) vs. FV Próprio: 25a ' +
    fmtBrl(subCmp.subscription25yBrl) + ' vs. ' + fmtBrl(subCmp.cash25yBrl) + ' (à vista) | Cruzamento: ' +
    subCmp.crossoverCashText + ' | Recomendação (' + subCmp.horizonYears + 'a): ' +
    subCmp.recommendation.headline
  );
  const expPlan = sim.phasedExpansion || computePhasedExpansion({
    totalCapex: Number(sim.totalCostBrl) || 0,
    totalKwp: Number(sim.solarKwp) || 0,
    totalAnnualKwh: Number(sim.totalAnnualKwh) || 0,
    tariff: Number(sel && sel.tariff) || 0.85,
    fioBYear: sel && sel.fioBYear ? sel.fioBYear : '2026',
    simultaneityPct: sel && sel.simultaneityPct != null ? sel.simultaneityPct : 35,
    fioBSharePct: sel && sel.fioBSharePct != null ? sel.fioBSharePct : 28,
    degradationAnnualPct: sim.degradationAnnualPct != null ? sim.degradationAnnualPct : DEFAULT_DEGRADATION_ANNUAL_PCT,
    waccPct: sim.cashflow25y ? sim.cashflow25y.waccPct : 8.0,
    omPct: sim.cashflow25y ? sim.cashflow25y.omPct : 1.0,
    fxBrlUsd: sim.cashflow25y ? sim.cashflow25y.fxBrlUsd : 5.50,
    tariffEscalationPct: sim.cashflow25y ? sim.cashflow25y.tariffEscalationPct : 0,
    invRepEnabled: sim.cashflow25y ? sim.cashflow25y.invRepEnabled : false,
    invRepYear: sim.cashflow25y ? sim.cashflow25y.invRepYear : 12,
    invRepPct: sim.cashflow25y ? sim.cashflow25y.invRepPct : 15,
    singlePhaseCashflow: sim.cashflow25y || null,
    phase1Pct: sel && sel.expPhase1Pct != null ? sel.expPhase1Pct : EXPANSION_DEFAULTS.phase1Pct,
    phase2Year: sel && sel.expPhase2Year != null ? sel.expPhase2Year : EXPANSION_DEFAULTS.phase2Year,
    priceDropPct: sel && sel.expPriceDropPct != null ? sel.expPriceDropPct : EXPANSION_DEFAULTS.priceDropPct,
    mobCostBrl: sel && sel.expMobCostBrl != null ? sel.expMobCostBrl : EXPANSION_DEFAULTS.mobCostBrl
  });
  lines.push(
    'Expansão em 2 Fases (' + expPlan.phase1Pct + '% Ano 0 + ' + expPlan.phase2Pct + '% Ano ' + expPlan.phase2Year +
    '): CAPEX VP ' + fmtBrl(expPlan.phased.capexPv) + ' vs. ' + fmtBrl(expPlan.single.capexPv) +
    ' (Fase Única) | Delta VPL 25a: ' + (expPlan.npvDeltaBrl >= 0 ? '+' : '') + fmtBrl(expPlan.npvDeltaBrl) +
    ' | Recomendação: ' + expPlan.recommendation.headline
  );
  const circPlan = sim.circularEconomy || computeCircularEconomyAndRepowering({
    kwp: Number(sim.solarKwp) || 0,
    moduleCount: panelQty,
    totalCapex: Number(sim.totalCostBrl) || 0,
    year1SavingsBrl: Number(sim.annualSavingsBrl) || 0,
    annualKwh: Number(sim.solarAnnualKwh || sim.totalAnnualKwh) || 0,
    annualDegradationPct: sim.degradationAnnualPct != null ? sim.degradationAnnualPct : DEFAULT_DEGRADATION_ANNUAL_PCT,
    tariffEscalationPct: sim.cashflow25y ? sim.cashflow25y.tariffEscalationPct : 0,
    waccPct: sim.cashflow25y ? sim.cashflow25y.waccPct : 8.0,
    moduleWeightKg: sel && sel.circModuleWeightKg != null ? sel.circModuleWeightKg : CIRCULAR_DEFAULTS.moduleWeightKg,
    recycleCostPerModuleBrl: sel && sel.circRecycleCostBrl != null ? sel.circRecycleCostBrl : CIRCULAR_DEFAULTS.recycleCostPerModuleBrl,
    bosReusePct: sel && sel.circBosReusePct != null ? sel.circBosReusePct : CIRCULAR_DEFAULTS.bosReusePct,
    repowerGainPct: sel && sel.circRepowerGainPct != null ? sel.circRepowerGainPct : CIRCULAR_DEFAULTS.repowerGainPct
  });
  const circPbText = (circPlan.repowerPaybackYears !== null && Number.isFinite(circPlan.repowerPaybackYears))
    ? (fmtDec(circPlan.repowerPaybackYears, 1) + ' anos')
    : '—';
  lines.push(
    'Economia Circular FV (PNRS) & Repowering Ano 25: ' + fmtInt(Math.round(circPlan.totalMassKg)) + ' kg (' +
    fmtDec(circPlan.totalMassTonnes, 2) + ' t) | Recuperável (' + fmtDec(circPlan.recoverableSharePct, 1) + '%): ' +
    fmtInt(Math.round(circPlan.recoverableMassKg)) + ' kg | Saldo fim de vida: ' +
    (circPlan.netEndOfLifeBalanceBrl >= 0 ? '+' : '-') + fmtBrl(Math.abs(circPlan.netEndOfLifeBalanceBrl)) +
    ' | Repowering CAPEX: ' + fmtBrl(circPlan.repowerCapexBrl) + ' (Payback ' + circPbText + ')'
  );
  const fleetSolarKwp = Number(sim.solarKwp) || 0;
  const fleetSolarKwh = Number(sim.solarAnnualKwh || sim.totalAnnualKwh) || 0;
  const fleetCapex = Number(sim.totalCostBrl) || 0;
  const fleetPlan = sim.evFleetSolar || computeEvFleetSolarCharging({
    vehicles: sel && sel.fleetVehicles != null ? sel.fleetVehicles : FLEET_DEFAULTS.vehicles,
    kmPerDay: sel && sel.fleetKmPerDay != null ? sel.fleetKmPerDay : FLEET_DEFAULTS.kmPerDay,
    daysPerMonth: sel && sel.fleetDaysPerMonth != null ? sel.fleetDaysPerMonth : FLEET_DEFAULTS.daysPerMonth,
    iceKmPerLiter: sel && sel.fleetIceKmPerLiter != null ? sel.fleetIceKmPerLiter : FLEET_DEFAULTS.iceKmPerLiter,
    fuelPriceBrlPerLiter: sel && sel.fleetFuelPriceBrlPerLiter != null ? sel.fleetFuelPriceBrlPerLiter : FLEET_DEFAULTS.fuelPriceBrlPerLiter,
    evKwhPer100Km: sel && sel.fleetEvKwhPer100Km != null ? sel.fleetEvKwhPer100Km : FLEET_DEFAULTS.evKwhPer100Km,
    solarChargePct: sel && sel.fleetSolarChargePct != null ? sel.fleetSolarChargePct : FLEET_DEFAULTS.solarChargePct,
    chargerCapexPerVehicleBrl: sel && sel.fleetChargerCapexPerVehicleBrl != null ? sel.fleetChargerCapexPerVehicleBrl : FLEET_DEFAULTS.chargerCapexPerVehicleBrl,
    specificYieldKwhPerKwpYear: (fleetSolarKwp > 0 && fleetSolarKwh > 0) ? (fleetSolarKwh / fleetSolarKwp) : FLEET_DEFAULTS.specificYieldKwhPerKwpYear,
    capexPerKwpBrl: (fleetSolarKwp > 0 && fleetCapex > 0) ? (fleetCapex / fleetSolarKwp) : FLEET_DEFAULTS.capexPerKwpBrl,
    tariffBrlPerKwh: (sel && sel.tariff != null) ? Number(sel.tariff) : FLEET_DEFAULTS.tariffBrlPerKwh,
    gridCo2KgPerKwh: sim.co2InventoryFactorKgPerKwh != null ? Number(sim.co2InventoryFactorKgPerKwh) : FLEET_DEFAULTS.gridCo2KgPerKwh
  });
  const fleetPbText = (fleetPlan.incrementalPaybackYears !== null && Number.isFinite(fleetPlan.incrementalPaybackYears))
    ? (fmtDec(fleetPlan.incrementalPaybackYears, 1) + ' anos')
    : 'N/A';
  lines.push(
    'Frota Elétrica + Recarga Solar (' + fmtInt(fleetPlan.vehicles) + ' veíc., ' + fmtInt(Math.round(fleetPlan.solarChargePct)) + '% solar): ' +
    '+' + fmtDec(fleetPlan.additionalKwp, 2) + ' kWp | Economia líq.: ' +
    (fleetPlan.annualNetSavingsBrl >= 0 ? '' : '-') + fmtBrl(Math.abs(fleetPlan.annualNetSavingsBrl)) + '/ano | ' +
    'Payback incremental (solar+recarga, sem CAPEX dos veículos): ' + fleetPbText + ' | ' +
    'CO₂ líq. evitado: ' + fmtDec(fleetPlan.netTco2AvoidedYear, 2) + ' tCO₂/ano'
  );
  const psPlan = sim.peakShavingBess || computePeakShavingBess({
    peakKw: sel && sel.psPeakKw != null ? sel.psPeakKw : PEAKSHAVING_DEFAULTS.peakKw,
    shavePct: sel && sel.psShavePct != null ? sel.psShavePct : PEAKSHAVING_DEFAULTS.shavePct,
    peakHours: sel && sel.psPeakHours != null ? sel.psPeakHours : PEAKSHAVING_DEFAULTS.peakHours,
    demandTariffBrlPerKwMonth: sel && sel.psDemandTariff != null ? sel.psDemandTariff : PEAKSHAVING_DEFAULTS.demandTariffBrlPerKwMonth,
    spreadBrlPerKwh: sel && sel.psSpread != null ? sel.psSpread : PEAKSHAVING_DEFAULTS.spreadBrlPerKwh,
    bessCapexPerKwhBrl: sel && sel.psBessCapex != null ? sel.psBessCapex : PEAKSHAVING_DEFAULTS.bessCapexPerKwhBrl,
    wacc: sim.cashflow25y && Number.isFinite(Number(sim.cashflow25y.waccPct)) ? (Number(sim.cashflow25y.waccPct) / 100) : PEAKSHAVING_DEFAULTS.wacc,
    tariffEscalationPct: sim.cashflow25y && Number.isFinite(Number(sim.cashflow25y.tariffEscalationPct)) ? Number(sim.cashflow25y.tariffEscalationPct) : PEAKSHAVING_DEFAULTS.tariffEscalationPct
  });
  const psPbText = (psPlan.simplePaybackYears !== null && Number.isFinite(psPlan.simplePaybackYears))
    ? (fmtDec(psPlan.simplePaybackYears, 1) + ' anos')
    : 'N/A';
  lines.push(
    'Peak Shaving BESS (Grupo A — corte ' + fmtDec(psPlan.shaveKw, 1) + ' kW / ' + fmtInt(Math.round(psPlan.shavePct)) + '%): ' +
    'BESS ' + fmtDec(psPlan.nominalKwh, 1) + ' kWh nominal (DoD ' + fmtInt(Math.round(psPlan.dod * 100)) + '%) · Inversor ' +
    fmtDec(psPlan.minInverterKw, 1) + ' kW | Economia líq. Ano 1: ' +
    (psPlan.annualNetSavingsYear1Brl >= 0 ? '' : '-') + fmtBrl(Math.abs(psPlan.annualNetSavingsYear1Brl)) + '/ano | ' +
    'Payback: ' + psPbText + ' | VPL 10a: ' +
    (psPlan.npv10yBrl >= 0 ? '+' : '-') + fmtBrl(Math.abs(psPlan.npv10yBrl))
  );
  const commPlan = sim.communitySolarImpact || computeCommunitySolarImpact({
    annualKwh: sim.totalAnnualKwh,
    totalCapex: sim.totalCostBrl,
    tariffBrlPerKwh: sim.tariff,
    unitMonthlyKwh: sel && sel.commUnitKwh != null ? sel.commUnitKwh : COMMUNITY_DEFAULTS.unitMonthlyKwh,
    communitySharePct: sel && sel.commSharePct != null ? sel.commSharePct : COMMUNITY_DEFAULTS.communitySharePct,
    sponsors: sel && sel.commSponsors != null ? sel.commSponsors : COMMUNITY_DEFAULTS.sponsors,
    avoidedCo2KgPerKwh: sim.co2FactorKgPerKwh != null ? sim.co2FactorKgPerKwh : COMMUNITY_DEFAULTS.avoidedCo2KgPerKwh,
    inventoryCo2KgPerKwh: sim.co2InventoryFactorKgPerKwh != null ? sim.co2InventoryFactorKgPerKwh : COMMUNITY_DEFAULTS.inventoryCo2KgPerKwh
  });
  const commCapexBenefText = commPlan.capexPerBeneficiaryBrl !== null
    ? fmtBrl(commPlan.capexPerBeneficiaryBrl) + '/família'
    : '—';
  lines.push(
    'Usina Comunitária & Impacto Social (' + fmtInt(Math.round(commPlan.communitySharePct)) + '% da geração, ' +
    fmtInt(commPlan.unitMonthlyKwh) + ' kWh/mês/família): ' +
    fmtInt(commPlan.beneficiaryUnitsServed) + ' famílias/unidades atendidas (' + fmtDec(commPlan.beneficiaryUnitsExact, 1) + ' equiv.) | ' +
    'Economia/família: ' + fmtBrl(commPlan.monthlySavingsPerUnitBrl) + '/mês (' + fmtBrl(commPlan.annualSavingsPerUnitBrl) + '/ano) | ' +
    'CAPEX/beneficiário: ' + commCapexBenefText + ' | Cota (' + fmtInt(commPlan.sponsors) + ' cotistas): ' +
    fmtBrl(commPlan.capexPerSponsorBrl) + ' | ESG SIN: ' + fmtDec(commPlan.avoidedTco2Year, 2) + ' tCO₂/ano evitadas'
  );
  const ppaPlan = sim.corporatePpaVsCapex || computeCorporatePpaVsCapex({
    ownCashflow: sim.cashflow25y,
    ppaTariffBrlPerMwh: sel && sel.ppaTariffBrlPerMwh != null ? sel.ppaTariffBrlPerMwh : PPA_DEFAULTS.ppaTariffBrlPerMwh,
    termYears: sel && sel.ppaTermYears != null ? sel.ppaTermYears : PPA_DEFAULTS.termYears,
    ppaEscalationPct: sel && sel.ppaEscalationPct != null ? sel.ppaEscalationPct : PPA_DEFAULTS.ppaEscalationPct,
    transferAtEnd: sel && sel.ppaTransferAtEnd != null ? sel.ppaTransferAtEnd : PPA_DEFAULTS.transferAtEnd
  });
  const ppaLcoeText = ppaPlan.ppaLcoePerMwh !== null ? (fmtBrl(ppaPlan.ppaLcoePerMwh) + '/MWh') : '—';
  const ownLcoeText = ppaPlan.ownLcoeBrlMwh !== null ? (fmtBrl(ppaPlan.ownLcoeBrlMwh) + '/MWh') : '—';
  lines.push(
    'PPA Corporativo / Leasing (0 CAPEX, ' + fmtInt(ppaPlan.ppaTariffBrlPerMwh) + ' R$/MWh, ' +
    fmtInt(ppaPlan.termYears) + 'a, reajuste ' + fmtDec(ppaPlan.ppaEscalationPct, 1) + '%/ano, ' +
    (ppaPlan.transferAtEnd ? 'com BOOT' : 'sem transferência') + ') vs. Usina Própria: ' +
    'VPL 25a ' + fmtBrl(ppaPlan.ppaNpv25yBrl) + ' vs. ' + fmtBrl(ppaPlan.ownNpv25yBrl) + ' | ' +
    'LCOE ' + ppaLcoeText + ' vs. ' + ownLcoeText + ' | ' +
    'Economia 25a ' + fmtBrl(ppaPlan.ppaCum25yBrl) + ' vs. ' + fmtBrl(ppaPlan.ownCum25yBrl) + ' | ' +
    'Recomendação: ' + ppaPlan.recommendationTitle
  );
  const omSla = sim.insuranceAndOmSla || computeInsuranceAndOmSla({
    totalCapex: sim.totalCostBrl,
    annualKwh: sim.totalAnnualKwh,
    tariffBrlPerKwh: sim.tariff,
    cashflow25y: sim.cashflow25y,
    insurancePct: sel && sel.omSlaInsurancePct != null ? sel.omSlaInsurancePct : OM_SLA_DEFAULTS.insurancePct,
    slaPct: sel && sel.omSlaSlaPct != null ? sel.omSlaSlaPct : OM_SLA_DEFAULTS.slaPct,
    downtimeDays: sel && sel.omSlaDowntimeDays != null ? sel.omSlaDowntimeDays : OM_SLA_DEFAULTS.downtimeDays,
    omPct: sel && sel.omSlaOmPct != null ? sel.omSlaOmPct : OM_SLA_DEFAULTS.omPct
  });
  const omSlaBeText = omSla.breakevenDaysPerYear !== null
    ? (fmtDec(omSla.breakevenDaysPerYear, 1) + ' dias/ano (' + fmtDec(omSla.breakevenAvailabilityGainPct, 2) + '% disp.)')
    : 'N/D';
  lines.push(
    'Seguro FV & SLA O&M (ref. ' + fmtDec(omSla.insurancePct, 2) + '% seg. + ' + fmtDec(omSla.omPct, 1) +
    '% O&M, SLA ' + fmtDec(omSla.slaPct, 1) + '%): ' +
    'Custo de parada ' + fmtBrl(omSla.revenuePerDayBrl) + '/dia | ' +
    '1% indisponibilidade (25a): ' + fmtBrl(omSla.onePctUnavailability25yBrl) + ' | ' +
    'Proteção anual: ' + fmtBrl(omSla.annualProtectionTotalBrl) + '/ano | ' +
    'Breakeven: ' + omSlaBeText
  );
  const curt = sim.curtailmentZeroGrid || computeCurtailmentAndZeroGrid({
    annualKwh: sim.totalAnnualKwh,
    totalCapex: sim.totalCostBrl,
    tariffBrlPerKwh: sim.tariff,
    baseCashflow: sim.cashflow25y,
    cashflowBaseParams: sim.cashflowBaseParams || null,
    exportLimitPct: sel && sel.curtExportLimitPct != null ? sel.curtExportLimitPct : CURTAILMENT_DEFAULTS.exportLimitPct,
    monthlyCutPct: sel && sel.curtMonthlyCutPct != null ? sel.curtMonthlyCutPct : CURTAILMENT_DEFAULTS.monthlyCutPct,
    selfConsumptionPct: sel && sel.curtSelfConsPct != null ? sel.curtSelfConsPct : CURTAILMENT_DEFAULTS.selfConsumptionPct
  });
  lines.push(
    'Curtailment / Zero-Grid (' + curt.modeLabel + '): ' +
    fmtInt(curt.curtailedAnnualKwh) + ' kWh/ano cortados (' + fmtDec(curt.curtailedPctOfGen, 1) + '%) | ' +
    'Perda Ano 1: ' + fmtBrl(curt.annualFinancialLossBrl) + '/ano | ' +
    'ΔVPL 25a: ' + fmtBrl(curt.npvDelta25yBrl) + ' | ' +
    'BESS est.: ' + fmtDec(curt.bessNominalKwh, 1) + ' kWh nom.'
  );
  const b2bTax = sim.b2bAfterTax || computeB2bAfterTaxCashflow({
    annualKwh: sim.totalAnnualKwh,
    totalCapex: sim.totalCostBrl,
    tariffBrlPerKwh: sim.tariff,
    baseCashflow: sim.cashflow25y,
    cashflowBaseParams: sim.cashflowBaseParams || null,
    regime: sel && sel.taxRegime != null ? sel.taxRegime : B2B_TAX_DEFAULTS.regime,
    taxRatePct: sel && sel.taxRatePct != null ? sel.taxRatePct : B2B_TAX_DEFAULTS.taxRatePct,
    depYears: sel && sel.taxDepYears != null ? sel.taxDepYears : B2B_TAX_DEFAULTS.depYears,
    icmsMode: sel && sel.taxIcmsMode != null ? sel.taxIcmsMode : B2B_TAX_DEFAULTS.icmsMode
  });
  const taxIrrText = b2bTax.afterTaxIrrPct !== null ? (fmtDec(b2bTax.afterTaxIrrPct, 1) + '% a.a.') : 'N/D';
  const taxPbText = b2bTax.afterTaxPaybackYears !== null ? (fmtDec(b2bTax.afterTaxPaybackYears, 1) + ' anos') : '> 25 anos';
  lines.push(
    'Fluxo Pós-Impostos B2B (' + b2bTax.regimeLabel + ' ' + fmtDec(b2bTax.taxRatePct, 0) + '% · Depr. ' + b2bTax.depYears + 'a · ' + b2bTax.icmsModeLabel + '): ' +
    'VPL pós ' + fmtBrl(b2bTax.afterTaxNpvBrl) + ' (pré ' + fmtBrl(b2bTax.preTaxNpvBrl) + ') | ' +
    'TIR pós ' + taxIrrText + ' | ' +
    'Payback pós ' + taxPbText + ' | ' +
    'Escudo fiscal: ' + fmtBrl(b2bTax.totalTaxShield25yBrl)
  );
  const hvacDc = sim.hvacDc || computeHvacAndDataCenterSolar({
    annualKwh: sim.totalAnnualKwh,
    solarKwp: sim.solarKwp,
    ghiRef: sim.ghiRef,
    tariffBrlPerKwh: sim.tariff,
    baseSimultaneityPct: sim.lei14300 ? sim.lei14300.simultaneityPct : 35,
    fioBYear: sim.lei14300 ? sim.lei14300.ruleKey : '2026',
    fioBSharePct: sim.lei14300 ? sim.lei14300.fioBSharePct : 28,
    co2FactorKgPerKwh: sim.co2FactorKgPerKwh,
    itKw: sel && sel.hvacItKw != null ? sel.hvacItKw : HVAC_DC_DEFAULTS.itKw,
    pue: sel && sel.hvacPue != null ? sel.hvacPue : HVAC_DC_DEFAULTS.pue,
    hvacTr: sel && sel.hvacTr != null ? sel.hvacTr : HVAC_DC_DEFAULTS.hvacTr,
    cop: sel && sel.hvacCop != null ? sel.hvacCop : HVAC_DC_DEFAULTS.cop,
    dayHours: sel && sel.hvacDayHours != null ? sel.hvacDayHours : HVAC_DC_DEFAULTS.dayHours
  });
  lines.push(
    'Climatização & TI / Data Center (' + fmtDec(hvacDc.itKw, 1) + ' kW TI · PUE ' + fmtDec(hvacDc.pue, 2) + ' · ' +
    fmtDec(hvacDc.hvacTr, 1) + ' TR / COP ' + fmtDec(hvacDc.cop, 1) + ' · ' + fmtDec(hvacDc.dayHours, 1) + ' h/dia): ' +
    fmtInt(hvacDc.coincidentMonthlyKwh) + ' kWh/mês (' + fmtDec(hvacDc.totalElectricKw, 1) + ' kW_e) | ' +
    'Autoconsumo: ' + fmtDec(hvacDc.effectiveSelfConsumptionPct, 1) + '% (+' + fmtDec(hvacDc.selfConsumptionGainPp, 1) + ' p.p.) | ' +
    'FV sugerido: ' + fmtDec(hvacDc.suggestedKwp, 1) + ' kWp | ' +
    'Economia: ' + fmtBrl(hvacDc.annualSavingsBrl) + '/ano | ' +
    fmtDec(hvacDc.co2AvoidedTonsYear, 2) + ' tCO₂/ano'
  );

  const sens = sim.sensitivityStressTest || computeSensitivityStressTest({
    annualKwh: sim.totalAnnualKwh || 0,
    tariff: (sel && sel.tariff != null) ? sel.tariff : 0.85,
    capexBrl: sim.totalCostBrl || 0,
    waccPct: (cf25 && cf25.waccPct != null) ? cf25.waccPct : 8.0,
    omPct: (cf25 && cf25.omPct != null) ? cf25.omPct : 1.0,
    degradationAnnualPct: (cf25 && cf25.degradationAnnualPct != null) ? cf25.degradationAnnualPct : DEFAULT_DEGRADATION_ANNUAL_PCT,
    tariffEscalationPct: (cf25 && cf25.tariffEscalationPct != null) ? cf25.tariffEscalationPct : 0.0,
    swingPct: (sel && sel.sensSwingPct != null) ? sel.sensSwingPct : SENSITIVITY_DEFAULTS.swingPct,
    advCapexPct: (sel && sel.sensAdvCapexPct != null) ? sel.sensAdvCapexPct : SENSITIVITY_DEFAULTS.advCapexPct,
    advGenPct: (sel && sel.sensAdvGenPct != null) ? sel.sensAdvGenPct : SENSITIVITY_DEFAULTS.advGenPct,
    advTariffPct: (sel && sel.sensAdvTariffPct != null) ? sel.sensAdvTariffPct : SENSITIVITY_DEFAULTS.advTariffPct
  });
  const sensTopTxt = sens.topDriver
    ? (sens.topDriver.label + ' (Δ VPL ' + fmtBrl(sens.topDriver.spreadNpv) + ')')
    : 'N/D';
  const sensAdvIrrTxt = sens.adverse.irrPct != null ? (fmtDec(sens.adverse.irrPct, 1) + '% a.a.') : 'N/D';
  const sensAdvPbTxt = sens.adverse.paybackYears != null ? (fmtDec(sens.adverse.paybackYears, 1) + ' anos') : 'Sem payback em 25a';
  lines.push(
    'Sensibilidade Tornado (±' + fmtDec(sens.swingPct, 0) + '%) & Stress-Test Adverso ' +
    '(CAPEX +' + fmtDec(sens.advCapexPct, 0) + '%, Geração -' + fmtDec(sens.advGenPct, 0) + '%, Tarifa -' + fmtDec(sens.advTariffPct, 0) + '%): ' +
    'Fator #1: ' + sensTopTxt + ' | ' +
    'VPL Adverso: ' + fmtBrl(sens.adverse.npv) + ' | ' +
    'TIR Adverso: ' + sensAdvIrrTxt + ' | ' +
    'Payback Adverso: ' + sensAdvPbTxt + ' | ' +
    sens.adverse.resilienceLabel
  );
  const effFirst = sim.efficiencyFirst || computeEnergyEfficiencyFirst({
    baseKwp: sim.solarKwp || 0,
    baseMonthlyGenKwh: (sim.solarAnnualKwh || sim.totalAnnualKwh || 0) / 12,
    baseCapex: sim.totalCostBrl || 0,
    costPerKwp: (sim.solarKwp > 0 && sim.totalCostBrl > 0) ? (sim.totalCostBrl / sim.solarKwp) : 0,
    tariffBrlPerKwh: (sel && sel.tariff != null) ? sel.tariff : 0.85,
    solarAnnualSavingsBrl: sim.annualSavingsBrl || 0,
    ghiRef: sim.ghiRef || 0,
    ledQty: (sel && sel.effLedQty != null) ? sel.effLedQty : EFFICIENCY_FIRST_DEFAULTS.ledQty,
    ledOldW: (sel && sel.effLedOldW != null) ? sel.effLedOldW : EFFICIENCY_FIRST_DEFAULTS.ledOldW,
    ledNewW: (sel && sel.effLedNewW != null) ? sel.effLedNewW : EFFICIENCY_FIRST_DEFAULTS.ledNewW,
    ledHours: (sel && sel.effLedHours != null) ? sel.effLedHours : EFFICIENCY_FIRST_DEFAULTS.ledHours,
    motQty: (sel && sel.effMotQty != null) ? sel.effMotQty : EFFICIENCY_FIRST_DEFAULTS.motQty,
    motCv: (sel && sel.effMotCv != null) ? sel.effMotCv : EFFICIENCY_FIRST_DEFAULTS.motCv,
    motLoadPct: (sel && sel.effMotLoadPct != null) ? sel.effMotLoadPct : EFFICIENCY_FIRST_DEFAULTS.motLoadPct,
    motEtaOld: (sel && sel.effMotEtaOld != null) ? sel.effMotEtaOld : EFFICIENCY_FIRST_DEFAULTS.motEtaOld,
    motEtaNew: (sel && sel.effMotEtaNew != null) ? sel.effMotEtaNew : EFFICIENCY_FIRST_DEFAULTS.motEtaNew,
    motHours: (sel && sel.effMotHours != null) ? sel.effMotHours : EFFICIENCY_FIRST_DEFAULTS.motHours,
    retrofitCapex: (sel && sel.effCapex != null) ? sel.effCapex : EFFICIENCY_FIRST_DEFAULTS.retrofitCapex
  });
  const effCombPbTxt = effFirst.combinedPaybackYears != null ? (fmtDec(effFirst.combinedPaybackYears, 1) + ' anos') : 'N/D';
  const effSolarPbTxt = effFirst.solarAlonePaybackYears != null ? (fmtDec(effFirst.solarAlonePaybackYears, 1) + ' anos') : 'N/D';
  lines.push(
    'Eficiência Energética Primeiro (LED + Motores IR3/IR4 — PROCEL/INMETRO/IEA): ' +
    'Economia ' + fmtInt(effFirst.totalSavedMonthlyKwh) + ' kWh/mês (' + fmtBrl(effFirst.efficiencyAnnualSavings) + '/ano) | ' +
    'Redução Solar: -' + fmtDec(effFirst.kwpReduced, 2) + ' kWp (enxuto ' + fmtDec(effFirst.leanKwp, 2) + ' kWp) | ' +
    'CAPEX Solar Evitado: ' + fmtBrl(effFirst.solarCapexAvoided) + ' | ' +
    'CAPEX Combinado: ' + fmtBrl(effFirst.combinedCapex) + ' | ' +
    'Payback Combinado: ' + effCombPbTxt + ' vs. Solar Isolado: ' + effSolarPbTxt + ' | ' +
    'CO₂ Evitado (Eficiência): ' + fmtDec(effFirst.efficiencyCo2TonYear, 2) + ' t/ano'
  );
  const carport = sim.solarCarport || computeSolarCarport({
    baseKwp: sim.solarKwp || 0,
    baseAnnualGenKwh: sim.solarAnnualKwh || sim.totalAnnualKwh || 0,
    baseCapex: sim.totalCostBrl || 0,
    costPerKwp: (sim.solarKwp > 0 && sim.totalCostBrl > 0) ? (sim.totalCostBrl / sim.solarKwp) : 0,
    m2PerKwp: (sim.solarKwp > 0 && sim.totalAreaM2 > 0) ? (sim.totalAreaM2 / sim.solarKwp) : CARPORT_FALLBACK_M2_PER_KWP,
    gridTariff: (sel && sel.tariff != null) ? sel.tariff : 0.85,
    ghiRef: sim.ghiRef || 0,
    co2FactorKgPerKwh: sim.co2FactorKgPerKwh,
    spaces: (sel && sel.carportSpaces != null) ? sel.carportSpaces : CARPORT_DEFAULTS.spaces,
    areaPerSpaceM2: (sel && sel.carportAreaPerSpaceM2 != null) ? sel.carportAreaPerSpaceM2 : CARPORT_DEFAULTS.areaPerSpaceM2,
    structuralPremiumPct: (sel && sel.carportPremiumPct != null) ? sel.carportPremiumPct : CARPORT_DEFAULTS.structuralPremiumPct,
    evKwhPerSpaceDay: (sel && sel.carportEvKwhPerSpaceDay != null) ? sel.carportEvKwhPerSpaceDay : CARPORT_DEFAULTS.evKwhPerSpaceDay,
    evPricePerKwh: (sel && sel.carportEvPricePerKwh != null) ? sel.carportEvPricePerKwh : CARPORT_DEFAULTS.evPricePerKwh
  });
  const cpPbTxt = carport.carportWithEvPaybackYears != null ? (fmtDec(carport.carportWithEvPaybackYears, 1) + ' anos') : 'N/D';
  const cpRoofPbTxt = carport.roofPaybackYears != null ? (fmtDec(carport.roofPaybackYears, 1) + ' anos') : 'N/D';
  lines.push(
    'Estacionamento Solar (Carport FV + Recarga EV — NREL): ' +
    fmtInt(carport.spaces) + ' vagas (' + fmtDec(carport.shadedAreaM2, 0) + ' m²) | ' +
    fmtDec(carport.carportKwp, 1) + ' kWp | ' +
    fmtDec(carport.annualGenMwh, 1) + ' MWh/ano | ' +
    'Fluxo Líquido Anual: ' + fmtBrl(carport.carportWithEvNetAnnualCash) + '/ano' +
    (carport.evExceedsPv ? (' (inclui desconto rede: −' + fmtBrl(carport.evGridImportCostYear) + '/ano)') : '') + ' | ' +
    'Payback Carport+EV: ' + cpPbTxt + ' vs. Telhado: ' + cpRoofPbTxt + ' | ' +
    'CO₂ SIN: ' + fmtDec(carport.co2AvoidedTonYear, 2) + ' t/ano'
  );
  const ll = sim.landLeaseB2b || computeLandLeaseB2b({
    baseKwp: sim.solarKwp || 0,
    baseAnnualGenKwh: sim.solarAnnualKwh || sim.totalAnnualKwh || 0,
    co2FactorKgPerKwh: sim.co2FactorKgPerKwh,
    areaHa: (sel && sel.llAreaHa != null) ? sel.llAreaHa : LAND_LEASE_DEFAULTS.areaHa,
    tech: (sel && sel.llTech) ? sel.llTech : LAND_LEASE_DEFAULTS.tech,
    payModel: (sel && sel.llPayModel) ? sel.llPayModel : LAND_LEASE_DEFAULTS.payModel,
    fixedRatePerHaYear: (sel && sel.llFixedRate != null) ? sel.llFixedRate : LAND_LEASE_DEFAULTS.fixedRatePerHaYear,
    revSharePct: (sel && sel.llRevPct != null) ? sel.llRevPct : LAND_LEASE_DEFAULTS.revSharePct,
    energyPriceMwh: (sel && sel.llPpaMwh != null) ? sel.llPpaMwh : LAND_LEASE_DEFAULTS.energyPriceMwh,
    termYears: (sel && sel.llTermYears != null) ? sel.llTermYears : LAND_LEASE_DEFAULTS.termYears,
    currentIncomePerHaYear: (sel && sel.llCurrentIncome != null) ? sel.llCurrentIncome : LAND_LEASE_DEFAULTS.currentIncomePerHaYear,
    discountRatePct: (sel && sel.llDiscountPct != null) ? sel.llDiscountPct : LAND_LEASE_DEFAULTS.discountRatePct
  });
  const llSign = ll.incrementalAnnualGain >= 0 ? '+' : '−';
  lines.push(
    'Arrendamento de Terras UFV/EOL (Land Lease B2B — NREL): ' +
    fmtDec(ll.areaHa, 0) + ' ha · ' + ll.techLabel + ' (' + fmtDec(ll.capacityMw, 1) + ' ' + ll.capacityUnit + ', ' + fmtDec(ll.annualGenGwh, 2) + ' GWh/ano) | ' +
    'Receita: ' + fmtBrl(ll.leaseAnnualRevenue) + '/ano (' + llSign + fmtBrl(Math.abs(ll.incrementalAnnualGain)) + '/ano vs. uso atual) | ' +
    'VPL (' + fmtInt(ll.termYears) + 'a @ ' + fmtDec(ll.discountRatePct, 1) + '%): ' + fmtBrl(ll.contractNpv) + ' | ' +
    'Área livre: ' + fmtInt(ll.freeAreaPct) + '% (' + fmtDec(ll.freeAreaHa, 1) + ' ha) vs. ' + ll.altModality.label + ' ' + fmtInt(ll.altModality.freeAreaPct) + '%'
  );
  if (shareUrl) {
    lines.push('Simulação completa: ' + String(shareUrl));
  }
  return lines.join('\n');
}

function buildProjectJsonPayload(state, exportedAt) {
  const s = state || {};
  const params = {};
  const setNum = (k, val, digits) => {
    const n = Number(val);
    if (val != null && val !== '' && Number.isFinite(n)) {
      params[k] = digits != null ? Number(n.toFixed(digits)) : n;
    }
  };
  setNum('lat', s.lat, 4);
  setNum('lon', s.lon, 4);
  if (s.loc) params.loc = sanitizeLocationLabel(s.loc);
  setNum('ghi', s.ghi, 2);
  setNum('wind', s.wind, 2);
  if (s.panel) params.panel = String(s.panel);
  setNum('pqty', s.pqty, 0);
  if (s.turb != null) params.turb = String(s.turb);
  setNum('tqty', s.tqty, 0);
  if (s.inv) params.inv = String(s.inv);
  if (s.cable) params.cable = String(s.cable);
  setNum('cdist', s.cdist, 0);
  if (s.bat != null) params.bat = String(s.bat);
  setNum('bqty', s.bqty, 0);
  setNum('load', s.load, 1);
  if (s.str != null) params.str = String(s.str);
  if (Array.isArray(s.prot)) params.prot = s.prot.map(String);
  if (Array.isArray(s.acc)) params.acc = s.acc.map(String);
  setNum('tar', s.tar, 2);
  if (s.treg) params.treg = String(s.treg);
  if (s.fby) params.fby = String(s.fby);
  setNum('sim', s.sim, 0);
  setNum('fbs', s.fbs, 0);
  setNum('wacc', s.wacc, 1);
  setNum('tesc', s.tesc, 1);
  setNum('fx', s.fx, 2);
  setNum('om', s.om, 2);
  setNum('kwp', s.kwp, 2);
  setNum('tilt', s.tilt, 0);
  if (s.bprof && ['residential', 'commercial', 'rural'].includes(String(s.bprof))) {
    params.bprof = String(s.bprof);
  }
  setNum('ckw', s.ckw, 1);
  setNum('tbp', s.tbp, 2);
  setNum('tbi', s.tbi, 2);
  setNum('tbf', s.tbf, 2);
  setNum('tbd', s.tbd, 0);
  params.fin = Boolean(s.fin === true || s.fin === 1 || s.fin === '1' || s.fin === 'true');
  if (s.fsys === 'price' || s.fsys === 'sac') params.fsys = String(s.fsys);
  setNum('fdown', s.fdown, 1);
  setNum('fmon', s.fmon, 0);
  setNum('frat', s.frat, 2);
  setNum('fgrc', s.fgrc, 0);
  params.ga = Boolean(s.ga === true || s.ga === 1 || s.ga === '1' || s.ga === 'true');
  setNum('gadc', s.gadc, 0);
  setNum('gadm', s.gadm, 0);
  setNum('gakp', s.gakp, 0);
  setNum('gakf', s.gakf, 0);
  setNum('gadf', s.gadf, 2);
  setNum('gadp', s.gadp, 2);
  setNum('gavp', s.gavp, 2);
  setNum('gaap', s.gaap, 2);
  setNum('gafp', s.gafp, 2);
  setNum('gaad', s.gaad, 1);
  setNum('gaaf', s.gaaf, 0);
  setNum('p90s', s.p90s, 1);
  setNum('p90l', s.p90l, 1);
  params.irep = Boolean(s.irep === true || s.irep === 1 || s.irep === '1' || s.irep === 'true');
  setNum('irepy', s.irepy, 0);
  setNum('irepp', s.irepp, 0);
  setNum('lshd', s.lshd, 1);
  setNum('lsoil', s.lsoil, 1);
  setNum('lunav', s.lunav, 1);
  setNum('trkc', s.trkc, 0);
  params.mg = Boolean(s.mg === true || s.mg === 1 || s.mg === '1' || s.mg === 'true');
  setNum('mgld', s.mgld, 0);
  setNum('mgau', s.mgau, 1);
  setNum('mgdp', s.mgdp, 2);
  setNum('mgsf', s.mgsf, 2);
  setNum('mgod', s.mgod, 0);
  const pclClean = sanitizeProposalText(s.pcl, 120);
  const pctClean = sanitizeProposalText(s.pct, 120);
  const putClean = sanitizeProposalText(s.put, 120);
  const penClean = sanitizeProposalText(s.pen, 120);
  if (pclClean) params.pcl = pclClean;
  if (pctClean) params.pct = pctClean;
  if (putClean) params.put = putClean;
  if (penClean) params.pen = penClean;
  if (s.pval != null && s.pval !== '' && Number.isFinite(Number(s.pval))) {
    params.pval = Math.max(1, Math.min(180, Math.round(Number(s.pval))));
  }
  if (s.irec != null && s.irec !== '' && Number.isFinite(Number(s.irec))) {
    params.irec = Number(Math.max(0, Math.min(500, Number(s.irec))).toFixed(2));
  }
  if (s.subd != null && s.subd !== '' && Number.isFinite(Number(s.subd))) {
    params.subd = Number(Math.max(0, Math.min(40, Number(s.subd))).toFixed(1));
  }
  if (s.subh != null && s.subh !== '' && Number.isFinite(Number(s.subh))) {
    params.subh = Math.max(1, Math.min(25, Math.round(Number(s.subh))));
  }
  if (s.exp1 != null && s.exp1 !== '' && Number.isFinite(Number(s.exp1))) {
    params.exp1 = Math.max(20, Math.min(80, Math.round(Number(s.exp1))));
  }
  if (s.expy != null && s.expy !== '' && Number.isFinite(Number(s.expy))) {
    params.expy = Math.max(2, Math.min(10, Math.round(Number(s.expy))));
  }
  if (s.expd != null && s.expd !== '' && Number.isFinite(Number(s.expd))) {
    params.expd = Number(Math.max(0, Math.min(8, Number(s.expd))).toFixed(1));
  }
  if (s.expm != null && s.expm !== '' && Number.isFinite(Number(s.expm))) {
    params.expm = Math.max(0, Math.min(50000, Math.round(Number(s.expm))));
  }
  if (s.cmw != null && s.cmw !== '' && Number.isFinite(Number(s.cmw))) {
    params.cmw = Number(Math.max(10, Math.min(45, Number(s.cmw))).toFixed(1));
  }
  if (s.crc != null && s.crc !== '' && Number.isFinite(Number(s.crc))) {
    params.crc = Math.max(0, Math.min(300, Math.round(Number(s.crc))));
  }
  if (s.cbr != null && s.cbr !== '' && Number.isFinite(Number(s.cbr))) {
    params.cbr = Math.max(15, Math.min(60, Math.round(Number(s.cbr))));
  }
  if (s.crg != null && s.crg !== '' && Number.isFinite(Number(s.crg))) {
    params.crg = Math.max(0, Math.min(40, Math.round(Number(s.crg))));
  }
  if (s.fltv != null && s.fltv !== '' && Number.isFinite(Number(s.fltv))) {
    params.fltv = Math.max(1, Math.min(500, Math.round(Number(s.fltv))));
  }
  if (s.fltk != null && s.fltk !== '' && Number.isFinite(Number(s.fltk))) {
    params.fltk = Number(Math.max(10, Math.min(1000, Number(s.fltk))).toFixed(1));
  }
  if (s.fltd != null && s.fltd !== '' && Number.isFinite(Number(s.fltd))) {
    params.fltd = Math.max(1, Math.min(31, Math.round(Number(s.fltd))));
  }
  if (s.flti != null && s.flti !== '' && Number.isFinite(Number(s.flti))) {
    params.flti = Number(Math.max(2, Math.min(30, Number(s.flti))).toFixed(1));
  }
  if (s.fltf != null && s.fltf !== '' && Number.isFinite(Number(s.fltf))) {
    params.fltf = Number(Math.max(1, Math.min(20, Number(s.fltf))).toFixed(2));
  }
  if (s.flte != null && s.flte !== '' && Number.isFinite(Number(s.flte))) {
    params.flte = Number(Math.max(8, Math.min(150, Number(s.flte))).toFixed(1));
  }
  if (s.flts != null && s.flts !== '' && Number.isFinite(Number(s.flts))) {
    params.flts = Math.max(0, Math.min(100, Math.round(Number(s.flts))));
  }
  if (s.fltc != null && s.fltc !== '' && Number.isFinite(Number(s.fltc))) {
    params.fltc = Math.max(0, Math.min(150000, Math.round(Number(s.fltc))));
  }
  if (s.pspk != null && s.pspk !== '' && Number.isFinite(Number(s.pspk))) {
    params.pspk = Math.max(10, Math.min(10000, Math.round(Number(s.pspk))));
  }
  if (s.pssh != null && s.pssh !== '' && Number.isFinite(Number(s.pssh))) {
    params.pssh = Math.max(5, Math.min(80, Math.round(Number(s.pssh))));
  }
  if (s.pshr != null && s.pshr !== '' && Number.isFinite(Number(s.pshr))) {
    params.pshr = Number(Math.max(1, Math.min(4, Number(s.pshr))).toFixed(1));
  }
  if (s.psdt != null && s.psdt !== '' && Number.isFinite(Number(s.psdt))) {
    params.psdt = Number(Math.max(0, Math.min(300, Number(s.psdt))).toFixed(2));
  }
  if (s.pssp != null && s.pssp !== '' && Number.isFinite(Number(s.pssp))) {
    params.pssp = Number(Math.max(0, Math.min(5, Number(s.pssp))).toFixed(2));
  }
  if (s.pscx != null && s.pscx !== '' && Number.isFinite(Number(s.pscx))) {
    params.pscx = Math.max(500, Math.min(10000, Math.round(Number(s.pscx))));
  }
  if (s.cmu != null && s.cmu !== '' && Number.isFinite(Number(s.cmu))) {
    params.cmu = Math.max(20, Math.min(2000, Math.round(Number(s.cmu))));
  }
  if (s.cms != null && s.cms !== '' && Number.isFinite(Number(s.cms))) {
    params.cms = Math.max(0, Math.min(100, Math.round(Number(s.cms))));
  }
  if (s.cmp != null && s.cmp !== '' && Number.isFinite(Number(s.cmp))) {
    params.cmp = Math.max(1, Math.min(1000, Math.round(Number(s.cmp))));
  }
  if (s.ppat != null && s.ppat !== '' && Number.isFinite(Number(s.ppat))) {
    params.ppat = Math.max(100, Math.min(1200, Math.round(Number(s.ppat))));
  }
  if (s.ppay != null && s.ppay !== '' && Number.isFinite(Number(s.ppay))) {
    params.ppay = Math.max(10, Math.min(20, Math.round(Number(s.ppay))));
  }
  if (s.ppae != null && s.ppae !== '' && Number.isFinite(Number(s.ppae))) {
    params.ppae = Number(Math.max(0, Math.min(12, Number(s.ppae))).toFixed(1));
  }
  if (s.ppax !== null && s.ppax !== undefined && s.ppax !== '') {
    params.ppax = Boolean(s.ppax === true || s.ppax === 1 || s.ppax === '1' || s.ppax === 'true');
  }
  if (s.omsi != null && s.omsi !== '' && Number.isFinite(Number(s.omsi))) {
    params.omsi = Number(Math.max(0, Math.min(5, Number(s.omsi))).toFixed(2));
  }
  if (s.omsl != null && s.omsl !== '' && Number.isFinite(Number(s.omsl))) {
    params.omsl = Number(Math.max(80, Math.min(100, Number(s.omsl))).toFixed(1));
  }
  if (s.omsd != null && s.omsd !== '' && Number.isFinite(Number(s.omsd))) {
    params.omsd = Math.max(0, Math.min(180, Math.round(Number(s.omsd))));
  }
  if (s.omso != null && s.omso !== '' && Number.isFinite(Number(s.omso))) {
    params.omso = Number(Math.max(0, Math.min(5, Number(s.omso))).toFixed(2));
  }
  if (s.crte != null && s.crte !== '' && Number.isFinite(Number(s.crte))) {
    params.crte = Math.max(0, Math.min(100, Math.round(Number(s.crte))));
  }
  if (s.crtm != null && s.crtm !== '' && Number.isFinite(Number(s.crtm))) {
    params.crtm = Math.max(0, Math.min(50, Math.round(Number(s.crtm))));
  }
  if (s.crts != null && s.crts !== '' && Number.isFinite(Number(s.crts))) {
    params.crts = Math.max(20, Math.min(95, Math.round(Number(s.crts))));
  }
  if (s.txrg === 'lucro_real' || s.txrg === 'simples_presumido') {
    params.txrg = s.txrg;
  }
  if (s.txrt != null && s.txrt !== '' && Number.isFinite(Number(s.txrt))) {
    params.txrt = Number(Math.max(0, Math.min(40, Number(s.txrt))).toFixed(1));
  }
  if (s.txdp != null && s.txdp !== '' && Number.isFinite(Number(s.txdp))) {
    params.txdp = Math.max(5, Math.min(25, Math.round(Number(s.txdp))));
  }
  if (s.txic === 'exempt' || s.txic === 'partial_tusd' || s.txic === 'full_icms') {
    params.txic = s.txic;
  }
  if (s.hvit != null && s.hvit !== '' && Number.isFinite(Number(s.hvit))) {
    params.hvit = Number(Math.max(0, Math.min(10000, Number(s.hvit))).toFixed(2));
  }
  if (s.hvpu != null && s.hvpu !== '' && Number.isFinite(Number(s.hvpu))) {
    params.hvpu = Number(Math.max(1.05, Math.min(3.5, Number(s.hvpu))).toFixed(2));
  }
  if (s.hvtr != null && s.hvtr !== '' && Number.isFinite(Number(s.hvtr))) {
    params.hvtr = Number(Math.max(0, Math.min(5000, Number(s.hvtr))).toFixed(2));
  }
  if (s.hvcp != null && s.hvcp !== '' && Number.isFinite(Number(s.hvcp))) {
    params.hvcp = Number(Math.max(1.5, Math.min(6.5, Number(s.hvcp))).toFixed(2));
  }
  if (s.hvhr != null && s.hvhr !== '' && Number.isFinite(Number(s.hvhr))) {
    params.hvhr = Number(Math.max(1, Math.min(16, Number(s.hvhr))).toFixed(1));
  }
  if (s.sswg != null && s.sswg !== '' && Number.isFinite(Number(s.sswg))) {
    params.sswg = Math.round(Math.max(5, Math.min(50, Number(s.sswg))));
  }
  if (s.sacx != null && s.sacx !== '' && Number.isFinite(Number(s.sacx))) {
    params.sacx = Math.round(Math.max(0, Math.min(50, Number(s.sacx))));
  }
  if (s.sagn != null && s.sagn !== '' && Number.isFinite(Number(s.sagn))) {
    params.sagn = Math.round(Math.max(0, Math.min(50, Number(s.sagn))));
  }
  if (s.satf != null && s.satf !== '' && Number.isFinite(Number(s.satf))) {
    params.satf = Math.round(Math.max(0, Math.min(50, Number(s.satf))));
  }
  if (s.eflq != null && s.eflq !== '' && Number.isFinite(Number(s.eflq))) {
    params.eflq = Math.round(Math.max(0, Math.min(50000, Number(s.eflq))));
  }
  if (s.eflo != null && s.eflo !== '' && Number.isFinite(Number(s.eflo))) {
    params.eflo = Math.round(Math.max(0, Math.min(2000, Number(s.eflo))));
  }
  if (s.efln != null && s.efln !== '' && Number.isFinite(Number(s.efln))) {
    params.efln = Math.round(Math.max(0, Math.min(2000, Number(s.efln))));
  }
  if (s.eflh != null && s.eflh !== '' && Number.isFinite(Number(s.eflh))) {
    params.eflh = Number(Math.max(0, Math.min(24, Number(s.eflh))).toFixed(1));
  }
  if (s.efmq != null && s.efmq !== '' && Number.isFinite(Number(s.efmq))) {
    params.efmq = Math.round(Math.max(0, Math.min(1000, Number(s.efmq))));
  }
  if (s.efmc != null && s.efmc !== '' && Number.isFinite(Number(s.efmc))) {
    params.efmc = Number(Math.max(0, Math.min(2000, Number(s.efmc))).toFixed(1));
  }
  if (s.efml != null && s.efml !== '' && Number.isFinite(Number(s.efml))) {
    params.efml = Math.round(Math.max(10, Math.min(100, Number(s.efml))));
  }
  if (s.efmo != null && s.efmo !== '' && Number.isFinite(Number(s.efmo))) {
    params.efmo = Number(Math.max(0.50, Math.min(0.97, Number(s.efmo))).toFixed(2));
  }
  if (s.efmn != null && s.efmn !== '' && Number.isFinite(Number(s.efmn))) {
    params.efmn = Number(Math.max(0.51, Math.min(0.98, Number(s.efmn))).toFixed(2));
  }
  if (s.efmh != null && s.efmh !== '' && Number.isFinite(Number(s.efmh))) {
    params.efmh = Number(Math.max(0, Math.min(24, Number(s.efmh))).toFixed(1));
  }
  if (s.efcx != null && s.efcx !== '' && Number.isFinite(Number(s.efcx))) {
    params.efcx = Math.round(Math.max(0, Math.min(10000000, Number(s.efcx))));
  }
  if (s.cpsp != null && s.cpsp !== '' && Number.isFinite(Number(s.cpsp))) {
    params.cpsp = Math.round(Math.max(1, Math.min(5000, Number(s.cpsp))));
  }
  if (s.cpar != null && s.cpar !== '' && Number.isFinite(Number(s.cpar))) {
    params.cpar = Number(Math.max(10, Math.min(25, Number(s.cpar))).toFixed(1));
  }
  if (s.cppr != null && s.cppr !== '' && Number.isFinite(Number(s.cppr))) {
    params.cppr = Math.round(Math.max(0, Math.min(100, Number(s.cppr))));
  }
  if (s.cpeq != null && s.cpeq !== '' && Number.isFinite(Number(s.cpeq))) {
    params.cpeq = Number(Math.max(0, Math.min(100, Number(s.cpeq))).toFixed(1));
  }
  if (s.cpep != null && s.cpep !== '' && Number.isFinite(Number(s.cpep))) {
    params.cpep = Number(Math.max(0, Math.min(10, Number(s.cpep))).toFixed(2));
  }
  if (s.llar != null && s.llar !== '' && Number.isFinite(Number(s.llar))) {
    params.llar = Math.round(Math.max(1, Math.min(5000, Number(s.llar))));
  }
  if (s.lltc === 'solar' || s.lltc === 'wind') {
    params.lltc = s.lltc;
  }
  if (s.llmd === 'fixed' || s.llmd === 'revshare') {
    params.llmd = s.llmd;
  }
  if (s.llfx != null && s.llfx !== '' && Number.isFinite(Number(s.llfx))) {
    params.llfx = Math.round(Math.max(0, Math.min(50000, Number(s.llfx))));
  }
  if (s.llrv != null && s.llrv !== '' && Number.isFinite(Number(s.llrv))) {
    params.llrv = Number(Math.max(0, Math.min(25, Number(s.llrv))).toFixed(2));
  }
  if (s.llpp != null && s.llpp !== '' && Number.isFinite(Number(s.llpp))) {
    params.llpp = Math.round(Math.max(50, Math.min(1000, Number(s.llpp))));
  }
  if (s.lltm != null && s.lltm !== '' && Number.isFinite(Number(s.lltm))) {
    params.lltm = Math.round(Math.max(5, Math.min(35, Number(s.lltm))));
  }
  if (s.llci != null && s.llci !== '' && Number.isFinite(Number(s.llci))) {
    params.llci = Math.round(Math.max(0, Math.min(50000, Number(s.llci))));
  }
  if (s.llds != null && s.llds !== '' && Number.isFinite(Number(s.llds))) {
    params.llds = Number(Math.max(0, Math.min(30, Number(s.llds))).toFixed(1));
  }
  return {
    schema: PROJECT_JSON_SCHEMA,
    exportedAt: exportedAt || new Date().toISOString(),
    params
  };
}

function hasForbiddenKeysDeep(obj) {
  if (!obj || typeof obj !== 'object') return false;
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    if (FORBIDDEN_JSON_KEYS.has(keys[i])) return true;
    const v = obj[keys[i]];
    if (v && typeof v === 'object' && hasForbiddenKeysDeep(v)) return true;
  }
  return false;
}

function validateAndSanitizeProjectJson(rawText, catalogCats) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, error: 'Arquivo vazio ou inválido.' };
  }
  const byteLen = typeof TextEncoder !== 'undefined'
    ? new TextEncoder().encode(rawText).length
    : rawText.length * 2;
  if (byteLen > PROJECT_JSON_MAX_BYTES) {
    return { ok: false, error: 'Arquivo excede o limite máximo de 256 KB.' };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'JSON inválido ou corrompido.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Estrutura JSON inválida (esperado objeto).' };
  }
  if (hasForbiddenKeysDeep(parsed)) {
    return { ok: false, error: 'Arquivo rejeitado: chaves não permitidas detectadas.' };
  }
  if (Object.prototype.hasOwnProperty.call(parsed, 'schema') && parsed.schema !== PROJECT_JSON_SCHEMA) {
    return { ok: false, error: 'Versão de schema não suportada (' + String(parsed.schema).slice(0, 40) + ').' };
  }
  const source = (Object.prototype.hasOwnProperty.call(parsed, 'params') &&
    parsed.params && typeof parsed.params === 'object' && !Array.isArray(parsed.params))
    ? parsed.params
    : parsed;
  const has = (k) => Object.prototype.hasOwnProperty.call(source, k) && source[k] !== null && source[k] !== undefined && source[k] !== '';
  const clampNum = (k, min, max, roundInt) => {
    if (!has(k)) return null;
    const n = Number(source[k]);
    if (!Number.isFinite(n)) return null;
    const c = Math.max(min, Math.min(max, n));
    return roundInt ? Math.round(c) : c;
  };
  const warnings = [];
  const checkCatalogId = (val, list, allowEmpty, label) => {
    if (val === null || val === undefined) return null;
    const str = String(val).trim();
    if (allowEmpty && str === '') return '';
    if (!str) return null;
    if (Array.isArray(list) && list.length > 0) {
      const exists = list.some((item) => item && item.id === str);
      if (!exists) {
        warnings.push(label + ' desconhecido ignorado (' + str.slice(0, 40) + ')');
        return null;
      }
    }
    return str;
  };
  const checkCatalogList = (rawList, list, label) => {
    if (rawList === null || rawList === undefined) return null;
    const arr = Array.isArray(rawList)
      ? rawList.map((x) => String(x).trim()).filter(Boolean)
      : (typeof rawList === 'string'
        ? rawList.split(',').map((x) => x.trim()).filter(Boolean)
        : null);
    if (!arr) return null;
    if (!Array.isArray(list) || !list.length) return arr.slice(0, 30);
    const validIds = new Set(list.map((i) => i && i.id).filter(Boolean));
    const kept = [];
    for (const id of arr) {
      if (validIds.has(id)) kept.push(id);
      else warnings.push(label + ' desconhecido ignorado (' + id.slice(0, 40) + ')');
    }
    return kept;
  };
  const cats = catalogCats || {};
  const rawBprof = has('bprof') ? String(source.bprof).toLowerCase().trim() : null;
  const rawTreg = has('treg') ? String(source.treg).trim() : null;
  const rawFby = has('fby') ? String(source.fby).trim() : null;
  const clean = {
    lat: clampNum('lat', -90, 90, false),
    lon: clampNum('lon', -180, 180, false),
    loc: has('loc') ? (sanitizeLocationLabel(source.loc) || null) : null,
    ghi: clampNum('ghi', 0.5, 12, false),
    wind: clampNum('wind', 0, 30, false),
    panel: has('panel') ? checkCatalogId(source.panel, cats.panels, false, 'Painel') : null,
    pqty: clampNum('pqty', 0, 500, true),
    turb: Object.prototype.hasOwnProperty.call(source, 'turb')
      ? checkCatalogId(source.turb, cats.turbines, true, 'Turbina')
      : null,
    tqty: clampNum('tqty', 0, 20, true),
    inv: has('inv') ? checkCatalogId(source.inv, cats.inverters, false, 'Inversor') : null,
    cable: has('cable') ? checkCatalogId(source.cable, cats.cables, false, 'Cabo') : null,
    cdist: clampNum('cdist', 1, 500, true),
    bat: Object.prototype.hasOwnProperty.call(source, 'bat')
      ? checkCatalogId(source.bat, cats.batteries, true, 'Bateria')
      : null,
    bqty: clampNum('bqty', 0, 50, true),
    load: clampNum('load', 1, 100000, false),
    str: Object.prototype.hasOwnProperty.call(source, 'str')
      ? checkCatalogId(source.str, cats.structures, true, 'Estrutura')
      : null,
    prot: Object.prototype.hasOwnProperty.call(source, 'prot')
      ? checkCatalogList(source.prot, cats.protections, 'Proteção')
      : null,
    acc: Object.prototype.hasOwnProperty.call(source, 'acc')
      ? checkCatalogList(source.acc, cats.accessories, 'Acessório')
      : null,
    tar: clampNum('tar', 0.1, 5, false),
    treg: (rawTreg && (rawTreg === 'custom' || Object.prototype.hasOwnProperty.call(TARIFF_REGION_PRESETS, rawTreg)))
      ? rawTreg
      : null,
    fby: (rawFby && Object.prototype.hasOwnProperty.call(FIOB_RULES, rawFby)) ? rawFby : null,
    sim: clampNum('sim', 0, 100, false),
    fbs: clampNum('fbs', 10, 45, false),
    wacc: clampNum('wacc', 2, 20, false),
    tesc: clampNum('tesc', 0, 20, false),
    fx: clampNum('fx', 3, 10, false),
    om: clampNum('om', 0, 5, false),
    kwp: clampNum('kwp', 0.5, 500, false),
    tilt: clampNum('tilt', 0, 90, false),
    bprof: (rawBprof === 'residential' || rawBprof === 'commercial' || rawBprof === 'rural') ? rawBprof : null,
    ckw: clampNum('ckw', 0.1, 100, false),
    tbp: clampNum('tbp', 0.1, 6, false),
    tbi: clampNum('tbi', 0.1, 6, false),
    tbf: clampNum('tbf', 0.05, 5, false),
    tbd: clampNum('tbd', 100, 365, true),
    fin: has('fin')
      ? (source.fin === true || source.fin === 1 || source.fin === '1' || source.fin === 'true')
      : null,
    fsys: (typeof source.fsys === 'string' && (source.fsys.toLowerCase() === 'price' || source.fsys.toLowerCase() === 'sac'))
      ? source.fsys.toLowerCase()
      : null,
    fdown: clampNum('fdown', 0, 100, false),
    fmon: clampNum('fmon', 1, 240, true),
    frat: clampNum('frat', 0, 5, false),
    fgrc: clampNum('fgrc', 0, 24, true),
    ga: has('ga')
      ? (source.ga === true || source.ga === 1 || source.ga === '1' || source.ga === 'true')
      : null,
    gadc: clampNum('gadc', 0, 50000, true),
    gadm: clampNum('gadm', 0, 50000, true),
    gakp: clampNum('gakp', 0, 5000000, true),
    gakf: clampNum('gakf', 0, 5000000, true),
    gadf: clampNum('gadf', 0, 500, false),
    gadp: clampNum('gadp', 0, 500, false),
    gavp: clampNum('gavp', 0, 10, false),
    gaap: clampNum('gaap', 0, 10, false),
    gafp: clampNum('gafp', 0, 10, false),
    gaad: clampNum('gaad', 0, 60, false),
    gaaf: clampNum('gaaf', 0, 50000, true),
    p90s: clampNum('p90s', 0, 20, false),
    p90l: clampNum('p90l', 0, 3, false),
    irep: has('irep')
      ? (source.irep === true || source.irep === 1 || source.irep === '1' || source.irep === 'true')
      : null,
    irepy: clampNum('irepy', 10, 15, true),
    irepp: clampNum('irepp', 0, 40, false),
    lshd: clampNum('lshd', 0, 30, false),
    lsoil: clampNum('lsoil', 0, 15, false),
    lunav: clampNum('lunav', 0, 3, false),
    trkc: clampNum('trkc', 0, 40, true),
    mg: has('mg')
      ? (source.mg === true || source.mg === 1 || source.mg === '1' || source.mg === 'true')
      : null,
    mgld: clampNum('mgld', 1, 100000, true),
    mgau: clampNum('mgau', 1, 5, false),
    mgdp: clampNum('mgdp', 1, 30, false),
    mgsf: clampNum('mgsf', 0.20, 0.60, false),
    mgod: clampNum('mgod', 1, 365, true),
    pcl: has('pcl') && typeof source.pcl === 'string' ? sanitizeProposalText(source.pcl, 120) : null,
    pct: has('pct') && typeof source.pct === 'string' ? sanitizeProposalText(source.pct, 120) : null,
    put: has('put') && typeof source.put === 'string' ? sanitizeProposalText(source.put, 120) : null,
    pen: has('pen') && typeof source.pen === 'string' ? sanitizeProposalText(source.pen, 120) : null,
    pval: clampNum('pval', 1, 180, true),
    irec: clampNum('irec', 0, 500, false),
    subd: clampNum('subd', 0, 40, false),
    subh: clampNum('subh', 1, 25, true),
    exp1: clampNum('exp1', 20, 80, true),
    expy: clampNum('expy', 2, 10, true),
    expd: clampNum('expd', 0, 8, false),
    expm: clampNum('expm', 0, 50000, true),
    cmw: clampNum('cmw', 10, 45, false),
    crc: clampNum('crc', 0, 300, true),
    cbr: clampNum('cbr', 15, 60, true),
    crg: clampNum('crg', 0, 40, true),
    fltv: clampNum('fltv', 1, 500, true),
    fltk: clampNum('fltk', 10, 1000, false),
    fltd: clampNum('fltd', 1, 31, true),
    flti: clampNum('flti', 2, 30, false),
    fltf: clampNum('fltf', 1, 20, false),
    flte: clampNum('flte', 8, 150, false),
    flts: clampNum('flts', 0, 100, false),
    fltc: clampNum('fltc', 0, 150000, true),
    pspk: clampNum('pspk', 10, 10000, true),
    pssh: clampNum('pssh', 5, 80, true),
    pshr: clampNum('pshr', 1, 4, false),
    psdt: clampNum('psdt', 0, 300, false),
    pssp: clampNum('pssp', 0, 5, false),
    pscx: clampNum('pscx', 500, 10000, true),
    cmu: clampNum('cmu', 20, 2000, true),
    cms: clampNum('cms', 0, 100, true),
    cmp: clampNum('cmp', 1, 1000, true),
    ppat: clampNum('ppat', 100, 1200, true),
    ppay: clampNum('ppay', 10, 20, true),
    ppae: clampNum('ppae', 0, 12, false),
    ppax: has('ppax')
      ? (source.ppax === true || source.ppax === 1 || source.ppax === '1' || source.ppax === 'true')
      : null,
    omsi: clampNum('omsi', 0, 5, false),
    omsl: clampNum('omsl', 80, 100, false),
    omsd: clampNum('omsd', 0, 180, true),
    omso: clampNum('omso', 0, 5, false),
    crte: clampNum('crte', 0, 100, true),
    crtm: clampNum('crtm', 0, 50, true),
    crts: clampNum('crts', 20, 95, true),
    txrg: (has('txrg') && (String(source.txrg).toLowerCase() === 'lucro_real' || String(source.txrg).toLowerCase() === 'simples_presumido'))
      ? String(source.txrg).toLowerCase()
      : null,
    txrt: clampNum('txrt', 0, 40, false),
    txdp: clampNum('txdp', 5, 25, true),
    txic: (has('txic') && (String(source.txic).toLowerCase() === 'exempt' || String(source.txic).toLowerCase() === 'partial_tusd' || String(source.txic).toLowerCase() === 'full_icms'))
      ? String(source.txic).toLowerCase()
      : null,
    hvit: clampNum('hvit', 0, 10000, false),
    hvpu: clampNum('hvpu', 1.05, 3.5, false),
    hvtr: clampNum('hvtr', 0, 5000, false),
    hvcp: clampNum('hvcp', 1.5, 6.5, false),
    hvhr: clampNum('hvhr', 1, 16, false),
    sswg: clampNum('sswg', 5, 50, true),
    sacx: clampNum('sacx', 0, 50, true),
    sagn: clampNum('sagn', 0, 50, true),
    satf: clampNum('satf', 0, 50, true),
    eflq: clampNum('eflq', 0, 50000, true),
    eflo: clampNum('eflo', 0, 2000, true),
    efln: clampNum('efln', 0, 2000, true),
    eflh: clampNum('eflh', 0, 24, false),
    efmq: clampNum('efmq', 0, 1000, true),
    efmc: clampNum('efmc', 0, 2000, false),
    efml: clampNum('efml', 10, 100, true),
    efmo: clampNum('efmo', 0.50, 0.97, false),
    efmn: clampNum('efmn', 0.51, 0.98, false),
    efmh: clampNum('efmh', 0, 24, false),
    efcx: clampNum('efcx', 0, 10000000, true),
    cpsp: clampNum('cpsp', 1, 5000, true),
    cpar: clampNum('cpar', 10, 25, false),
    cppr: clampNum('cppr', 0, 100, true),
    cpeq: clampNum('cpeq', 0, 100, false),
    cpep: clampNum('cpep', 0, 10, false),
    llar: clampNum('llar', 1, 5000, true),
    lltc: (has('lltc') && (String(source.lltc).toLowerCase() === 'solar' || String(source.lltc).toLowerCase() === 'wind'))
      ? String(source.lltc).toLowerCase()
      : null,
    llmd: (has('llmd') && (String(source.llmd).toLowerCase() === 'fixed' || String(source.llmd).toLowerCase() === 'revshare'))
      ? String(source.llmd).toLowerCase()
      : null,
    llfx: clampNum('llfx', 0, 50000, true),
    llrv: clampNum('llrv', 0, 25, false),
    llpp: clampNum('llpp', 50, 1000, true),
    lltm: clampNum('lltm', 5, 35, true),
    llci: clampNum('llci', 0, 50000, true),
    llds: clampNum('llds', 0, 30, false)
  };
  const hasAnyValid = SHARE_PARAM_KEYS.some((k) => clean[k] !== null && clean[k] !== undefined);
  if (!hasAnyValid) {
    return { ok: false, error: 'Nenhum parâmetro válido de simulação encontrado no arquivo.' };
  }
  return { ok: true, params: clean, warnings };
}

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

function getBatteryRoundTripEff(bat) {
  if (!bat) return 90;
  const rt = Number(bat.roundTripEffPct);
  if (Number.isFinite(rt) && rt >= 50 && rt <= 99) return rt;
  return 90;
}

function resolveSinCo2Factor(benchmarks) {
  const b = benchmarks || (typeof window !== 'undefined' ? (window.RenewHubBenchmarks || window.RENEWHUB_BENCHMARKS) : null);
  if (b) {
    let avoided = null;
    let inventory = null;
    if (typeof b.getBrazilCo2Factor === 'function') {
      avoided = Number(b.getBrazilCo2Factor('avoided'));
      inventory = Number(b.getBrazilCo2Factor('inventory'));
    } else if (b.co2GridBrazil && typeof b.co2GridBrazil.getBrazilCo2Factor === 'function') {
      avoided = Number(b.co2GridBrazil.getBrazilCo2Factor('avoided'));
      inventory = Number(b.co2GridBrazil.getBrazilCo2Factor('inventory'));
    } else if (b.co2GridBrazil && b.co2GridBrazil.operatingMargin) {
      avoided = Number(b.co2GridBrazil.operatingMargin.kgCO2PerKwh);
      inventory = Number(b.co2GridBrazil.averageFactor && b.co2GridBrazil.averageFactor.kgCO2PerKwh);
    }
    if (Number.isFinite(avoided) && avoided > 0) {
      const year = (b.co2GridBrazil && b.co2GridBrazil.year) ? b.co2GridBrazil.year : 2025;
      const src = (b.co2GridBrazil && b.co2GridBrazil.source) ? b.co2GridBrazil.source : 'MCTI / SIRENE';
      return {
        factorKgPerKwh: avoided,
        inventoryFactorKgPerKwh: (Number.isFinite(inventory) && inventory > 0) ? inventory : 0.0461,
        source: `${src} ${year} (Margem de Operação)`,
        usedOfficial: true
      };
    }
  }
  return {
    factorKgPerKwh: SIM_CO2_KG_PER_KWH,
    inventoryFactorKgPerKwh: null,
    source: 'SIN ref. padrão (fallback)',
    usedOfficial: false
  };
}

const FALLBACK_LOAD_SHARES_24H = {
  residential: [0.022, 0.019, 0.018, 0.017, 0.018, 0.022, 0.032, 0.04, 0.038, 0.035, 0.034, 0.038, 0.044, 0.041, 0.037, 0.036, 0.04, 0.052, 0.078, 0.088, 0.084, 0.072, 0.056, 0.039],
  commercial: [0.016, 0.015, 0.015, 0.015, 0.015, 0.017, 0.022, 0.036, 0.055, 0.068, 0.073, 0.07, 0.064, 0.07, 0.075, 0.075, 0.071, 0.062, 0.045, 0.034, 0.027, 0.023, 0.02, 0.017],
  rural: [0.018, 0.016, 0.015, 0.015, 0.018, 0.032, 0.068, 0.076, 0.072, 0.062, 0.05, 0.044, 0.04, 0.038, 0.038, 0.04, 0.046, 0.056, 0.066, 0.062, 0.046, 0.034, 0.026, 0.022]
};

// Curva solar horária normalizada (06h–18h, soma = 1.0000)
const SOLAR_HOURLY_SHARES_24H = [
  0, 0, 0, 0, 0, 0,
  0.015, 0.045, 0.085, 0.115, 0.135, 0.145,
  0.145, 0.125, 0.095, 0.058, 0.027, 0.010,
  0, 0, 0, 0, 0, 0
];

const WHITE_TARIFF_PEAK_HOURS = [18, 19, 20];
const WHITE_TARIFF_INTER_HOURS = [17, 21];

function resolveScaledLoad24h(profileKey, dailyLoadKwh, benchmarks) {
  const safeKey = (profileKey === 'commercial' || profileKey === 'rural' || profileKey === 'residential')
    ? profileKey
    : 'residential';
  const safeDaily = Math.max(0.5, Number(dailyLoadKwh) || 12);
  const b = benchmarks || (typeof window !== 'undefined' ? (window.RenewHubBenchmarks || window.RENEWHUB_BENCHMARKS) : null);
  if (b && typeof b.scaleLoadProfile24h === 'function') {
    const arr = b.scaleLoadProfile24h(safeKey, safeDaily);
    if (Array.isArray(arr) && arr.length === 24) {
      const meta = b.loadProfiles24h && b.loadProfiles24h[safeKey];
      return {
        profileKey: safeKey,
        profileName: meta ? meta.name : safeKey,
        source: (b.loadProfiles24h && b.loadProfiles24h.source) || 'EPE / ANEEL / NREL',
        hourlyKwh: arr.map((v) => Number(v) || 0)
      };
    }
  }
  const shares = FALLBACK_LOAD_SHARES_24H[safeKey] || FALLBACK_LOAD_SHARES_24H.residential;
  return {
    profileKey: safeKey,
    profileName: safeKey === 'commercial' ? 'Comercial (Diurno 09h–18h)' : safeKey === 'rural' ? 'Rural / Irrigação' : 'Residencial (Pico 18h–21h)',
    source: 'Curva típica Brasil (fallback)',
    hourlyKwh: shares.map((s) => Number((s * safeDaily).toFixed(4)))
  };
}

function computeBessWhiteTariff({
  battery,
  batteryQty,
  inverter,
  inverterCount = 1,
  criticalLoadKw = 1.5,
  tbPonta = 1.45,
  tbInter = 0.95,
  tbFora = 0.62,
  tbDays = 252,
  dailyLoadKwh = 12,
  loadProfileKey = 'residential',
  solarAnnualKwh = 0,
  windAnnualKwh = 0,
  benchmarks = null
}) {
  const safeQty = Math.max(0, Number(batteryQty) || 0);
  const hasBess = Boolean(battery && safeQty > 0);
  const unitKwh = hasBess ? getBatteryKwh(battery) : 0;
  const totalNominalKwh = hasBess ? unitKwh * safeQty : 0;
  const dodPct = hasBess ? getBatteryDod(battery) : 90;
  const rtEffPct = hasBess ? getBatteryRoundTripEff(battery) : 90;
  const rtEff = rtEffPct / 100;
  const usableKwh = totalNominalKwh * (dodPct / 100);
  const deliverableKwh = usableKwh * rtEff;

  const parseFiniteClamp = (v, def, min, max) => {
    const n = (v === '' || v === null || v === undefined) ? NaN : Number(v);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
  };
  const safeCriticalKw = parseFiniteClamp(criticalLoadKw, 1.5, 0.1, 100);
  const safePonta = parseFiniteClamp(tbPonta, 1.45, 0, 6);
  const safeInter = parseFiniteClamp(tbInter, 0.95, 0, 6);
  const safeFora = parseFiniteClamp(tbFora, 0.62, 0, 5);
  const safeDays = Math.max(100, Math.min(365, Math.round(Number(tbDays) || 252)));

  const safeInvCount = Math.max(1, Number(inverterCount) || 1);
  const invRatedKw = inverter ? (Number(inverter.ratedKw) || 0) : 0;
  const invTotalKw = invRatedKw * safeInvCount;
  const invDescriptor = inverter ? `${inverter.subtype || ''} ${inverter.name || ''}` : '';
  const isHybridOrOffgrid = Boolean(inverter && /h[ií]brid|off[- ]?grid|offgrid/i.test(invDescriptor));
  const criticalExceedsInverter = invTotalKw > 0 && safeCriticalKw > invTotalKw;

  const backupHours = deliverableKwh > 0 ? deliverableKwh / safeCriticalKw : 0;
  const backupHoursAtInverterLimit = (deliverableKwh > 0 && invTotalKw > 0) ? deliverableKwh / invTotalKw : 0;

  // Curva 24h (loadProfiles24h)
  const load24 = resolveScaledLoad24h(loadProfileKey, dailyLoadKwh, benchmarks);
  const dailySolarKwh = Math.max(0, Number(solarAnnualKwh) || 0) / 365;
  const hourlyWindKw = (Math.max(0, Number(windAnnualKwh) || 0) / 365) / 24;
  const genKw24 = SOLAR_HOURLY_SHARES_24H.map((s) => Number((s * dailySolarKwh + hourlyWindKw).toFixed(3)));
  const loadKw24 = load24.hourlyKwh.map((v) => Number(v.toFixed(3)));

  // Spread líquido descontando eficiência ida/volta (Ponta 18h–21h e Intermediária 17h/21h)
  const effectiveChargeCostPerKwh = rtEff > 0 ? (safeFora / rtEff) : safeFora;
  const netSpreadPerKwh = safePonta - effectiveChargeCostPerKwh;
  const interSpreadPerKwh = safeInter - effectiveChargeCostPerKwh;
  const spreadPositive = netSpreadPerKwh > 0 || interSpreadPerKwh > 0;

  // Demanda nos 3h de Ponta (18h, 19h, 20h) e 2h Intermediárias (17h, 21h)
  const peakProfileKwh3h = WHITE_TARIFF_PEAK_HOURS.reduce((acc, h) => acc + (loadKw24[h] || 0), 0);
  const peakCriticalKwh3h = safeCriticalKw * WHITE_TARIFF_PEAK_HOURS.length;
  const peakDemandKwhDay = Math.max(peakProfileKwh3h, peakCriticalKwh3h);
  const maxInvPeakKwh = invTotalKw > 0 ? invTotalKw * WHITE_TARIFF_PEAK_HOURS.length : Infinity;
  const shiftedPeakKwhDay = (hasBess && netSpreadPerKwh > 0)
    ? Math.min(deliverableKwh, peakDemandKwhDay, maxInvPeakKwh)
    : 0;

  const remainingDeliverableKwh = Math.max(0, deliverableKwh - shiftedPeakKwhDay);
  const interProfileKwh2h = WHITE_TARIFF_INTER_HOURS.reduce((acc, h) => acc + (loadKw24[h] || 0), 0);
  const interCriticalKwh2h = safeCriticalKw * WHITE_TARIFF_INTER_HOURS.length;
  const interDemandKwhDay = Math.max(interProfileKwh2h, interCriticalKwh2h);
  const maxInvInterKwh = invTotalKw > 0 ? invTotalKw * WHITE_TARIFF_INTER_HOURS.length : Infinity;
  const shiftedInterKwhDay = (hasBess && interSpreadPerKwh > 0 && remainingDeliverableKwh > 0)
    ? Math.min(remainingDeliverableKwh, interDemandKwhDay, maxInvInterKwh)
    : 0;

  const shiftedKwhDay = shiftedPeakKwhDay + shiftedInterKwhDay;
  const peakArbitrageBrl = (hasBess && netSpreadPerKwh > 0 && shiftedPeakKwhDay > 0)
    ? shiftedPeakKwhDay * netSpreadPerKwh * safeDays
    : 0;
  const interArbitrageBrl = (hasBess && interSpreadPerKwh > 0 && shiftedInterKwhDay > 0)
    ? shiftedInterKwhDay * interSpreadPerKwh * safeDays
    : 0;
  const annualArbitrageBrl = peakArbitrageBrl + interArbitrageBrl;

  const bessCapexBrl = hasBess ? safeQty * getItemPrice(battery) : 0;
  const bessIncrementalPaybackYears = (bessCapexBrl > 0 && annualArbitrageBrl > 0)
    ? bessCapexBrl / annualArbitrageBrl
    : null;

  // Simulação horária 24h de carga/descarga BESS e SoC (%)
  const bessChargeKw24 = new Array(24).fill(0);
  const bessDischargeKw24 = new Array(24).fill(0);
  const socPct24 = new Array(24).fill(0);

  if (hasBess && usableKwh > 0) {
    const maxPowerKw = invTotalKw > 0 ? invTotalKw : Math.max(safeCriticalKw, usableKwh * 0.5);
    const sqrtEff = Math.sqrt(rtEff);
    let storedKwh = usableKwh * 0.25; // reserva inicial 25% do útil

    for (let h = 0; h < 24; h++) {
      const surplus = genKw24[h] - loadKw24[h];
      const isPeak = WHITE_TARIFF_PEAK_HOURS.includes(h);

      if (surplus > 0 && storedKwh < usableKwh) {
        const roomKwh = usableKwh - storedKwh;
        const chargeInputKw = Math.min(surplus, maxPowerKw, roomKwh / sqrtEff);
        storedKwh = Math.min(usableKwh, storedKwh + chargeInputKw * sqrtEff);
        bessChargeKw24[h] = Number(chargeInputKw.toFixed(3));
      } else if (!isPeak && h >= 14 && h <= 16 && storedKwh < usableKwh && spreadPositive) {
        // Pré-carga Fora de Ponta antes das 18h se solar não completou 100%
        const roomKwh = usableKwh - storedKwh;
        const gridChargeKw = Math.min(maxPowerKw * 0.6, roomKwh / sqrtEff);
        storedKwh = Math.min(usableKwh, storedKwh + gridChargeKw * sqrtEff);
        bessChargeKw24[h] = Number(gridChargeKw.toFixed(3));
      } else if (isPeak && storedKwh > 0) {
        const netDeficit = Math.max(0, loadKw24[h] - genKw24[h]);
        const targetDischarge = Math.max(netDeficit, safeCriticalKw * 0.5);
        const dischargeOutKw = Math.min(targetDischarge, maxPowerKw, storedKwh * sqrtEff);
        storedKwh = Math.max(0, storedKwh - dischargeOutKw / sqrtEff);
        bessDischargeKw24[h] = Number(dischargeOutKw.toFixed(3));
      }
      socPct24[h] = Number(((storedKwh / usableKwh) * 100).toFixed(1));
    }
  }

  // Alertas acessíveis (símbolo + texto, nunca só cor)
  const alerts = [];
  if (!hasBess) {
    alerts.push({
      level: 'info',
      symbol: 'ℹ',
      text: 'Nenhuma bateria selecionada — escolha uma bateria LFP no painel esquerdo ou clique em "Aplicar Bateria LFP + Inversor Híbrido" para simular backup e arbitragem.'
    });
  }
  if (criticalExceedsInverter) {
    alerts.push({
      level: 'danger',
      symbol: '⚠',
      text: `Carga crítica (${fmtDec(safeCriticalKw, 1)} kW) excede a potência nominal total do(s) inversor(es) (${fmtDec(invTotalKw, 1)} kW${safeInvCount > 1 ? ` · ${safeInvCount}×${fmtDec(invRatedKw, 1)} kW` : ''}) — reduza a carga crítica ou escolha um inversor de maior potência.`
    });
  }
  if (inverter && !isHybridOrOffgrid) {
    alerts.push({
      level: 'warn',
      symbol: '▲',
      text: `Inversor selecionado (${inverter.name}) é on-grid — operação de backup e arbitragem BESS requer inversor híbrido ou off-grid.`
    });
  }
  if (hasBess && !spreadPositive) {
    alerts.push({
      level: 'warn',
      symbol: '▲',
      text: `Spread líquido negativo (R$ ${fmtDec(netSpreadPerKwh, 2)}/kWh) após perdas ida/volta (${Math.round(rtEffPct)}%) — custo efetivo Fora de Ponta (R$ ${fmtDec(effectiveChargeCostPerKwh, 2)}/kWh) supera a Ponta (R$ ${fmtDec(safePonta, 2)}/kWh).`
    });
  }
  if (hasBess && !criticalExceedsInverter && isHybridOrOffgrid && spreadPositive) {
    alerts.push({
      level: 'ok',
      symbol: '✓',
      text: `Conjunto compatível (Grupo B): inversor híbrido/off-grid suporta a carga crítica (${fmtDec(safeCriticalKw, 1)} ≤ ${fmtDec(invTotalKw, 1)} kW) com spread líquido positivo de R$ ${fmtDec(netSpreadPerKwh, 2)}/kWh na Ponta${interSpreadPerKwh > 0 ? ` e R$ ${fmtDec(interSpreadPerKwh, 2)}/kWh na Intermediária` : ''}.`
    });
  }

  return {
    scope: 'Grupo B (Baixa Tensão — Tarifa Branca ANEEL)',
    hasBess,
    batteryName: hasBess ? battery.name : 'Nenhuma',
    batteryQty: safeQty,
    totalNominalKwh,
    dodPct,
    rtEffPct,
    rtEff,
    usableKwh,
    deliverableKwh,
    criticalLoadKw: safeCriticalKw,
    invRatedKw,
    invTotalKw,
    isHybridOrOffgrid,
    criticalExceedsInverter,
    backupHours,
    backupHoursAtInverterLimit,
    tbPonta: safePonta,
    tbInter: safeInter,
    tbFora: safeFora,
    tbDays: safeDays,
    peakProfileKwh3h,
    peakDemandKwhDay,
    shiftedPeakKwhDay,
    shiftedInterKwhDay,
    shiftedKwhDay,
    effectiveChargeCostPerKwh,
    netSpreadPerKwh,
    interSpreadPerKwh,
    spreadPositive,
    peakArbitrageBrl,
    interArbitrageBrl,
    annualArbitrageBrl,
    bessCapexBrl,
    bessIncrementalPaybackYears,
    alerts,
    hourly24h: {
      labels: Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}h`),
      profileKey: load24.profileKey,
      profileName: load24.profileName,
      source: load24.source,
      genKw: genKw24,
      loadKw: loadKw24,
      bessChargeKw: bessChargeKw24,
      bessDischargeKw: bessDischargeKw24,
      socPct: socPct24
    }
  };
}


const MICROGRID_DEFAULTS = {
  enabled: false,
  criticalLoadKwhDay: 120,
  autonomyDays: 2,
  dieselPriceBrlPerL: 6.10,
  specificFuelLPerKwh: 0.30,
  operatingDaysPerYear: 365
};

const MICROGRID_PRESETS = {
  agro: {
    label: 'Agronegócio / Pivô',
    criticalLoadKwhDay: 120,
    autonomyDays: 2,
    dieselPriceBrlPerL: 6.10,
    specificFuelLPerKwh: 0.30,
    operatingDaysPerYear: 365
  },
  hospital: {
    label: 'Hospital / Clínica (Backup)',
    criticalLoadKwhDay: 250,
    autonomyDays: 2,
    dieselPriceBrlPerL: 6.10,
    specificFuelLPerKwh: 0.28,
    operatingDaysPerYear: 45
  },
  remoto: {
    label: 'Remoto / Mineração',
    criticalLoadKwhDay: 500,
    autonomyDays: 3,
    dieselPriceBrlPerL: 6.80,
    specificFuelLPerKwh: 0.30,
    operatingDaysPerYear: 365
  }
};

const DIESEL_CO2_KG_PER_L = 2.68;
const DIESEL_GEN_OM_BRL_PER_KWH = 0.18;
const MAX_HYBRID_DIESEL_DISPLACEMENT = 0.85;

function computeHybridMicrogridDiesel({
  enabled = MICROGRID_DEFAULTS.enabled,
  criticalLoadKwhDay = MICROGRID_DEFAULTS.criticalLoadKwhDay,
  autonomyDays = MICROGRID_DEFAULTS.autonomyDays,
  dieselPriceBrlPerL = MICROGRID_DEFAULTS.dieselPriceBrlPerL,
  specificFuelLPerKwh = MICROGRID_DEFAULTS.specificFuelLPerKwh,
  operatingDaysPerYear = MICROGRID_DEFAULTS.operatingDaysPerYear,
  bessWhiteTariff = null,
  battery = null,
  solarAnnualKwh = 0,
  windAnnualKwh = 0,
  renewableLcoeBrlPerMwh = null,
  totalCapexBrl = 0,
  omAnnualBrl = 0
} = {}) {
  const clampNum = (v, min, max) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return min;
    return Math.max(min, Math.min(max, n));
  };

  const isEnabled = Boolean(enabled);
  const safeLoadKwhDay = clampNum(criticalLoadKwhDay, 1, 100000);
  const safeAutonomyDays = clampNum(autonomyDays, 1, 5);
  const safeDieselPrice = clampNum(dieselPriceBrlPerL, 1, 30);
  const safeSfc = clampNum(specificFuelLPerKwh, 0.20, 0.60);
  const safeOpDays = Math.round(clampNum(operatingDaysPerYear, 1, 365));

  // Reaproveita DoD, eficiência ida/volta e capacidade entregável da lógica BESS existente (sem duplicação)
  const dodPct = (bessWhiteTariff && Number.isFinite(Number(bessWhiteTariff.dodPct)) && Number(bessWhiteTariff.dodPct) > 0)
    ? Number(bessWhiteTariff.dodPct)
    : (battery ? getBatteryDod(battery) : 90);
  const rtEffPct = (bessWhiteTariff && Number.isFinite(Number(bessWhiteTariff.rtEffPct)) && Number(bessWhiteTariff.rtEffPct) > 0)
    ? Number(bessWhiteTariff.rtEffPct)
    : (battery ? getBatteryRoundTripEff(battery) : 90);
  const rtEff = Math.max(0.1, Math.min(1, rtEffPct / 100));
  const hasBess = Boolean(bessWhiteTariff && bessWhiteTariff.hasBess && Number(bessWhiteTariff.deliverableKwh) > 0);
  const currentDeliverableKwh = hasBess ? Math.max(0, Number(bessWhiteTariff.deliverableKwh) || 0) : 0;
  const currentNominalKwh = hasBess ? Math.max(0, Number(bessWhiteTariff.totalNominalKwh) || 0) : 0;
  const bessCapexBrl = hasBess ? Math.max(0, Number(bessWhiteTariff.bessCapexBrl) || 0) : 0;

  // Dimensionamento do banco BESS para a autonomia desejada
  const requiredUsableKwh = safeLoadKwhDay * safeAutonomyDays;
  const effectiveBessFactor = Math.max(0.1, (dodPct / 100) * rtEff);
  const requiredNominalKwh = requiredUsableKwh / effectiveBessFactor;
  const bessCoveragePct = requiredUsableKwh > 0
    ? Math.min(100, (currentDeliverableKwh / requiredUsableKwh) * 100)
    : 0;
  const additionalBessKwhNeeded = Math.max(0, requiredUsableKwh - currentDeliverableKwh);
  const additionalBessNominalNeeded = additionalBessKwhNeeded / effectiveBessFactor;

  // Deslocamento realista de diesel (teto técnico 85% híbrido contínuo; 35% sem BESS)
  const annualMicrogridLoadKwh = safeLoadKwhDay * safeOpDays;
  const safeSolarAnnualKwh = Math.max(0, Number(solarAnnualKwh) || 0);
  const safeWindAnnualKwh = Math.max(0, Number(windAnnualKwh) || 0);
  const totalRenewableAnnualKwh = safeSolarAnnualKwh + safeWindAnnualKwh;
  const dailySolarKwh = totalRenewableAnnualKwh / 365;

  const rawDailyCoverage = Math.min(1, dailySolarKwh / safeLoadKwhDay);
  const storageFactor = hasBess
    ? Math.min(1, 0.45 + 0.55 * Math.min(1, currentDeliverableKwh / Math.max(1, safeLoadKwhDay)))
    : 0.35;
  const rawRenewableShare = rawDailyCoverage * storageFactor;
  const dieselDisplacementFrac = Math.max(0, Math.min(MAX_HYBRID_DIESEL_DISPLACEMENT, rawRenewableShare));
  const dieselDisplacementPct = dieselDisplacementFrac * 100;

  // Combustível, custo anual, LCOE e CO2 (2,68 kgCO2/L)
  const baselineDieselLitersYear = annualMicrogridLoadKwh * safeSfc;
  const savedDieselLitersYear = baselineDieselLitersYear * dieselDisplacementFrac;
  const residualDieselLitersYear = Math.max(0, baselineDieselLitersYear - savedDieselLitersYear);

  const baselineAnnualFuelBrl = baselineDieselLitersYear * safeDieselPrice;
  const annualDieselSavingsBrl = savedDieselLitersYear * safeDieselPrice;
  const residualAnnualFuelBrl = Math.max(0, baselineAnnualFuelBrl - annualDieselSavingsBrl);

  const baselineCo2TonsYear = (baselineDieselLitersYear * DIESEL_CO2_KG_PER_L) / 1000;
  const co2AvoidedTonsYear = (savedDieselLitersYear * DIESEL_CO2_KG_PER_L) / 1000;
  const residualCo2TonsYear = Math.max(0, baselineCo2TonsYear - co2AvoidedTonsYear);

  const lcoeDiesel100BrlPerMwh = (safeSfc * safeDieselPrice + DIESEL_GEN_OM_BRL_PER_KWH) * 1000;

  let safeRenLcoe = (
    renewableLcoeBrlPerMwh != null &&
    Number.isFinite(Number(renewableLcoeBrlPerMwh)) &&
    Number(renewableLcoeBrlPerMwh) > 0
  )
    ? Number(renewableLcoeBrlPerMwh)
    : null;
  if (safeRenLcoe === null) {
    const capexSafe = Math.max(0, Number(totalCapexBrl) || 0);
    const omSafe = Math.max(0, Number(omAnnualBrl) || 0);
    const annualizedCost = (capexSafe / 25) + omSafe;
    safeRenLcoe = totalRenewableAnnualKwh > 0
      ? (annualizedCost / totalRenewableAnnualKwh) * 1000
      : lcoeDiesel100BrlPerMwh;
  }

  const lcoeHybridBrlPerMwh =
    (dieselDisplacementFrac * safeRenLcoe) +
    ((1 - dieselDisplacementFrac) * lcoeDiesel100BrlPerMwh);
  const lcoeReductionPct = lcoeDiesel100BrlPerMwh > 0
    ? ((lcoeDiesel100BrlPerMwh - lcoeHybridBrlPerMwh) / lcoeDiesel100BrlPerMwh) * 100
    : 0;

  const alerts = [];
  if (totalRenewableAnnualKwh <= 0) {
    alerts.push({
      level: 'warn',
      text: 'Geração renovável atual é 0 kWh/ano: selecione módulos FV ou aerogerador para deslocar consumo de diesel.'
    });
  } else if (!hasBess) {
    alerts.push({
      level: 'warn',
      text: 'Sem banco BESS selecionado: deslocamento de diesel limitado a ≤ 35% (apenas horas de sol). Adicione baterias para operar à noite e atingir até 85%.'
    });
  } else if (additionalBessKwhNeeded > 0.5) {
    alerts.push({
      level: 'info',
      text: 'Banco BESS atual (' + fmtDec(currentDeliverableKwh, 1) + ' kWh entregáveis) cobre ' +
        fmtDec(bessCoveragePct, 0) + '% dos ' + fmtDec(requiredUsableKwh, 1) +
        ' kWh úteis para ' + fmtDec(safeAutonomyDays, 1) + ' dia(s). Complemento sugerido: +' +
        fmtDec(additionalBessNominalNeeded, 1) + ' kWh nominais.'
    });
  }

  const badgeText = isEnabled
    ? ('-' + fmtDec(dieselDisplacementPct, 0) + '% Diesel · ' + fmtDec(co2AvoidedTonsYear, 1) + ' tCO₂/ano')
    : 'Opcional · Microgrid / Backup';

  return {
    enabled: isEnabled,
    badgeText,
    criticalLoadKwhDay: safeLoadKwhDay,
    autonomyDays: safeAutonomyDays,
    dieselPriceBrlPerL: safeDieselPrice,
    specificFuelLPerKwh: safeSfc,
    operatingDaysPerYear: safeOpDays,
    annualMicrogridLoadKwh,
    dailySolarKwh,
    hasBess,
    dodPct,
    rtEffPct,
    rtEff,
    bessCapexBrl,
    currentNominalKwh,
    currentDeliverableKwh,
    requiredUsableKwh,
    requiredNominalKwh,
    bessCoveragePct,
    additionalBessKwhNeeded,
    additionalBessNominalNeeded,
    dieselDisplacementPct,
    baselineDieselLitersYear,
    savedDieselLitersYear,
    residualDieselLitersYear,
    baselineAnnualFuelBrl,
    annualDieselSavingsBrl,
    residualAnnualFuelBrl,
    baselineCo2TonsYear,
    co2AvoidedTonsYear,
    residualCo2TonsYear,
    lcoeDiesel100BrlPerMwh,
    renewableLcoeBrlPerMwh: safeRenLcoe,
    lcoeHybridBrlPerMwh,
    lcoeReductionPct,
    alerts
  };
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

function isValidMonthlyArray(arr) {
  return (
    Array.isArray(arr) &&
    arr.length === 12 &&
    arr.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0) &&
    arr.some((v) => v > 0)
  );
}

function resolveMonthlyResourceData(location, contextObj) {
  const loc = location || DEFAULT_LOCATION;
  const ctx = contextObj && typeof contextObj === 'object' ? contextObj : null;
  const south = typeof loc.lat === 'number' ? loc.lat < 0 : true;
  const ghiRef = Number(loc.climatologyGhi ?? loc.ghi ?? DEFAULT_LOCATION.climatologyGhi) || 4.53;
  const windRef = Number(loc.ws50m ?? loc.wind ?? DEFAULT_LOCATION.ws50m) || 4.98;

  const fallbackGhiCurve = south
    ? [1.14, 1.10, 1.04, 0.94, 0.84, 0.78, 0.82, 0.93, 1.00, 1.09, 1.14, 1.18]
    : [0.78, 0.86, 0.98, 1.08, 1.15, 1.18, 1.16, 1.10, 1.00, 0.92, 0.82, 0.77];

  const fallbackWindCurve = south
    ? [0.92, 0.90, 0.93, 0.96, 1.00, 1.04, 1.08, 1.12, 1.10, 1.04, 0.97, 0.94]
    : [1.10, 1.08, 1.04, 0.98, 0.92, 0.88, 0.86, 0.90, 0.96, 1.04, 1.10, 1.14];

  let monthlyGhi;
  let ghiSource = 'seasonal';
  if (ctx && isValidMonthlyArray(ctx.monthlyGhi)) {
    monthlyGhi = ctx.monthlyGhi.slice();
    ghiSource = 'nasa';
  } else if (isValidMonthlyArray(loc.monthlyGhi)) {
    monthlyGhi = loc.monthlyGhi.slice();
    ghiSource = 'nasa';
  } else {
    const avgG = fallbackGhiCurve.reduce((a, b) => a + b, 0) / 12;
    monthlyGhi = fallbackGhiCurve.map((f) => parseFloat(((f / avgG) * ghiRef).toFixed(3)));
  }

  let monthlyWind;
  let windSource = 'seasonal';
  if (ctx && isValidMonthlyArray(ctx.monthlyWind)) {
    monthlyWind = ctx.monthlyWind.slice();
    windSource = 'nasa';
  } else if (isValidMonthlyArray(loc.monthlyWind)) {
    monthlyWind = loc.monthlyWind.slice();
    windSource = 'nasa';
  } else {
    const avgW = fallbackWindCurve.reduce((a, b) => a + b, 0) / 12;
    monthlyWind = fallbackWindCurve.map((f) => parseFloat(((f / avgW) * windRef).toFixed(3)));
  }

  const sourceLabel = (ghiSource === 'nasa' || windSource === 'nasa')
    ? 'NASA POWER mensal'
    : 'Curva sazonal estimada';

  return { monthlyGhi, monthlyWind, ghiSource, windSource, sourceLabel };
}

function computeMonthlySceeBalance({
  solarAnnualKwh,
  windAnnualKwh,
  dailyLoadKwh,
  location,
  context
}) {
  const safeSolar = Math.max(0, Number(solarAnnualKwh) || 0);
  const safeWind = Math.max(0, Number(windAnnualKwh) || 0);
  const safeDailyLoad = Math.max(0, Number(dailyLoadKwh) || 0);
  const res = resolveMonthlyResourceData(location, context);

  const solarRaw = res.monthlyGhi.map((g, i) => Math.max(0, g) * DAYS_IN_MONTH[i]);
  const solarSum = solarRaw.reduce((a, b) => a + b, 0);
  const solarWeights = solarSum > 0
    ? solarRaw.map((v) => v / solarSum)
    : DAYS_IN_MONTH.map((d) => d / 365);

  const windRaw = res.monthlyWind.map((w, i) => Math.max(0, w) * DAYS_IN_MONTH[i]);
  const windSum = windRaw.reduce((a, b) => a + b, 0);
  const windWeights = windSum > 0
    ? windRaw.map((v) => v / windSum)
    : DAYS_IN_MONTH.map((d) => d / 365);

  let prevCredits = 0;
  let totalSolarKwh = 0;
  let totalWindKwh = 0;
  let totalGenerationKwh = 0;
  let totalConsumptionKwh = 0;
  let totalGridDeficitKwh = 0;
  let peakCreditsKwh = 0;
  let monthsWithSurplus = 0;
  let monthsWithGridDeficit = 0;

  const months = NASA_MONTH_KEYS.map((key, i) => {
    const days = DAYS_IN_MONTH[i];
    const solarKwh = Math.round(safeSolar * solarWeights[i]);
    const windKwh = Math.round(safeWind * windWeights[i]);
    const generationKwh = solarKwh + windKwh;
    const consumptionKwh = Math.round(safeDailyLoad * days);
    const netBalanceKwh = generationKwh - consumptionKwh;
    const rawBank = prevCredits + netBalanceKwh;
    const sceeCreditsKwh = Math.max(0, rawBank);
    const gridDeficitKwh = rawBank < 0 ? Math.abs(rawBank) : 0;
    prevCredits = sceeCreditsKwh;

    totalSolarKwh += solarKwh;
    totalWindKwh += windKwh;
    totalGenerationKwh += generationKwh;
    totalConsumptionKwh += consumptionKwh;
    totalGridDeficitKwh += gridDeficitKwh;
    if (sceeCreditsKwh > peakCreditsKwh) peakCreditsKwh = sceeCreditsKwh;
    if (netBalanceKwh >= 0) monthsWithSurplus += 1;
    if (gridDeficitKwh > 0) monthsWithGridDeficit += 1;

    return {
      key,
      label: MONTH_LABELS[i],
      days,
      ghiDay: res.monthlyGhi[i],
      windMs: res.monthlyWind[i],
      solarKwh,
      windKwh,
      generationKwh,
      consumptionKwh,
      netBalanceKwh,
      sceeCreditsKwh,
      gridDeficitKwh
    };
  });

  return {
    months,
    monthlySolar: months.map((m) => m.solarKwh),
    monthlyWind: months.map((m) => m.windKwh),
    ghiSource: res.ghiSource,
    windSource: res.windSource,
    sourceLabel: res.sourceLabel,
    totals: {
      totalSolarKwh,
      totalWindKwh,
      totalGenerationKwh,
      totalConsumptionKwh,
      totalNetBalanceKwh: totalGenerationKwh - totalConsumptionKwh,
      endingCreditsKwh: prevCredits,
      peakCreditsKwh,
      totalGridDeficitKwh,
      monthsWithSurplus,
      monthsWithGridDeficit
    }
  };
}

function buildScenarioSnapshot(sim, sel, location) {
  const parts = [];
  if (sel && sel.panel && sel.panelQty > 0) {
    parts.push(`${sel.panelQty}× ${sel.panel.name} (${fmtDec(sim.solarKwp, 2)} kWp)`);
  }
  if (sel && sel.turbine && sel.turbineQty > 0) {
    parts.push(`${sel.turbineQty}× ${sel.turbine.name}`);
  }
  if (sel && sel.battery && sel.batteryQty > 0) {
    parts.push(`${sel.batteryQty}× Bateria (${fmtDec(sim.batteryUsableKwh, 1)} kWh úteis)`);
  }
  return {
    savedAt: new Date().toISOString(),
    label: parts.length ? parts.join(' + ') : 'Sistema personalizado',
    locationLabel: (location && location.label) ? location.label : '—',
    capexBrl: Number(sim.totalCostBrl) || 0,
    annualKwh: Number(sim.totalAnnualKwh) || 0,
    paybackYears: sim.paybackYears != null && Number.isFinite(sim.paybackYears) ? sim.paybackYears : null,
    npv25yBrl: sim.cashflow25y && Number.isFinite(sim.cashflow25y.npv25yBrl) ? sim.cashflow25y.npv25yBrl : null,
    lcoeBrlMwh: sim.cashflow25y && Number.isFinite(sim.cashflow25y.lcoeBrlMwh) ? sim.cashflow25y.lcoeBrlMwh : null,
    lcoeUsdMwh: sim.cashflow25y && Number.isFinite(sim.cashflow25y.lcoeUsdMwh) ? sim.cashflow25y.lcoeUsdMwh : null,
    co2KgYear: Number(sim.co2KgYear) || 0
  };
}

function evaluateScenarioMetric(valA, valB, lowerIsBetter, eps = 1e-6) {
  const aValid = valA !== null && valA !== undefined && Number.isFinite(valA);
  const bValid = valB !== null && valB !== undefined && Number.isFinite(valB);
  if (!aValid && !bValid) {
    return { delta: null, status: 'equal', badgeText: '= Igual', badgeClass: 'mid' };
  }
  if (!aValid && bValid) {
    return { delta: null, status: 'better', badgeText: '▲ Melhor', badgeClass: 'good' };
  }
  if (aValid && !bValid) {
    return { delta: null, status: 'worse', badgeText: '▼ Pior', badgeClass: 'risk' };
  }
  const delta = valB - valA;
  if (Math.abs(delta) <= eps) {
    return { delta: 0, status: 'equal', badgeText: '= Igual', badgeClass: 'mid' };
  }
  const isBetter = lowerIsBetter ? delta < 0 : delta > 0;
  return {
    delta,
    status: isBetter ? 'better' : 'worse',
    badgeText: isBetter ? '▲ Melhor' : '▼ Pior',
    badgeClass: isBetter ? 'good' : 'risk'
  };
}

function computeScenarioComparison(scenarioA, scenarioB) {
  if (!scenarioA || !scenarioB) return [];
  const specs = [
    { key: 'capexBrl', label: 'CAPEX (R$)', lowerIsBetter: true, eps: 1 },
    { key: 'annualKwh', label: 'Geração Anual (kWh/ano)', lowerIsBetter: false, eps: 0.5 },
    { key: 'paybackYears', label: 'Payback Realista Lei 14.300 (anos)', lowerIsBetter: true, eps: 0.05 },
    { key: 'npv25yBrl', label: 'VPL 25 anos (R$)', lowerIsBetter: false, eps: 1 },
    { key: 'lcoeBrlMwh', label: 'LCOE (R$/MWh e US$/MWh)', lowerIsBetter: true, eps: 0.5 },
    { key: 'co2KgYear', label: 'CO₂ evitado (kg/ano)', lowerIsBetter: false, eps: 0.5 }
  ];

  return specs.map((s) => {
    const valA = scenarioA[s.key];
    const valB = scenarioB[s.key];
    const evalRes = evaluateScenarioMetric(valA, valB, s.lowerIsBetter, s.eps);
    const extra = s.key === 'lcoeBrlMwh'
      ? {
          usdA: scenarioA.lcoeUsdMwh ?? null,
          usdB: scenarioB.lcoeUsdMwh ?? null,
          usdDelta: (scenarioA.lcoeUsdMwh != null && scenarioB.lcoeUsdMwh != null)
            ? scenarioB.lcoeUsdMwh - scenarioA.lcoeUsdMwh
            : null
        }
      : null;
    return {
      key: s.key,
      label: s.label,
      lowerIsBetter: s.lowerIsBetter,
      valueA: valA,
      valueB: valB,
      delta: evalRes.delta,
      status: evalRes.status,
      badgeText: evalRes.badgeText,
      badgeClass: evalRes.badgeClass,
      extra
    };
  });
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
    fioBYear = '2026',
    simultaneityPct = 35,
    fioBSharePct = 28,
    waccPct = 8.0,
    tariffEscalationPct = 0.0,
    fxBrlUsd = 5.50,
    omPct = 1.0,
    tiltDeg = null,
    benchmarks = null,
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

  const tiltInfo = computeTiltFactor(tiltDeg, location && location.lat);
  const solarGrossAnnualKwh = solarKwp * ghiRef * 365 * SIM_BASE_SOLAR_DERATE * invEff * tiltInfo.tiltFactor;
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
  const rawDailyLoad = (dailyLoadKwh === '' || dailyLoadKwh === null || dailyLoadKwh === undefined) ? NaN : Number(dailyLoadKwh);
  const safeDailyLoad = Number.isFinite(rawDailyLoad) ? Math.max(0, rawDailyLoad) : 12;
  const autonomyHours = (batteryUsableKwh > 0 && safeDailyLoad > 0) ? (batteryUsableKwh / (safeDailyLoad / 24)) : 0;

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
  const lei14300 = computeLei14300Metrics({
    annualKwh: totalAnnualKwh,
    tariff,
    totalCostBrl,
    fioBYear,
    simultaneityPct,
    fioBSharePct
  });
  const mpptValidation = computeMpptValidation({ panel, panelQty, inverter });
  const degradationAnnualPct = getPanelDegradationPct(panel);
  const invRepEnabled = Boolean(input.invRepEnabled);
  const invRepYear = input.invRepYear != null ? input.invRepYear : 12;
  const invRepPct = input.invRepPct != null ? input.invRepPct : 15;
  const p90SigmaPct = input.p90SigmaPct != null ? input.p90SigmaPct : 5.0;
  const p90LidPct = input.p90LidPct != null ? input.p90LidPct : 1.0;
  const lossShadingPct = input.lossShadingPct != null ? input.lossShadingPct : 3.0;
  const lossSoilingPct = input.lossSoilingPct != null ? input.lossSoilingPct : 3.5;
  const lossUnavailPct = input.lossUnavailPct != null ? input.lossUnavailPct : 1.0;
  const trackerCapexPct = input.trackerCapexPct != null ? input.trackerCapexPct : 14;

  const cashflowBaseParams = {
    annualKwh: totalAnnualKwh,
    tariff,
    capexBrl: totalCostBrl,
    fioBYear,
    simultaneityPct,
    fioBSharePct,
    degradationAnnualPct,
    waccPct,
    omPct,
    fxBrlUsd,
    tariffEscalationPct,
    invRepEnabled,
    invRepYear,
    invRepPct
  };
  const cashflow25y = computeCashflow25y(cashflowBaseParams);
  const financingInput = {
    enabled: Boolean(input.finEnabled),
    system: input.finSystem || 'price',
    downPct: input.finDownPct != null ? input.finDownPct : 20,
    termMonths: input.finMonths != null ? input.finMonths : 60,
    monthlyRatePct: input.finRatePct != null ? input.finRatePct : 1.49,
    graceMonths: input.finGraceMonths != null ? input.finGraceMonths : 3
  };
  const financing = computeSolarFinancing({
    capexBrl: totalCostBrl,
    ...financingInput,
    annualNetSavingsYear1: lei14300.netAnnualSavings,
    cashflow25y,
    waccPct: cashflow25y.waccPct
  });
  const bankability = computeBankabilityP50P75P90({
    baseAnnualKwh: totalAnnualKwh,
    baseAnnualSavingsYear1: lei14300.netAnnualSavings,
    capexBrl: totalCostBrl,
    omAnnualPct: omPct,
    degradationAnnualPct,
    waccPct: cashflow25y.waccPct,
    tariffEscalationPct: cashflow25y.tariffEscalationPct,
    sigmaPct: p90SigmaPct,
    lidPct: p90LidPct,
    fioBYear,
    simultaneityPct,
    fioBSharePct,
    tariff,
    fxBrlUsd,
    invRepEnabled,
    invRepYear,
    invRepPct,
    financingInput
  });
  const lossesAndOrientation = computeLossWaterfallAndOrientation({
    lat: location && location.lat,
    ghiRef,
    solarKwp,
    solarAnnualKwh,
    windAnnualKwh,
    capexBrl: totalCostBrl,
    panel,
    inverter,
    cableMetrics,
    avgTempC: location && location.avgTempC != null ? location.avgTempC : input.avgTempC,
    shadingPct: lossShadingPct,
    soilingPct: lossSoilingPct,
    unavailPct: lossUnavailPct,
    trackerCapexPct,
    tariff,
    fioBYear,
    simultaneityPct,
    fioBSharePct,
    degradationAnnualPct,
    waccPct: cashflow25y.waccPct,
    omPct,
    fxBrlUsd,
    tariffEscalationPct: cashflow25y.tariffEscalationPct,
    invRepEnabled,
    invRepYear,
    invRepPct
  });
  const groupAAcl = computeGroupAAclComparison({
    enabled: Boolean(input.gaEnabled),
    contractedKw: input.gaDemContract,
    measuredKw: input.gaDemMeasured,
    kwhPeak: input.gaKwhPeak,
    kwhOffPeak: input.gaKwhOffPeak,
    tDemFp: input.gaTDemFp,
    tDemP: input.gaTDemP,
    tEnVp: input.gaTEnVp,
    tEnAp: input.gaTEnAp,
    tEnFp: input.gaTEnFp,
    aclDiscountPct: input.gaAclDisc,
    aclFeeMonthly: input.gaAclFee,
    capexBrl: totalCostBrl,
    solarAnnualKwh: totalAnnualKwh,
    degradationAnnualPct,
    omAnnualPct: omPct,
    waccPct: cashflow25y.waccPct,
    tariffEscalationPct: cashflow25y.tariffEscalationPct
  });
  const nrelAtb = computeNrelAtbComparison({
    lcoeBrlMwh: cashflow25y.lcoeBrlMwh,
    lcoeUsdMwh: cashflow25y.lcoeUsdMwh,
    fxBrlUsd: cashflow25y.fxBrlUsd,
    waccPct: cashflow25y.waccPct,
    solarKwp,
    turbineKw,
    hasBattery: Boolean(battery && batteryQty > 0),
    benchmarksSource: benchmarks
  });
  const sensitivityMatrix = computeSensitivityMatrix({
    annualKwh: totalAnnualKwh,
    tariff,
    capexBrl: totalCostBrl,
    fioBYear,
    simultaneityPct,
    fioBSharePct,
    degradationAnnualPct,
    waccPct,
    omPct,
    fxBrlUsd,
    tariffEscalationPct,
    invRepEnabled,
    invRepYear,
    invRepPct
  });
  const grossAnnualSavingsBrl = lei14300.grossAnnualSavings;
  const grossPaybackYears = lei14300.grossPaybackYears;
  const annualSavingsBrl = lei14300.netAnnualSavings;
  const paybackYears = lei14300.netPaybackYears;
  const sinCo2 = resolveSinCo2Factor(benchmarks);
  const co2FactorKgPerKwh = sinCo2.factorKgPerKwh;
  const co2FactorSource = sinCo2.source;
  const co2InventoryFactorKgPerKwh = sinCo2.inventoryFactorKgPerKwh;
  const co2KgYear = totalAnnualKwh * co2FactorKgPerKwh;
  const co2TonsYear = co2KgYear / 1000;
  const co2InventoryKgYear = co2InventoryFactorKgPerKwh ? totalAnnualKwh * co2InventoryFactorKgPerKwh : null;

  const invCountForBess = (inverter && solarKwp > 0)
    ? Math.max(1, Math.ceil(solarKwp / ((Number(inverter.ratedKw) || 5) * 1.25)))
    : 1;
  const bessWhiteTariff = computeBessWhiteTariff({
    battery,
    batteryQty,
    inverter,
    inverterCount: invCountForBess,
    criticalLoadKw: input.criticalLoadKw,
    tbPonta: input.tbPonta,
    tbInter: input.tbInter,
    tbFora: input.tbFora,
    tbDays: input.tbDays,
    dailyLoadKwh: safeDailyLoad,
    loadProfileKey: input.loadProfileKey,
    solarAnnualKwh,
    windAnnualKwh,
    benchmarks
  });

  const hybridMicrogrid = computeHybridMicrogridDiesel({
    enabled: Boolean(input.mgEnabled),
    criticalLoadKwhDay: input.mgLoadKwh !== undefined ? input.mgLoadKwh : MICROGRID_DEFAULTS.criticalLoadKwhDay,
    autonomyDays: input.mgAutonomyDays !== undefined ? input.mgAutonomyDays : MICROGRID_DEFAULTS.autonomyDays,
    dieselPriceBrlPerL: input.mgDieselPrice !== undefined ? input.mgDieselPrice : MICROGRID_DEFAULTS.dieselPriceBrlPerL,
    specificFuelLPerKwh: input.mgDieselSfc !== undefined ? input.mgDieselSfc : MICROGRID_DEFAULTS.specificFuelLPerKwh,
    operatingDaysPerYear: input.mgOpDays !== undefined ? input.mgOpDays : MICROGRID_DEFAULTS.operatingDaysPerYear,
    bessWhiteTariff,
    battery,
    solarAnnualKwh,
    windAnnualKwh,
    renewableLcoeBrlPerMwh: cashflow25y ? cashflow25y.lcoeBrlPerMwh : null,
    totalCapexBrl: totalCostBrl,
    omAnnualBrl: totalCostBrl * (Math.max(0, Math.min(5, Number(omPct) || 1.0)) / 100)
  });

  const monthlyScee = computeMonthlySceeBalance({
    solarAnnualKwh,
    windAnnualKwh,
    dailyLoadKwh,
    location,
    context: input.context || null
  });
  const monthlySolar = monthlyScee.monthlySolar;
  const monthlyWind = monthlyScee.monthlyWind;
  const materialFootprint = computeMaterialFootprint(materialIntensity, solarKwp, turbineKw);

  return {
    ghiRef,
    windRef,
    solarKwp,
    tiltDeg: tiltInfo.tiltDeg,
    optimalTiltDeg: tiltInfo.optimalTiltDeg,
    tiltFactor: tiltInfo.tiltFactor,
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
    grossAnnualSavingsBrl,
    grossPaybackYears,
    annualSavingsBrl,
    paybackYears,
    lei14300,
    mpptValidation,
    degradationAnnualPct,
    cashflow25y,
    financing,
    bankability,
    lossesAndOrientation,
    groupAAcl,
    nrelAtb,
    sensitivityMatrix,
    co2KgYear,
    co2TonsYear,
    co2FactorKgPerKwh,
    co2FactorSource,
    co2InventoryFactorKgPerKwh,
    co2InventoryKgYear,
    bessWhiteTariff,
    hybridMicrogrid,
    proposalSchedule: computeAneelHomologationSchedule(solarKwp),
    esgCarbon: computeEsgAndCarbonCredits({
      annualKwh: totalAnnualKwh,
      annualDegradationPct: degradationAnnualPct,
      years: 25,
      irecPriceBrlPerMwh: input.irecPriceBrlPerMwh !== undefined ? input.irecPriceBrlPerMwh : ESG_DEFAULTS.irecPriceBrlPerMwh,
      avoidedFactorKgPerKwh: co2FactorKgPerKwh,
      inventoryFactorKgPerKwh: co2InventoryFactorKgPerKwh
    }),
    subscriptionComparison: computeSubscriptionVsOwnPv({
      annualBillBaseBrl: totalAnnualKwh * tariff,
      tariffEscalationPct: cashflow25y.tariffEscalationPct,
      discountPct: input.subDiscountPct !== undefined ? input.subDiscountPct : SUBSCRIPTION_DEFAULTS.discountPct,
      horizonYears: input.subHorizonYears !== undefined ? input.subHorizonYears : SUBSCRIPTION_DEFAULTS.horizonYears,
      cashflowCash: cashflow25y,
      cashflowFinanced: financing && financing.active ? financing : null
    }),
    phasedExpansion: computePhasedExpansion({
      totalCapex: totalCostBrl,
      totalKwp: solarKwp,
      totalAnnualKwh,
      tariff,
      fioBYear,
      simultaneityPct,
      fioBSharePct,
      degradationAnnualPct,
      waccPct,
      omPct,
      fxBrlUsd,
      tariffEscalationPct,
      invRepEnabled,
      invRepYear,
      invRepPct,
      singlePhaseCashflow: cashflow25y,
      phase1Pct: input.expPhase1Pct !== undefined ? input.expPhase1Pct : EXPANSION_DEFAULTS.phase1Pct,
      phase2Year: input.expPhase2Year !== undefined ? input.expPhase2Year : EXPANSION_DEFAULTS.phase2Year,
      priceDropPct: input.expPriceDropPct !== undefined ? input.expPriceDropPct : EXPANSION_DEFAULTS.priceDropPct,
      mobCostBrl: input.expMobCostBrl !== undefined ? input.expMobCostBrl : EXPANSION_DEFAULTS.mobCostBrl
    }),
    circularEconomy: computeCircularEconomyAndRepowering({
      kwp: solarKwp,
      moduleCount: panelQty,
      catalogModuleWeightKg: panel && panel.weightKg != null ? panel.weightKg : null,
      totalCapex: totalCostBrl,
      year1SavingsBrl: annualSavingsBrl,
      annualKwh: solarAnnualKwh > 0 ? solarAnnualKwh : totalAnnualKwh,
      annualDegradationPct: degradationAnnualPct,
      tariffEscalationPct: cashflow25y.tariffEscalationPct,
      waccPct: cashflow25y.waccPct,
      moduleWeightKg: input.circModuleWeightKg !== undefined ? input.circModuleWeightKg : CIRCULAR_DEFAULTS.moduleWeightKg,
      recycleCostPerModuleBrl: input.circRecycleCostBrl !== undefined ? input.circRecycleCostBrl : CIRCULAR_DEFAULTS.recycleCostPerModuleBrl,
      bosReusePct: input.circBosReusePct !== undefined ? input.circBosReusePct : CIRCULAR_DEFAULTS.bosReusePct,
      repowerGainPct: input.circRepowerGainPct !== undefined ? input.circRepowerGainPct : CIRCULAR_DEFAULTS.repowerGainPct
    }),
    evFleetSolar: computeEvFleetSolarCharging({
      vehicles: input.fleetVehicles !== undefined ? input.fleetVehicles : FLEET_DEFAULTS.vehicles,
      kmPerDay: input.fleetKmPerDay !== undefined ? input.fleetKmPerDay : FLEET_DEFAULTS.kmPerDay,
      daysPerMonth: input.fleetDaysPerMonth !== undefined ? input.fleetDaysPerMonth : FLEET_DEFAULTS.daysPerMonth,
      iceKmPerLiter: input.fleetIceKmPerLiter !== undefined ? input.fleetIceKmPerLiter : FLEET_DEFAULTS.iceKmPerLiter,
      fuelPriceBrlPerLiter: input.fleetFuelPriceBrlPerLiter !== undefined ? input.fleetFuelPriceBrlPerLiter : FLEET_DEFAULTS.fuelPriceBrlPerLiter,
      evKwhPer100Km: input.fleetEvKwhPer100Km !== undefined ? input.fleetEvKwhPer100Km : FLEET_DEFAULTS.evKwhPer100Km,
      solarChargePct: input.fleetSolarChargePct !== undefined ? input.fleetSolarChargePct : FLEET_DEFAULTS.solarChargePct,
      chargerCapexPerVehicleBrl: input.fleetChargerCapexPerVehicleBrl !== undefined ? input.fleetChargerCapexPerVehicleBrl : FLEET_DEFAULTS.chargerCapexPerVehicleBrl,
      specificYieldKwhPerKwpYear: (solarKwp > 0 && solarAnnualKwh > 0) ? (solarAnnualKwh / solarKwp) : FLEET_DEFAULTS.specificYieldKwhPerKwpYear,
      capexPerKwpBrl: (solarKwp > 0 && totalCostBrl > 0) ? (totalCostBrl / solarKwp) : FLEET_DEFAULTS.capexPerKwpBrl,
      tariffBrlPerKwh: tariff,
      gridCo2KgPerKwh: co2InventoryFactorKgPerKwh
    }),
    peakShavingBess: computePeakShavingBess({
      peakKw: input.psPeakKw !== undefined ? input.psPeakKw : PEAKSHAVING_DEFAULTS.peakKw,
      shavePct: input.psShavePct !== undefined ? input.psShavePct : PEAKSHAVING_DEFAULTS.shavePct,
      peakHours: input.psPeakHours !== undefined ? input.psPeakHours : PEAKSHAVING_DEFAULTS.peakHours,
      demandTariffBrlPerKwMonth: input.psDemandTariff !== undefined ? input.psDemandTariff : PEAKSHAVING_DEFAULTS.demandTariffBrlPerKwMonth,
      spreadBrlPerKwh: input.psSpread !== undefined ? input.psSpread : PEAKSHAVING_DEFAULTS.spreadBrlPerKwh,
      bessCapexPerKwhBrl: input.psBessCapex !== undefined ? input.psBessCapex : PEAKSHAVING_DEFAULTS.bessCapexPerKwhBrl,
      wacc: cashflow25y && Number.isFinite(Number(cashflow25y.waccPct)) ? (Number(cashflow25y.waccPct) / 100) : (waccPct / 100),
      tariffEscalationPct: cashflow25y && Number.isFinite(Number(cashflow25y.tariffEscalationPct)) ? Number(cashflow25y.tariffEscalationPct) : tariffEscalationPct
    }),
    communitySolarImpact: computeCommunitySolarImpact({
      annualKwh: totalAnnualKwh,
      totalCapex: totalCostBrl,
      tariffBrlPerKwh: tariff,
      unitMonthlyKwh: input.commUnitKwh !== undefined ? input.commUnitKwh : COMMUNITY_DEFAULTS.unitMonthlyKwh,
      communitySharePct: input.commSharePct !== undefined ? input.commSharePct : COMMUNITY_DEFAULTS.communitySharePct,
      sponsors: input.commSponsors !== undefined ? input.commSponsors : COMMUNITY_DEFAULTS.sponsors,
      avoidedCo2KgPerKwh: co2FactorKgPerKwh,
      inventoryCo2KgPerKwh: co2InventoryFactorKgPerKwh
    }),
    corporatePpaVsCapex: computeCorporatePpaVsCapex({
      ownCashflow: cashflow25y,
      ppaTariffBrlPerMwh: input.ppaTariffBrlPerMwh !== undefined ? input.ppaTariffBrlPerMwh : PPA_DEFAULTS.ppaTariffBrlPerMwh,
      termYears: input.ppaTermYears !== undefined ? input.ppaTermYears : PPA_DEFAULTS.termYears,
      ppaEscalationPct: input.ppaEscalationPct !== undefined ? input.ppaEscalationPct : PPA_DEFAULTS.ppaEscalationPct,
      transferAtEnd: input.ppaTransferAtEnd !== undefined ? input.ppaTransferAtEnd : PPA_DEFAULTS.transferAtEnd
    }),
    insuranceAndOmSla: computeInsuranceAndOmSla({
      totalCapex: totalCostBrl,
      annualKwh: totalAnnualKwh,
      tariffBrlPerKwh: tariff,
      cashflow25y,
      insurancePct: input.omSlaInsurancePct !== undefined ? input.omSlaInsurancePct : OM_SLA_DEFAULTS.insurancePct,
      slaPct: input.omSlaSlaPct !== undefined ? input.omSlaSlaPct : OM_SLA_DEFAULTS.slaPct,
      downtimeDays: input.omSlaDowntimeDays !== undefined ? input.omSlaDowntimeDays : OM_SLA_DEFAULTS.downtimeDays,
      omPct: input.omSlaOmPct !== undefined ? input.omSlaOmPct : OM_SLA_DEFAULTS.omPct
    }),
    cashflowBaseParams,
    curtailmentZeroGrid: computeCurtailmentAndZeroGrid({
      annualKwh: totalAnnualKwh,
      totalCapex: totalCostBrl,
      tariffBrlPerKwh: tariff,
      baseCashflow: cashflow25y,
      cashflowBaseParams,
      exportLimitPct: input.curtExportLimitPct !== undefined ? input.curtExportLimitPct : CURTAILMENT_DEFAULTS.exportLimitPct,
      monthlyCutPct: input.curtMonthlyCutPct !== undefined ? input.curtMonthlyCutPct : CURTAILMENT_DEFAULTS.monthlyCutPct,
      selfConsumptionPct: input.curtSelfConsPct !== undefined ? input.curtSelfConsPct : CURTAILMENT_DEFAULTS.selfConsumptionPct
    }),
    b2bAfterTax: computeB2bAfterTaxCashflow({
      annualKwh: totalAnnualKwh,
      totalCapex: totalCostBrl,
      tariffBrlPerKwh: tariff,
      baseCashflow: cashflow25y,
      cashflowBaseParams,
      regime: input.taxRegime !== undefined ? input.taxRegime : B2B_TAX_DEFAULTS.regime,
      taxRatePct: input.taxRatePct !== undefined ? input.taxRatePct : B2B_TAX_DEFAULTS.taxRatePct,
      depYears: input.taxDepYears !== undefined ? input.taxDepYears : B2B_TAX_DEFAULTS.depYears,
      icmsMode: input.taxIcmsMode !== undefined ? input.taxIcmsMode : B2B_TAX_DEFAULTS.icmsMode
    }),
    hvacDc: computeHvacAndDataCenterSolar({
      annualKwh: totalAnnualKwh,
      solarKwp,
      ghiRef,
      tariffBrlPerKwh: tariff,
      baseSimultaneityPct: simultaneityPct,
      fioBYear,
      fioBSharePct,
      co2FactorKgPerKwh,
      itKw: input.hvacItKw !== undefined ? input.hvacItKw : HVAC_DC_DEFAULTS.itKw,
      pue: input.hvacPue !== undefined ? input.hvacPue : HVAC_DC_DEFAULTS.pue,
      hvacTr: input.hvacTr !== undefined ? input.hvacTr : HVAC_DC_DEFAULTS.hvacTr,
      cop: input.hvacCop !== undefined ? input.hvacCop : HVAC_DC_DEFAULTS.cop,
      dayHours: input.hvacDayHours !== undefined ? input.hvacDayHours : HVAC_DC_DEFAULTS.dayHours
    }),
    sensitivityStressTest: computeSensitivityStressTest({
      cashflowParams: cashflowBaseParams,
      swingPct: input.sensSwingPct !== undefined ? input.sensSwingPct : SENSITIVITY_DEFAULTS.swingPct,
      advCapexPct: input.sensAdvCapexPct !== undefined ? input.sensAdvCapexPct : SENSITIVITY_DEFAULTS.advCapexPct,
      advGenPct: input.sensAdvGenPct !== undefined ? input.sensAdvGenPct : SENSITIVITY_DEFAULTS.advGenPct,
      advTariffPct: input.sensAdvTariffPct !== undefined ? input.sensAdvTariffPct : SENSITIVITY_DEFAULTS.advTariffPct
    }),
    efficiencyFirst: computeEnergyEfficiencyFirst({
      baseKwp: solarKwp,
      baseMonthlyGenKwh: (solarAnnualKwh > 0 ? solarAnnualKwh : totalAnnualKwh) / 12,
      baseCapex: totalCostBrl,
      costPerKwp: (solarKwp > 0 && totalCostBrl > 0) ? (totalCostBrl / solarKwp) : 0,
      tariffBrlPerKwh: tariff,
      solarAnnualSavingsBrl: annualSavingsBrl,
      ghiRef,
      co2FactorKgPerKwh,
      ledQty: input.effLedQty !== undefined ? input.effLedQty : EFFICIENCY_FIRST_DEFAULTS.ledQty,
      ledOldW: input.effLedOldW !== undefined ? input.effLedOldW : EFFICIENCY_FIRST_DEFAULTS.ledOldW,
      ledNewW: input.effLedNewW !== undefined ? input.effLedNewW : EFFICIENCY_FIRST_DEFAULTS.ledNewW,
      ledHours: input.effLedHours !== undefined ? input.effLedHours : EFFICIENCY_FIRST_DEFAULTS.ledHours,
      motQty: input.effMotQty !== undefined ? input.effMotQty : EFFICIENCY_FIRST_DEFAULTS.motQty,
      motCv: input.effMotCv !== undefined ? input.effMotCv : EFFICIENCY_FIRST_DEFAULTS.motCv,
      motLoadPct: input.effMotLoadPct !== undefined ? input.effMotLoadPct : EFFICIENCY_FIRST_DEFAULTS.motLoadPct,
      motEtaOld: input.effMotEtaOld !== undefined ? input.effMotEtaOld : EFFICIENCY_FIRST_DEFAULTS.motEtaOld,
      motEtaNew: input.effMotEtaNew !== undefined ? input.effMotEtaNew : EFFICIENCY_FIRST_DEFAULTS.motEtaNew,
      motHours: input.effMotHours !== undefined ? input.effMotHours : EFFICIENCY_FIRST_DEFAULTS.motHours,
      retrofitCapex: input.effCapex !== undefined ? input.effCapex : EFFICIENCY_FIRST_DEFAULTS.retrofitCapex
    }),
    solarCarport: computeSolarCarport({
      baseKwp: solarKwp,
      baseAnnualGenKwh: solarAnnualKwh > 0 ? solarAnnualKwh : totalAnnualKwh,
      baseCapex: totalCostBrl,
      costPerKwp: (solarKwp > 0 && totalCostBrl > 0) ? (totalCostBrl / solarKwp) : 0,
      m2PerKwp: (solarKwp > 0 && totalAreaM2 > 0) ? (totalAreaM2 / solarKwp) : CARPORT_FALLBACK_M2_PER_KWP,
      gridTariff: tariff,
      ghiRef,
      co2FactorKgPerKwh,
      spaces: input.carportSpaces !== undefined ? input.carportSpaces : CARPORT_DEFAULTS.spaces,
      areaPerSpaceM2: input.carportAreaPerSpaceM2 !== undefined ? input.carportAreaPerSpaceM2 : CARPORT_DEFAULTS.areaPerSpaceM2,
      structuralPremiumPct: input.carportPremiumPct !== undefined ? input.carportPremiumPct : CARPORT_DEFAULTS.structuralPremiumPct,
      evKwhPerSpaceDay: input.carportEvKwhPerSpaceDay !== undefined ? input.carportEvKwhPerSpaceDay : CARPORT_DEFAULTS.evKwhPerSpaceDay,
      evPricePerKwh: input.carportEvPricePerKwh !== undefined ? input.carportEvPricePerKwh : CARPORT_DEFAULTS.evPricePerKwh
    }),
    landLeaseB2b: computeLandLeaseB2b({
      baseKwp: solarKwp,
      baseAnnualGenKwh: solarAnnualKwh > 0 ? solarAnnualKwh : totalAnnualKwh,
      co2FactorKgPerKwh,
      areaHa: input.llAreaHa !== undefined ? input.llAreaHa : LAND_LEASE_DEFAULTS.areaHa,
      tech: input.llTech !== undefined ? input.llTech : LAND_LEASE_DEFAULTS.tech,
      payModel: input.llPayModel !== undefined ? input.llPayModel : LAND_LEASE_DEFAULTS.payModel,
      fixedRatePerHaYear: input.llFixedRate !== undefined ? input.llFixedRate : LAND_LEASE_DEFAULTS.fixedRatePerHaYear,
      revSharePct: input.llRevPct !== undefined ? input.llRevPct : LAND_LEASE_DEFAULTS.revSharePct,
      energyPriceMwh: input.llPpaMwh !== undefined ? input.llPpaMwh : LAND_LEASE_DEFAULTS.energyPriceMwh,
      termYears: input.llTermYears !== undefined ? input.llTermYears : LAND_LEASE_DEFAULTS.termYears,
      currentIncomePerHaYear: input.llCurrentIncome !== undefined ? input.llCurrentIncome : LAND_LEASE_DEFAULTS.currentIncomePerHaYear,
      discountRatePct: input.llDiscountPct !== undefined ? input.llDiscountPct : LAND_LEASE_DEFAULTS.discountRatePct
    }),
    monthlySolar,
    monthlyWind,
    monthlyScee,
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
    ['Financeiro', 'Tarifa de energia', Number(sel.tariff || 0.85).toFixed(2), 'R$/kWh'],
    ['Financeiro', 'Região tarifária', sel.tariffRegionLabel || 'Personalizada', ''],
    ['Lei 14.300', 'Regra / Ano Fio B', sim.lei14300 ? sim.lei14300.ruleLabel : 'N/D', ''],
    ['Lei 14.300', 'Fator de simultaneidade', sim.lei14300 ? sim.lei14300.simultaneityPct.toFixed(0) : '35', '%'],
    ['Lei 14.300', 'Parcela Fio B na tarifa', sim.lei14300 ? sim.lei14300.fioBSharePct.toFixed(0) : '28', '%'],
    ['Lei 14.300', 'Custo anual Fio B (energia injetada)', sim.lei14300 ? Math.round(sim.lei14300.annualFioBCost) : 0, 'R$/ano'],
    ['Financeiro', 'Investimento estimado (BoM)', Math.round(sim.totalCostBrl), 'R$'],
    ['Financeiro', 'Economia anual bruta (sem Fio B)', Math.round(sim.grossAnnualSavingsBrl ?? sim.annualSavingsBrl), 'R$/ano'],
    ['Financeiro', 'Economia anual realista (Lei 14.300)', Math.round(sim.annualSavingsBrl), 'R$/ano'],
    ['Financeiro', 'Payback bruto (sem Fio B)', sim.grossPaybackYears ? sim.grossPaybackYears.toFixed(1) : 'N/D', 'anos'],
    ['Financeiro', 'Payback realista (Lei 14.300)', sim.paybackYears ? sim.paybackYears.toFixed(1) : 'N/D', 'anos'],
    ['NBR 16690', 'Validação elétrica MPPT', sim.mpptValidation ? sim.mpptValidation.badgeText : 'N/D', ''],
    ['Sustentabilidade', `CO₂ evitado (${fmtDec(sim.co2FactorKgPerKwh || SIM_CO2_KG_PER_KWH, 4)} kg/kWh · ${sim.co2FactorSource || 'SIN'})`, Math.round(sim.co2KgYear), 'kg/ano'],
    ['25 Anos / LCOE', 'WACC real', sim.cashflow25y ? sim.cashflow25y.waccPct.toFixed(1) : '8.0', '% a.a.'],
    ['25 Anos / LCOE', 'Reajuste tarifário anual (editável)', (sim.cashflow25y && Number.isFinite(sim.cashflow25y.tariffEscalationPct)) ? sim.cashflow25y.tariffEscalationPct.toFixed(1) : '0.0', '% a.a.'],
    ['25 Anos / LCOE', 'Câmbio de referência', sim.cashflow25y ? sim.cashflow25y.fxBrlUsd.toFixed(2) : '5.50', 'R$/US$'],
    ['25 Anos / LCOE', 'O&M anual (% CAPEX)', sim.cashflow25y ? sim.cashflow25y.omPct.toFixed(2) : '1.00', '%/ano'],
    ['25 Anos / LCOE', 'Degradação linear anual', sim.cashflow25y ? sim.cashflow25y.degradationAnnualPct.toFixed(2) : '0.55', '%/ano'],
    ['25 Anos / LCOE', 'Geração total 25 anos', sim.cashflow25y ? sim.cashflow25y.totalGen25yMwh.toFixed(1) : '0.0', 'MWh'],
    ['25 Anos / LCOE', 'Economia acumulada 25 anos (líq. Fio B e O&M)', sim.cashflow25y ? Math.round(sim.cashflow25y.cumulativeSavings25yBrl) : 0, 'R$'],
    ['25 Anos / LCOE', 'VPL 25 anos', sim.cashflow25y ? Math.round(sim.cashflow25y.npv25yBrl) : 0, 'R$'],
    ['25 Anos / LCOE', 'TIR 25 anos (à vista)', (sim.cashflow25y && sim.cashflow25y.irrPct != null && Number.isFinite(sim.cashflow25y.irrPct)) ? sim.cashflow25y.irrPct.toFixed(1) : 'N/A', '% a.a.'],
    ['25 Anos / LCOE', 'Payback descontado', (sim.cashflow25y && sim.cashflow25y.discountedPaybackYears != null) ? sim.cashflow25y.discountedPaybackYears.toFixed(1) : '> 25', 'anos'],
    ['25 Anos / LCOE', 'LCOE simulado (BRL)', (sim.cashflow25y && sim.cashflow25y.lcoeBrlMwh != null) ? Math.round(sim.cashflow25y.lcoeBrlMwh) : 'N/D', 'R$/MWh'],
    ['25 Anos / LCOE', 'LCOE simulado (USD)', (sim.cashflow25y && sim.cashflow25y.lcoeUsdMwh != null) ? sim.cashflow25y.lcoeUsdMwh.toFixed(1) : 'N/D', 'US$/MWh'],
    ['NREL ATB 2024', 'Referência primária', sim.nrelAtb && sim.nrelAtb.primaryRef ? sim.nrelAtb.primaryRef.technology : 'N/D', sim.nrelAtb ? sim.nrelAtb.statusLabel : ''],
    ['NREL ATB 2024', 'LCOE benchmark (USD 2022 real)', sim.nrelAtb ? sim.nrelAtb.primaryRefUsdMwh.toFixed(2) : 'N/D', 'US$/MWh']
  ];

  if (sim.sensitivityMatrix && Array.isArray(sim.sensitivityMatrix.rows)) {
    rows.push(['', '', '', '']);
    rows.push(['Sensibilidade (CAPEX x Tarifa)', 'Tarifa -15%', 'Tarifa Base', 'Tarifa +15%']);
    for (const r of sim.sensitivityMatrix.rows) {
      rows.push([
        r.label,
        ...r.cells.map((c) => {
          const pb = c.paybackYears != null ? `${c.paybackYears.toFixed(1)}a` : 'N/D';
          return `${pb} | VPL R$ ${Math.round(c.npv25yBrl)} | ${c.badgeText}`;
        })
      ]);
    }
  }

  if (sim.monthlyScee && Array.isArray(sim.monthlyScee.months)) {
    rows.push(['', '', '', '']);
    rows.push(['Balanço Mensal SCEE (Lei 14.300)', `Fonte: ${sim.monthlyScee.sourceLabel}`, '', '']);
    rows.push(['Mês', 'Geração (kWh) | Consumo (kWh)', 'Saldo Mensal (kWh)', 'Créditos SCEE (kWh) | Rede (kWh)']);
    for (const m of sim.monthlyScee.months) {
      rows.push([
        `${m.label} (${m.key})`,
        `${m.generationKwh} | ${m.consumptionKwh}`,
        m.netBalanceKwh,
        `${m.sceeCreditsKwh} | ${m.gridDeficitKwh}`
      ]);
    }
    const t = sim.monthlyScee.totals;
    rows.push([
      'TOTAL ANUAL',
      `${t.totalGenerationKwh} | ${t.totalConsumptionKwh}`,
      t.totalNetBalanceKwh,
      `Fim Dez: ${t.endingCreditsKwh} | Rede: ${t.totalGridDeficitKwh}`
    ]);
  }

  if (sim.co2InventoryFactorKgPerKwh && sim.co2InventoryKgYear != null) {
    rows.push(['Sustentabilidade', `Referência Inventário Escopo 2 SIN (${fmtDec(sim.co2InventoryFactorKgPerKwh, 4)} kg/kWh · MCTI/SIRENE)`, Math.round(sim.co2InventoryKgYear), 'kg/ano']);
  }
  if (sim.bessWhiteTariff) {
    const b = sim.bessWhiteTariff;
    const critStatus = b.criticalExceedsInverter
      ? `ALERTA: Carga critica (${b.criticalLoadKw.toFixed(1)} kW) > Inversor (${b.invRatedKw.toFixed(1)} kW)`
      : (b.isHybridOrOffgrid ? 'OK (inversor hibrido/off-grid suporta carga critica)' : 'AVISO: inversor on-grid (requer hibrido/off-grid)');
    rows.push(['', '', '', '']);
    rows.push(['BESS / Tarifa Branca (Grupo B)', 'Escopo regulatório', b.scope, '3h Ponta']);
    rows.push(['BESS / Tarifa Branca (Grupo B)', `Energia entregável BESS (DoD ${Math.round(b.dodPct)}% · η ${Math.round(b.rtEffPct)}%)`, b.deliverableKwh.toFixed(2), 'kWh']);
    rows.push(['BESS / Tarifa Branca (Grupo B)', `Autonomia de backup (carga crítica ${b.criticalLoadKw.toFixed(1)} kW)`, b.backupHours.toFixed(2), 'horas']);
    rows.push(['BESS / Tarifa Branca (Grupo B)', `Arbitragem Tarifa Branca (${b.tbDays} dias úteis/ano)`, Math.round(b.annualArbitrageBrl), 'R$/ano']);
    rows.push(['BESS / Tarifa Branca (Grupo B)', 'Spread líquido Ponta vs Fora de Ponta (c/ perdas)', b.netSpreadPerKwh.toFixed(3), 'R$/kWh']);
    rows.push(['BESS / Tarifa Branca (Grupo B)', 'Status carga crítica vs inversor', critStatus, '']);
  }

  if (sim.financing && sim.financing.active) {
    const f = sim.financing;
    const finPb = (f.nominalPaybackYears != null && Number.isFinite(Number(f.nominalPaybackYears)))
      ? f.nominalPaybackYears.toFixed(1)
      : '> 25';
    rows.push(['', '', '', '']);
    rows.push(['Financiamento Solar', 'Sistema de amortização', f.systemLabel, '']);
    rows.push(['Financiamento Solar', `Entrada (${f.downPct.toFixed(0)}%)`, Math.round(f.downPaymentBrl), 'R$']);
    rows.push(['Financiamento Solar', 'Valor financiado (Principal)', Math.round(f.principalBrl), 'R$']);
    rows.push(['Financiamento Solar', 'Prazo / Carência', `${f.termMonths} meses / ${f.graceMonths} meses`, '']);
    rows.push(['Financiamento Solar', 'Taxa mensal / CET (ref. editável)', f.monthlyRatePct.toFixed(2), '% a.m.']);
    rows.push(['Financiamento Solar', '1ª parcela mensal', Math.round(f.firstInstallmentBrl), 'R$/mês']);
    rows.push(['Financiamento Solar', 'Parcela mensal média', Math.round(f.avgInstallmentBrl), 'R$/mês']);
    rows.push(['Financiamento Solar', 'Última parcela mensal', Math.round(f.lastInstallmentBrl), 'R$/mês']);
    rows.push(['Financiamento Solar', 'Economia líquida mensal (Ano 1 · Lei 14.300)', Math.round(f.monthlyNetSavingsYear1), 'R$/mês']);
    rows.push(['Financiamento Solar', 'Saldo mensal durante financiamento (Ano 1)', Math.round(f.monthlyBalanceYear1), 'R$/mês']);
    rows.push(['Financiamento Solar', 'Juros totais estimados', Math.round(f.totalInterestBrl), 'R$']);
    rows.push(['Financiamento Solar', 'Total desembolsado (Entrada + Parcelas)', Math.round(f.totalPaidBrl), 'R$']);
    rows.push(['Financiamento Solar', 'Payback nominal financiado (25 anos)', finPb, 'anos']);
    const finIrrCsv = (f.financedIrrPct != null && Number.isFinite(f.financedIrrPct))
      ? f.financedIrrPct.toFixed(1)
      : (f.noInitialOutlay ? 'Sem desembolso inicial' : 'N/A');
    rows.push(['Financiamento Solar', 'VPL financiado (25 anos)', Math.round(f.npv25yBrl), 'R$']);
    rows.push(['Financiamento Solar', 'TIR financiada (25 anos)', finIrrCsv, '% a.a.']);
  }

  if (sim.groupAAcl && sim.groupAAcl.active) {
    const g = sim.groupAAcl;
    rows.push(['', '', '', '']);
    rows.push(['Grupo A / ACL (REN ANEEL 1000/2021)', 'Demanda contratada / medida', `${g.inputs.contractedKw} kW / ${g.inputs.measuredKw} kW`, 'kW']);
    rows.push(['Grupo A / ACL (REN ANEEL 1000/2021)', 'Ultrapassagem >5% (Art. 303)', g.overrun.hasOverrun ? `SIM (+${g.overrun.overrunPct.toFixed(1)}% · multa Verde R$ ${Math.round(g.overrun.penaltyMonthlyVerdeBrl)}/mês)` : 'Não', '']);
    rows.push(['Grupo A / ACL (REN ANEEL 1000/2021)', 'Cativo — Tarifa Verde (Anual | VPL 25a)', `${Math.round(g.scenarios.verde.annualBrl)} | ${Math.round(g.scenarios.verde.npv25yBrl)}`, 'R$']);
    rows.push(['Grupo A / ACL (REN ANEEL 1000/2021)', 'Cativo — Tarifa Azul (Anual | VPL 25a)', `${Math.round(g.scenarios.azul.annualBrl)} | ${Math.round(g.scenarios.azul.npv25yBrl)}`, 'R$']);
    rows.push(['Grupo A / ACL (Portaria MME 50/2022)', `Mercado Livre ACL (${g.inputs.aclDiscountPct.toFixed(1)}% desc. | Taxa R$ ${Math.round(g.inputs.aclFeeMonthly)}/mês)`, `${Math.round(g.scenarios.acl.annualBrl)} | VPL ${Math.round(g.scenarios.acl.npv25yBrl)}`, 'R$']);
    rows.push(['Grupo A / ACL (Geração Própria FV)', 'FV Própria (Anual | VPL 25a)', `${Math.round(g.scenarios.fv.annualBrl)} | ${Math.round(g.scenarios.fv.npv25yBrl)}`, 'R$']);
    rows.push(['Grupo A / ACL (Recomendação)', 'Melhor opção determinística (VPL 25a)', g.recommendation.label, '']);
  }

  if (sim.bankability && sim.bankability.p90) {
    const bk = sim.bankability;
    rows.push(['', '', '', '']);
    rows.push(['Bancabilidade (NREL / IEC 61724)', 'Premissas σ / LID Ano 1', 'σ ' + bk.sigmaPct.toFixed(1) + '% | LID ' + bk.lidPct.toFixed(1) + '%', '']);
    if (bk.invRepEnabled && bk.invRepCostBrl > 0) {
      rows.push(['Bancabilidade (Reposição Inversor)', 'Ano ' + bk.invRepYear + ' (' + bk.invRepPct.toFixed(0) + '% CAPEX)', Math.round(bk.invRepCostBrl), 'R$']);
    }
    [bk.p50, bk.p75, bk.p90].forEach((sc) => {
      const pbCsv = (sc.paybackYears != null && Number.isFinite(sc.paybackYears)) ? sc.paybackYears.toFixed(1) : '> 25';
      const irrCsv = (sc.irrPct != null && Number.isFinite(sc.irrPct)) ? (sc.irrPct.toFixed(1) + '%') : 'N/A';
      const dscrCsv = (sc.dscrMin != null && Number.isFinite(sc.dscrMin))
        ? (sc.dscrMin.toFixed(2) + 'x min / ' + sc.dscrAvg.toFixed(2) + 'x med')
        : 'N/A';
      rows.push([
        'Bancabilidade ' + sc.label,
        Math.round(sc.annualKwh) + ' kWh/ano | Econ. Ano 1 R$ ' + Math.round(sc.annualSavingsYear1),
        'Payback ' + pbCsv + ' a | VPL R$ ' + Math.round(sc.npv25y) + ' | TIR ' + irrCsv,
        'DSCR ' + dscrCsv
      ]);
    });
  }

  if (sim.lossesAndOrientation) {
    const lo = sim.lossesAndOrientation;
    rows.push(['', '', '', '']);
    rows.push(['PR Waterfall (IEC 61724)', 'PR Líquido Resultante', lo.netPrPct.toFixed(1) + '%', 'Yield ' + Math.round(lo.specificYieldKwhPerKwp) + ' kWh/kWp·ano']);
    lo.steps.forEach((st) => {
      rows.push(['PR Waterfall — Etapa', st.label, '-' + st.lossPct.toFixed(1) + '% (-' + st.dropPp.toFixed(1) + ' p.p.)', 'PR ' + st.prAfterPct.toFixed(1) + '%']);
    });
    lo.orientations.forEach((o) => {
      const lcoeCsv = o.lcoeBrlMwh != null ? ('R$ ' + Math.round(o.lcoeBrlMwh) + '/MWh') : 'N/A';
      const pbCsv = o.paybackYears != null ? (o.paybackYears.toFixed(1) + ' anos') : '> 25 anos';
      rows.push([
        'Arranjo (' + (o.isBestLcoe ? 'Menor LCOE' : 'Comparativo') + ')',
        o.label,
        Math.round(o.annualKwh) + ' kWh/ano | Ganho ' + o.gainPct.toFixed(1) + '% | CAPEX R$ ' + Math.round(o.capexBrl),
        'LCOE ' + lcoeCsv + ' | Payback ' + pbCsv
      ]);
    });
  }

  if (sim.hybridMicrogrid && sim.hybridMicrogrid.enabled) {
    const mg = sim.hybridMicrogrid;
    rows.push(['', '', '', '']);
    rows.push([
      'Microgrid Híbrido (FV + BESS + Diesel)',
      'Carga ' + Math.round(mg.criticalLoadKwhDay) + ' kWh/dia · ' + mg.autonomyDays.toFixed(1) + ' dias · ' + mg.operatingDaysPerYear + ' d/ano',
      'BESS nec. ' + mg.requiredUsableKwh.toFixed(1) + ' kWh úteis (' + mg.requiredNominalKwh.toFixed(1) + ' kWh nominais)',
      'Cobertura BESS atual ' + mg.bessCoveragePct.toFixed(0) + '%'
    ]);
    rows.push([
      'Microgrid — Diesel & Economia',
      'Deslocamento ' + mg.dieselDisplacementPct.toFixed(1) + '%',
      'Economia ' + Math.round(mg.savedDieselLitersYear) + ' L/ano (base ' + Math.round(mg.baselineDieselLitersYear) + ' L/ano)',
      'Economia R$ ' + Math.round(mg.annualDieselSavingsBrl) + '/ano'
    ]);
    rows.push([
      'Microgrid — LCOE & ESG',
      '100% Diesel R$ ' + Math.round(mg.lcoeDiesel100BrlPerMwh) + '/MWh',
      'Microgrid Híbrido R$ ' + Math.round(mg.lcoeHybridBrlPerMwh) + '/MWh (-' + mg.lcoeReductionPct.toFixed(1) + '%)',
      mg.co2AvoidedTonsYear.toFixed(2) + ' tCO₂/ano evitadas (2,68 kg/L)'
    ]);
  }

  rows.push(['', '', '', '']);
  rows.push(['BoM — Categoria', 'Componente', 'Detalhamento', 'Subtotal (R$)']);
  for (const item of sim.costItems) {
    rows.push([item.category, item.label, item.detail, Math.round(item.subtotal)]);
  }

  return '\uFEFF' + rows.map((r) => r.map(sanitizeCsvCell).join(',')).join('\r\n');
}

function setTxt(id, val) {
  if (typeof document === 'undefined') return;
  const el = document.getElementById(id);
  if (el) el.textContent = val == null ? '' : String(val);
}

function initSimulatorPage() {
  const rawCatalog = window.RenewHubCatalog;
  if (!rawCatalog) return;
  const cats = resolveCatalogCategories(rawCatalog);

  const panelSelect = document.getElementById('sim-panel-select');
  const panelQtyInput = document.getElementById('sim-panel-qty');
  const tiltInput = document.getElementById('sim-tilt-input');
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
  const tariffRegionSelect = document.getElementById('sim-tariff-region');
  const tariffInput = document.getElementById('sim-tariff');
  const fioBYearSelect = document.getElementById('sim-fiob-year');
  const simultaneityInput = document.getElementById('sim-simultaneity');
  const fioBShareInput = document.getElementById('sim-fiob-share');
  const offlineBannerEl = document.getElementById('rh-offline-banner');
  if (offlineBannerEl) {
    const syncOfflineBanner = () => {
      const isOnline = (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') ? true : navigator.onLine;
      offlineBannerEl.hidden = isOnline;
    };
    syncOfflineBanner();
    window.addEventListener('online', syncOfflineBanner);
    window.addEventListener('offline', syncOfflineBanner);
  }
  const waccInput = document.getElementById('sim-wacc');
  const tariffEscInput = document.getElementById('sim-tariff-esc-input');
  const fxInput = document.getElementById('sim-fx-brl-usd');
  const omPctInput = document.getElementById('sim-om-pct');
  const bessDetailsEl = document.getElementById('sim-bess-details');
  let activeLoadProfile = 'residential';
  const loadProfileTabs = Array.from(document.querySelectorAll('#sim-24h-card .sim-24h-tab[data-profile]'));
  const criticalKwInput = document.getElementById('sim-critical-kw');
  const tbPontaInput = document.getElementById('sim-tb-ponta');
  const tbInterInput = document.getElementById('sim-tb-inter');
  const tbForaInput = document.getElementById('sim-tb-fora');
  const tbDaysInput = document.getElementById('sim-tb-days');
  const tbSyncBtn = document.getElementById('sim-tb-sync-btn');
  const bessRecommendBtn = document.getElementById('sim-bess-recommend-btn');
  const finEnabledInput = document.getElementById('sim-fin-enabled');
  const finSystemSelect = document.getElementById('sim-fin-system');
  const finDownPctInput = document.getElementById('sim-fin-down-pct');
  const finMonthsInput = document.getElementById('sim-fin-months');
  const finRatePctInput = document.getElementById('sim-fin-rate-pct');
  const finGraceMonthsInput = document.getElementById('sim-fin-grace-months');
  const finPresetBtns = Array.from(document.querySelectorAll('.sim-fin-preset-btn[data-fin-preset]'));
  const gaEnabledInput = document.getElementById('sim-ga-enabled');
  const gaDemContractInput = document.getElementById('sim-ga-dem-contract');
  const gaDemMeasuredInput = document.getElementById('sim-ga-dem-measured');
  const gaKwhPeakInput = document.getElementById('sim-ga-kwh-peak');
  const gaKwhOffPeakInput = document.getElementById('sim-ga-kwh-offpeak');
  const gaTDemFpInput = document.getElementById('sim-ga-t-dem-fp');
  const gaTDemPInput = document.getElementById('sim-ga-t-dem-p');
  const gaTEnVpInput = document.getElementById('sim-ga-t-en-vp');
  const gaTEnApInput = document.getElementById('sim-ga-t-en-ap');
  const gaTEnFpInput = document.getElementById('sim-ga-t-en-fp');
  const gaAclDiscInput = document.getElementById('sim-ga-acl-disc');
  const gaAclFeeInput = document.getElementById('sim-ga-acl-fee');
  const gaPresetBtns = Array.from(document.querySelectorAll('.sim-ga-preset-btn[data-ga-preset]'));
  const p90SigmaInput = document.getElementById('sim-p90-sigma');
  const p90LidInput = document.getElementById('sim-p90-lid');
  const invRepEnabledInput = document.getElementById('sim-inv-rep-enabled');
  const invRepYearInput = document.getElementById('sim-inv-rep-year');
  const invRepPctInput = document.getElementById('sim-inv-rep-pct');
  const lossShadingInput = document.getElementById('sim-loss-shading');
  const lossSoilingInput = document.getElementById('sim-loss-soiling');
  const lossUnavailInput = document.getElementById('sim-loss-unavail');
  const trackerCapexPctInput = document.getElementById('sim-tracker-capex-pct');
  const mgEnabledInput = document.getElementById('sim-mg-enabled');
  const mgLoadKwhInput = document.getElementById('sim-mg-load-kwh');
  const mgAutonomyDaysInput = document.getElementById('sim-mg-autonomy-days');
  const mgDieselPriceInput = document.getElementById('sim-mg-diesel-price');
  const mgDieselSfcInput = document.getElementById('sim-mg-diesel-sfc');
  const mgOpDaysInput = document.getElementById('sim-mg-op-days');
  const mgPresetBtns = Array.from(document.querySelectorAll('.sim-mg-preset-btn[data-mg-preset]'));
  const propClientInput = document.getElementById('sim-prop-client');
  const propCityInput = document.getElementById('sim-prop-city');
  const propUtilityInput = document.getElementById('sim-prop-utility');
  const propEngineerInput = document.getElementById('sim-prop-engineer');
  const propValidityInput = document.getElementById('sim-prop-validity');
  const propPrintBtn = document.getElementById('sim-prop-print-btn');
  const esgIrecPriceInput = document.getElementById('sim-esg-irec-price');
  const subDiscountInput = document.getElementById('sim-sub-discount');
  const subHorizonInput = document.getElementById('sim-sub-horizon');
  const expPhase1Input = document.getElementById('sim-exp-phase1-pct');
  const expPhase2YearInput = document.getElementById('sim-exp-phase2-year');
  const expPriceDropInput = document.getElementById('sim-exp-price-drop');
  const expMobCostInput = document.getElementById('sim-exp-mob-cost');
  const circModWeightInput = document.getElementById('sim-circ-mod-weight');
  const circRecycleCostInput = document.getElementById('sim-circ-recycle-cost');
  const circBosReuseInput = document.getElementById('sim-circ-bos-reuse');
  const circRepowerGainInput = document.getElementById('sim-circ-repower-gain');
  const fleetVehiclesInput = document.getElementById('sim-fleet-vehicles');
  const fleetKmDayInput = document.getElementById('sim-fleet-km-day');
  const fleetDaysMonthInput = document.getElementById('sim-fleet-days-month');
  const fleetIceKmlInput = document.getElementById('sim-fleet-ice-kml');
  const fleetFuelPriceInput = document.getElementById('sim-fleet-fuel-price');
  const fleetEvKwh100Input = document.getElementById('sim-fleet-ev-kwh100');
  const fleetSolarPctInput = document.getElementById('sim-fleet-solar-pct');
  const fleetChargerCapexInput = document.getElementById('sim-fleet-charger-capex');
  const psPeakKwInput = document.getElementById('sim-ps-peak-kw');
  const psShavePctInput = document.getElementById('sim-ps-shave-pct');
  const psPeakHoursInput = document.getElementById('sim-ps-peak-hours');
  const psDemandTariffInput = document.getElementById('sim-ps-demand-tariff');
  const psSpreadInput = document.getElementById('sim-ps-spread');
  const psBessCapexInput = document.getElementById('sim-ps-bess-capex');
  const commUnitKwhInput = document.getElementById('sim-comm-unit-kwh');
  const commSharePctInput = document.getElementById('sim-comm-share-pct');
  const commSponsorsInput = document.getElementById('sim-comm-sponsors');
  const ppaTariffInput = document.getElementById('sim-ppa-tariff');
  const ppaTermInput = document.getElementById('sim-ppa-term');
  const ppaEscalationInput = document.getElementById('sim-ppa-escalation');
  const ppaTransferInput = document.getElementById('sim-ppa-transfer');
  const omSlaInsuranceInput = document.getElementById('sim-omsla-insurance-pct');
  const omSlaSlaInput = document.getElementById('sim-omsla-sla-pct');
  const omSlaDowntimeInput = document.getElementById('sim-omsla-downtime-days');
  const omSlaOmInput = document.getElementById('sim-omsla-om-pct');
  const curtExportLimitInput = document.getElementById('sim-curt-export-limit-pct');
  const curtMonthlyCutInput = document.getElementById('sim-curt-monthly-cut-pct');
  const curtSelfConsInput = document.getElementById('sim-curt-self-cons-pct');
  const taxRegimeInput = document.getElementById('sim-tax-regime');
  const taxRateInput = document.getElementById('sim-tax-rate');
  const taxDepYearsInput = document.getElementById('sim-tax-dep-years');
  const taxIcmsModeInput = document.getElementById('sim-tax-icms-mode');
  const hvacItKwInput = document.getElementById('sim-hvac-it-kw');
  const hvacPueInput = document.getElementById('sim-hvac-pue');
  const hvacTrInput = document.getElementById('sim-hvac-tr');
  const hvacCopInput = document.getElementById('sim-hvac-cop');
  const hvacHoursInput = document.getElementById('sim-hvac-hours');
  const sensSwingInput = document.getElementById('sim-sens-swing');
  const sensAdvCapexInput = document.getElementById('sim-sens-adv-capex');
  const sensAdvGenInput = document.getElementById('sim-sens-adv-gen');
  const sensAdvTariffInput = document.getElementById('sim-sens-adv-tariff');
  const effLedQtyInput = document.getElementById('sim-eff-led-qty');
  const effLedOldWInput = document.getElementById('sim-eff-led-old-w');
  const effLedNewWInput = document.getElementById('sim-eff-led-new-w');
  const effLedHoursInput = document.getElementById('sim-eff-led-hours');
  const effMotQtyInput = document.getElementById('sim-eff-mot-qty');
  const effMotCvInput = document.getElementById('sim-eff-mot-cv');
  const effMotLoadInput = document.getElementById('sim-eff-mot-load');
  const effMotEtaOldInput = document.getElementById('sim-eff-mot-eta-old');
  const effMotEtaNewInput = document.getElementById('sim-eff-mot-eta-new');
  const effMotHoursInput = document.getElementById('sim-eff-mot-hours');
  const effCapexInput = document.getElementById('sim-eff-capex');
  const carportSpacesInput = document.getElementById('sim-carport-spaces');
  const carportAreaInput = document.getElementById('sim-carport-area-per-space');
  const carportPremiumInput = document.getElementById('sim-carport-premium-pct');
  const carportEvKwhInput = document.getElementById('sim-carport-ev-kwh');
  const carportEvPriceInput = document.getElementById('sim-carport-ev-price');
  const llAreaInput = document.getElementById('sim-ll-area');
  const llTechInput = document.getElementById('sim-ll-tech');
  const llModelInput = document.getElementById('sim-ll-model');
  const llFixedRateInput = document.getElementById('sim-ll-fixed-rate');
  const llRevPctInput = document.getElementById('sim-ll-rev-pct');
  const llPpaMwhInput = document.getElementById('sim-ll-ppa-mwh');
  const llTermInput = document.getElementById('sim-ll-term');
  const llCurrentIncomeInput = document.getElementById('sim-ll-current-income');
  const llDiscountInput = document.getElementById('sim-ll-discount');
  const searchInput = document.getElementById('sim-location-input');
  const searchBtn = document.getElementById('sim-search-btn');
  const exportBtn = document.getElementById('sim-export-btn');
  const copySummaryBtn = document.getElementById('sim-copy-summary-btn');
  const exportJsonBtn = document.getElementById('sim-export-json-btn');
  const importJsonBtn = document.getElementById('sim-import-json-btn');
  const importJsonInput = document.getElementById('sim-import-json-input');
  const shareBtn = document.getElementById('sim-share-btn');
  const printBtn = document.getElementById('sim-print-btn');
  const shareStatusEl = document.getElementById('sim-share-status');
  const resetBtn = document.getElementById('sim-reset-btn');
  let shareStatusTimer = null;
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

  function setSelectIfExists(selectEl, value) {
    if (!selectEl || value == null) return false;
    const match = Array.from(selectEl.options).some((o) => o.value === value);
    if (match) selectEl.value = value;
    return match;
  }

  function setUnifiedLoadProfile(profKey) {
    const valid = (profKey === 'residential' || profKey === 'commercial' || profKey === 'rural') ? profKey : 'residential';
    activeLoadProfile = valid;
    const matchingTab = loadProfileTabs.find((t) => t.getAttribute('data-profile') === valid);
    if (matchingTab && !matchingTab.classList.contains('is-active')) {
      matchingTab.click();
    }
  }

  function applyParamsFromUrl(urlState, statusMsg) {
    presetBtns.forEach((b) => b.classList.remove('active'));
    const nextLoc = { ...DEFAULT_LOCATION };
    if (urlState.lat != null) nextLoc.lat = Math.max(-90, Math.min(90, Number(urlState.lat)));
    if (urlState.lon != null) nextLoc.lon = Math.max(-180, Math.min(180, Number(urlState.lon)));
    if (urlState.loc) nextLoc.label = sanitizeLocationLabel(urlState.loc) || DEFAULT_LOCATION.label;
    if (urlState.ghi != null && urlState.ghi > 0) {
      nextLoc.climatologyGhi = urlState.ghi;
      nextLoc.ghi = urlState.ghi;
    }
    if (urlState.wind != null && urlState.wind > 0) {
      nextLoc.ws50m = urlState.wind;
      nextLoc.wind = urlState.wind;
    }
    activeLocation = nextLoc;

    setSelectIfExists(panelSelect, urlState.panel);
    if (urlState.pqty != null) {
      panelQtyInput.value = String(Math.max(0, Math.min(500, Math.round(urlState.pqty))));
    } else if (urlState.kwp != null) {
      const selPanel = cats.panels.find((p) => p.id === panelSelect.value) || cats.panels[0];
      const derivedQty = derivePanelQtyFromKwp(urlState.kwp, selPanel);
      if (derivedQty != null) panelQtyInput.value = String(derivedQty);
    }
    setSelectIfExists(inverterSelect, urlState.inv);
    if (urlState.turb != null) setSelectIfExists(turbineSelect, urlState.turb);
    if (urlState.tqty != null) turbineQtyInput.value = String(Math.max(0, Math.min(20, Math.round(urlState.tqty))));
    setSelectIfExists(cableSelect, urlState.cable);
    if (urlState.cdist != null) cableMetersInput.value = String(Math.max(1, Math.min(500, Math.round(urlState.cdist))));
    if (urlState.bat != null) setSelectIfExists(batterySelect, urlState.bat);
    if (urlState.bqty != null) batteryQtyInput.value = String(Math.max(0, Math.min(50, Math.round(urlState.bqty))));
    if (urlState.load != null) dailyLoadInput.value = String(Math.max(1, urlState.load));
    if (urlState.str != null) setSelectIfExists(structureSelect, urlState.str);

    if (urlState.prot !== null) {
      protectionsContainer.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.checked = urlState.prot.includes(cb.value);
      });
    }
    if (urlState.acc !== null) {
      accessoriesContainer.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.checked = urlState.acc.includes(cb.value);
      });
    }

    if (urlState.treg && setSelectIfExists(tariffRegionSelect, urlState.treg)) {
      if (urlState.treg !== 'custom' && TARIFF_REGION_PRESETS[urlState.treg]) {
        tariffInput.value = TARIFF_REGION_PRESETS[urlState.treg].tariff.toFixed(2);
      }
    }
    if (urlState.tar != null) {
      tariffInput.value = Math.max(0.1, Math.min(5, urlState.tar)).toFixed(2);
      if (!urlState.treg) syncTariffRegionFromInput();
    }
    if (urlState.fby) setSelectIfExists(fioBYearSelect, urlState.fby);
    if (urlState.sim != null) simultaneityInput.value = String(Math.max(0, Math.min(100, urlState.sim)));
    if (urlState.fbs != null) fioBShareInput.value = String(Math.max(10, Math.min(45, urlState.fbs)));
    if (waccInput && urlState.wacc != null) waccInput.value = Math.max(2, Math.min(20, urlState.wacc)).toFixed(1);
    if (tariffEscInput && urlState.tesc != null) tariffEscInput.value = Math.max(0, Math.min(20, urlState.tesc)).toFixed(1);
    if (fxInput && urlState.fx != null) fxInput.value = Math.max(3, Math.min(10, urlState.fx)).toFixed(2);
    if (omPctInput && urlState.om != null) omPctInput.value = Math.max(0, Math.min(5, urlState.om)).toFixed(2);
    if (tiltInput) tiltInput.value = urlState.tilt != null ? String(Math.max(0, Math.min(90, Math.round(urlState.tilt)))) : '';
    if (urlState.bprof) setUnifiedLoadProfile(urlState.bprof);
    if (criticalKwInput && urlState.ckw != null) criticalKwInput.value = urlState.ckw.toFixed(1);
    if (tbPontaInput && urlState.tbp != null) tbPontaInput.value = urlState.tbp.toFixed(2);
    if (tbInterInput && urlState.tbi != null) tbInterInput.value = urlState.tbi.toFixed(2);
    if (tbForaInput && urlState.tbf != null) tbForaInput.value = urlState.tbf.toFixed(2);
    if (tbDaysInput && urlState.tbd != null) tbDaysInput.value = String(urlState.tbd);
    if (finEnabledInput && urlState.fin !== null) finEnabledInput.checked = Boolean(urlState.fin);
    if (finSystemSelect && urlState.fsys) setSelectIfExists(finSystemSelect, urlState.fsys);
    if (finDownPctInput && urlState.fdown != null) finDownPctInput.value = String(Math.max(0, Math.min(100, urlState.fdown)));
    if (finMonthsInput && urlState.fmon != null) finMonthsInput.value = String(Math.max(1, Math.min(240, Math.round(urlState.fmon))));
    if (finRatePctInput && urlState.frat != null) finRatePctInput.value = Math.max(0, Math.min(5, urlState.frat)).toFixed(2);
    if (finGraceMonthsInput && urlState.fgrc != null) finGraceMonthsInput.value = String(Math.max(0, Math.min(24, Math.round(urlState.fgrc))));
    finPresetBtns.forEach((b) => b.classList.remove('active'));
    if (gaEnabledInput && urlState.ga !== null) gaEnabledInput.checked = Boolean(urlState.ga);
    if (gaDemContractInput && urlState.gadc != null) gaDemContractInput.value = String(urlState.gadc);
    if (gaDemMeasuredInput && urlState.gadm != null) gaDemMeasuredInput.value = String(urlState.gadm);
    if (gaKwhPeakInput && urlState.gakp != null) gaKwhPeakInput.value = String(urlState.gakp);
    if (gaKwhOffPeakInput && urlState.gakf != null) gaKwhOffPeakInput.value = String(urlState.gakf);
    if (gaTDemFpInput && urlState.gadf != null) gaTDemFpInput.value = Number(urlState.gadf).toFixed(2);
    if (gaTDemPInput && urlState.gadp != null) gaTDemPInput.value = Number(urlState.gadp).toFixed(2);
    if (gaTEnVpInput && urlState.gavp != null) gaTEnVpInput.value = Number(urlState.gavp).toFixed(2);
    if (gaTEnApInput && urlState.gaap != null) gaTEnApInput.value = Number(urlState.gaap).toFixed(2);
    if (gaTEnFpInput && urlState.gafp != null) gaTEnFpInput.value = Number(urlState.gafp).toFixed(2);
    if (gaAclDiscInput && urlState.gaad != null) gaAclDiscInput.value = Number(urlState.gaad).toFixed(1);
    if (gaAclFeeInput && urlState.gaaf != null) gaAclFeeInput.value = String(urlState.gaaf);
    gaPresetBtns.forEach((b) => b.classList.remove('active'));
    if (p90SigmaInput && urlState.p90s != null) p90SigmaInput.value = Math.max(0, Math.min(20, Number(urlState.p90s))).toFixed(1);
    if (p90LidInput && urlState.p90l != null) p90LidInput.value = Math.max(0, Math.min(3, Number(urlState.p90l))).toFixed(1);
    if (invRepEnabledInput && urlState.irep !== null && urlState.irep !== undefined) invRepEnabledInput.checked = Boolean(urlState.irep);
    if (invRepYearInput && urlState.irepy != null) invRepYearInput.value = String(Math.max(10, Math.min(15, Math.round(Number(urlState.irepy)))));
    if (invRepPctInput && urlState.irepp != null) invRepPctInput.value = String(Math.max(0, Math.min(40, Math.round(Number(urlState.irepp)))));
    if (lossShadingInput && urlState.lshd != null) lossShadingInput.value = Math.max(0, Math.min(30, Number(urlState.lshd))).toFixed(1);
    if (lossSoilingInput && urlState.lsoil != null) lossSoilingInput.value = Math.max(0, Math.min(15, Number(urlState.lsoil))).toFixed(1);
    if (lossUnavailInput && urlState.lunav != null) lossUnavailInput.value = Math.max(0, Math.min(3, Number(urlState.lunav))).toFixed(1);
    if (trackerCapexPctInput && urlState.trkc != null) trackerCapexPctInput.value = String(Math.max(0, Math.min(40, Math.round(Number(urlState.trkc)))));
    if (mgEnabledInput && urlState.mg !== null && urlState.mg !== undefined) mgEnabledInput.checked = Boolean(urlState.mg);
    if (mgLoadKwhInput && urlState.mgld != null) mgLoadKwhInput.value = String(Math.max(1, Math.min(100000, Math.round(Number(urlState.mgld)))));
    if (mgAutonomyDaysInput && urlState.mgau != null) mgAutonomyDaysInput.value = Math.max(1, Math.min(5, Number(urlState.mgau))).toFixed(1);
    if (mgDieselPriceInput && urlState.mgdp != null) mgDieselPriceInput.value = Math.max(1, Math.min(30, Number(urlState.mgdp))).toFixed(2);
    if (mgDieselSfcInput && urlState.mgsf != null) mgDieselSfcInput.value = Math.max(0.20, Math.min(0.60, Number(urlState.mgsf))).toFixed(2);
    if (mgOpDaysInput && urlState.mgod != null) mgOpDaysInput.value = String(Math.max(1, Math.min(365, Math.round(Number(urlState.mgod)))));
    mgPresetBtns.forEach((b) => b.classList.remove('active'));
    if (propClientInput && urlState.pcl != null) propClientInput.value = sanitizeProposalText(urlState.pcl, 120);
    if (propCityInput && urlState.pct != null) propCityInput.value = sanitizeProposalText(urlState.pct, 120);
    if (propUtilityInput && urlState.put != null) propUtilityInput.value = sanitizeProposalText(urlState.put, 120);
    if (propEngineerInput && urlState.pen != null) propEngineerInput.value = sanitizeProposalText(urlState.pen, 120);
    if (propValidityInput && urlState.pval != null) propValidityInput.value = String(Math.max(1, Math.min(180, Math.round(Number(urlState.pval)))));
    if (esgIrecPriceInput && urlState.irec != null) esgIrecPriceInput.value = String(Math.max(0, Math.min(500, Number(urlState.irec))));
    if (subDiscountInput && urlState.subd != null) subDiscountInput.value = String(Math.max(0, Math.min(40, Number(urlState.subd))));
    if (subHorizonInput && urlState.subh != null) subHorizonInput.value = String(Math.max(1, Math.min(25, Math.round(Number(urlState.subh)))));
    if (expPhase1Input && urlState.exp1 != null) expPhase1Input.value = String(Math.max(20, Math.min(80, Math.round(Number(urlState.exp1)))));
    if (expPhase2YearInput && urlState.expy != null) expPhase2YearInput.value = String(Math.max(2, Math.min(10, Math.round(Number(urlState.expy)))));
    if (expPriceDropInput && urlState.expd != null) expPriceDropInput.value = String(Math.max(0, Math.min(8, Number(urlState.expd))));
    if (expMobCostInput && urlState.expm != null) expMobCostInput.value = String(Math.max(0, Math.min(50000, Math.round(Number(urlState.expm)))));
    if (circModWeightInput && urlState.cmw != null) circModWeightInput.value = String(Math.max(10, Math.min(45, Number(urlState.cmw))));
    if (circRecycleCostInput && urlState.crc != null) circRecycleCostInput.value = String(Math.max(0, Math.min(300, Math.round(Number(urlState.crc)))));
    if (circBosReuseInput && urlState.cbr != null) circBosReuseInput.value = String(Math.max(15, Math.min(60, Math.round(Number(urlState.cbr)))));
    if (circRepowerGainInput && urlState.crg != null) circRepowerGainInput.value = String(Math.max(0, Math.min(40, Math.round(Number(urlState.crg)))));
    if (fleetVehiclesInput && urlState.fltv != null) fleetVehiclesInput.value = String(Math.max(1, Math.min(500, Math.round(Number(urlState.fltv)))));
    if (fleetKmDayInput && urlState.fltk != null) fleetKmDayInput.value = String(Math.max(10, Math.min(1000, Number(urlState.fltk))));
    if (fleetDaysMonthInput && urlState.fltd != null) fleetDaysMonthInput.value = String(Math.max(1, Math.min(31, Math.round(Number(urlState.fltd)))));
    if (fleetIceKmlInput && urlState.flti != null) fleetIceKmlInput.value = String(Math.max(2, Math.min(30, Number(urlState.flti))));
    if (fleetFuelPriceInput && urlState.fltf != null) fleetFuelPriceInput.value = String(Math.max(1, Math.min(20, Number(urlState.fltf))));
    if (fleetEvKwh100Input && urlState.flte != null) fleetEvKwh100Input.value = String(Math.max(8, Math.min(150, Number(urlState.flte))));
    if (fleetSolarPctInput && urlState.flts != null) fleetSolarPctInput.value = String(Math.max(0, Math.min(100, Math.round(Number(urlState.flts)))));
    if (fleetChargerCapexInput && urlState.fltc != null) fleetChargerCapexInput.value = String(Math.max(0, Math.min(150000, Math.round(Number(urlState.fltc)))));
    if (psPeakKwInput && urlState.pspk != null) psPeakKwInput.value = String(Math.max(10, Math.min(10000, Math.round(Number(urlState.pspk)))));
    if (psShavePctInput && urlState.pssh != null) psShavePctInput.value = String(Math.max(5, Math.min(80, Math.round(Number(urlState.pssh)))));
    if (psPeakHoursInput && urlState.pshr != null) psPeakHoursInput.value = String(Math.max(1, Math.min(4, Number(urlState.pshr))));
    if (psDemandTariffInput && urlState.psdt != null) psDemandTariffInput.value = String(Math.max(0, Math.min(300, Number(urlState.psdt))));
    if (psSpreadInput && urlState.pssp != null) psSpreadInput.value = String(Math.max(0, Math.min(5, Number(urlState.pssp))));
    if (psBessCapexInput && urlState.pscx != null) psBessCapexInput.value = String(Math.max(500, Math.min(10000, Math.round(Number(urlState.pscx)))));
    if (commUnitKwhInput && urlState.cmu != null) commUnitKwhInput.value = String(Math.max(20, Math.min(2000, Math.round(Number(urlState.cmu)))));
    if (commSharePctInput && urlState.cms != null) commSharePctInput.value = String(Math.max(0, Math.min(100, Math.round(Number(urlState.cms)))));
    if (commSponsorsInput && urlState.cmp != null) commSponsorsInput.value = String(Math.max(1, Math.min(1000, Math.round(Number(urlState.cmp)))));
    if (ppaTariffInput && urlState.ppat != null) ppaTariffInput.value = String(Math.max(100, Math.min(1200, Math.round(Number(urlState.ppat)))));
    if (ppaTermInput && urlState.ppay != null) ppaTermInput.value = String(Math.max(10, Math.min(20, Math.round(Number(urlState.ppay)))));
    if (ppaEscalationInput && urlState.ppae != null) ppaEscalationInput.value = Math.max(0, Math.min(12, Number(urlState.ppae))).toFixed(1);
    if (ppaTransferInput && urlState.ppax !== null && urlState.ppax !== undefined) ppaTransferInput.checked = Boolean(urlState.ppax);
    if (omSlaInsuranceInput && urlState.omsi != null) omSlaInsuranceInput.value = Math.max(0, Math.min(5, Number(urlState.omsi))).toFixed(2);
    if (omSlaSlaInput && urlState.omsl != null) omSlaSlaInput.value = Math.max(80, Math.min(100, Number(urlState.omsl))).toFixed(1);
    if (omSlaDowntimeInput && urlState.omsd != null) omSlaDowntimeInput.value = String(Math.max(0, Math.min(180, Math.round(Number(urlState.omsd)))));
    if (omSlaOmInput && urlState.omso != null) omSlaOmInput.value = Math.max(0, Math.min(5, Number(urlState.omso))).toFixed(1);
    if (curtExportLimitInput && urlState.crte != null) curtExportLimitInput.value = String(Math.max(0, Math.min(100, Math.round(Number(urlState.crte)))));
    if (curtMonthlyCutInput && urlState.crtm != null) curtMonthlyCutInput.value = String(Math.max(0, Math.min(50, Math.round(Number(urlState.crtm)))));
    if (curtSelfConsInput && urlState.crts != null) curtSelfConsInput.value = String(Math.max(20, Math.min(95, Math.round(Number(urlState.crts)))));
    if (taxRegimeInput && (urlState.txrg === 'lucro_real' || urlState.txrg === 'simples_presumido')) taxRegimeInput.value = urlState.txrg;
    if (taxRateInput && urlState.txrt != null) taxRateInput.value = String(Math.max(0, Math.min(40, Number(urlState.txrt))));
    if (taxDepYearsInput && urlState.txdp != null) taxDepYearsInput.value = String(Math.max(5, Math.min(25, Math.round(Number(urlState.txdp)))));
    if (taxIcmsModeInput && (urlState.txic === 'exempt' || urlState.txic === 'partial_tusd' || urlState.txic === 'full_icms')) taxIcmsModeInput.value = urlState.txic;
    if (hvacItKwInput && urlState.hvit != null) hvacItKwInput.value = String(Math.max(0, Math.min(10000, Number(urlState.hvit))));
    if (hvacPueInput && urlState.hvpu != null) hvacPueInput.value = Number(Math.max(1.05, Math.min(3.5, Number(urlState.hvpu)))).toFixed(2);
    if (hvacTrInput && urlState.hvtr != null) hvacTrInput.value = String(Math.max(0, Math.min(5000, Number(urlState.hvtr))));
    if (hvacCopInput && urlState.hvcp != null) hvacCopInput.value = Number(Math.max(1.5, Math.min(6.5, Number(urlState.hvcp)))).toFixed(1);
    if (hvacHoursInput && urlState.hvhr != null) hvacHoursInput.value = Number(Math.max(1, Math.min(16, Number(urlState.hvhr)))).toFixed(1);
    if (sensSwingInput && urlState.sswg != null) sensSwingInput.value = String(Math.round(Math.max(5, Math.min(50, Number(urlState.sswg)))));
    if (sensAdvCapexInput && urlState.sacx != null) sensAdvCapexInput.value = String(Math.round(Math.max(0, Math.min(50, Number(urlState.sacx)))));
    if (sensAdvGenInput && urlState.sagn != null) sensAdvGenInput.value = String(Math.round(Math.max(0, Math.min(50, Number(urlState.sagn)))));
    if (sensAdvTariffInput && urlState.satf != null) sensAdvTariffInput.value = String(Math.round(Math.max(0, Math.min(50, Number(urlState.satf)))));
    if (effLedQtyInput && urlState.eflq != null) effLedQtyInput.value = String(Math.round(Math.max(0, Math.min(50000, Number(urlState.eflq)))));
    if (effLedOldWInput && urlState.eflo != null) effLedOldWInput.value = String(Math.round(Math.max(0, Math.min(2000, Number(urlState.eflo)))));
    if (effLedNewWInput && urlState.efln != null) effLedNewWInput.value = String(Math.round(Math.max(0, Math.min(2000, Number(urlState.efln)))));
    if (effLedHoursInput && urlState.eflh != null) effLedHoursInput.value = Number(Math.max(0, Math.min(24, Number(urlState.eflh)))).toFixed(1);
    if (effMotQtyInput && urlState.efmq != null) effMotQtyInput.value = String(Math.round(Math.max(0, Math.min(1000, Number(urlState.efmq)))));
    if (effMotCvInput && urlState.efmc != null) effMotCvInput.value = Number(Math.max(0, Math.min(2000, Number(urlState.efmc)))).toFixed(1);
    if (effMotLoadInput && urlState.efml != null) effMotLoadInput.value = String(Math.round(Math.max(10, Math.min(100, Number(urlState.efml)))));
    if (effMotEtaOldInput && urlState.efmo != null) effMotEtaOldInput.value = Number(Math.max(0.50, Math.min(0.97, Number(urlState.efmo)))).toFixed(2);
    if (effMotEtaNewInput && urlState.efmn != null) effMotEtaNewInput.value = Number(Math.max(0.51, Math.min(0.98, Number(urlState.efmn)))).toFixed(2);
    if (effMotHoursInput && urlState.efmh != null) effMotHoursInput.value = Number(Math.max(0, Math.min(24, Number(urlState.efmh)))).toFixed(1);
    if (effCapexInput && urlState.efcx != null) effCapexInput.value = String(Math.round(Math.max(0, Math.min(10000000, Number(urlState.efcx)))));
    if (carportSpacesInput && urlState.cpsp != null) carportSpacesInput.value = String(Math.round(Math.max(1, Math.min(5000, Number(urlState.cpsp)))));
    if (carportAreaInput && urlState.cpar != null) carportAreaInput.value = Number(Math.max(10, Math.min(25, Number(urlState.cpar)))).toFixed(1);
    if (carportPremiumInput && urlState.cppr != null) carportPremiumInput.value = String(Math.round(Math.max(0, Math.min(100, Number(urlState.cppr)))));
    if (carportEvKwhInput && urlState.cpeq != null) carportEvKwhInput.value = Number(Math.max(0, Math.min(100, Number(urlState.cpeq)))).toFixed(1);
    if (carportEvPriceInput && urlState.cpep != null) carportEvPriceInput.value = Number(Math.max(0, Math.min(10, Number(urlState.cpep)))).toFixed(2);
    if (llAreaInput && urlState.llar != null) llAreaInput.value = String(Math.round(Math.max(1, Math.min(5000, Number(urlState.llar)))));
    if (llTechInput && (urlState.lltc === 'solar' || urlState.lltc === 'wind')) llTechInput.value = urlState.lltc;
    if (llModelInput && (urlState.llmd === 'fixed' || urlState.llmd === 'revshare')) llModelInput.value = urlState.llmd;
    if (llFixedRateInput && urlState.llfx != null) llFixedRateInput.value = String(Math.round(Math.max(0, Math.min(50000, Number(urlState.llfx)))));
    if (llRevPctInput && urlState.llrv != null) llRevPctInput.value = Number(Math.max(0, Math.min(25, Number(urlState.llrv)))).toFixed(2);
    if (llPpaMwhInput && urlState.llpp != null) llPpaMwhInput.value = String(Math.round(Math.max(50, Math.min(1000, Number(urlState.llpp)))));
    if (llTermInput && urlState.lltm != null) llTermInput.value = String(Math.round(Math.max(5, Math.min(35, Number(urlState.lltm)))));
    if (llCurrentIncomeInput && urlState.llci != null) llCurrentIncomeInput.value = String(Math.round(Math.max(0, Math.min(50000, Number(urlState.llci)))));
    if (llDiscountInput && urlState.llds != null) llDiscountInput.value = Number(Math.max(0, Math.min(30, Number(urlState.llds)))).toFixed(1);

    setStatus(statusMsg || 'Simulação carregada via link compartilhado');
  }

  function syncTariffRegionFromInput() {
    if (!tariffRegionSelect) return;
    const val = Number(tariffInput.value);
    const matched = Object.entries(TARIFF_REGION_PRESETS).find(([, p]) => Math.abs(p.tariff - val) < 0.005);
    tariffRegionSelect.value = matched ? matched[0] : 'custom';
  }

  // Aplica kit padrão inicial (Residencial 5 kWp On-Grid)
  applyPreset('residencial-5kwp');

  // Prioridade 1: URLSearchParams (link compartilhado) -> Prioridade 2: localStorage -> Prioridade 3: São Paulo padrão
  const urlState = parseSimulationParams(window.location.search);
  if (urlState) {
    applyParamsFromUrl(urlState);
  } else {
    const savedLoc = readStorageJson('renewhub_location');
    if (savedLoc && typeof savedLoc.lat === 'number' && typeof savedLoc.lon === 'number') {
      activeLocation = { ...DEFAULT_LOCATION, ...savedLoc };
      setStatus('Região carregada do mapa');
    } else {
      activeLocation = { ...DEFAULT_LOCATION };
      setStatus('Referência inicial: São Paulo, SP — busque sua cidade ou escolha no mapa');
    }
    applySelectedKitFromStorage();
  }

  renderLocationSummary();
  updateSimulation();

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });

  // Listeners de recálculo ao vivo
  if (tariffRegionSelect) {
    tariffRegionSelect.addEventListener('change', () => {
      const preset = TARIFF_REGION_PRESETS[tariffRegionSelect.value];
      if (preset) {
        tariffInput.value = preset.tariff.toFixed(2);
      }
      updateSimulation();
    });
  }

  tariffInput.addEventListener('input', syncTariffRegionFromInput);
  tariffInput.addEventListener('change', syncTariffRegionFromInput);

  [
    panelSelect, panelQtyInput, tiltInput, inverterSelect,
    turbineSelect, turbineQtyInput, cableSelect, cableMetersInput,
    batterySelect, batteryQtyInput, dailyLoadInput,
    structureSelect, tariffInput, fioBYearSelect, simultaneityInput, fioBShareInput,
    waccInput, tariffEscInput, fxInput, omPctInput,
    criticalKwInput, tbPontaInput, tbInterInput, tbForaInput, tbDaysInput,
    finEnabledInput, finSystemSelect, finDownPctInput, finMonthsInput, finRatePctInput, finGraceMonthsInput,
    gaEnabledInput, gaDemContractInput, gaDemMeasuredInput, gaKwhPeakInput, gaKwhOffPeakInput,
    gaTDemFpInput, gaTDemPInput, gaTEnVpInput, gaTEnApInput, gaTEnFpInput, gaAclDiscInput, gaAclFeeInput,
    p90SigmaInput, p90LidInput, invRepEnabledInput, invRepYearInput, invRepPctInput,
    lossShadingInput, lossSoilingInput, lossUnavailInput, trackerCapexPctInput,
    mgEnabledInput, mgLoadKwhInput, mgAutonomyDaysInput, mgDieselPriceInput, mgDieselSfcInput, mgOpDaysInput,
    propClientInput, propCityInput, propUtilityInput, propEngineerInput, propValidityInput,
    esgIrecPriceInput,
    subDiscountInput, subHorizonInput,
    expPhase1Input, expPhase2YearInput, expPriceDropInput, expMobCostInput,
    circModWeightInput, circRecycleCostInput, circBosReuseInput, circRepowerGainInput,
    fleetVehiclesInput, fleetKmDayInput, fleetDaysMonthInput, fleetIceKmlInput,
    fleetFuelPriceInput, fleetEvKwh100Input, fleetSolarPctInput, fleetChargerCapexInput,
    psPeakKwInput, psShavePctInput, psPeakHoursInput, psDemandTariffInput, psSpreadInput, psBessCapexInput,
    commUnitKwhInput, commSharePctInput, commSponsorsInput,
    ppaTariffInput, ppaTermInput, ppaEscalationInput, ppaTransferInput,
    omSlaInsuranceInput, omSlaSlaInput, omSlaDowntimeInput, omSlaOmInput,
    curtExportLimitInput, curtMonthlyCutInput, curtSelfConsInput,
    taxRegimeInput, taxRateInput, taxDepYearsInput, taxIcmsModeInput,
    hvacItKwInput, hvacPueInput, hvacTrInput, hvacCopInput, hvacHoursInput,
    sensSwingInput, sensAdvCapexInput, sensAdvGenInput, sensAdvTariffInput,
    effLedQtyInput, effLedOldWInput, effLedNewWInput, effLedHoursInput,
    effMotQtyInput, effMotCvInput, effMotLoadInput, effMotEtaOldInput, effMotEtaNewInput, effMotHoursInput, effCapexInput,
    carportSpacesInput, carportAreaInput, carportPremiumInput, carportEvKwhInput, carportEvPriceInput,
    llAreaInput, llTechInput, llModelInput, llFixedRateInput, llRevPctInput, llPpaMwhInput, llTermInput, llCurrentIncomeInput, llDiscountInput
  ].filter(Boolean).forEach((el) => {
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
      if (el === finSystemSelect || el === finDownPctInput || el === finMonthsInput || el === finRatePctInput || el === finGraceMonthsInput) {
        finPresetBtns.forEach((b) => b.classList.remove('active'));
      }
      if (el === gaDemContractInput || el === gaDemMeasuredInput || el === gaKwhPeakInput || el === gaKwhOffPeakInput || el === gaAclDiscInput || el === gaAclFeeInput) {
        gaPresetBtns.forEach((b) => b.classList.remove('active'));
      }
      if (el === mgLoadKwhInput || el === mgAutonomyDaysInput || el === mgDieselPriceInput || el === mgDieselSfcInput || el === mgOpDaysInput) {
        mgPresetBtns.forEach((b) => b.classList.remove('active'));
      }
      updateSimulation();
    });
    el.addEventListener('input', updateSimulation);
  });

  protectionsContainer.addEventListener('change', updateSimulation);
  accessoriesContainer.addEventListener('change', updateSimulation);

  finPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-fin-preset');
      const preset = SOLAR_FINANCING_PRESETS[key];
      if (!preset) return;
      if (finEnabledInput) finEnabledInput.checked = true;
      if (finSystemSelect) finSystemSelect.value = preset.system;
      if (finDownPctInput) finDownPctInput.value = String(preset.downPct);
      if (finMonthsInput) finMonthsInput.value = String(preset.termMonths);
      if (finRatePctInput) finRatePctInput.value = preset.monthlyRatePct.toFixed(2);
      if (finGraceMonthsInput) finGraceMonthsInput.value = String(preset.graceMonths);
      finPresetBtns.forEach((b) => b.classList.toggle('active', b === btn));
      updateSimulation();
    });
  });

  gaPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-ga-preset');
      const preset = GROUP_A_PRESETS[key];
      if (!preset) return;
      if (gaEnabledInput) gaEnabledInput.checked = true;
      if (gaDemContractInput) gaDemContractInput.value = String(preset.contractedKw);
      if (gaDemMeasuredInput) gaDemMeasuredInput.value = String(preset.measuredKw);
      if (gaKwhPeakInput) gaKwhPeakInput.value = String(preset.kwhPeak);
      if (gaKwhOffPeakInput) gaKwhOffPeakInput.value = String(preset.kwhOffPeak);
      if (gaAclDiscInput) gaAclDiscInput.value = String(preset.aclDiscountPct);
      if (gaAclFeeInput) gaAclFeeInput.value = String(preset.aclFeeMonthly);
      gaPresetBtns.forEach((b) => b.classList.toggle('active', b === btn));
      updateSimulation();
    });
  });

  mgPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-mg-preset');
      const preset = MICROGRID_PRESETS[key];
      if (!preset) return;
      if (mgEnabledInput) mgEnabledInput.checked = true;
      if (mgLoadKwhInput) mgLoadKwhInput.value = String(preset.criticalLoadKwhDay);
      if (mgAutonomyDaysInput) mgAutonomyDaysInput.value = String(preset.autonomyDays);
      if (mgDieselPriceInput) mgDieselPriceInput.value = preset.dieselPriceBrlPerL.toFixed(2);
      if (mgDieselSfcInput) mgDieselSfcInput.value = preset.specificFuelLPerKwh.toFixed(2);
      if (mgOpDaysInput) mgOpDaysInput.value = String(preset.operatingDaysPerYear);
      mgPresetBtns.forEach((b) => b.classList.toggle('active', b === btn));
      updateSimulation();
    });
  });

  if (tbSyncBtn) {
    tbSyncBtn.addEventListener('click', () => {
      const base = Math.max(0.1, Number(tariffInput && tariffInput.value) || 0.85);
      if (tbPontaInput) tbPontaInput.value = Math.min(6, base * 1.85).toFixed(2);
      if (tbInterInput) tbInterInput.value = Math.min(6, base * 1.20).toFixed(2);
      if (tbForaInput) tbForaInput.value = Math.max(0.05, base * 0.78).toFixed(2);
      updateSimulation();
    });
  }

  if (bessRecommendBtn) {
    bessRecommendBtn.addEventListener('click', () => {
      const critKw = Math.max(0.1, Number(criticalKwInput && criticalKwInput.value) || 1.5);
      if (!batterySelect.value || Number(batteryQtyInput.value) <= 0) {
        const lfpId = pickId(
          cats.batteries,
          ['bat-dyness-powerbox-10', 'mat-bateria-lifepo4', 'bat-huawei-luna-10'],
          (b) => /lifepo4|lfp/i.test(b.name || '') || Number(b.dodPct) >= 90
        );
        if (lfpId) {
          batterySelect.value = lfpId;
          batteryQtyInput.value = '1';
        }
      }
      const curInv = cats.inverters.find((i) => i.id === inverterSelect.value);
      const curIsHybrid = curInv && /h[ií]brid|off[- ]?grid|offgrid/i.test(`${curInv.subtype || ''} ${curInv.name || ''}`);
      if (!curIsHybrid || (Number(curInv && curInv.ratedKw) || 0) < critKw) {
        const hybrids = cats.inverters
          .filter((i) => /h[ií]brid|off[- ]?grid|offgrid/i.test(`${i.subtype || ''} ${i.name || ''}`))
          .sort((a, b) => (Number(a.ratedKw) || 0) - (Number(b.ratedKw) || 0));
        const fit = hybrids.find((i) => (Number(i.ratedKw) || 0) >= critKw) || hybrids[hybrids.length - 1];
        if (fit) inverterSelect.value = fit.id;
      }
      presetBtns.forEach((b) => b.classList.remove('active'));
      updateSimulation();
    });
  }

  loadProfileTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const p = tab.getAttribute('data-profile');
      if (p === 'residential' || p === 'commercial' || p === 'rural') {
        activeLoadProfile = p;
        updateSimulation();
      }
    });
  });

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

  function showShareStatus(msg) {
    if (!shareStatusEl) return;
    shareStatusEl.textContent = msg;
    if (shareStatusTimer) clearTimeout(shareStatusTimer);
    shareStatusTimer = setTimeout(() => {
      shareStatusEl.textContent = '';
    }, 3000);
  }

  function copyTextFallback(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function collectCurrentShareState() {
    const checkedProt = Array.from(protectionsContainer.querySelectorAll('input[type="checkbox"]:checked')).map((el) => el.value);
    const checkedAcc = Array.from(accessoriesContainer.querySelectorAll('input[type="checkbox"]:checked')).map((el) => el.value);
    const rawTilt = tiltInput && tiltInput.value !== '' ? Number(tiltInput.value) : null;
    return {
      lat: activeLocation.lat,
      lon: activeLocation.lon,
      loc: activeLocation.label,
      ghi: lastSimResult ? lastSimResult.sim.ghiRef : activeLocation.climatologyGhi,
      wind: lastSimResult ? lastSimResult.sim.windRef : activeLocation.ws50m,
      panel: panelSelect.value,
      pqty: panelQtyInput.value,
      turb: turbineSelect.value,
      tqty: turbineQtyInput.value,
      inv: inverterSelect.value,
      cable: cableSelect.value,
      cdist: cableMetersInput.value,
      bat: batterySelect.value,
      bqty: batteryQtyInput.value,
      load: dailyLoadInput.value,
      str: structureSelect.value,
      prot: checkedProt,
      acc: checkedAcc,
      tar: tariffInput.value,
      treg: tariffRegionSelect ? tariffRegionSelect.value : 'br',
      fby: fioBYearSelect ? fioBYearSelect.value : '2026',
      sim: simultaneityInput ? simultaneityInput.value : '35',
      fbs: fioBShareInput ? fioBShareInput.value : '28',
      wacc: waccInput ? waccInput.value : '8.0',
      tesc: tariffEscInput ? tariffEscInput.value : '0.0',
      fx: fxInput ? fxInput.value : '5.50',
      om: omPctInput ? omPctInput.value : '1.0',
      tilt: (rawTilt !== null && Number.isFinite(rawTilt)) ? Math.max(0, Math.min(90, rawTilt)) : null,
      bprof: activeLoadProfile || 'residential',
      ckw: criticalKwInput ? criticalKwInput.value : '1.5',
      tbp: tbPontaInput ? tbPontaInput.value : '1.45',
      tbi: tbInterInput ? tbInterInput.value : '0.95',
      tbf: tbForaInput ? tbForaInput.value : '0.62',
      tbd: tbDaysInput ? tbDaysInput.value : '252',
      fin: finEnabledInput ? Boolean(finEnabledInput.checked) : false,
      fsys: finSystemSelect ? finSystemSelect.value : 'price',
      fdown: finDownPctInput ? finDownPctInput.value : '20',
      fmon: finMonthsInput ? finMonthsInput.value : '60',
      frat: finRatePctInput ? finRatePctInput.value : '1.49',
      fgrc: finGraceMonthsInput ? finGraceMonthsInput.value : '3',
      ga: gaEnabledInput ? Boolean(gaEnabledInput.checked) : false,
      gadc: gaDemContractInput ? gaDemContractInput.value : String(GROUP_A_DEFAULTS.contractedKw),
      gadm: gaDemMeasuredInput ? gaDemMeasuredInput.value : String(GROUP_A_DEFAULTS.measuredKw),
      gakp: gaKwhPeakInput ? gaKwhPeakInput.value : String(GROUP_A_DEFAULTS.kwhPeak),
      gakf: gaKwhOffPeakInput ? gaKwhOffPeakInput.value : String(GROUP_A_DEFAULTS.kwhOffPeak),
      gadf: gaTDemFpInput ? gaTDemFpInput.value : GROUP_A_DEFAULTS.tDemFp.toFixed(2),
      gadp: gaTDemPInput ? gaTDemPInput.value : GROUP_A_DEFAULTS.tDemP.toFixed(2),
      gavp: gaTEnVpInput ? gaTEnVpInput.value : GROUP_A_DEFAULTS.tEnVp.toFixed(2),
      gaap: gaTEnApInput ? gaTEnApInput.value : GROUP_A_DEFAULTS.tEnAp.toFixed(2),
      gafp: gaTEnFpInput ? gaTEnFpInput.value : GROUP_A_DEFAULTS.tEnFp.toFixed(2),
      gaad: gaAclDiscInput ? gaAclDiscInput.value : String(GROUP_A_DEFAULTS.aclDiscountPct),
      gaaf: gaAclFeeInput ? gaAclFeeInput.value : String(GROUP_A_DEFAULTS.aclFeeMonthly),
      p90s: p90SigmaInput ? p90SigmaInput.value : '5.0',
      p90l: p90LidInput ? p90LidInput.value : '1.0',
      irep: invRepEnabledInput ? Boolean(invRepEnabledInput.checked) : false,
      irepy: invRepYearInput ? invRepYearInput.value : '12',
      irepp: invRepPctInput ? invRepPctInput.value : '15',
      lshd: lossShadingInput ? lossShadingInput.value : '3.0',
      lsoil: lossSoilingInput ? lossSoilingInput.value : '3.5',
      lunav: lossUnavailInput ? lossUnavailInput.value : '1.0',
      trkc: trackerCapexPctInput ? trackerCapexPctInput.value : '14',
      mg: mgEnabledInput ? Boolean(mgEnabledInput.checked) : false,
      mgld: mgLoadKwhInput ? mgLoadKwhInput.value : String(MICROGRID_DEFAULTS.criticalLoadKwhDay),
      mgau: mgAutonomyDaysInput ? mgAutonomyDaysInput.value : String(MICROGRID_DEFAULTS.autonomyDays),
      mgdp: mgDieselPriceInput ? mgDieselPriceInput.value : MICROGRID_DEFAULTS.dieselPriceBrlPerL.toFixed(2),
      mgsf: mgDieselSfcInput ? mgDieselSfcInput.value : MICROGRID_DEFAULTS.specificFuelLPerKwh.toFixed(2),
      mgod: mgOpDaysInput ? mgOpDaysInput.value : String(MICROGRID_DEFAULTS.operatingDaysPerYear),
      pcl: propClientInput ? sanitizeProposalText(propClientInput.value, 120) : '',
      pct: propCityInput ? sanitizeProposalText(propCityInput.value, 120) : '',
      put: propUtilityInput ? sanitizeProposalText(propUtilityInput.value, 120) : '',
      pen: propEngineerInput ? sanitizeProposalText(propEngineerInput.value, 120) : '',
      pval: propValidityInput ? propValidityInput.value : String(PROPOSAL_DEFAULTS.validityDays),
      irec: esgIrecPriceInput ? esgIrecPriceInput.value : String(ESG_DEFAULTS.irecPriceBrlPerMwh),
      subd: subDiscountInput ? subDiscountInput.value : String(SUBSCRIPTION_DEFAULTS.discountPct),
      subh: subHorizonInput ? subHorizonInput.value : String(SUBSCRIPTION_DEFAULTS.horizonYears),
      exp1: expPhase1Input ? expPhase1Input.value : String(EXPANSION_DEFAULTS.phase1Pct),
      expy: expPhase2YearInput ? expPhase2YearInput.value : String(EXPANSION_DEFAULTS.phase2Year),
      expd: expPriceDropInput ? expPriceDropInput.value : String(EXPANSION_DEFAULTS.priceDropPct),
      expm: expMobCostInput ? expMobCostInput.value : String(EXPANSION_DEFAULTS.mobCostBrl),
      cmw: circModWeightInput ? circModWeightInput.value : String(CIRCULAR_DEFAULTS.moduleWeightKg),
      crc: circRecycleCostInput ? circRecycleCostInput.value : String(CIRCULAR_DEFAULTS.recycleCostPerModuleBrl),
      cbr: circBosReuseInput ? circBosReuseInput.value : String(CIRCULAR_DEFAULTS.bosReusePct),
      crg: circRepowerGainInput ? circRepowerGainInput.value : String(CIRCULAR_DEFAULTS.repowerGainPct),
      fltv: fleetVehiclesInput ? fleetVehiclesInput.value : String(FLEET_DEFAULTS.vehicles),
      fltk: fleetKmDayInput ? fleetKmDayInput.value : String(FLEET_DEFAULTS.kmPerDay),
      fltd: fleetDaysMonthInput ? fleetDaysMonthInput.value : String(FLEET_DEFAULTS.daysPerMonth),
      flti: fleetIceKmlInput ? fleetIceKmlInput.value : String(FLEET_DEFAULTS.iceKmPerLiter),
      fltf: fleetFuelPriceInput ? fleetFuelPriceInput.value : String(FLEET_DEFAULTS.fuelPriceBrlPerLiter.toFixed(2)),
      flte: fleetEvKwh100Input ? fleetEvKwh100Input.value : String(FLEET_DEFAULTS.evKwhPer100Km),
      flts: fleetSolarPctInput ? fleetSolarPctInput.value : String(FLEET_DEFAULTS.solarChargePct),
      fltc: fleetChargerCapexInput ? fleetChargerCapexInput.value : String(FLEET_DEFAULTS.chargerCapexPerVehicleBrl),
      pspk: psPeakKwInput ? psPeakKwInput.value : String(PEAKSHAVING_DEFAULTS.peakKw),
      pssh: psShavePctInput ? psShavePctInput.value : String(PEAKSHAVING_DEFAULTS.shavePct),
      pshr: psPeakHoursInput ? psPeakHoursInput.value : String(PEAKSHAVING_DEFAULTS.peakHours),
      psdt: psDemandTariffInput ? psDemandTariffInput.value : String(PEAKSHAVING_DEFAULTS.demandTariffBrlPerKwMonth),
      pssp: psSpreadInput ? psSpreadInput.value : PEAKSHAVING_DEFAULTS.spreadBrlPerKwh.toFixed(2),
      pscx: psBessCapexInput ? psBessCapexInput.value : String(PEAKSHAVING_DEFAULTS.bessCapexPerKwhBrl),
      cmu: commUnitKwhInput ? commUnitKwhInput.value : String(COMMUNITY_DEFAULTS.unitMonthlyKwh),
      cms: commSharePctInput ? commSharePctInput.value : String(COMMUNITY_DEFAULTS.communitySharePct),
      cmp: commSponsorsInput ? commSponsorsInput.value : String(COMMUNITY_DEFAULTS.sponsors),
      ppat: ppaTariffInput ? ppaTariffInput.value : String(PPA_DEFAULTS.ppaTariffBrlPerMwh),
      ppay: ppaTermInput ? ppaTermInput.value : String(PPA_DEFAULTS.termYears),
      ppae: ppaEscalationInput ? ppaEscalationInput.value : PPA_DEFAULTS.ppaEscalationPct.toFixed(1),
      ppax: ppaTransferInput ? Boolean(ppaTransferInput.checked) : PPA_DEFAULTS.transferAtEnd,
      omsi: omSlaInsuranceInput ? omSlaInsuranceInput.value : OM_SLA_DEFAULTS.insurancePct.toFixed(2),
      omsl: omSlaSlaInput ? omSlaSlaInput.value : OM_SLA_DEFAULTS.slaPct.toFixed(1),
      omsd: omSlaDowntimeInput ? omSlaDowntimeInput.value : String(OM_SLA_DEFAULTS.downtimeDays),
      omso: omSlaOmInput ? omSlaOmInput.value : OM_SLA_DEFAULTS.omPct.toFixed(1),
      crte: curtExportLimitInput ? curtExportLimitInput.value : String(CURTAILMENT_DEFAULTS.exportLimitPct),
      crtm: curtMonthlyCutInput ? curtMonthlyCutInput.value : String(CURTAILMENT_DEFAULTS.monthlyCutPct),
      crts: curtSelfConsInput ? curtSelfConsInput.value : String(CURTAILMENT_DEFAULTS.selfConsumptionPct),
      txrg: taxRegimeInput ? taxRegimeInput.value : B2B_TAX_DEFAULTS.regime,
      txrt: taxRateInput ? taxRateInput.value : String(B2B_TAX_DEFAULTS.taxRatePct),
      txdp: taxDepYearsInput ? taxDepYearsInput.value : String(B2B_TAX_DEFAULTS.depYears),
      txic: taxIcmsModeInput ? taxIcmsModeInput.value : B2B_TAX_DEFAULTS.icmsMode,
      hvit: hvacItKwInput ? hvacItKwInput.value : String(HVAC_DC_DEFAULTS.itKw),
      hvpu: hvacPueInput ? hvacPueInput.value : HVAC_DC_DEFAULTS.pue.toFixed(2),
      hvtr: hvacTrInput ? hvacTrInput.value : String(HVAC_DC_DEFAULTS.hvacTr),
      hvcp: hvacCopInput ? hvacCopInput.value : HVAC_DC_DEFAULTS.cop.toFixed(1),
      hvhr: hvacHoursInput ? hvacHoursInput.value : HVAC_DC_DEFAULTS.dayHours.toFixed(1),
      sswg: sensSwingInput ? sensSwingInput.value : String(SENSITIVITY_DEFAULTS.swingPct),
      sacx: sensAdvCapexInput ? sensAdvCapexInput.value : String(SENSITIVITY_DEFAULTS.advCapexPct),
      sagn: sensAdvGenInput ? sensAdvGenInput.value : String(SENSITIVITY_DEFAULTS.advGenPct),
      satf: sensAdvTariffInput ? sensAdvTariffInput.value : String(SENSITIVITY_DEFAULTS.advTariffPct),
      eflq: effLedQtyInput ? effLedQtyInput.value : String(EFFICIENCY_FIRST_DEFAULTS.ledQty),
      eflo: effLedOldWInput ? effLedOldWInput.value : String(EFFICIENCY_FIRST_DEFAULTS.ledOldW),
      efln: effLedNewWInput ? effLedNewWInput.value : String(EFFICIENCY_FIRST_DEFAULTS.ledNewW),
      eflh: effLedHoursInput ? effLedHoursInput.value : String(EFFICIENCY_FIRST_DEFAULTS.ledHours),
      efmq: effMotQtyInput ? effMotQtyInput.value : String(EFFICIENCY_FIRST_DEFAULTS.motQty),
      efmc: effMotCvInput ? effMotCvInput.value : String(EFFICIENCY_FIRST_DEFAULTS.motCv),
      efml: effMotLoadInput ? effMotLoadInput.value : String(EFFICIENCY_FIRST_DEFAULTS.motLoadPct),
      efmo: effMotEtaOldInput ? effMotEtaOldInput.value : String(EFFICIENCY_FIRST_DEFAULTS.motEtaOld),
      efmn: effMotEtaNewInput ? effMotEtaNewInput.value : String(EFFICIENCY_FIRST_DEFAULTS.motEtaNew),
      efmh: effMotHoursInput ? effMotHoursInput.value : String(EFFICIENCY_FIRST_DEFAULTS.motHours),
      efcx: effCapexInput ? effCapexInput.value : String(EFFICIENCY_FIRST_DEFAULTS.retrofitCapex),
      cpsp: carportSpacesInput ? carportSpacesInput.value : String(CARPORT_DEFAULTS.spaces),
      cpar: carportAreaInput ? carportAreaInput.value : String(CARPORT_DEFAULTS.areaPerSpaceM2),
      cppr: carportPremiumInput ? carportPremiumInput.value : String(CARPORT_DEFAULTS.structuralPremiumPct),
      cpeq: carportEvKwhInput ? carportEvKwhInput.value : String(CARPORT_DEFAULTS.evKwhPerSpaceDay),
      cpep: carportEvPriceInput ? carportEvPriceInput.value : String(CARPORT_DEFAULTS.evPricePerKwh),
      llar: llAreaInput ? llAreaInput.value : String(LAND_LEASE_DEFAULTS.areaHa),
      lltc: llTechInput ? llTechInput.value : LAND_LEASE_DEFAULTS.tech,
      llmd: llModelInput ? llModelInput.value : LAND_LEASE_DEFAULTS.payModel,
      llfx: llFixedRateInput ? llFixedRateInput.value : String(LAND_LEASE_DEFAULTS.fixedRatePerHaYear),
      llrv: llRevPctInput ? llRevPctInput.value : String(LAND_LEASE_DEFAULTS.revSharePct),
      llpp: llPpaMwhInput ? llPpaMwhInput.value : String(LAND_LEASE_DEFAULTS.energyPriceMwh),
      lltm: llTermInput ? llTermInput.value : String(LAND_LEASE_DEFAULTS.termYears),
      llci: llCurrentIncomeInput ? llCurrentIncomeInput.value : String(LAND_LEASE_DEFAULTS.currentIncomePerHaYear),
      llds: llDiscountInput ? llDiscountInput.value : String(LAND_LEASE_DEFAULTS.discountRatePct)
    };
  }

  function buildCurrentShareUrl(syncHistory) {
    const params = serializeSimulationParams(collectCurrentShareState());
    const shareUrl = window.location.origin + window.location.pathname + '?' + params.toString();
    if (syncHistory && window.history && typeof window.history.replaceState === 'function') {
      window.history.replaceState(null, '', shareUrl);
    }
    return shareUrl;
  }

  async function copyToClipboardWithFeedback(text, okMsg, fallbackMsg) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        showShareStatus(okMsg);
      } else if (copyTextFallback(text)) {
        showShareStatus(okMsg);
      } else {
        showShareStatus(fallbackMsg);
      }
    } catch {
      showShareStatus(copyTextFallback(text) ? okMsg : fallbackMsg);
    }
  }

  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      const shareUrl = buildCurrentShareUrl(true);
      await copyToClipboardWithFeedback(shareUrl, 'Link copiado!', 'URL atualizada na barra de endereço');
    });
  }

  if (copySummaryBtn) {
    copySummaryBtn.addEventListener('click', async () => {
      if (!lastSimResult) return;
      const shareUrl = buildCurrentShareUrl(true);
      const summaryText = buildExecutiveSummary(lastSimResult.sim, lastSimResult.sel, activeLocation, shareUrl);
      await copyToClipboardWithFeedback(summaryText, 'Resumo copiado!', 'Não foi possível copiar o resumo');
    });
  }

  if (exportJsonBtn) {
    exportJsonBtn.addEventListener('click', () => {
      const payload = buildProjectJsonPayload(collectCurrentShareState());
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const slug = slugifyProjectName(activeLocation && activeLocation.label);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'renewhub-projeto-' + slug + '-' + dateStamp + '.json');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showShareStatus('Projeto .json exportado!');
    });
  }

  if (importJsonBtn && importJsonInput) {
    importJsonBtn.addEventListener('click', () => {
      importJsonInput.click();
    });
    importJsonInput.addEventListener('change', async () => {
      const file = importJsonInput.files && importJsonInput.files[0];
      importJsonInput.value = '';
      if (!file) return;
      if (file.size > PROJECT_JSON_MAX_BYTES) {
        showShareStatus('Erro ao importar: arquivo excede 256 KB.');
        return;
      }
      try {
        const text = typeof file.text === 'function'
          ? await file.text()
          : await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Falha ao ler arquivo'));
            reader.readAsText(file);
          });
        const validated = validateAndSanitizeProjectJson(text, cats);
        if (!validated.ok) {
          showShareStatus('Erro ao importar: ' + validated.error);
          return;
        }
        applyParamsFromUrl(validated.params, 'Projeto importado (.json)');
        renderLocationSummary();
        updateSimulation();
        buildCurrentShareUrl(true);
        const warnSuffix = validated.warnings.length
          ? ' (' + validated.warnings.length + ' item(ns) desconhecido(s) ignorado(s))'
          : '';
        showShareStatus('Projeto importado com sucesso!' + warnSuffix);
      } catch {
        showShareStatus('Erro ao importar: não foi possível ler o arquivo.');
      }
    });
  }

  function triggerProposalPrint() {
    const sceeDetails = document.getElementById('sim-scee-details');
    if (sceeDetails) sceeDetails.open = true;
    const propDetails = document.getElementById('sim-proposal-details');
    if (propDetails) propDetails.open = true;
    window.print();
  }

  if (printBtn) {
    printBtn.addEventListener('click', triggerProposalPrint);
  }
  if (propPrintBtn) {
    propPrintBtn.addEventListener('click', triggerProposalPrint);
  }

  const saveABtn = document.getElementById('sim-save-a-btn');
  const clearABtn = document.getElementById('sim-clear-a-btn');
  let compareStatusTimer = null;
  function showCompareStatus(msg) {
    const el = document.getElementById('sim-compare-status');
    if (!el) return;
    el.textContent = msg;
    if (compareStatusTimer) clearTimeout(compareStatusTimer);
    compareStatusTimer = setTimeout(() => { el.textContent = ''; }, 3200);
  }
  if (saveABtn) {
    saveABtn.addEventListener('click', () => {
      if (!lastSimResult) return;
      const snap = buildScenarioSnapshot(lastSimResult.sim, lastSimResult.sel, activeLocation);
      writeStorageJson(SCENARIO_A_STORAGE_KEY, snap);
      renderScenarioComparator(lastSimResult.sim, lastSimResult.sel);
      showCompareStatus('Cenário A salvo! Ajuste o kit ou parâmetros para comparar.');
    });
  }
  function showSimulatorConfirm(options = {}) {
    const title = options.title || 'Confirmar ação';
    const message = options.message || 'Deseja continuar?';
    const confirmLabel = options.confirmLabel || 'Confirmar';
    const cancelLabel = options.cancelLabel || 'Cancelar';
    const tone = options.tone === 'danger' ? '#dc2626' : 'linear-gradient(135deg,#0ea5e9,#10b981)';
    const textColor = options.tone === 'danger' ? '#ffffff' : '#061019';
    if (typeof document === 'undefined' || !document.body) {
      return Promise.resolve(typeof window !== 'undefined' && typeof window.confirm === 'function' ? window.confirm(message) : true);
    }
    return new Promise((resolve) => {
      const prevFocus = document.activeElement;
      const backdrop = document.createElement('div');
      backdrop.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(6,10,16,0.72);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;';
      backdrop.innerHTML = `
        <div role="dialog" aria-modal="true" aria-labelledby="sim-confirm-title" style="width:100%;max-width:420px;background:#101722;color:#e6f1ff;border:1px solid rgba(56,189,248,0.35);border-radius:12px;padding:18px 20px;box-shadow:0 20px 50px rgba(0,0,0,0.55);">
          <h3 id="sim-confirm-title" style="margin:0 0 8px;font-size:1.05rem;font-weight:700;color:#f8fafc;"></h3>
          <p class="sim-confirm-msg" style="margin:0 0 16px;font-size:0.92rem;line-height:1.45;color:#cbd5e1;"></p>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" data-sim-confirm="cancel" style="border:1px solid rgba(148,163,184,0.35);background:rgba(30,41,59,0.85);color:#e2e8f0;border-radius:8px;padding:8px 14px;font-size:0.88rem;font-weight:600;cursor:pointer;"></button>
            <button type="button" data-sim-confirm="ok" style="border:none;background:${tone};color:${textColor};border-radius:8px;padding:8px 14px;font-size:0.88rem;font-weight:600;cursor:pointer;"></button>
          </div>
        </div>
      `;
      backdrop.querySelector('#sim-confirm-title').textContent = title;
      backdrop.querySelector('.sim-confirm-msg').textContent = message;
      const cancelBtn = backdrop.querySelector('[data-sim-confirm="cancel"]');
      const okBtn = backdrop.querySelector('[data-sim-confirm="ok"]');
      cancelBtn.textContent = cancelLabel;
      okBtn.textContent = confirmLabel;
      let done = false;
      const finish = (val) => {
        if (done) return;
        done = true;
        document.removeEventListener('keydown', onKey, true);
        if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
        if (prevFocus && typeof prevFocus.focus === 'function') {
          try { prevFocus.focus(); } catch (_) {}
        }
        resolve(val);
      };
      const onKey = (ev) => {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          finish(false);
        }
      };
      cancelBtn.addEventListener('click', () => finish(false));
      okBtn.addEventListener('click', () => finish(true));
      backdrop.addEventListener('click', (ev) => { if (ev.target === backdrop) finish(false); });
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(backdrop);
      okBtn.focus();
    });
  }

  if (clearABtn) {
    clearABtn.addEventListener('click', async () => {
      const ok = await showSimulatorConfirm({
        title: 'Remover Cenário A?',
        message: 'O snapshot salvo do Cenário A será apagado da comparação local.',
        confirmLabel: 'Remover',
        cancelLabel: 'Cancelar',
        tone: 'danger'
      });
      if (!ok) return;
      try { localStorage.removeItem(SCENARIO_A_STORAGE_KEY); } catch {}
      if (lastSimResult) renderScenarioComparator(lastSimResult.sim, lastSimResult.sel);
      showCompareStatus('Cenário A removido.');
    });
  }

  resetBtn.addEventListener('click', async () => {
    const ok = await showSimulatorConfirm({
      title: 'Restaurar configurações padrão?',
      message: 'Todos os parâmetros personalizados do simulador (kit, tarifas, financiamento, Grupo A, microgrid e proposta) voltarão ao padrão inicial.',
      confirmLabel: 'Restaurar padrão',
      cancelLabel: 'Cancelar',
      tone: 'danger'
    });
    if (!ok) return;
    if (tariffRegionSelect) tariffRegionSelect.value = 'br';
    tariffInput.value = '0.85';
    if (fioBYearSelect) fioBYearSelect.value = '2026';
    if (simultaneityInput) simultaneityInput.value = '35';
    if (fioBShareInput) fioBShareInput.value = '28';
    if (waccInput) waccInput.value = '8.0';
    if (tariffEscInput) tariffEscInput.value = '0.0';
    if (fxInput) fxInput.value = '5.50';
    if (omPctInput) omPctInput.value = '1.0';
    if (finEnabledInput) finEnabledInput.checked = false;
    if (finSystemSelect) finSystemSelect.value = 'price';
    if (finDownPctInput) finDownPctInput.value = '20';
    if (finMonthsInput) finMonthsInput.value = '60';
    if (finRatePctInput) finRatePctInput.value = '1.49';
    if (finGraceMonthsInput) finGraceMonthsInput.value = '3';
    finPresetBtns.forEach((b) => b.classList.remove('active'));
    if (gaEnabledInput) gaEnabledInput.checked = false;
    if (gaDemContractInput) gaDemContractInput.value = String(GROUP_A_DEFAULTS.contractedKw);
    if (gaDemMeasuredInput) gaDemMeasuredInput.value = String(GROUP_A_DEFAULTS.measuredKw);
    if (gaKwhPeakInput) gaKwhPeakInput.value = String(GROUP_A_DEFAULTS.kwhPeak);
    if (gaKwhOffPeakInput) gaKwhOffPeakInput.value = String(GROUP_A_DEFAULTS.kwhOffPeak);
    if (gaTDemFpInput) gaTDemFpInput.value = GROUP_A_DEFAULTS.tDemFp.toFixed(2);
    if (gaTDemPInput) gaTDemPInput.value = GROUP_A_DEFAULTS.tDemP.toFixed(2);
    if (gaTEnVpInput) gaTEnVpInput.value = GROUP_A_DEFAULTS.tEnVp.toFixed(2);
    if (gaTEnApInput) gaTEnApInput.value = GROUP_A_DEFAULTS.tEnAp.toFixed(2);
    if (gaTEnFpInput) gaTEnFpInput.value = GROUP_A_DEFAULTS.tEnFp.toFixed(2);
    if (gaAclDiscInput) gaAclDiscInput.value = String(GROUP_A_DEFAULTS.aclDiscountPct);
    if (gaAclFeeInput) gaAclFeeInput.value = String(GROUP_A_DEFAULTS.aclFeeMonthly);
    gaPresetBtns.forEach((b) => b.classList.remove('active'));
    if (p90SigmaInput) p90SigmaInput.value = '5.0';
    if (p90LidInput) p90LidInput.value = '1.0';
    if (invRepEnabledInput) invRepEnabledInput.checked = false;
    if (invRepYearInput) invRepYearInput.value = '12';
    if (invRepPctInput) invRepPctInput.value = '15';
    if (lossShadingInput) lossShadingInput.value = '3.0';
    if (lossSoilingInput) lossSoilingInput.value = '3.5';
    if (lossUnavailInput) lossUnavailInput.value = '1.0';
    if (trackerCapexPctInput) trackerCapexPctInput.value = '14';
    if (mgEnabledInput) mgEnabledInput.checked = false;
    if (mgLoadKwhInput) mgLoadKwhInput.value = String(MICROGRID_DEFAULTS.criticalLoadKwhDay);
    if (mgAutonomyDaysInput) mgAutonomyDaysInput.value = String(MICROGRID_DEFAULTS.autonomyDays);
    if (mgDieselPriceInput) mgDieselPriceInput.value = MICROGRID_DEFAULTS.dieselPriceBrlPerL.toFixed(2);
    if (mgDieselSfcInput) mgDieselSfcInput.value = MICROGRID_DEFAULTS.specificFuelLPerKwh.toFixed(2);
    if (mgOpDaysInput) mgOpDaysInput.value = String(MICROGRID_DEFAULTS.operatingDaysPerYear);
    mgPresetBtns.forEach((b) => b.classList.remove('active'));
    if (propClientInput) propClientInput.value = '';
    if (propCityInput) propCityInput.value = '';
    if (propUtilityInput) propUtilityInput.value = '';
    if (propEngineerInput) propEngineerInput.value = '';
    if (propValidityInput) propValidityInput.value = String(PROPOSAL_DEFAULTS.validityDays);
    if (esgIrecPriceInput) esgIrecPriceInput.value = String(ESG_DEFAULTS.irecPriceBrlPerMwh);
    if (subDiscountInput) subDiscountInput.value = String(SUBSCRIPTION_DEFAULTS.discountPct);
    if (subHorizonInput) subHorizonInput.value = String(SUBSCRIPTION_DEFAULTS.horizonYears);
    if (expPhase1Input) expPhase1Input.value = String(EXPANSION_DEFAULTS.phase1Pct);
    if (expPhase2YearInput) expPhase2YearInput.value = String(EXPANSION_DEFAULTS.phase2Year);
    if (expPriceDropInput) expPriceDropInput.value = String(EXPANSION_DEFAULTS.priceDropPct.toFixed(1));
    if (expMobCostInput) expMobCostInput.value = String(EXPANSION_DEFAULTS.mobCostBrl);
    if (circModWeightInput) circModWeightInput.value = String(CIRCULAR_DEFAULTS.moduleWeightKg);
    if (circRecycleCostInput) circRecycleCostInput.value = String(CIRCULAR_DEFAULTS.recycleCostPerModuleBrl);
    if (circBosReuseInput) circBosReuseInput.value = String(CIRCULAR_DEFAULTS.bosReusePct);
    if (circRepowerGainInput) circRepowerGainInput.value = String(CIRCULAR_DEFAULTS.repowerGainPct);
    if (fleetVehiclesInput) fleetVehiclesInput.value = String(FLEET_DEFAULTS.vehicles);
    if (fleetKmDayInput) fleetKmDayInput.value = String(FLEET_DEFAULTS.kmPerDay);
    if (fleetDaysMonthInput) fleetDaysMonthInput.value = String(FLEET_DEFAULTS.daysPerMonth);
    if (fleetIceKmlInput) fleetIceKmlInput.value = String(FLEET_DEFAULTS.iceKmPerLiter);
    if (fleetFuelPriceInput) fleetFuelPriceInput.value = FLEET_DEFAULTS.fuelPriceBrlPerLiter.toFixed(2);
    if (fleetEvKwh100Input) fleetEvKwh100Input.value = String(FLEET_DEFAULTS.evKwhPer100Km);
    if (fleetSolarPctInput) fleetSolarPctInput.value = String(FLEET_DEFAULTS.solarChargePct);
    if (fleetChargerCapexInput) fleetChargerCapexInput.value = String(FLEET_DEFAULTS.chargerCapexPerVehicleBrl);
    if (psPeakKwInput) psPeakKwInput.value = String(PEAKSHAVING_DEFAULTS.peakKw);
      if (psShavePctInput) psShavePctInput.value = String(PEAKSHAVING_DEFAULTS.shavePct);
      if (psPeakHoursInput) psPeakHoursInput.value = String(PEAKSHAVING_DEFAULTS.peakHours);
      if (psDemandTariffInput) psDemandTariffInput.value = String(PEAKSHAVING_DEFAULTS.demandTariffBrlPerKwMonth);
      if (psSpreadInput) psSpreadInput.value = PEAKSHAVING_DEFAULTS.spreadBrlPerKwh.toFixed(2);
      if (psBessCapexInput) psBessCapexInput.value = String(PEAKSHAVING_DEFAULTS.bessCapexPerKwhBrl);
      if (commUnitKwhInput) commUnitKwhInput.value = String(COMMUNITY_DEFAULTS.unitMonthlyKwh);
      if (commSharePctInput) commSharePctInput.value = String(COMMUNITY_DEFAULTS.communitySharePct);
      if (commSponsorsInput) commSponsorsInput.value = String(COMMUNITY_DEFAULTS.sponsors);
      if (ppaTariffInput) ppaTariffInput.value = String(PPA_DEFAULTS.ppaTariffBrlPerMwh);
      if (ppaTermInput) ppaTermInput.value = String(PPA_DEFAULTS.termYears);
      if (ppaEscalationInput) ppaEscalationInput.value = PPA_DEFAULTS.ppaEscalationPct.toFixed(1);
      if (ppaTransferInput) ppaTransferInput.checked = Boolean(PPA_DEFAULTS.transferAtEnd);
      if (omSlaInsuranceInput) omSlaInsuranceInput.value = OM_SLA_DEFAULTS.insurancePct.toFixed(2);
      if (omSlaSlaInput) omSlaSlaInput.value = OM_SLA_DEFAULTS.slaPct.toFixed(1);
      if (omSlaDowntimeInput) omSlaDowntimeInput.value = String(OM_SLA_DEFAULTS.downtimeDays);
      if (omSlaOmInput) omSlaOmInput.value = OM_SLA_DEFAULTS.omPct.toFixed(1);
      if (curtExportLimitInput) curtExportLimitInput.value = String(CURTAILMENT_DEFAULTS.exportLimitPct);
      if (curtMonthlyCutInput) curtMonthlyCutInput.value = String(CURTAILMENT_DEFAULTS.monthlyCutPct);
      if (curtSelfConsInput) curtSelfConsInput.value = String(CURTAILMENT_DEFAULTS.selfConsumptionPct);
      if (taxRegimeInput) taxRegimeInput.value = B2B_TAX_DEFAULTS.regime;
      if (taxRateInput) taxRateInput.value = String(B2B_TAX_DEFAULTS.taxRatePct);
      if (taxDepYearsInput) taxDepYearsInput.value = String(B2B_TAX_DEFAULTS.depYears);
      if (taxIcmsModeInput) taxIcmsModeInput.value = B2B_TAX_DEFAULTS.icmsMode;
      if (hvacItKwInput) hvacItKwInput.value = String(HVAC_DC_DEFAULTS.itKw);
      if (hvacPueInput) hvacPueInput.value = HVAC_DC_DEFAULTS.pue.toFixed(2);
      if (hvacTrInput) hvacTrInput.value = String(HVAC_DC_DEFAULTS.hvacTr);
      if (hvacCopInput) hvacCopInput.value = HVAC_DC_DEFAULTS.cop.toFixed(1);
      if (hvacHoursInput) hvacHoursInput.value = String(HVAC_DC_DEFAULTS.dayHours);
      if (sensSwingInput) sensSwingInput.value = String(SENSITIVITY_DEFAULTS.swingPct);
      if (sensAdvCapexInput) sensAdvCapexInput.value = String(SENSITIVITY_DEFAULTS.advCapexPct);
      if (sensAdvGenInput) sensAdvGenInput.value = String(SENSITIVITY_DEFAULTS.advGenPct);
      if (sensAdvTariffInput) sensAdvTariffInput.value = String(SENSITIVITY_DEFAULTS.advTariffPct);
      if (effLedQtyInput) effLedQtyInput.value = String(EFFICIENCY_FIRST_DEFAULTS.ledQty);
      if (effLedOldWInput) effLedOldWInput.value = String(EFFICIENCY_FIRST_DEFAULTS.ledOldW);
      if (effLedNewWInput) effLedNewWInput.value = String(EFFICIENCY_FIRST_DEFAULTS.ledNewW);
      if (effLedHoursInput) effLedHoursInput.value = String(EFFICIENCY_FIRST_DEFAULTS.ledHours);
      if (effMotQtyInput) effMotQtyInput.value = String(EFFICIENCY_FIRST_DEFAULTS.motQty);
      if (effMotCvInput) effMotCvInput.value = String(EFFICIENCY_FIRST_DEFAULTS.motCv);
      if (effMotLoadInput) effMotLoadInput.value = String(EFFICIENCY_FIRST_DEFAULTS.motLoadPct);
      if (effMotEtaOldInput) effMotEtaOldInput.value = String(EFFICIENCY_FIRST_DEFAULTS.motEtaOld);
      if (effMotEtaNewInput) effMotEtaNewInput.value = String(EFFICIENCY_FIRST_DEFAULTS.motEtaNew);
      if (effMotHoursInput) effMotHoursInput.value = String(EFFICIENCY_FIRST_DEFAULTS.motHours);
      if (effCapexInput) effCapexInput.value = String(EFFICIENCY_FIRST_DEFAULTS.retrofitCapex);
      if (carportSpacesInput) carportSpacesInput.value = String(CARPORT_DEFAULTS.spaces);
      if (carportAreaInput) carportAreaInput.value = String(CARPORT_DEFAULTS.areaPerSpaceM2);
      if (carportPremiumInput) carportPremiumInput.value = String(CARPORT_DEFAULTS.structuralPremiumPct);
      if (carportEvKwhInput) carportEvKwhInput.value = String(CARPORT_DEFAULTS.evKwhPerSpaceDay);
      if (carportEvPriceInput) carportEvPriceInput.value = String(CARPORT_DEFAULTS.evPricePerKwh);
      if (llAreaInput) llAreaInput.value = String(LAND_LEASE_DEFAULTS.areaHa);
      if (llTechInput) llTechInput.value = LAND_LEASE_DEFAULTS.tech;
      if (llModelInput) llModelInput.value = LAND_LEASE_DEFAULTS.payModel;
      if (llFixedRateInput) llFixedRateInput.value = String(LAND_LEASE_DEFAULTS.fixedRatePerHaYear);
      if (llRevPctInput) llRevPctInput.value = String(LAND_LEASE_DEFAULTS.revSharePct);
      if (llPpaMwhInput) llPpaMwhInput.value = String(LAND_LEASE_DEFAULTS.energyPriceMwh);
      if (llTermInput) llTermInput.value = String(LAND_LEASE_DEFAULTS.termYears);
      if (llCurrentIncomeInput) llCurrentIncomeInput.value = String(LAND_LEASE_DEFAULTS.currentIncomePerHaYear);
      if (llDiscountInput) llDiscountInput.value = String(LAND_LEASE_DEFAULTS.discountRatePct);
    applyPreset('residencial-5kwp');
  });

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
      let monthlyWind = null;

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
          const w50Vals = NASA_MONTH_KEYS.map((k) => parseNasaVal(params.WS50M?.[k], 100));
          if (w50Vals.every((v) => v !== null)) {
            monthlyWind = w50Vals;
          } else {
            const w10Vals = NASA_MONTH_KEYS.map((k) => parseNasaVal(params.WS10M?.[k], 100));
            if (w10Vals.every((v) => v !== null)) monthlyWind = w10Vals;
          }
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
        monthlyGhi,
        monthlyWind
      };

      writeStorageJson('renewhub_location', {
        lat: activeLocation.lat,
        lon: activeLocation.lon,
        label: activeLocation.label,
        ghi: activeLocation.ghi,
        climatologyGhi: activeLocation.climatologyGhi,
        wind: activeLocation.wind,
        ws50m: activeLocation.ws50m,
        solarPotential: activeLocation.solarPotential,
        monthlyGhi: activeLocation.monthlyGhi,
        monthlyWind: activeLocation.monthlyWind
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
    const tariffRegion = tariffRegionSelect ? tariffRegionSelect.value : 'br';
    const tariffRegionLabel = TARIFF_REGION_PRESETS[tariffRegion] ? TARIFF_REGION_PRESETS[tariffRegion].label : 'Personalizada';
    const fioBYear = fioBYearSelect ? fioBYearSelect.value : '2026';
    const rawSim = simultaneityInput ? Number(simultaneityInput.value) : 35;
    const simultaneityPct = Number.isFinite(rawSim) ? Math.max(0, Math.min(100, rawSim)) : 35;
    const rawFbs = fioBShareInput ? Number(fioBShareInput.value) : 28;
    const fioBSharePct = Number.isFinite(rawFbs) ? Math.max(10, Math.min(45, rawFbs)) : 28;
    const rawWacc = waccInput ? Number(waccInput.value) : 8.0;
    const waccPct = Number.isFinite(rawWacc) ? Math.max(2, Math.min(20, rawWacc)) : 8.0;
    const rawTesc = tariffEscInput && tariffEscInput.value !== '' ? Number(tariffEscInput.value) : 0.0;
    const tariffEscalationPct = Number.isFinite(rawTesc) ? Math.max(0, Math.min(20, rawTesc)) : 0.0;
    const rawFx = fxInput ? Number(fxInput.value) : 5.50;
    const fxBrlUsd = Number.isFinite(rawFx) ? Math.max(3, Math.min(10, rawFx)) : 5.50;
    const rawOm = omPctInput ? Number(omPctInput.value) : 1.0;
    const omPct = Number.isFinite(rawOm) ? Math.max(0, Math.min(5, rawOm)) : 1.0;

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

    const loadProfileKey = activeLoadProfile || 'residential';
    const rawTiltVal = tiltInput && tiltInput.value !== '' ? Number(tiltInput.value) : null;
    const tiltDeg = (rawTiltVal !== null && Number.isFinite(rawTiltVal)) ? Math.max(0, Math.min(90, rawTiltVal)) : null;
    const criticalLoadKw = Math.max(0.1, Math.min(100, Number(criticalKwInput && criticalKwInput.value) || 1.5));
    const tbPonta = Math.max(0.1, Math.min(6, Number(tbPontaInput && tbPontaInput.value) || 1.45));
    const tbInter = Math.max(0.1, Math.min(6, Number(tbInterInput && tbInterInput.value) || 0.95));
    const tbFora = Math.max(0.05, Math.min(5, Number(tbForaInput && tbForaInput.value) || 0.62));
    const tbDays = Math.max(100, Math.min(365, Math.round(Number(tbDaysInput && tbDaysInput.value) || 252)));
    const finEnabled = Boolean(finEnabledInput && finEnabledInput.checked);
    const finSystem = (finSystemSelect && finSystemSelect.value === 'sac') ? 'sac' : 'price';
    const finDownPct = (finDownPctInput && finDownPctInput.value !== '' && Number.isFinite(Number(finDownPctInput.value)))
      ? Math.max(0, Math.min(100, Number(finDownPctInput.value)))
      : 20;
    const finMonths = (finMonthsInput && finMonthsInput.value !== '' && Number.isFinite(Number(finMonthsInput.value)))
      ? Math.max(1, Math.min(240, Math.round(Number(finMonthsInput.value))))
      : 60;
    const finRatePct = (finRatePctInput && finRatePctInput.value !== '' && Number.isFinite(Number(finRatePctInput.value)))
      ? Math.max(0, Math.min(5, Number(finRatePctInput.value)))
      : 1.49;
    const finGraceMonths = (finGraceMonthsInput && finGraceMonthsInput.value !== '' && Number.isFinite(Number(finGraceMonthsInput.value)))
      ? Math.max(0, Math.min(24, Math.round(Number(finGraceMonthsInput.value))))
      : 3;

    const readGaNum = (el, fallback) => (el && el.value !== '' && Number.isFinite(Number(el.value))) ? Number(el.value) : fallback;
    const gaEnabled = Boolean(gaEnabledInput && gaEnabledInput.checked);
    const gaDemContract = readGaNum(gaDemContractInput, GROUP_A_DEFAULTS.contractedKw);
    const gaDemMeasured = readGaNum(gaDemMeasuredInput, GROUP_A_DEFAULTS.measuredKw);
    const gaKwhPeak = readGaNum(gaKwhPeakInput, GROUP_A_DEFAULTS.kwhPeak);
    const gaKwhOffPeak = readGaNum(gaKwhOffPeakInput, GROUP_A_DEFAULTS.kwhOffPeak);
    const gaTDemFp = readGaNum(gaTDemFpInput, GROUP_A_DEFAULTS.tDemFp);
    const gaTDemP = readGaNum(gaTDemPInput, GROUP_A_DEFAULTS.tDemP);
    const gaTEnVp = readGaNum(gaTEnVpInput, GROUP_A_DEFAULTS.tEnVp);
    const gaTEnAp = readGaNum(gaTEnApInput, GROUP_A_DEFAULTS.tEnAp);
    const gaTEnFp = readGaNum(gaTEnFpInput, GROUP_A_DEFAULTS.tEnFp);
    const gaAclDisc = readGaNum(gaAclDiscInput, GROUP_A_DEFAULTS.aclDiscountPct);
    const gaAclFee = readGaNum(gaAclFeeInput, GROUP_A_DEFAULTS.aclFeeMonthly);
    const p90SigmaPct = (p90SigmaInput && p90SigmaInput.value !== '' && Number.isFinite(Number(p90SigmaInput.value)))
      ? Math.max(0, Math.min(20, Number(p90SigmaInput.value)))
      : 5.0;
    const p90LidPct = (p90LidInput && p90LidInput.value !== '' && Number.isFinite(Number(p90LidInput.value)))
      ? Math.max(0, Math.min(3, Number(p90LidInput.value)))
      : 1.0;
    const invRepEnabled = Boolean(invRepEnabledInput && invRepEnabledInput.checked);
    const invRepYear = (invRepYearInput && invRepYearInput.value !== '' && Number.isFinite(Number(invRepYearInput.value)))
      ? Math.max(10, Math.min(15, Math.round(Number(invRepYearInput.value))))
      : 12;
    const invRepPct = (invRepPctInput && invRepPctInput.value !== '' && Number.isFinite(Number(invRepPctInput.value)))
      ? Math.max(0, Math.min(40, Number(invRepPctInput.value)))
      : 15;
    const lossShadingPct = (lossShadingInput && lossShadingInput.value !== '' && Number.isFinite(Number(lossShadingInput.value)))
      ? Math.max(0, Math.min(30, Number(lossShadingInput.value)))
      : 3.0;
    const lossSoilingPct = (lossSoilingInput && lossSoilingInput.value !== '' && Number.isFinite(Number(lossSoilingInput.value)))
      ? Math.max(0, Math.min(15, Number(lossSoilingInput.value)))
      : 3.5;
    const lossUnavailPct = (lossUnavailInput && lossUnavailInput.value !== '' && Number.isFinite(Number(lossUnavailInput.value)))
      ? Math.max(0, Math.min(3, Number(lossUnavailInput.value)))
      : 1.0;
    const trackerCapexPct = (trackerCapexPctInput && trackerCapexPctInput.value !== '' && Number.isFinite(Number(trackerCapexPctInput.value)))
      ? Math.max(0, Math.min(40, Math.round(Number(trackerCapexPctInput.value))))
      : 14;
    const mgEnabled = mgEnabledInput ? Boolean(mgEnabledInput.checked) : false;
    const mgLoadKwh = (mgLoadKwhInput && mgLoadKwhInput.value !== '' && Number.isFinite(Number(mgLoadKwhInput.value)))
      ? Math.max(1, Math.min(100000, Number(mgLoadKwhInput.value)))
      : MICROGRID_DEFAULTS.criticalLoadKwhDay;
    const mgAutonomyDays = (mgAutonomyDaysInput && mgAutonomyDaysInput.value !== '' && Number.isFinite(Number(mgAutonomyDaysInput.value)))
      ? Math.max(1, Math.min(5, Number(mgAutonomyDaysInput.value)))
      : MICROGRID_DEFAULTS.autonomyDays;
    const mgDieselPrice = (mgDieselPriceInput && mgDieselPriceInput.value !== '' && Number.isFinite(Number(mgDieselPriceInput.value)))
      ? Math.max(1, Math.min(30, Number(mgDieselPriceInput.value)))
      : MICROGRID_DEFAULTS.dieselPriceBrlPerL;
    const mgDieselSfc = (mgDieselSfcInput && mgDieselSfcInput.value !== '' && Number.isFinite(Number(mgDieselSfcInput.value)))
      ? Math.max(0.20, Math.min(0.60, Number(mgDieselSfcInput.value)))
      : MICROGRID_DEFAULTS.specificFuelLPerKwh;
    const mgOpDays = (mgOpDaysInput && mgOpDaysInput.value !== '' && Number.isFinite(Number(mgOpDaysInput.value)))
      ? Math.max(1, Math.min(365, Math.round(Number(mgOpDaysInput.value))))
      : MICROGRID_DEFAULTS.operatingDaysPerYear;

    const sel = {
      panel, panelQty, inverter, turbine, turbineQty,
      cable, cableMeters, battery, batteryQty, dailyLoadKwh,
      structure, protections, accessories, tariff,
      tariffRegion, tariffRegionLabel, fioBYear, simultaneityPct, fioBSharePct,
      waccPct, tariffEscalationPct, fxBrlUsd, omPct, tiltDeg,
      loadProfileKey, criticalLoadKw, tbPonta, tbInter, tbFora, tbDays,
      finEnabled, finSystem, finDownPct, finMonths, finRatePct, finGraceMonths,
      gaEnabled, gaDemContract, gaDemMeasured, gaKwhPeak, gaKwhOffPeak,
      gaTDemFp, gaTDemP, gaTEnVp, gaTEnAp, gaTEnFp, gaAclDisc, gaAclFee,
      p90SigmaPct, p90LidPct, invRepEnabled, invRepYear, invRepPct,
      lossShadingPct, lossSoilingPct, lossUnavailPct, trackerCapexPct,
      mgEnabled, mgLoadKwh, mgAutonomyDays, mgDieselPrice, mgDieselSfc, mgOpDays,
      proposalMeta: {
        client: propClientInput ? sanitizeProposalText(propClientInput.value, 120) : '',
        city: propCityInput ? sanitizeProposalText(propCityInput.value, 120) : '',
        utility: propUtilityInput ? sanitizeProposalText(propUtilityInput.value, 120) : '',
        engineer: propEngineerInput ? sanitizeProposalText(propEngineerInput.value, 120) : '',
        validityDays: Math.max(1, Math.min(180, Math.round(Number(propValidityInput && propValidityInput.value) || PROPOSAL_DEFAULTS.validityDays)))
      },
      irecPriceBrlPerMwh: (esgIrecPriceInput && esgIrecPriceInput.value !== '' && Number.isFinite(Number(esgIrecPriceInput.value)))
        ? Math.max(0, Math.min(500, Number(esgIrecPriceInput.value)))
        : ESG_DEFAULTS.irecPriceBrlPerMwh,
      subDiscountPct: (subDiscountInput && subDiscountInput.value !== '' && Number.isFinite(Number(subDiscountInput.value)))
        ? Math.max(0, Math.min(40, Number(subDiscountInput.value)))
        : SUBSCRIPTION_DEFAULTS.discountPct,
      subHorizonYears: (subHorizonInput && subHorizonInput.value !== '' && Number.isFinite(Number(subHorizonInput.value)))
        ? Math.max(1, Math.min(25, Math.round(Number(subHorizonInput.value))))
        : SUBSCRIPTION_DEFAULTS.horizonYears,
      expPhase1Pct: (expPhase1Input && expPhase1Input.value !== '' && Number.isFinite(Number(expPhase1Input.value)))
        ? Math.max(20, Math.min(80, Math.round(Number(expPhase1Input.value))))
        : EXPANSION_DEFAULTS.phase1Pct,
      expPhase2Year: (expPhase2YearInput && expPhase2YearInput.value !== '' && Number.isFinite(Number(expPhase2YearInput.value)))
        ? Math.max(2, Math.min(10, Math.round(Number(expPhase2YearInput.value))))
        : EXPANSION_DEFAULTS.phase2Year,
      expPriceDropPct: (expPriceDropInput && expPriceDropInput.value !== '' && Number.isFinite(Number(expPriceDropInput.value)))
        ? Math.max(0, Math.min(8, Number(expPriceDropInput.value)))
        : EXPANSION_DEFAULTS.priceDropPct,
      expMobCostBrl: (expMobCostInput && expMobCostInput.value !== '' && Number.isFinite(Number(expMobCostInput.value)))
        ? Math.max(0, Math.min(50000, Math.round(Number(expMobCostInput.value))))
        : EXPANSION_DEFAULTS.mobCostBrl,
      circModuleWeightKg: (circModWeightInput && circModWeightInput.value !== '' && Number.isFinite(Number(circModWeightInput.value)))
        ? Math.max(10, Math.min(45, Number(circModWeightInput.value)))
        : CIRCULAR_DEFAULTS.moduleWeightKg,
      circRecycleCostBrl: (circRecycleCostInput && circRecycleCostInput.value !== '' && Number.isFinite(Number(circRecycleCostInput.value)))
        ? Math.max(0, Math.min(300, Math.round(Number(circRecycleCostInput.value))))
        : CIRCULAR_DEFAULTS.recycleCostPerModuleBrl,
      circBosReusePct: (circBosReuseInput && circBosReuseInput.value !== '' && Number.isFinite(Number(circBosReuseInput.value)))
        ? Math.max(15, Math.min(60, Math.round(Number(circBosReuseInput.value))))
        : CIRCULAR_DEFAULTS.bosReusePct,
      circRepowerGainPct: (circRepowerGainInput && circRepowerGainInput.value !== '' && Number.isFinite(Number(circRepowerGainInput.value)))
        ? Math.max(0, Math.min(40, Math.round(Number(circRepowerGainInput.value))))
        : CIRCULAR_DEFAULTS.repowerGainPct,
      fleetVehicles: (fleetVehiclesInput && fleetVehiclesInput.value !== '' && Number.isFinite(Number(fleetVehiclesInput.value)))
        ? Math.max(1, Math.min(500, Math.round(Number(fleetVehiclesInput.value))))
        : FLEET_DEFAULTS.vehicles,
      fleetKmPerDay: (fleetKmDayInput && fleetKmDayInput.value !== '' && Number.isFinite(Number(fleetKmDayInput.value)))
        ? Math.max(10, Math.min(1000, Number(fleetKmDayInput.value)))
        : FLEET_DEFAULTS.kmPerDay,
      fleetDaysPerMonth: (fleetDaysMonthInput && fleetDaysMonthInput.value !== '' && Number.isFinite(Number(fleetDaysMonthInput.value)))
        ? Math.max(1, Math.min(31, Math.round(Number(fleetDaysMonthInput.value))))
        : FLEET_DEFAULTS.daysPerMonth,
      fleetIceKmPerLiter: (fleetIceKmlInput && fleetIceKmlInput.value !== '' && Number.isFinite(Number(fleetIceKmlInput.value)))
        ? Math.max(2, Math.min(30, Number(fleetIceKmlInput.value)))
        : FLEET_DEFAULTS.iceKmPerLiter,
      fleetFuelPriceBrlPerLiter: (fleetFuelPriceInput && fleetFuelPriceInput.value !== '' && Number.isFinite(Number(fleetFuelPriceInput.value)))
        ? Math.max(1, Math.min(20, Number(fleetFuelPriceInput.value)))
        : FLEET_DEFAULTS.fuelPriceBrlPerLiter,
      fleetEvKwhPer100Km: (fleetEvKwh100Input && fleetEvKwh100Input.value !== '' && Number.isFinite(Number(fleetEvKwh100Input.value)))
        ? Math.max(8, Math.min(150, Number(fleetEvKwh100Input.value)))
        : FLEET_DEFAULTS.evKwhPer100Km,
      fleetSolarChargePct: (fleetSolarPctInput && fleetSolarPctInput.value !== '' && Number.isFinite(Number(fleetSolarPctInput.value)))
        ? Math.max(0, Math.min(100, Number(fleetSolarPctInput.value)))
        : FLEET_DEFAULTS.solarChargePct,
      fleetChargerCapexPerVehicleBrl: (fleetChargerCapexInput && fleetChargerCapexInput.value !== '' && Number.isFinite(Number(fleetChargerCapexInput.value)))
        ? Math.max(0, Math.min(150000, Math.round(Number(fleetChargerCapexInput.value))))
        : FLEET_DEFAULTS.chargerCapexPerVehicleBrl,
      psPeakKw: (psPeakKwInput && psPeakKwInput.value !== '' && Number.isFinite(Number(psPeakKwInput.value)))
        ? Math.max(10, Math.min(10000, Math.round(Number(psPeakKwInput.value))))
        : PEAKSHAVING_DEFAULTS.peakKw,
      psShavePct: (psShavePctInput && psShavePctInput.value !== '' && Number.isFinite(Number(psShavePctInput.value)))
        ? Math.max(5, Math.min(80, Math.round(Number(psShavePctInput.value))))
        : PEAKSHAVING_DEFAULTS.shavePct,
      psPeakHours: (psPeakHoursInput && psPeakHoursInput.value !== '' && Number.isFinite(Number(psPeakHoursInput.value)))
        ? Math.max(1, Math.min(4, Number(psPeakHoursInput.value)))
        : PEAKSHAVING_DEFAULTS.peakHours,
      psDemandTariff: (psDemandTariffInput && psDemandTariffInput.value !== '' && Number.isFinite(Number(psDemandTariffInput.value)))
        ? Math.max(0, Math.min(300, Number(psDemandTariffInput.value)))
        : PEAKSHAVING_DEFAULTS.demandTariffBrlPerKwMonth,
      psSpread: (psSpreadInput && psSpreadInput.value !== '' && Number.isFinite(Number(psSpreadInput.value)))
        ? Math.max(0, Math.min(5, Number(psSpreadInput.value)))
        : PEAKSHAVING_DEFAULTS.spreadBrlPerKwh,
      psBessCapex: (psBessCapexInput && psBessCapexInput.value !== '' && Number.isFinite(Number(psBessCapexInput.value)))
        ? Math.max(500, Math.min(10000, Math.round(Number(psBessCapexInput.value))))
        : PEAKSHAVING_DEFAULTS.bessCapexPerKwhBrl,
      commUnitKwh: (commUnitKwhInput && commUnitKwhInput.value !== '' && Number.isFinite(Number(commUnitKwhInput.value)))
        ? Math.max(20, Math.min(2000, Math.round(Number(commUnitKwhInput.value))))
        : COMMUNITY_DEFAULTS.unitMonthlyKwh,
      commSharePct: (commSharePctInput && commSharePctInput.value !== '' && Number.isFinite(Number(commSharePctInput.value)))
        ? Math.max(0, Math.min(100, Math.round(Number(commSharePctInput.value))))
        : COMMUNITY_DEFAULTS.communitySharePct,
      commSponsors: (commSponsorsInput && commSponsorsInput.value !== '' && Number.isFinite(Number(commSponsorsInput.value)))
        ? Math.max(1, Math.min(1000, Math.round(Number(commSponsorsInput.value))))
        : COMMUNITY_DEFAULTS.sponsors,
      ppaTariffBrlPerMwh: (ppaTariffInput && ppaTariffInput.value !== '' && Number.isFinite(Number(ppaTariffInput.value)))
        ? Math.max(100, Math.min(1200, Math.round(Number(ppaTariffInput.value))))
        : PPA_DEFAULTS.ppaTariffBrlPerMwh,
      ppaTermYears: (ppaTermInput && ppaTermInput.value !== '' && Number.isFinite(Number(ppaTermInput.value)))
        ? Math.max(10, Math.min(20, Math.round(Number(ppaTermInput.value))))
        : PPA_DEFAULTS.termYears,
      ppaEscalationPct: (ppaEscalationInput && ppaEscalationInput.value !== '' && Number.isFinite(Number(ppaEscalationInput.value)))
        ? Math.max(0, Math.min(12, Number(ppaEscalationInput.value)))
        : PPA_DEFAULTS.ppaEscalationPct,
      ppaTransferAtEnd: ppaTransferInput ? Boolean(ppaTransferInput.checked) : PPA_DEFAULTS.transferAtEnd,
      omSlaInsurancePct: (omSlaInsuranceInput && omSlaInsuranceInput.value !== '' && Number.isFinite(Number(omSlaInsuranceInput.value)))
        ? Math.max(0, Math.min(5, Number(omSlaInsuranceInput.value)))
        : OM_SLA_DEFAULTS.insurancePct,
      omSlaSlaPct: (omSlaSlaInput && omSlaSlaInput.value !== '' && Number.isFinite(Number(omSlaSlaInput.value)))
        ? Math.max(80, Math.min(100, Number(omSlaSlaInput.value)))
        : OM_SLA_DEFAULTS.slaPct,
      omSlaDowntimeDays: (omSlaDowntimeInput && omSlaDowntimeInput.value !== '' && Number.isFinite(Number(omSlaDowntimeInput.value)))
        ? Math.max(0, Math.min(180, Math.round(Number(omSlaDowntimeInput.value))))
        : OM_SLA_DEFAULTS.downtimeDays,
      omSlaOmPct: (omSlaOmInput && omSlaOmInput.value !== '' && Number.isFinite(Number(omSlaOmInput.value)))
        ? Math.max(0, Math.min(5, Number(omSlaOmInput.value)))
        : OM_SLA_DEFAULTS.omPct,
      curtExportLimitPct: (curtExportLimitInput && curtExportLimitInput.value !== '' && Number.isFinite(Number(curtExportLimitInput.value)))
        ? Math.max(0, Math.min(100, Math.round(Number(curtExportLimitInput.value))))
        : CURTAILMENT_DEFAULTS.exportLimitPct,
      curtMonthlyCutPct: (curtMonthlyCutInput && curtMonthlyCutInput.value !== '' && Number.isFinite(Number(curtMonthlyCutInput.value)))
        ? Math.max(0, Math.min(50, Math.round(Number(curtMonthlyCutInput.value))))
        : CURTAILMENT_DEFAULTS.monthlyCutPct,
      curtSelfConsPct: (curtSelfConsInput && curtSelfConsInput.value !== '' && Number.isFinite(Number(curtSelfConsInput.value)))
        ? Math.max(20, Math.min(95, Math.round(Number(curtSelfConsInput.value))))
        : CURTAILMENT_DEFAULTS.selfConsumptionPct,
      taxRegime: (taxRegimeInput && (taxRegimeInput.value === 'lucro_real' || taxRegimeInput.value === 'simples_presumido'))
        ? taxRegimeInput.value
        : B2B_TAX_DEFAULTS.regime,
      taxRatePct: (taxRateInput && taxRateInput.value !== '' && Number.isFinite(Number(taxRateInput.value)))
        ? Math.max(0, Math.min(40, Number(taxRateInput.value)))
        : B2B_TAX_DEFAULTS.taxRatePct,
      taxDepYears: (taxDepYearsInput && taxDepYearsInput.value !== '' && Number.isFinite(Number(taxDepYearsInput.value)))
        ? Math.max(5, Math.min(25, Math.round(Number(taxDepYearsInput.value))))
        : B2B_TAX_DEFAULTS.depYears,
      taxIcmsMode: (taxIcmsModeInput && (taxIcmsModeInput.value === 'exempt' || taxIcmsModeInput.value === 'partial_tusd' || taxIcmsModeInput.value === 'full_icms'))
        ? taxIcmsModeInput.value
        : B2B_TAX_DEFAULTS.icmsMode,
      hvacItKw: (hvacItKwInput && hvacItKwInput.value !== '' && Number.isFinite(Number(hvacItKwInput.value)))
        ? Math.max(0, Math.min(10000, Number(hvacItKwInput.value)))
        : HVAC_DC_DEFAULTS.itKw,
      hvacPue: (hvacPueInput && hvacPueInput.value !== '' && Number.isFinite(Number(hvacPueInput.value)))
        ? Math.max(1.05, Math.min(3.5, Number(hvacPueInput.value)))
        : HVAC_DC_DEFAULTS.pue,
      hvacTr: (hvacTrInput && hvacTrInput.value !== '' && Number.isFinite(Number(hvacTrInput.value)))
        ? Math.max(0, Math.min(5000, Number(hvacTrInput.value)))
        : HVAC_DC_DEFAULTS.hvacTr,
      hvacCop: (hvacCopInput && hvacCopInput.value !== '' && Number.isFinite(Number(hvacCopInput.value)))
        ? Math.max(1.5, Math.min(6.5, Number(hvacCopInput.value)))
        : HVAC_DC_DEFAULTS.cop,
      hvacDayHours: (hvacHoursInput && hvacHoursInput.value !== '' && Number.isFinite(Number(hvacHoursInput.value)))
        ? Math.max(1, Math.min(16, Number(hvacHoursInput.value)))
        : HVAC_DC_DEFAULTS.dayHours,
      sensSwingPct: (sensSwingInput && sensSwingInput.value !== '' && Number.isFinite(Number(sensSwingInput.value)))
        ? Math.max(5, Math.min(50, Number(sensSwingInput.value)))
        : SENSITIVITY_DEFAULTS.swingPct,
      sensAdvCapexPct: (sensAdvCapexInput && sensAdvCapexInput.value !== '' && Number.isFinite(Number(sensAdvCapexInput.value)))
        ? Math.max(0, Math.min(50, Number(sensAdvCapexInput.value)))
        : SENSITIVITY_DEFAULTS.advCapexPct,
      sensAdvGenPct: (sensAdvGenInput && sensAdvGenInput.value !== '' && Number.isFinite(Number(sensAdvGenInput.value)))
        ? Math.max(0, Math.min(50, Number(sensAdvGenInput.value)))
        : SENSITIVITY_DEFAULTS.advGenPct,
      sensAdvTariffPct: (sensAdvTariffInput && sensAdvTariffInput.value !== '' && Number.isFinite(Number(sensAdvTariffInput.value)))
        ? Math.max(0, Math.min(50, Number(sensAdvTariffInput.value)))
        : SENSITIVITY_DEFAULTS.advTariffPct,
      effLedQty: (effLedQtyInput && effLedQtyInput.value !== '' && Number.isFinite(Number(effLedQtyInput.value)))
        ? Math.max(0, Math.min(50000, Math.round(Number(effLedQtyInput.value))))
        : EFFICIENCY_FIRST_DEFAULTS.ledQty,
      effLedOldW: (effLedOldWInput && effLedOldWInput.value !== '' && Number.isFinite(Number(effLedOldWInput.value)))
        ? Math.max(0, Math.min(2000, Number(effLedOldWInput.value)))
        : EFFICIENCY_FIRST_DEFAULTS.ledOldW,
      effLedNewW: (effLedNewWInput && effLedNewWInput.value !== '' && Number.isFinite(Number(effLedNewWInput.value)))
        ? Math.max(0, Math.min(2000, Number(effLedNewWInput.value)))
        : EFFICIENCY_FIRST_DEFAULTS.ledNewW,
      effLedHours: (effLedHoursInput && effLedHoursInput.value !== '' && Number.isFinite(Number(effLedHoursInput.value)))
        ? Math.max(0, Math.min(24, Number(effLedHoursInput.value)))
        : EFFICIENCY_FIRST_DEFAULTS.ledHours,
      effMotQty: (effMotQtyInput && effMotQtyInput.value !== '' && Number.isFinite(Number(effMotQtyInput.value)))
        ? Math.max(0, Math.min(1000, Math.round(Number(effMotQtyInput.value))))
        : EFFICIENCY_FIRST_DEFAULTS.motQty,
      effMotCv: (effMotCvInput && effMotCvInput.value !== '' && Number.isFinite(Number(effMotCvInput.value)))
        ? Math.max(0, Math.min(2000, Number(effMotCvInput.value)))
        : EFFICIENCY_FIRST_DEFAULTS.motCv,
      effMotLoadPct: (effMotLoadInput && effMotLoadInput.value !== '' && Number.isFinite(Number(effMotLoadInput.value)))
        ? Math.max(10, Math.min(100, Number(effMotLoadInput.value)))
        : EFFICIENCY_FIRST_DEFAULTS.motLoadPct,
      effMotEtaOld: (effMotEtaOldInput && effMotEtaOldInput.value !== '' && Number.isFinite(Number(effMotEtaOldInput.value)))
        ? Math.max(0.50, Math.min(0.97, Number(effMotEtaOldInput.value)))
        : EFFICIENCY_FIRST_DEFAULTS.motEtaOld,
      effMotEtaNew: (effMotEtaNewInput && effMotEtaNewInput.value !== '' && Number.isFinite(Number(effMotEtaNewInput.value)))
        ? Math.max(0.51, Math.min(0.98, Number(effMotEtaNewInput.value)))
        : EFFICIENCY_FIRST_DEFAULTS.motEtaNew,
      effMotHours: (effMotHoursInput && effMotHoursInput.value !== '' && Number.isFinite(Number(effMotHoursInput.value)))
        ? Math.max(0, Math.min(24, Number(effMotHoursInput.value)))
        : EFFICIENCY_FIRST_DEFAULTS.motHours,
      effCapex: (effCapexInput && effCapexInput.value !== '' && Number.isFinite(Number(effCapexInput.value)))
        ? Math.max(0, Math.min(10000000, Number(effCapexInput.value)))
        : EFFICIENCY_FIRST_DEFAULTS.retrofitCapex,
      carportSpaces: (carportSpacesInput && carportSpacesInput.value !== '' && Number.isFinite(Number(carportSpacesInput.value)))
        ? Math.max(1, Math.min(5000, Math.round(Number(carportSpacesInput.value))))
        : CARPORT_DEFAULTS.spaces,
      carportAreaPerSpaceM2: (carportAreaInput && carportAreaInput.value !== '' && Number.isFinite(Number(carportAreaInput.value)))
        ? Math.max(10, Math.min(25, Number(carportAreaInput.value)))
        : CARPORT_DEFAULTS.areaPerSpaceM2,
      carportPremiumPct: (carportPremiumInput && carportPremiumInput.value !== '' && Number.isFinite(Number(carportPremiumInput.value)))
        ? Math.max(0, Math.min(100, Number(carportPremiumInput.value)))
        : CARPORT_DEFAULTS.structuralPremiumPct,
      carportEvKwhPerSpaceDay: (carportEvKwhInput && carportEvKwhInput.value !== '' && Number.isFinite(Number(carportEvKwhInput.value)))
        ? Math.max(0, Math.min(100, Number(carportEvKwhInput.value)))
        : CARPORT_DEFAULTS.evKwhPerSpaceDay,
      carportEvPricePerKwh: (carportEvPriceInput && carportEvPriceInput.value !== '' && Number.isFinite(Number(carportEvPriceInput.value)))
        ? Math.max(0, Math.min(10, Number(carportEvPriceInput.value)))
        : CARPORT_DEFAULTS.evPricePerKwh,
      llAreaHa: (llAreaInput && llAreaInput.value !== '' && Number.isFinite(Number(llAreaInput.value)))
        ? Math.max(1, Math.min(5000, Number(llAreaInput.value)))
        : LAND_LEASE_DEFAULTS.areaHa,
      llTech: (llTechInput && (llTechInput.value === 'solar' || llTechInput.value === 'wind'))
        ? llTechInput.value
        : LAND_LEASE_DEFAULTS.tech,
      llPayModel: (llModelInput && (llModelInput.value === 'fixed' || llModelInput.value === 'revshare'))
        ? llModelInput.value
        : LAND_LEASE_DEFAULTS.payModel,
      llFixedRate: (llFixedRateInput && llFixedRateInput.value !== '' && Number.isFinite(Number(llFixedRateInput.value)))
        ? Math.max(0, Math.min(50000, Number(llFixedRateInput.value)))
        : LAND_LEASE_DEFAULTS.fixedRatePerHaYear,
      llRevPct: (llRevPctInput && llRevPctInput.value !== '' && Number.isFinite(Number(llRevPctInput.value)))
        ? Math.max(0, Math.min(25, Number(llRevPctInput.value)))
        : LAND_LEASE_DEFAULTS.revSharePct,
      llPpaMwh: (llPpaMwhInput && llPpaMwhInput.value !== '' && Number.isFinite(Number(llPpaMwhInput.value)))
        ? Math.max(50, Math.min(1000, Number(llPpaMwhInput.value)))
        : LAND_LEASE_DEFAULTS.energyPriceMwh,
      llTermYears: (llTermInput && llTermInput.value !== '' && Number.isFinite(Number(llTermInput.value)))
        ? Math.max(5, Math.min(35, Math.round(Number(llTermInput.value))))
        : LAND_LEASE_DEFAULTS.termYears,
      llCurrentIncome: (llCurrentIncomeInput && llCurrentIncomeInput.value !== '' && Number.isFinite(Number(llCurrentIncomeInput.value)))
        ? Math.max(0, Math.min(50000, Number(llCurrentIncomeInput.value)))
        : LAND_LEASE_DEFAULTS.currentIncomePerHaYear,
      llDiscountPct: (llDiscountInput && llDiscountInput.value !== '' && Number.isFinite(Number(llDiscountInput.value)))
        ? Math.max(0, Math.min(30, Number(llDiscountInput.value)))
        : LAND_LEASE_DEFAULTS.discountRatePct
    };
    const sim = runSimulationMath({
      location: activeLocation,
      ...sel,
      context: window.RenewHubContext || null,
      benchmarks: window.RenewHubBenchmarks || null,
      materialIntensity: cats.materialIntensity
    });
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
      ? `Payback realista: ${fmtDec(sim.paybackYears, 1)} anos (BoM ${fmtBrl(sim.totalCostBrl)})`
      : 'Configure equipamentos para calcular payback';

    // Modelagem financeira Lei 14.300/2022 (Fio B)
    const lei = sim.lei14300;
    document.getElementById('res-fiob-rule-badge').textContent = lei.ruleLabel;
    document.getElementById('res-fiob-gross').textContent = `${fmtBrl(lei.grossAnnualSavings)}/ano`;
    document.getElementById('res-fiob-gross-payback').textContent = lei.grossPaybackYears
      ? `Payback bruto: ${fmtDec(lei.grossPaybackYears, 1)} anos`
      : 'Payback bruto: —';
    document.getElementById('res-fiob-net').textContent = `${fmtBrl(lei.netAnnualSavings)}/ano`;
    document.getElementById('res-fiob-net-payback').textContent = lei.netPaybackYears
      ? `Payback realista: ${fmtDec(lei.netPaybackYears, 1)} anos`
      : 'Payback realista: —';
    document.getElementById('res-fiob-cost').textContent = `-${fmtBrl(lei.annualFioBCost)}/ano`;
    document.getElementById('res-fiob-injected').textContent =
      `${fmtInt(lei.injectedKwh)} kWh injetados (${Math.round(100 - lei.simultaneityPct)}%) · Fio B ${Math.round(lei.fioBSharePct)}%`;
    const esc = lei.escalationPayback;
    document.getElementById('res-fiob-escalation').textContent = esc.y2026
      ? `${fmtDec(esc.y2026, 1)}a → ${fmtDec(esc.y2027, 1)}a → ${fmtDec(esc.y2028, 1)}a`
      : '—';
    document.getElementById('res-fiob-escalation-note').textContent =
      `2026 (60%) → 2027 (75%) → 2028 (90%) · Simult. ${Math.round(lei.simultaneityPct)}%`;

    // Validação elétrica MPPT / ABNT NBR 16690
    const mppt = sim.mpptValidation;
    const mpptBadge = document.getElementById('res-mppt-badge');
    mpptBadge.textContent = mppt.badgeText;
    mpptBadge.classList.remove('sim-badge-ok', 'sim-badge-warn', 'sim-badge-error');
    if (mppt.status === 'ok') mpptBadge.classList.add('sim-badge-ok');
    else if (mppt.status === 'warn') mpptBadge.classList.add('sim-badge-warn');
    else if (mppt.status === 'error') mpptBadge.classList.add('sim-badge-error');

    document.getElementById('res-mppt-summary').textContent = mppt.summary;
    const mpptChecksEl = document.getElementById('res-mppt-checks');
    mpptChecksEl.innerHTML = '';
    mppt.checks.forEach((chk) => {
      const card = document.createElement('div');
      card.className = `sim-mppt-item ${chk.status}`;
      const head = document.createElement('div');
      head.className = 'sim-mppt-item-head';
      const lbl = document.createElement('span');
      lbl.textContent = chk.label;
      const val = document.createElement('span');
      val.textContent = chk.value;
      head.append(lbl, val);
      const p = document.createElement('p');
      p.textContent = chk.detail;
      card.append(head, p);
      mpptChecksEl.appendChild(card);
    });

    document.getElementById('res-co2-kg').textContent = `${fmtInt(sim.co2KgYear)} kg/ano`;
    const co2InvNote = sim.co2InventoryFactorKgPerKwh
      ? ` · Escopo 2: ${fmtDec(sim.co2InventoryFactorKgPerKwh, 4)}`
      : '';
    document.getElementById('res-co2-tons').textContent =
      `${fmtDec(sim.co2TonsYear, 2)} t CO₂/ano (${fmtDec(sim.co2FactorKgPerKwh, 4)} kg/kWh · ${sim.co2FactorSource}${co2InvNote})`;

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

    renderBessSection(sim);
    renderFinancingSection(sim);
    renderGroupASection(sim);
    renderBankabilitySection(sim);
    renderLossesAndOrientationSection(sim);
    renderMicrogridSection(sim);
    renderProposalSection(sim, sel);
    renderEsgSection(sim);
    renderSubscriptionSection(sim);
    renderExpansionSection(sim);
    renderCircularSection(sim);
    renderFleetSection(sim);
    renderPeakShavingSection(sim);
    renderCommunitySection(sim);
    renderPpaSection(sim);
    renderOmSlaSection(sim);
    renderCurtailmentSection(sim);
    renderTaxSection(sim);
    renderHvacDcSection(sim);
    renderSensitivitySection(sim);
    renderEfficiencySection(sim);
    renderCarportSection(sim);
    renderLandLeaseSection(sim);
    renderMonthlyChart(sim.monthlySolar, sim.monthlyWind);
    renderMonthlySceeSection(sim, sel);
    renderFinancialAnalytics25y(sim);
    renderScenarioComparator(sim, sel);
  }

  function renderFinancialAnalytics25y(sim) {
    const cf = sim.cashflow25y;
    const atb = sim.nrelAtb;
    const sens = sim.sensitivityMatrix;

    const tescModeNote = cf.tariffEscalationPct > 0 ? 'reajuste anual composto na tarifa' : 'moeda real constante (0% acima da inflação)';
    const premisesText = `WACC real: ${fmtDec(cf.waccPct, 1)}% a.a. · Reajuste tarifário: ${fmtDec(cf.tariffEscalationPct, 1)}% a.a. (${tescModeNote}) · O&M: ${fmtDec(cf.omPct, 2)}%/ano (R$ ${fmtInt(Math.round(cf.annualOmBrl))}/ano) · Degradação linear: ${fmtDec(cf.degradationAnnualPct, 2)}%/ano · Câmbio: R$ ${fmtDec(cf.fxBrlUsd, 2)}/US$ · Horizonte: 25 anos.`;
    const formPremisesEl = document.getElementById('sim-financial-premises-note');
    if (formPremisesEl) formPremisesEl.textContent = `Premissas explícitas: ${premisesText}`;

    const resPremisesEl = document.getElementById('res-cashflow-premises');
    if (resPremisesEl) {
      resPremisesEl.innerHTML = '';
      const strong = document.createElement('strong');
      strong.textContent = 'Premissas explícitas:';
      resPremisesEl.append(strong, document.createTextNode(` ${premisesText} Regra Lei 14.300: ${sim.lei14300.ruleLabel}.`));
    }

    const lcoeBadgeEl = document.getElementById('res-lcoe-badge');
    if (lcoeBadgeEl) {
      lcoeBadgeEl.textContent = cf.lcoeBrlMwh !== null
        ? `R$ ${fmtInt(Math.round(cf.lcoeBrlMwh))}/MWh · US$ ${fmtDec(cf.lcoeUsdMwh, 1)}/MWh`
        : 'N/D';
    }
    const lcoeBrlEl = document.getElementById('res-lcoe-brl');
    if (lcoeBrlEl) lcoeBrlEl.textContent = cf.lcoeBrlMwh !== null ? `R$ ${fmtInt(Math.round(cf.lcoeBrlMwh))}/MWh` : 'N/D';
    const lcoeUsdEl = document.getElementById('res-lcoe-usd');
    if (lcoeUsdEl) lcoeUsdEl.textContent = cf.lcoeUsdMwh !== null ? `US$ ${fmtDec(cf.lcoeUsdMwh, 1)}/MWh (R$ ${fmtDec(cf.fxBrlUsd, 2)}/US$)` : 'Sem geração';

    const npvEl = document.getElementById('res-npv-25y');
    if (npvEl) npvEl.textContent = fmtBrl(cf.npv25yBrl);
    const sav25El = document.getElementById('res-savings-25y');
    if (sav25El) sav25El.textContent = `Fluxo acum. líq.: ${fmtBrl(cf.cumulativeSavings25yBrl)}`;

    const irrEl = document.getElementById('sim-cf-irr');
    if (irrEl) irrEl.textContent = (cf.irrPct !== null && Number.isFinite(cf.irrPct)) ? `${fmtDec(cf.irrPct, 1)}% a.a.` : 'N/A';
    const irrNoteEl = document.getElementById('sim-cf-irr-note');
    if (irrNoteEl) {
      irrNoteEl.textContent = (cf.irrPct !== null && Number.isFinite(cf.irrPct))
        ? `vs. WACC ${fmtDec(cf.waccPct, 1)}% a.a.`
        : 'Sem mudança de sinal no fluxo';
    }

    const discPbEl = document.getElementById('res-disc-payback');
    if (discPbEl) discPbEl.textContent = cf.discountedPaybackYears !== null ? `${fmtDec(cf.discountedPaybackYears, 1)} anos` : '> 25 anos';
    const nomPbEl = document.getElementById('res-nom-payback');
    if (nomPbEl) nomPbEl.textContent = cf.nominalPaybackYears !== null ? `Nominal (25a): ${fmtDec(cf.nominalPaybackYears, 1)} anos` : 'Nominal: > 25 anos';

    const gen25El = document.getElementById('res-gen-25y');
    if (gen25El) gen25El.textContent = `${fmtDec(cf.totalGen25yMwh, 1)} MWh`;
    const degNoteEl = document.getElementById('res-deg-note');
    if (degNoteEl) degNoteEl.textContent = `Degradação ${fmtDec(cf.degradationAnnualPct, 2)}%/ano (ano 25: ${fmtDec(Math.max(0, 100 - cf.degradationAnnualPct * 24), 1)}%)`;

    renderCashflowChart(cf.years, sim.financing);

    const atbStatusEl = document.getElementById('res-atb-status');
    if (atbStatusEl) {
      atbStatusEl.className = `sim-status-tag ${atb.statusClass}`;
      atbStatusEl.textContent = atb.statusLabel;
    }
    const atbSimLcoeEl = document.getElementById('res-atb-sim-lcoe');
    if (atbSimLcoeEl) {
      atbSimLcoeEl.textContent = cf.lcoeUsdMwh !== null
        ? `R$ ${fmtInt(Math.round(cf.lcoeBrlMwh))}/MWh · US$ ${fmtDec(cf.lcoeUsdMwh, 1)}/MWh`
        : 'N/D';
    }
    const atbSimMetaEl = document.getElementById('res-atb-sim-meta');
    if (atbSimMetaEl) {
      atbSimMetaEl.textContent = `WACC ${fmtDec(cf.waccPct, 1)}% a.a. · O&M ${fmtDec(cf.omPct, 2)}% · Câmbio R$ ${fmtDec(cf.fxBrlUsd, 2)}/US$ (25 anos)`;
    }
    const atbRefLabelEl = document.getElementById('res-atb-ref-label');
    if (atbRefLabelEl && atb.primaryRef) {
      atbRefLabelEl.textContent = `Referência NREL ATB 2024 · ${atb.primaryRef.technology} (${atb.primaryRef.atbClass})`;
    }
    const atbRefLcoeEl = document.getElementById('res-atb-ref-lcoe');
    if (atbRefLcoeEl) {
      atbRefLcoeEl.textContent = `US$ ${fmtDec(atb.primaryRefUsdMwh, 1)}/MWh · R$ ${fmtInt(Math.round(atb.primaryRefBrlMwh))}/MWh`;
    }
    const atbRefMetaEl = document.getElementById('res-atb-ref-meta');
    if (atbRefMetaEl) {
      atbRefMetaEl.textContent = `${atb.metaCurrency} · ${atb.metaScenario} · convertido a R$ ${fmtDec(cf.fxBrlUsd, 2)}/US$`;
    }
    const atbExpEl = document.getElementById('res-atb-explanation');
    if (atbExpEl) atbExpEl.textContent = atb.explanation;

    const atbTbody = document.getElementById('res-atb-tbody');
    if (atbTbody) {
      atbTbody.innerHTML = '';
      atb.rows.forEach((row) => {
        const tr = document.createElement('tr');
        const tdName = document.createElement('td');
        tdName.textContent = row.isPrimary ? `★ ${row.technology} (${row.atbClass})` : `${row.technology} (${row.atbClass})`;
        const tdUsd = document.createElement('td');
        tdUsd.textContent = `US$ ${fmtDec(row.lcoeUsdMwh, 1)}`;
        const tdBrl = document.createElement('td');
        tdBrl.textContent = `R$ ${fmtInt(Math.round(row.lcoeBrlMwh))}`;
        const tdDiff = document.createElement('td');
        if (row.deltaPct === null) {
          tdDiff.textContent = 'N/D';
        } else {
          const sign = row.deltaPct > 0 ? '+' : '';
          const icon = row.deltaPct <= 0 ? '✓' : (row.deltaPct <= 15 ? '●' : '▲');
          tdDiff.textContent = `${icon} ${sign}${fmtDec(row.deltaPct, 1)}%`;
        }
        tr.append(tdName, tdUsd, tdBrl, tdDiff);
        atbTbody.appendChild(tr);
      });
    }

    const sensCaptionEl = document.getElementById('res-sens-caption');
    if (sensCaptionEl) {
      sensCaptionEl.textContent = `Payback realista (Lei 14.300) e VPL 25 anos (WACC ${fmtDec(cf.waccPct, 1)}% a.a., O&M ${fmtDec(cf.omPct, 2)}%, degradação ${fmtDec(cf.degradationAnnualPct, 2)}%/ano) variando CAPEX e Tarifa em ±15%.`;
    }
    const colIds = ['sens-col-low', 'sens-col-base', 'sens-col-high'];
    sens.cols.forEach((col, idx) => {
      const th = document.getElementById(colIds[idx]);
      if (th) {
        th.innerHTML = '';
        th.appendChild(document.createTextNode(col.label));
        const sm = document.createElement('small');
        sm.textContent = `R$ ${fmtDec(col.tariffBrl, 2)}/kWh`;
        th.appendChild(sm);
      }
    });

    const sensTbody = document.getElementById('sim-sensitivity-tbody');
    if (sensTbody) {
      sensTbody.innerHTML = '';
      sens.rows.forEach((row) => {
        const tr = document.createElement('tr');
        const thRow = document.createElement('th');
        thRow.setAttribute('scope', 'row');
        thRow.appendChild(document.createTextNode(row.label));
        const smCap = document.createElement('small');
        smCap.textContent = fmtBrl(row.capexBrl);
        thRow.appendChild(smCap);
        tr.appendChild(thRow);

        row.cells.forEach((cell) => {
          const td = document.createElement('td');
          td.className = cell.isBase ? 'sim-sens-cell is-base' : 'sim-sens-cell';

          const pbSpan = document.createElement('span');
          pbSpan.className = 'sens-pb';
          const pbText = cell.paybackYears !== null ? `${fmtDec(cell.paybackYears, 1)} anos` : 'N/D';
          pbSpan.textContent = cell.isBase ? `${pbText} (Base)` : pbText;

          const npvSpan = document.createElement('span');
          npvSpan.className = 'sens-npv';
          npvSpan.textContent = `VPL: ${fmtBrl(cell.npv25yBrl)}`;

          const tag = document.createElement('span');
          tag.className = `sim-status-tag ${cell.statusClass}`;
          tag.textContent = cell.badgeText;

          td.append(pbSpan, npvSpan, tag);
          tr.appendChild(td);
        });
        sensTbody.appendChild(tr);
      });
    }
  }

  function renderCashflowChart(years, financing) {
    const canvas = document.getElementById('sim-cashflow-chart');
    if (!canvas || typeof Chart === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (cashflowChart) {
      cashflowChart.destroy();
      cashflowChart = null;
    }

    const labels = years.map((y) => (y.year === 0 ? 'Ano 0' : `A${y.year}`));
    const nominalData = years.map((y) => Math.round(y.cumNominalBrl));
    const discountedData = years.map((y) => Math.round(y.cumDiscountedBrl));
    const zeroLine = years.map(() => 0);

    const datasets = [
      {
        label: 'Fluxo Acumulado Nominal (R$)',
        data: nominalData,
        borderColor: '#00e5a0',
        backgroundColor: 'rgba(0, 229, 160, 0.12)',
        borderWidth: 2,
        pointRadius: 1.5,
        tension: 0.2,
        fill: true
      },
      {
        label: 'Fluxo Acumulado Descontado / VPL (R$)',
        data: discountedData,
        borderColor: '#00d4ff',
        backgroundColor: 'rgba(0, 212, 255, 0.08)',
        borderWidth: 2,
        pointRadius: 1.5,
        tension: 0.2,
        fill: false
      }
    ];

    if (financing && financing.active && Array.isArray(financing.years) && financing.years.length === years.length) {
      datasets.push({
        label: `Fluxo Acumulado Financiado (${financing.systemLabel} ${financing.termMonths}x · R$)`,
        data: financing.years.map((y) => Math.round(y.cumNominalBrl)),
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.08)',
        borderWidth: 2,
        borderDash: [6, 4],
        pointRadius: 1.5,
        tension: 0.2,
        fill: false
      });
    }

    datasets.push({
      label: 'Equilíbrio (R$ 0)',
      data: zeroLine,
      borderColor: 'rgba(148, 163, 184, 0.65)',
      borderWidth: 1,
      borderDash: [5, 5],
      pointRadius: 0,
      fill: false
    });

    try {
      cashflowChart = new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              labels: { color: '#cbd5e1', font: { size: 12 } }
            },
            tooltip: {
              backgroundColor: '#0b101b',
              borderColor: '#2c3d59',
              borderWidth: 1,
              titleColor: '#e7edf6',
              bodyColor: '#cbd5e1'
            }
          },
          scales: {
            x: {
              ticks: { color: '#95a7c0', maxTicksLimit: 10 },
              grid: { color: 'rgba(29, 41, 62, 0.45)' }
            },
            y: {
              ticks: { color: '#95a7c0' },
              grid: { color: 'rgba(29, 41, 62, 0.6)' }
            }
          }
        }
      });
    } catch (err) {
      console.error('Erro ao renderizar gráfico de fluxo de caixa:', err);
      if (cashflowChart) {
        cashflowChart.destroy();
        cashflowChart = null;
      }
    }
  }

  function renderMonthlySceeSection(sim, sel) {
    const scee = sim.monthlyScee;
    if (!scee) return;
    const t = scee.totals;

    const srcEl = document.getElementById('res-scee-source');
    if (srcEl) srcEl.textContent = scee.sourceLabel;

    const consYearEl = document.getElementById('res-scee-cons-year');
    if (consYearEl) consYearEl.textContent = `${fmtInt(t.totalConsumptionKwh)} kWh/ano`;
    const consDailyEl = document.getElementById('res-scee-cons-daily');
    if (consDailyEl) consDailyEl.textContent = `Base: ${fmtDec(sel.dailyLoadKwh, 1)} kWh/dia × 365 dias`;

    const netYearEl = document.getElementById('res-scee-net-year');
    if (netYearEl) {
      const sign = t.totalNetBalanceKwh > 0 ? '+' : '';
      netYearEl.textContent = `${sign}${fmtInt(t.totalNetBalanceKwh)} kWh`;
    }
    const surplusMonthsEl = document.getElementById('res-scee-surplus-months');
    if (surplusMonthsEl) surplusMonthsEl.textContent = `${t.monthsWithSurplus}/12 meses com superávit`;

    const endCreditsEl = document.getElementById('res-scee-end-credits');
    if (endCreditsEl) endCreditsEl.textContent = `${fmtInt(t.endingCreditsKwh)} kWh`;
    const peakCreditsEl = document.getElementById('res-scee-peak-credits');
    if (peakCreditsEl) peakCreditsEl.textContent = `Pico no ano: ${fmtInt(t.peakCreditsKwh)} kWh`;

    const gridDefEl = document.getElementById('res-scee-grid-deficit');
    if (gridDefEl) gridDefEl.textContent = `${fmtInt(t.totalGridDeficitKwh)} kWh`;
    const defMonthsEl = document.getElementById('res-scee-deficit-months');
    if (defMonthsEl) {
      defMonthsEl.textContent = t.monthsWithGridDeficit > 0
        ? `${t.monthsWithGridDeficit} mês(es) com compra da rede`
        : 'Créditos SCEE cobrem todos os meses';
    }

    const tbody = document.getElementById('sim-scee-tbody');
    if (tbody) {
      tbody.textContent = '';
      for (const m of scee.months) {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.scope = 'row';
        th.textContent = `${m.label} (${m.key})`;
        tr.appendChild(th);

        const sign = m.netBalanceKwh > 0 ? '+' : '';
        const vals = [
          String(m.days),
          fmtInt(m.solarKwh),
          fmtInt(m.windKwh),
          fmtInt(m.generationKwh),
          fmtInt(m.consumptionKwh),
          `${sign}${fmtInt(m.netBalanceKwh)}`,
          fmtInt(m.sceeCreditsKwh),
          fmtInt(m.gridDeficitKwh)
        ];
        for (const v of vals) {
          const td = document.createElement('td');
          td.textContent = v;
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
    }

    const tfoot = document.getElementById('sim-scee-tfoot');
    if (tfoot) {
      tfoot.textContent = '';
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = 'Total Anual';
      tr.appendChild(th);

      const netSign = t.totalNetBalanceKwh > 0 ? '+' : '';
      const totals = [
        '365',
        fmtInt(t.totalSolarKwh),
        fmtInt(t.totalWindKwh),
        fmtInt(t.totalGenerationKwh),
        fmtInt(t.totalConsumptionKwh),
        `${netSign}${fmtInt(t.totalNetBalanceKwh)}`,
        `Dez: ${fmtInt(t.endingCreditsKwh)}`,
        fmtInt(t.totalGridDeficitKwh)
      ];
      for (const v of totals) {
        const td = document.createElement('td');
        td.textContent = v;
        tr.appendChild(td);
      }
      tfoot.appendChild(tr);
    }

    renderSceeChart(scee.months);
  }

  function renderSceeChart(months) {
    const canvas = document.getElementById('sim-scee-chart');
    if (!canvas || typeof Chart === 'undefined') return;

    if (sceeChart) {
      sceeChart.destroy();
      sceeChart = null;
    }

    try {
      const ctx = canvas.getContext('2d');
      sceeChart = new Chart(ctx, {
        data: {
          labels: months.map((m) => m.label),
          datasets: [
            {
              type: 'bar',
              label: 'Geração (kWh)',
              data: months.map((m) => m.generationKwh),
              backgroundColor: 'rgba(0, 212, 255, 0.72)',
              borderColor: '#00d4ff',
              borderWidth: 1,
              borderRadius: 4,
              order: 3
            },
            {
              type: 'line',
              label: 'Consumo (kWh)',
              data: months.map((m) => m.consumptionKwh),
              borderColor: '#f59e0b',
              backgroundColor: 'rgba(245, 158, 11, 0.15)',
              borderWidth: 2,
              borderDash: [5, 4],
              tension: 0.25,
              pointRadius: 3,
              order: 2
            },
            {
              type: 'line',
              label: 'Saldo Créditos SCEE (kWh)',
              data: months.map((m) => m.sceeCreditsKwh),
              borderColor: '#10b981',
              backgroundColor: 'rgba(16, 185, 129, 0.14)',
              borderWidth: 2.5,
              fill: true,
              tension: 0.3,
              pointRadius: 3,
              order: 1
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { labels: { color: '#cbd5e1', font: { size: 11 } } },
            tooltip: {
              callbacks: {
                label: (c) => `${c.dataset.label}: ${fmtInt(c.parsed.y)} kWh`
              }
            }
          },
          scales: {
            x: {
              ticks: { color: '#94a3b8' },
              grid: { color: 'rgba(148, 163, 184, 0.12)' }
            },
            y: {
              beginAtZero: true,
              ticks: { color: '#94a3b8', callback: (v) => `${v} kWh` },
              grid: { color: 'rgba(148, 163, 184, 0.12)' }
            }
          }
        }
      });
    } catch (err) {
      console.error('Erro ao renderizar gráfico SCEE:', err);
      if (sceeChart) {
        sceeChart.destroy();
        sceeChart = null;
      }
    }
  }

  function formatCompareValue(row, val, usdVal) {
    if (val === null || val === undefined || !Number.isFinite(val)) return 'N/D';
    switch (row.key) {
      case 'capexBrl':
      case 'npv25yBrl':
        return fmtBrl(val);
      case 'annualKwh':
        return `${fmtInt(val)} kWh/ano`;
      case 'paybackYears':
        return `${fmtDec(val, 1)} anos`;
      case 'lcoeBrlMwh':
        return usdVal != null && Number.isFinite(usdVal)
          ? `R$ ${fmtInt(val)}/MWh (US$ ${fmtDec(usdVal, 1)})`
          : `R$ ${fmtInt(val)}/MWh`;
      case 'co2KgYear':
        return `${fmtInt(val)} kg/ano`;
      default:
        return String(val);
    }
  }

  function formatCompareDelta(row) {
    if (row.delta === null || !Number.isFinite(row.delta)) return '—';
    const sign = row.delta > 0 ? '+' : '';
    switch (row.key) {
      case 'capexBrl':
      case 'npv25yBrl':
        return `${sign}${fmtBrl(row.delta)}`;
      case 'annualKwh':
        return `${sign}${fmtInt(row.delta)} kWh/ano`;
      case 'paybackYears':
        return `${sign}${fmtDec(row.delta, 1)} anos`;
      case 'lcoeBrlMwh': {
        const usdD = row.extra && row.extra.usdDelta != null && Number.isFinite(row.extra.usdDelta)
          ? ` (${row.extra.usdDelta > 0 ? '+' : ''}US$ ${fmtDec(row.extra.usdDelta, 1)})`
          : '';
        return `${sign}R$ ${fmtInt(row.delta)}/MWh${usdD}`;
      }
      case 'co2KgYear':
        return `${sign}${fmtInt(row.delta)} kg/ano`;
      default:
        return `${sign}${row.delta}`;
    }
  }

  function renderScenarioComparator(sim, sel) {
    const savedA = readStorageJson(SCENARIO_A_STORAGE_KEY);
    const emptyEl = document.getElementById('sim-compare-empty');
    const metaEl = document.getElementById('sim-compare-meta');
    const wrapEl = document.getElementById('sim-compare-table-wrap');
    const badgeEl = document.getElementById('res-compare-badge');
    const tbody = document.getElementById('sim-compare-tbody');

    if (!savedA || typeof savedA.capexBrl !== 'number') {
      if (emptyEl) emptyEl.classList.remove('hidden');
      if (metaEl) metaEl.classList.add('hidden');
      if (wrapEl) wrapEl.classList.add('hidden');
      if (badgeEl) badgeEl.textContent = 'Sem Cenário A';
      if (tbody) tbody.textContent = '';
      return;
    }

    const currentB = buildScenarioSnapshot(sim, sel, activeLocation);
    const rows = computeScenarioComparison(savedA, currentB);

    if (emptyEl) emptyEl.classList.add('hidden');
    if (metaEl) metaEl.classList.remove('hidden');
    if (wrapEl) wrapEl.classList.remove('hidden');

    const betterCount = rows.filter((r) => r.status === 'better').length;
    const worseCount = rows.filter((r) => r.status === 'worse').length;
    if (badgeEl) {
      badgeEl.textContent = `B vs. A: ${betterCount} melhor · ${worseCount} pior`;
    }

    const descA = document.getElementById('res-compare-a-desc');
    if (descA) descA.textContent = `${savedA.label} · ${savedA.locationLabel}`;
    const descB = document.getElementById('res-compare-b-desc');
    if (descB) descB.textContent = `${currentB.label} · ${currentB.locationLabel}`;

    if (tbody) {
      tbody.textContent = '';
      for (const r of rows) {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.scope = 'row';
        th.textContent = r.label;
        tr.appendChild(th);

        const tdA = document.createElement('td');
        tdA.textContent = formatCompareValue(r, r.valueA, r.extra ? r.extra.usdA : null);
        tr.appendChild(tdA);

        const tdB = document.createElement('td');
        tdB.textContent = formatCompareValue(r, r.valueB, r.extra ? r.extra.usdB : null);
        tr.appendChild(tdB);

        const tdDelta = document.createElement('td');
        tdDelta.textContent = formatCompareDelta(r);
        tr.appendChild(tdDelta);

        const tdEval = document.createElement('td');
        const tag = document.createElement('span');
        tag.className = `sim-status-tag ${r.badgeClass}`;
        tag.textContent = r.badgeText;
        tdEval.appendChild(tag);
        tr.appendChild(tdEval);

        tbody.appendChild(tr);
      }
    }
  }

  function renderBessSection(sim) {
    const b = sim.bessWhiteTariff;
    if (!b) return;
    const summaryBadge = document.getElementById('res-bess-summary-badge');
    const alertsEl = document.getElementById('res-bess-alerts');
    const backupHoursEl = document.getElementById('res-bess-backup-hours');
    const backupDetailEl = document.getElementById('res-bess-backup-detail');
    const usableEl = document.getElementById('res-bess-usable-kwh');
    const dodDetailEl = document.getElementById('res-bess-dod-detail');
    const arbBrlEl = document.getElementById('res-bess-arb-brl');
    const arbSpreadEl = document.getElementById('res-bess-arb-spread');
    const paybackEl = document.getElementById('res-bess-payback');
    const capexDetailEl = document.getElementById('res-bess-capex-detail');
    const chartNoteEl = document.getElementById('res-bess-24h-note');

    if (summaryBadge) {
      if (b.criticalExceedsInverter) {
        summaryBadge.textContent = '⚠ Carga > Inversor';
      } else if (b.hasBess) {
        summaryBadge.textContent = `${fmtDec(b.backupHours, 1)} h backup · ${fmtBrl(b.annualArbitrageBrl)}/ano`;
      } else {
        summaryBadge.textContent = 'Opcional · Grupo B';
      }
    }

    if (alertsEl) {
      alertsEl.innerHTML = '';
      b.alerts.forEach((al) => {
        const div = document.createElement('div');
        div.className = `sim-bess-alert is-${al.level}`;
        div.textContent = `${al.symbol} ${al.text}`;
        alertsEl.appendChild(div);
      });
    }

    if (backupHoursEl) {
      backupHoursEl.textContent = b.hasBess ? `${fmtDec(b.backupHours, 1)} h` : '0,0 h';
    }
    if (backupDetailEl) {
      backupDetailEl.textContent = b.hasBess && b.invTotalKw > 0
        ? `@ ${fmtDec(b.criticalLoadKw, 1)} kW críticos (${fmtDec(b.backupHoursAtInverterLimit, 1)} h no limite ${fmtDec(b.invTotalKw, 1)} kW)`
        : `Carga crítica configurada: ${fmtDec(b.criticalLoadKw, 1)} kW`;
    }
    if (usableEl) {
      usableEl.textContent = b.hasBess ? `${fmtDec(b.deliverableKwh, 2)} kWh` : '0,00 kWh';
    }
    if (dodDetailEl) {
      dodDetailEl.textContent = b.hasBess
        ? `Nominal ${fmtDec(b.totalNominalKwh, 1)} kWh · DoD ${Math.round(b.dodPct)}% · η ${Math.round(b.rtEffPct)}%`
        : 'Selecione uma bateria LFP para calcular';
    }
    if (arbBrlEl) {
      arbBrlEl.textContent = b.hasBess ? `${fmtBrl(b.annualArbitrageBrl)}/ano` : 'R$ 0/ano';
    }
    if (arbSpreadEl) {
      arbSpreadEl.textContent = `Ponta R$ ${fmtDec(b.netSpreadPerKwh, 2)}/kWh${b.shiftedInterKwhDay > 0 ? ` + Interm. R$ ${fmtDec(b.interSpreadPerKwh, 2)}/kWh` : ''} · ${fmtDec(b.shiftedKwhDay, 1)} kWh/dia × ${b.tbDays}d`;
    }
    if (paybackEl) {
      paybackEl.textContent = (b.bessIncrementalPaybackYears && b.bessIncrementalPaybackYears < 99)
        ? `${fmtDec(b.bessIncrementalPaybackYears, 1)} anos`
        : '—';
    }
    if (capexDetailEl) {
      capexDetailEl.textContent = b.hasBess
        ? `CAPEX BESS: ${fmtBrl(b.bessCapexBrl)} (somente arbitragem)`
        : 'Sem bateria no orçamento';
    }
    if (chartNoteEl) {
      chartNoteEl.textContent = 'Perfil ativo: ' + b.hourly24h.profileName + ' (fonte: ' + b.hourly24h.source + '). A curva horária 24h (Solar × Carga × BESS) e a seleção de perfil estão consolidadas no card Perfil Horário 24h acima.';
    }
  }


  function renderGroupASection(sim) {
    const g = sim.groupAAcl;
    if (!g) return;
    const badgeEl = document.getElementById('res-ga-summary-badge');
    const statusBadgeEl = document.getElementById('res-ga-status-badge');
    const alertsEl = document.getElementById('res-ga-alerts');
    const resultsWrap = document.getElementById('res-ga-results');
    const inactiveNote = document.getElementById('res-ga-inactive-note');

    if (badgeEl) badgeEl.textContent = g.badgeText;

    if (!g.active) {
      if (resultsWrap) resultsWrap.classList.add('hidden');
      if (inactiveNote) inactiveNote.classList.remove('hidden');
      if (alertsEl) {
        alertsEl.innerHTML = '';
        if (g.enabled) {
          (g.alerts || []).forEach((a) => {
            const div = document.createElement('div');
            div.className = 'sim-bess-alert ' + (a.level === 'warn' ? 'warn' : 'info');
            div.textContent = a.text;
            alertsEl.appendChild(div);
          });
        }
      }
      if (statusBadgeEl) {
        statusBadgeEl.className = 'sim-fin-status-badge';
        statusBadgeEl.textContent = g.enabled ? 'Informe demanda/consumo' : 'Desativado';
      }
      return;
    }

    if (resultsWrap) resultsWrap.classList.remove('hidden');
    if (inactiveNote) inactiveNote.classList.add('hidden');

    if (statusBadgeEl) {
      if (g.overrun.hasOverrun) {
        statusBadgeEl.className = 'sim-fin-status-badge is-warn';
        statusBadgeEl.textContent = '⚠ Multa >5% · ✓ Melhor: ' + g.recommendation.shortLabel;
      } else {
        statusBadgeEl.className = 'sim-fin-status-badge is-ok';
        statusBadgeEl.textContent = '✓ Melhor opção: ' + g.recommendation.shortLabel;
      }
    }

    if (alertsEl) {
      alertsEl.innerHTML = '';
      (g.alerts || []).forEach((a) => {
        const div = document.createElement('div');
        div.className = 'sim-bess-alert ' + (a.level === 'warn' ? 'warn' : 'info');
        div.textContent = a.text;
        alertsEl.appendChild(div);
      });
    }

    const setTxt = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    const rec = g.recommendation;
    setTxt('res-ga-best-option', '✓ ' + rec.shortLabel);
    setTxt('res-ga-best-detail', 'Custo est. ' + fmtBrl(rec.monthlyBrl) + '/mês · Melhor cativo: ' + g.bestCaptiveLabel);

    const savSign = rec.annualSavingsVsCaptiveBrl > 0 ? '+' : '';
    setTxt('res-ga-annual-savings', savSign + fmtBrl(rec.annualSavingsVsCaptiveBrl) + '/ano');
    setTxt('res-ga-savings-detail', 'Base cativa (' + g.bestCaptiveLabel + '): ' + fmtBrl(g.bestCaptiveAnnualBrl) + '/ano');

    const npvSign = rec.npv25yBrl > 0 ? '+' : '';
    setTxt('res-ga-best-npv', npvSign + fmtBrl(rec.npv25yBrl));
    setTxt('res-ga-npv-detail', 'WACC ' + fmtDec(g.inputs.waccPct, 1) + '% · Reajuste ' + fmtDec(g.inputs.tariffEscalationPct, 1) + '%/ano');

    if (g.overrun.hasOverrun) {
      setTxt('res-ga-overrun-val', '⚠ +' + fmtDec(g.overrun.overrunPct, 1) + '% (Multa 2×)');
      setTxt('res-ga-overrun-detail', fmtBrl(g.overrun.penaltyMonthlyVerdeBrl) + '/mês (Verde) · Contratar ' + g.overrun.recommendedContractKw + ' kW');
    } else {
      setTxt('res-ga-overrun-val', '✓ Dentro da tolerância (≤5%)');
      setTxt('res-ga-overrun-detail', 'Limite Art. 303: ' + fmtDec(g.overrun.toleranceLimitKw, 1) + ' kW · Faturada: ' + fmtDec(g.overrun.billedDemandKw, 0) + ' kW');
    }

    const rowMap = [
      { key: 'verde', sc: g.scenarios.verde, baseLabel: 'Cativo — Tarifa Verde' },
      { key: 'azul', sc: g.scenarios.azul, baseLabel: 'Cativo — Tarifa Azul' },
      { key: 'acl', sc: g.scenarios.acl, baseLabel: 'Mercado Livre (ACL)' },
      { key: 'fv', sc: g.scenarios.fv, baseLabel: 'Geração Própria FV (Simulador)' }
    ];

    rowMap.forEach(({ key, sc, baseLabel }) => {
      const isBest = key === rec.key;
      const tr = document.getElementById('res-ga-row-' + key);
      if (tr) tr.classList.toggle('sim-ga-row-best', isBest);
      const lbl = document.getElementById('res-ga-lbl-' + key);
      if (lbl) {
        lbl.textContent = isBest ? (baseLabel + ' ') : baseLabel;
        if (isBest) {
          const span = document.createElement('span');
          span.className = 'sim-ga-best-tag';
          span.textContent = '✓ Melhor';
          lbl.appendChild(span);
        }
      }
      if (key === 'fv' && !sc.available) {
        setTxt('res-ga-fv-monthly', '—');
        setTxt('res-ga-fv-annual', 'Sem FV configurado');
        setTxt('res-ga-fv-savings', '—');
        setTxt('res-ga-fv-npv', '—');
        return;
      }
      setTxt('res-ga-' + key + '-monthly', fmtBrl(sc.monthlyBrl));
      setTxt('res-ga-' + key + '-annual', fmtBrl(sc.annualBrl));
      const s = sc.annualSavingsVsCaptiveBrl;
      setTxt('res-ga-' + key + '-savings', (s > 0 ? '+' : '') + fmtBrl(s) + '/ano');
      const n = sc.npv25yBrl;
      setTxt('res-ga-' + key + '-npv', (n > 0 ? '+' : '') + fmtBrl(n));
    });
  }


  function renderBankabilitySection(sim) {
    const bk = sim.bankability;
    if (!bk) return;
    const setTxt = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    const p90 = bk.p90;
    const summaryBadge = document.getElementById('res-p90-summary-badge');
    if (summaryBadge) {
      const kwhStr = 'P90 ' + fmtInt(p90.annualKwh) + ' kWh/ano';
      const dscrBadge = (p90.dscrMin != null && Number.isFinite(p90.dscrMin))
        ? (' · DSCR ' + fmtDec(p90.dscrMin, 2) + '× ' + (p90.isBankable ? '✓' : '▲'))
        : '';
      summaryBadge.textContent = kwhStr + dscrBadge;
    }

    const statusBadge = document.getElementById('res-p90-status-badge');
    if (statusBadge) {
      statusBadge.classList.remove('ok', 'warn');
      if (p90.dscrMin != null && Number.isFinite(p90.dscrMin)) {
        if (p90.isBankable) {
          statusBadge.textContent = '✓ DSCR P90 >= 1,25× Financiável (' + fmtDec(p90.dscrMin, 2) + '×)';
          statusBadge.classList.add('ok');
        } else {
          statusBadge.textContent = '▲ DSCR P90 < 1,25× Reforçar entrada ou prazo (' + fmtDec(p90.dscrMin, 2) + '×)';
          statusBadge.classList.add('warn');
        }
      } else {
        statusBadge.textContent = 'ℹ Ative o Financiamento Solar para calcular DSCR';
      }
    }

    const invRepNote = document.getElementById('res-p90-inv-rep-note');
    if (invRepNote) {
      if (bk.invRepEnabled && bk.invRepCostBrl > 0) {
        invRepNote.textContent = 'Reposição de inversor ativa: −' + fmtBrl(bk.invRepCostBrl) +
          ' no Ano ' + bk.invRepYear + ' (' + fmtDec(bk.invRepPct, 0) +
          '% do CAPEX), aplicada ao fluxo de 25 anos, LCOE, VPL, TIR, P50/P75/P90 e DSCR.';
      } else {
        invRepNote.textContent = 'Reposição de inversor desativada no fluxo de caixa base.';
      }
    }

    [bk.p50, bk.p75, bk.p90].forEach((sc) => {
      const k = sc.key;
      setTxt('res-p90-' + k + '-kwh', fmtInt(sc.annualKwh));
      setTxt('res-p90-' + k + '-sav', fmtBrl(sc.annualSavingsYear1));
      const pbTxt = (sc.paybackYears != null && Number.isFinite(sc.paybackYears))
        ? fmtDec(sc.paybackYears, 1) + ' anos'
        : '> 25 anos';
      setTxt('res-p90-' + k + '-pb', pbTxt);
      const npvSign = sc.npv25y > 0 ? '+' : '';
      setTxt('res-p90-' + k + '-npv', npvSign + fmtBrl(sc.npv25y));
      const irrTxt = (sc.irrPct != null && Number.isFinite(sc.irrPct))
        ? fmtDec(sc.irrPct, 1) + '% a.a.'
        : 'N/A';
      setTxt('res-p90-' + k + '-irr', irrTxt);
      const dscrTxt = (sc.dscrMin != null && Number.isFinite(sc.dscrMin) && sc.dscrAvg != null && Number.isFinite(sc.dscrAvg))
        ? (fmtDec(sc.dscrMin, 2) + '× / ' + fmtDec(sc.dscrAvg, 2) + '×')
        : 'N/A';
      setTxt('res-p90-' + k + '-dscr', dscrTxt);
    });
  }

  function renderLossesAndOrientationSection(sim) {
    const lo = sim.lossesAndOrientation;
    if (!lo) return;
    const setTxt = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    const setBarWidth = (id, pct) => {
      const el = document.getElementById(id);
      if (el) el.style.width = Math.max(0, Math.min(100, Number(pct) || 0)).toFixed(1) + '%';
    };

    const best = lo.bestLcoeOption;
    const summaryBadge = document.getElementById('res-losses-summary-badge');
    if (summaryBadge) {
      const bestLabel = best ? best.shortLabel : '—';
      summaryBadge.textContent = 'PR ' + fmtDec(lo.netPrPct, 1) + '% · Melhor LCOE: ' + bestLabel;
    }

    setBarWidth('res-wf-bar-stc', 100);
    setTxt('res-wf-val-stc', '100,0%');
    setTxt('res-wf-tbl-stc-pr', '100,0%');

    lo.steps.forEach((st) => {
      setBarWidth('res-wf-bar-' + st.key, Math.min(100, st.lossPct * 2.5));
      setTxt('res-wf-val-' + st.key, '−' + fmtDec(st.lossPct, 1) + '%');
      setTxt('res-wf-tbl-' + st.key + '-loss', '−' + fmtDec(st.lossPct, 1) + '%');
      setTxt('res-wf-tbl-' + st.key + '-pp', '−' + fmtDec(st.dropPp, 1) + ' p.p.');
      setTxt('res-wf-tbl-' + st.key + '-pr', fmtDec(st.prAfterPct, 1) + '%');
    });

    setBarWidth('res-wf-bar-net', lo.netPrPct);
    setTxt('res-wf-val-net', fmtDec(lo.netPrPct, 1) + '%');
    setTxt('res-wf-tbl-net-loss', '−' + fmtDec(lo.totalLossPct, 1) + '% total');
    setTxt('res-wf-tbl-net-yield', fmtInt(lo.specificYieldKwhPerKwp) + ' kWh/kWp·ano');
    setTxt('res-wf-tbl-net-pr', fmtDec(lo.netPrPct, 1) + '%');

    const bestBadge = document.getElementById('res-orient-best-badge');
    if (bestBadge) {
      if (best && best.lcoeBrlMwh != null) {
        bestBadge.textContent = '✓ Menor LCOE: ' + best.shortLabel + ' (R$ ' + fmtInt(Math.round(best.lcoeBrlMwh)) + '/MWh)';
      } else {
        bestBadge.textContent = 'ℹ Sem geração solar para comparar LCOE';
      }
    }

    const prefixMap = { optimal: 'opt', eastWest: 'ew', tracker1Axis: 'trk' };
    lo.orientations.forEach((o) => {
      const p = prefixMap[o.key];
      if (!p) return;
      const row = document.getElementById('res-orient-row-' + o.key);
      if (row) row.classList.toggle('sim-orient-best-row', Boolean(o.isBestLcoe));
      setTxt('res-orient-' + p + '-label', o.label + (o.isBestLcoe ? ' ✓' : ''));
      const gainDelta = o.gainPct - 100;
      const gainTxt = Math.abs(gainDelta) < 0.05
        ? '100,0% (base)'
        : (fmtDec(o.gainPct, 1) + '% (' + (gainDelta > 0 ? '+' : '') + fmtDec(gainDelta, 1) + '%)');
      setTxt('res-orient-' + p + '-gain', gainTxt);
      setTxt('res-orient-' + p + '-kwh', fmtInt(o.annualKwh));
      setTxt('res-orient-' + p + '-pr', fmtDec(o.prPct, 1) + '%');
      setTxt('res-orient-' + p + '-capex', fmtBrl(o.capexBrl));
      setTxt(
        'res-orient-' + p + '-lcoe',
        o.lcoeBrlMwh != null ? ('R$ ' + fmtInt(Math.round(o.lcoeBrlMwh))) : 'N/A'
      );
      setTxt(
        'res-orient-' + p + '-pb',
        o.paybackYears != null ? (fmtDec(o.paybackYears, 1) + ' anos') : '> 25 anos'
      );
    });
  }


  function formatDateBr(dateObj) {
    const d = dateObj instanceof Date && !Number.isNaN(dateObj.getTime()) ? dateObj : new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = String(d.getFullYear());
    return dd + '/' + mm + '/' + yyyy;
  }

  function renderProposalSection(sim, sel) {
    const sched = (sim && sim.proposalSchedule) || computeAneelHomologationSchedule(sim ? sim.solarKwp : 0);
    if (!sched) return;

    const meta = (sel && sel.proposalMeta) || PROPOSAL_DEFAULTS;
    const client = sanitizeProposalText(meta.client, 120);
    const city = sanitizeProposalText(meta.city, 120);
    const utility = sanitizeProposalText(meta.utility, 120);
    const engineer = sanitizeProposalText(meta.engineer, 120);
    const validityDays = Math.max(1, Math.min(180, Math.round(Number(meta.validityDays) || PROPOSAL_DEFAULTS.validityDays)));

    const now = new Date();
    const validUntil = new Date(now.getTime() + validityDays * 86400000);
    const fallbackCity = sanitizeProposalText(activeLocation && activeLocation.label ? activeLocation.label : '', 120);

    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };

    setTxt('res-prop-summary-badge', sched.badgeText);
    setTxt('res-prop-cover-tier', sched.tierShortLabel);
    setTxt('res-prop-cover-client', client || 'Não informado');
    setTxt('res-prop-cover-city', city || fallbackCity || 'Não informada');
    setTxt('res-prop-cover-utility', utility || 'Não informada');
    setTxt('res-prop-cover-engineer', engineer || 'Não informado');
    setTxt('res-prop-cover-issued', formatDateBr(now));
    setTxt('res-prop-cover-validity', validityDays + ' dias (até ' + formatDateBr(validUntil) + ')');

    const kwpVal = sim && Number.isFinite(Number(sim.solarKwp)) ? Number(sim.solarKwp) : 0;
    const kwhVal = sim && Number.isFinite(Number(sim.solarAnnualKwh)) ? Number(sim.solarAnnualKwh) : 0;
    const capexVal = sim && Number.isFinite(Number(sim.totalCostBrl)) ? Number(sim.totalCostBrl) : 0;
    setTxt(
      'res-prop-cover-system',
      fmtDec(kwpVal, 2) + ' kWp · ' + fmtInt(kwhVal) + ' kWh/ano · ' + fmtBrl(capexVal)
    );
    setTxt('res-prop-cover-modality', sched.tierLabel);
    setTxt('res-prop-total-days', 'Prazo estimado: ' + sched.totalLabel);
    setTxt('res-prop-tier-note', sched.fallbackNote);

    const tbody = document.getElementById('res-prop-schedule-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      sched.stages.forEach((st) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.scope = 'row';
        th.textContent = st.step;
        const tdOwner = document.createElement('td');
        tdOwner.textContent = st.owner;
        const tdDeadline = document.createElement('td');
        tdDeadline.textContent = st.deadlineLabel;
        const tdNote = document.createElement('td');
        tdNote.textContent = st.note;
        tr.appendChild(th);
        tr.appendChild(tdOwner);
        tr.appendChild(tdDeadline);
        tr.appendChild(tdNote);
        tbody.appendChild(tr);
      });
    }

    const checklistEl = document.getElementById('res-prop-checklist');
    if (checklistEl) {
      while (checklistEl.firstChild) checklistEl.removeChild(checklistEl.firstChild);
      sched.checklist.forEach((itemText) => {
        const li = document.createElement('li');
        li.textContent = itemText;
        checklistEl.appendChild(li);
      });
    }
  }

  function renderEsgSection(sim) {
    const bench = (typeof window !== 'undefined' && (window.RenewHubBenchmarks || window.RENEWHUB_BENCHMARKS)) || null;
    const avoidedLive = (bench && typeof bench.getBrazilCo2Factor === 'function')
      ? Number(bench.getBrazilCo2Factor('avoided'))
      : NaN;
    const inventoryLive = (bench && typeof bench.getBrazilCo2Factor === 'function')
      ? Number(bench.getBrazilCo2Factor('inventory'))
      : NaN;

    const esg = (sim && sim.esgCarbon) || computeEsgAndCarbonCredits({
      annualKwh: sim ? sim.totalAnnualKwh : 0,
      annualDegradationPct: sim ? sim.degradationAnnualPct : 0.5,
      years: 25,
      irecPriceBrlPerMwh: (esgIrecPriceInput && esgIrecPriceInput.value !== '')
        ? Number(esgIrecPriceInput.value)
        : ESG_DEFAULTS.irecPriceBrlPerMwh,
      avoidedFactorKgPerKwh: Number.isFinite(avoidedLive) && avoidedLive > 0 ? avoidedLive : (sim ? sim.co2FactorKgPerKwh : ESG_DEFAULTS.avoidedFactorKgPerKwh),
      inventoryFactorKgPerKwh: Number.isFinite(inventoryLive) && inventoryLive > 0 ? inventoryLive : (sim ? sim.co2InventoryFactorKgPerKwh : ESG_DEFAULTS.inventoryFactorKgPerKwh)
    });

    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };

    setTxt(
      'res-esg-summary-badge',
      fmtDec(esg.inventoryTco2eYear1, 2) + ' tCO₂e/ano (Escopo 2) · ' + fmtInt(esg.irecEligibleYear1) + ' I-RECs/ano'
    );
    setTxt('res-esg-inv-y1', fmtDec(esg.inventoryTco2eYear1, 2) + ' tCO₂e/ano');
    setTxt('res-esg-inv-25y', '25 anos: ' + fmtDec(esg.inventoryTco2e25y, 1) + ' tCO₂e (' + fmtDec(esg.inventoryFactorKgPerKwh, 4) + ' kg/kWh)');
    setTxt('res-esg-av-y1', fmtDec(esg.avoidedTco2eYear1, 2) + ' tCO₂e/ano');
    setTxt('res-esg-av-25y', '25 anos: ' + fmtDec(esg.avoidedTco2e25y, 1) + ' tCO₂e (' + fmtDec(esg.avoidedFactorKgPerKwh, 4) + ' kg/kWh)');
    setTxt('res-esg-irec-qty', fmtInt(esg.irecEligibleYear1) + ' I-RECs/ano');
    setTxt('res-esg-irec-mwh', '25 anos: ' + fmtInt(esg.irecEligible25y) + ' I-RECs (' + fmtDec(esg.totalMwh25y, 1) + ' MWh)');
    setTxt('res-esg-irec-rev-y1', fmtBrl(esg.irecRevenueYear1) + '/ano');
    setTxt('res-esg-irec-rev-25y', '25 anos: ' + fmtBrl(esg.irecRevenue25y) + ' (' + fmtBrl(esg.irecPriceBrlPerMwh) + '/MWh)');

    const tbody = document.getElementById('res-esg-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const rows = [
        {
          label: 'Geração renovável',
          criterion: 'Degradação ' + fmtDec(esg.annualDegradationPct, 2) + '%/ano',
          y1: fmtDec(esg.annualMwh, 2) + ' MWh',
          y25: fmtDec(esg.totalMwh25y, 1) + ' MWh'
        },
        {
          label: 'GHG Protocol Escopo 2 (Inventário)',
          criterion: 'Fator médio SIN (' + fmtDec(esg.inventoryFactorKgPerKwh, 4) + ' kg CO₂e/kWh)',
          y1: fmtDec(esg.inventoryTco2eYear1, 2) + ' tCO₂e',
          y25: fmtDec(esg.inventoryTco2e25y, 1) + ' tCO₂e'
        },
        {
          label: 'Escopo 2 market-based (com I-REC)',
          criterion: esg.uncoveredMwhYear1 <= 1e-9
            ? 'Cobertura integral I-REC (0 kg CO₂e/kWh)'
            : 'Cobertura ' + fmtDec(esg.irecCoveragePctYear1, 1) + '% I-REC (residual ' + fmtDec(esg.uncoveredMwhYear1, 2) + ' MWh)',
          y1: fmtDec(esg.marketBasedScope2Tco2eYear1, 2) + ' tCO₂e',
          y25: fmtDec(esg.marketBasedScope2Tco2e25y, 2) + ' tCO₂e'
        },
        {
          label: 'Emissões Evitadas (Margem SIN)',
          criterion: 'Margem de Operação (' + fmtDec(esg.avoidedFactorKgPerKwh, 4) + ' kg CO₂e/kWh)',
          y1: fmtDec(esg.avoidedTco2eYear1, 2) + ' tCO₂e',
          y25: fmtDec(esg.avoidedTco2e25y, 1) + ' tCO₂e'
        },
        {
          label: 'Certificados I-REC elegíveis',
          criterion: '1 I-REC = 1 MWh inteiro',
          y1: fmtInt(esg.irecEligibleYear1) + ' I-RECs',
          y25: fmtInt(esg.irecEligible25y) + ' I-RECs'
        },
        {
          label: 'Receita adicional I-REC (ref. mercado)',
          criterion: fmtBrl(esg.irecPriceBrlPerMwh) + '/MWh',
          y1: fmtBrl(esg.irecRevenueYear1),
          y25: fmtBrl(esg.irecRevenue25y)
        },
        {
          label: 'Equivalência: Árvores maduras (Evitadas)',
          criterion: '22 kg CO₂/árvore·ano (EPA/Embrapa)',
          y1: fmtInt(Math.round(esg.treesAvoidedYear1)) + ' árvores·ano',
          y25: fmtInt(Math.round(esg.treesAvoided25y)) + ' árvores·ano'
        },
        {
          label: 'Equivalência: Árvores maduras (Escopo 2)',
          criterion: '22 kg CO₂/árvore·ano (EPA/Embrapa)',
          y1: fmtInt(Math.round(esg.treesInventoryYear1)) + ' árvores·ano',
          y25: fmtInt(Math.round(esg.treesInventory25y)) + ' árvores·ano'
        },
        {
          label: 'Equivalência: Carro a gasolina evitado (Evitadas)',
          criterion: '0,192 kg CO₂/km (DEFRA/EPA)',
          y1: fmtInt(Math.round(esg.kmGasolineAvoidedYear1)) + ' km',
          y25: fmtInt(Math.round(esg.kmGasolineAvoided25y)) + ' km'
        },
        {
          label: 'Equivalência: Carro a gasolina evitado (Escopo 2)',
          criterion: '0,192 kg CO₂/km (DEFRA/EPA)',
          y1: fmtInt(Math.round(esg.kmGasolineInventoryYear1)) + ' km',
          y25: fmtInt(Math.round(esg.kmGasolineInventory25y)) + ' km'
        }
      ];

      rows.forEach((r) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        th.textContent = r.label;
        tr.appendChild(th);

        [r.criterion, r.y1, r.y25].forEach((val) => {
          const td = document.createElement('td');
          td.textContent = val;
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    }

    setTxt(
      'res-esg-footnote',
      'Fontes auditáveis: Fatores SIN MCTI/SIRENE 2025 (Escopo 2 médio ' +
      fmtDec(esg.inventoryFactorKgPerKwh, 4) + ' kg CO₂e/kWh; Margem de Operação ' +
      fmtDec(esg.avoidedFactorKgPerKwh, 4) + ' kg CO₂e/kWh) · Árvores: 22 kg CO₂/árvore·ano (EPA/Embrapa) · ' +
      'Automóvel a gasolina: 0,192 kg CO₂/km (DEFRA/EPA) · I-REC: emissão em MWh inteiros (preço meramente referencial; elegibilidade sujeita a registro em plataforma credenciada).'
    );
  }


  function renderSubscriptionSection(sim) {
    const sub = sim && sim.subscriptionComparison;
    if (!sub) return;

    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };

    const crossBadge = sub.crossoverCashYear !== null
      ? ('Cruzamento: Ano ' + sub.crossoverCashYear)
      : 'Sem cruzamento em 25a';
    setTxt(
      'res-sub-summary-badge',
      fmtDec(sub.discountPct, 1) + '% desc. · ' + crossBadge + ' · ' + sub.recommendation.headline
    );

    setTxt('res-sub-25y', fmtBrl(sub.subscription25yBrl));
    setTxt('res-sub-y1', 'Ano 1: ' + fmtBrl(sub.subscriptionYear1Brl) + '/ano (' + fmtDec(sub.discountPct, 1) + '% desc.)');

    setTxt('res-sub-cash-25y', fmtBrl(sub.cash25yBrl));
    setTxt('res-sub-cash-crossover', 'Cruzamento: ' + sub.crossoverCashText);

    if (sub.financedActive && sub.financed25yBrl !== null) {
      setTxt('res-sub-fin-25y', fmtBrl(sub.financed25yBrl));
      setTxt('res-sub-fin-crossover', sub.financedSystemLabel + ' · ' + sub.crossoverFinancedText);
      setTxt('res-sub-fin-col-head', sub.financedOptionLabel);
    } else {
      setTxt('res-sub-fin-25y', 'Desativado');
      setTxt('res-sub-fin-crossover', 'Ative o Financiamento Solar acima');
      setTxt('res-sub-fin-col-head', 'FV Próprio — Financiado');
    }

    setTxt('res-sub-rec-winner', sub.recommendation.headline);
    setTxt(
      'res-sub-rec-horizon',
      'Horizonte: ' + sub.horizonYears + (sub.horizonYears === 1 ? ' ano' : ' anos') +
      ' (+' + fmtBrl(sub.recommendation.advantageAtHorizonBrl) + ')'
    );

    const recNote = document.getElementById('res-sub-rec-note');
    if (recNote) {
      while (recNote.firstChild) recNote.removeChild(recNote.firstChild);
      const strong = document.createElement('strong');
      strong.textContent = 'Recomendação (' + sub.horizonYears + (sub.horizonYears === 1 ? ' ano' : ' anos') + '): ';
      recNote.appendChild(strong);
      recNote.appendChild(document.createTextNode(sub.recommendation.detail));
    }

    const tbody = document.getElementById('res-sub-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      sub.comparisonRows.forEach((row) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        const yLabel = row.year === 1 ? '1 ano' : (row.year + ' anos');
        th.textContent = row.isSelectedHorizon ? (yLabel + ' (seu horizonte)') : yLabel;
        tr.appendChild(th);

        const cells = [
          fmtBrl(row.subscriptionBrl),
          fmtBrl(row.cashBrl),
          (sub.financedActive && row.financedBrl !== null) ? fmtBrl(row.financedBrl) : 'Ative o Financiamento Solar acima',
          row.bestLabel
        ];
        cells.forEach((val) => {
          const td = document.createElement('td');
          td.textContent = val;
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    }

    setTxt(
      'res-sub-footnote',
      'Premissas: conta anual base de ' + fmtBrl(sub.annualBillBaseBrl) +
      '/ano com reajuste real de ' + fmtDec(sub.tariffEscalationPct, 1) +
      '%/ano. Assinatura GD Remota assume 0 CAPEX, 0 O&M e desconto constante de ' +
      fmtDec(sub.discountPct, 1) +
      '% sobre a parcela compensável. FV Próprio reutiliza o fluxo de caixa líquido acumulado (CAPEX, Lei 14.300, degradação, O&M e financiamento Price/SAC quando ativo).'
    );
  }


  function renderExpansionSection(sim) {
    const exp = sim && sim.phasedExpansion;
    if (!exp) return;

    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };

    const fmtPayback = (val) => (val !== null && Number.isFinite(val))
      ? (fmtDec(val, 1) + ' anos')
      : '> 25 anos';

    const fmtSignedBrl = (val) => {
      const n = Number.isFinite(val) ? val : 0;
      if (n > 0) return '+' + fmtBrl(n);
      if (n < 0) return '-' + fmtBrl(Math.abs(n));
      return fmtBrl(0);
    };

    setTxt(
      'res-exp-summary-badge',
      exp.phase1Pct + '%/' + exp.phase2Pct + '% (Ano ' + exp.phase2Year + ') · ΔVPL ' +
      fmtSignedBrl(exp.npvDeltaBrl) + ' · ' + exp.recommendation.headline
    );

    setTxt(
      'res-exp-split-kwp',
      fmtDec(exp.kwp1, 2) + ' + ' + fmtDec(exp.kwp2, 2) + ' kWp'
    );
    setTxt(
      'res-exp-split-sub',
      'Fase 1: ' + exp.phase1Pct + '% (Ano 0) · Fase 2: ' + exp.phase2Pct + '% (Ano ' + exp.phase2Year + ')'
    );

    setTxt('res-exp-capex-pv-diff', fmtSignedBrl(exp.capexPvSavingsBrl));
    setTxt(
      'res-exp-capex-nom-sub',
      'CAPEX nominal: ' + fmtBrl(exp.phased.capexNominal) + ' vs. ' + fmtBrl(exp.single.capexNominal)
    );

    setTxt('res-exp-npv-delta', fmtSignedBrl(exp.npvDeltaBrl));
    setTxt(
      'res-exp-fiob-sub',
      'Fio B Lei 14.300: ' + exp.fioBYear0Pct + '% (Ano 0) → ' + exp.fioBYearNPct + '% (Ano ' + exp.phase2Year + ')'
    );

    setTxt('res-exp-rec-winner', exp.recommendation.headline);
    setTxt(
      'res-exp-rec-sub',
      'Queda FV ' + fmtDec(exp.priceDropPct, 1) + '%/ano · Mobilização ' + fmtBrl(exp.mobCostBrl)
    );

    const recNote = document.getElementById('res-exp-rec-note');
    if (recNote) {
      while (recNote.firstChild) recNote.removeChild(recNote.firstChild);
      const strong = document.createElement('strong');
      strong.textContent = 'Recomendação: ';
      recNote.appendChild(strong);
      recNote.appendChild(document.createTextNode(exp.recommendation.detail));
    }

    setTxt('res-exp-phased-col-head', 'Escalonada (Ano 0 + Ano ' + exp.phase2Year + ')');

    const tbody = document.getElementById('res-exp-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const paybackDiffText = (exp.paybackDeltaYears !== null && Number.isFinite(exp.paybackDeltaYears))
        ? ((exp.paybackDeltaYears > 0 ? '+' : '') + fmtDec(exp.paybackDeltaYears, 1) + ' anos')
        : '—';
      const rows = [
        {
          label: 'CAPEX Nominal',
          single: fmtBrl(exp.single.capexNominal),
          phased: fmtBrl(exp.phased.capexNominal),
          diff: fmtSignedBrl(exp.capexNominalDeltaBrl)
        },
        {
          label: 'CAPEX a Valor Presente (WACC ' + fmtDec(exp.waccPct, 1) + '%)',
          single: fmtBrl(exp.single.capexPv),
          phased: fmtBrl(exp.phased.capexPv),
          diff: fmtSignedBrl(exp.phased.capexPv - exp.single.capexPv)
        },
        {
          label: 'VPL (25 anos)',
          single: fmtBrl(exp.single.npv25y),
          phased: fmtBrl(exp.phased.npv25y),
          diff: fmtSignedBrl(exp.npvDeltaBrl)
        },
        {
          label: 'Payback Estimado (Nominal)',
          single: fmtPayback(exp.single.paybackYears),
          phased: fmtPayback(exp.phased.paybackYears),
          diff: paybackDiffText
        }
      ];
      rows.forEach((row) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        th.textContent = row.label;
        tr.appendChild(th);

        [row.single, row.phased, row.diff].forEach((val) => {
          const td = document.createElement('td');
          td.textContent = val;
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    }

    setTxt(
      'res-exp-footnote',
      'Premissas: janela comparativa idêntica de 25 anos (Fase 2 opera por ' + (25 - exp.phase2Year) +
      ' anos a partir do Ano ' + exp.phase2Year + '), taxa de desconto real WACC ' + fmtDec(exp.waccPct, 1) +
      '%/ano, reajuste tarifário de ' + fmtDec(exp.tariffEscalationPct, 1) +
      '%/ano, curva de queda de preço FV de ' + fmtDec(exp.priceDropPct, 1) +
      '%/ano e evolução do Fio B Lei 14.300 (' + exp.fioBYear0Pct + '% → ' + exp.fioBYearNPct + '%).'
    );
  }

  function renderMicrogridSection(sim) {
    const mg = sim.hybridMicrogrid;
    if (!mg) return;
    const summaryBadge = document.getElementById('res-mg-summary-badge');
    const statusBadge = document.getElementById('res-mg-status-badge');
    const alertsEl = document.getElementById('res-mg-alerts');
    const inactiveNote = document.getElementById('res-mg-inactive-note');
    const resultsWrap = document.getElementById('res-mg-results');

    if (summaryBadge) summaryBadge.textContent = mg.badgeText;

    if (!mg.enabled) {
      if (resultsWrap) resultsWrap.classList.add('hidden');
      if (inactiveNote) inactiveNote.classList.remove('hidden');
      if (alertsEl) alertsEl.innerHTML = '';
      if (statusBadge) {
        statusBadge.className = 'sim-fin-status-badge';
        statusBadge.textContent = 'Desativado';
      }
      return;
    }

    if (resultsWrap) resultsWrap.classList.remove('hidden');
    if (inactiveNote) inactiveNote.classList.add('hidden');

    if (statusBadge) {
      if (!mg.hasBess || mg.additionalBessKwhNeeded > 0.5) {
        statusBadge.className = 'sim-fin-status-badge warn';
        statusBadge.textContent = !mg.hasBess
          ? '▲ Sem BESS: deslocamento limitado a ' + fmtDec(mg.dieselDisplacementPct, 0) + '%'
          : '▲ BESS atual cobre ' + fmtDec(mg.bessCoveragePct, 0) + '% de ' + fmtDec(mg.autonomyDays, 1) + ' d';
      } else {
        statusBadge.className = 'sim-fin-status-badge ok';
        statusBadge.textContent = '✓ Microgrid reduz ' + fmtDec(mg.dieselDisplacementPct, 0) + '% do diesel (LCOE ' +
          (mg.lcoeReductionPct >= 0 ? '-' : '+') + fmtDec(Math.abs(mg.lcoeReductionPct), 0) + '%)';
      }
    }

    if (alertsEl) {
      alertsEl.innerHTML = '';
      (mg.alerts || []).forEach((a) => {
        const div = document.createElement('div');
        div.className = 'sim-bess-alert ' + (a.level === 'warn' ? 'warn' : 'info');
        div.textContent = a.text;
        alertsEl.appendChild(div);
      });
    }

    const setText = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    setText('res-mg-bess-req', fmtDec(mg.requiredUsableKwh, 1) + ' kWh úteis');
    setText(
      'res-mg-bess-sub',
      fmtDec(mg.requiredNominalKwh, 1) + ' kWh nominais (DoD ' + Math.round(mg.dodPct) + '% · η ' +
      Math.round(mg.rtEffPct) + '%) · Atual: ' + fmtDec(mg.currentDeliverableKwh, 1) + ' kWh'
    );
    setText('res-mg-disp-pct', fmtDec(mg.dieselDisplacementPct, 1) + '%');
    setText('res-mg-disp-liters', fmtInt(mg.savedDieselLitersYear) + ' L/ano economizados');
    setText('res-mg-annual-savings', fmtBrl(mg.annualDieselSavingsBrl) + '/ano');
    setText(
      'res-mg-lcoe-delta',
      'LCOE híbrido R$ ' + fmtInt(Math.round(mg.lcoeHybridBrlPerMwh)) + '/MWh vs. R$ ' +
      fmtInt(Math.round(mg.lcoeDiesel100BrlPerMwh)) + '/MWh'
    );
    setText('res-mg-co2-avoided', fmtDec(mg.co2AvoidedTonsYear, 1) + ' tCO₂/ano');
    setText(
      'res-mg-co2-sub',
      'Residual: ' + fmtDec(mg.residualCo2TonsYear, 1) + ' tCO₂/ano (2,68 kg/L)'
    );

    setText('res-mg-tbl-bess-diesel', '0 kWh (sem BESS)');
    setText(
      'res-mg-tbl-bess-hybrid',
      fmtDec(mg.requiredUsableKwh, 1) + ' kWh úteis / ' + fmtDec(mg.requiredNominalKwh, 1) + ' kWh nom. (' +
      fmtDec(mg.bessCoveragePct, 0) + '% no kit)'
    );
    setText('res-mg-tbl-liters-diesel', fmtInt(mg.baselineDieselLitersYear) + ' L/ano');
    setText('res-mg-tbl-liters-hybrid', fmtInt(mg.residualDieselLitersYear) + ' L/ano');
    setText('res-mg-tbl-disp-diesel', '0,0%');
    setText('res-mg-tbl-disp-hybrid', fmtDec(mg.dieselDisplacementPct, 1) + '% (-' + fmtInt(mg.savedDieselLitersYear) + ' L/ano)');
    setText('res-mg-tbl-fuel-diesel', fmtBrl(mg.baselineAnnualFuelBrl));
    setText('res-mg-tbl-fuel-hybrid', fmtBrl(mg.residualAnnualFuelBrl));
    setText('res-mg-tbl-sav-diesel', 'R$ 0');
    setText('res-mg-tbl-sav-hybrid', fmtBrl(mg.annualDieselSavingsBrl));
    setText('res-mg-tbl-lcoe-diesel', 'R$ ' + fmtInt(Math.round(mg.lcoeDiesel100BrlPerMwh)) + '/MWh');
    setText(
      'res-mg-tbl-lcoe-hybrid',
      'R$ ' + fmtInt(Math.round(mg.lcoeHybridBrlPerMwh)) + '/MWh (' +
      (mg.lcoeReductionPct >= 0 ? '-' : '+') + fmtDec(Math.abs(mg.lcoeReductionPct), 1) + '%)'
    );
    setText('res-mg-tbl-co2-diesel', fmtDec(mg.baselineCo2TonsYear, 1) + ' tCO₂/ano');
    setText(
      'res-mg-tbl-co2-hybrid',
      fmtDec(mg.residualCo2TonsYear, 1) + ' tCO₂/ano (-' + fmtDec(mg.co2AvoidedTonsYear, 1) + ' t)'
    );
  }

  function renderFinancingSection(sim) {
    const f = sim.financing;
    if (!f) return;
    const cf = sim.cashflow25y || {};
    const badgeEl = document.getElementById('res-fin-summary-badge');
    const balBadgeEl = document.getElementById('res-fin-balance-badge');
    const alertsEl = document.getElementById('res-fin-alerts');
    const resultsWrap = document.getElementById('res-fin-results');
    const inactiveNote = document.getElementById('res-fin-inactive-note');

    if (badgeEl) badgeEl.textContent = f.badgeText;

    if (!f.active) {
      if (resultsWrap) resultsWrap.classList.add('hidden');
      if (inactiveNote) inactiveNote.classList.remove('hidden');
      if (alertsEl) alertsEl.innerHTML = '';
      if (balBadgeEl) {
        balBadgeEl.className = 'sim-fin-status-badge';
        balBadgeEl.textContent = f.enabled ? 'Sem CAPEX para financiar' : 'Desativado';
      }
      return;
    }

    if (resultsWrap) resultsWrap.classList.remove('hidden');
    if (inactiveNote) inactiveNote.classList.add('hidden');

    if (balBadgeEl) {
      if (f.principalBrl <= 0) {
        balBadgeEl.className = 'sim-fin-status-badge is-ok';
        balBadgeEl.textContent = '✓ Entrada 100% (À vista)';
      } else if (f.selfSustaining) {
        balBadgeEl.className = 'sim-fin-status-badge is-ok';
        balBadgeEl.textContent = '✓ Autossustentável';
      } else {
        balBadgeEl.className = 'sim-fin-status-badge is-warn';
        balBadgeEl.textContent = '▲ Desembolso mensal';
      }
    }

    if (alertsEl) {
      alertsEl.innerHTML = '';
      (f.notes || []).forEach((msg) => {
        const div = document.createElement('div');
        div.className = 'sim-bess-alert info';
        div.textContent = `ℹ ${msg}`;
        alertsEl.appendChild(div);
      });
    }

    const instEl = document.getElementById('res-fin-installment');
    if (instEl) instEl.textContent = `${fmtBrl(f.firstInstallmentBrl)}/mês`;
    const instDetEl = document.getElementById('res-fin-installment-detail');
    if (instDetEl) {
      instDetEl.textContent = f.principalBrl <= 0
        ? 'Sem parcelas (principal R$ 0)'
        : (f.system === 'sac'
          ? `Média ${fmtBrl(f.avgInstallmentBrl)} · Última ${fmtBrl(f.lastInstallmentBrl)}`
          : `${f.termMonths}x fixas · Principal ${fmtBrl(f.principalBrl)}`);
    }

    const balEl = document.getElementById('res-fin-monthly-balance');
    if (balEl) {
      const sign = f.monthlyBalanceYear1 >= 0 ? '+' : '';
      balEl.textContent = `${sign}${fmtBrl(f.monthlyBalanceYear1)}/mês`;
    }
    const savDetEl = document.getElementById('res-fin-savings-detail');
    if (savDetEl) savDetEl.textContent = `Economia Ano 1: ${fmtBrl(f.monthlyNetSavingsYear1)}/mês`;

    const npvEl = document.getElementById('res-fin-npv');
    if (npvEl) npvEl.textContent = fmtBrl(f.npv25yBrl);
    const pbDetEl = document.getElementById('res-fin-payback-detail');
    const finPbStr = f.nominalPaybackYears !== null ? `${fmtDec(f.nominalPaybackYears, 1)} anos` : '> 25 anos';
    if (pbDetEl) pbDetEl.textContent = `Payback nominal: ${finPbStr}`;

    const totEl = document.getElementById('res-fin-total-paid');
    if (totEl) totEl.textContent = fmtBrl(f.totalPaidBrl);
    const intDetEl = document.getElementById('res-fin-interest-detail');
    if (intDetEl) intDetEl.textContent = `Juros totais: ${fmtBrl(f.totalInterestBrl)} · Entrada ${fmtBrl(f.downPaymentBrl)}`;

    const cashPbStr = cf.nominalPaybackYears !== null && cf.nominalPaybackYears !== undefined
      ? `${fmtDec(cf.nominalPaybackYears, 1)} anos`
      : '> 25 anos';
    const setTxt = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    setTxt('res-fin-cmp-cash-upfront', fmtBrl(sim.totalCostBrl));
    setTxt('res-fin-cmp-fin-upfront', `${fmtBrl(f.downPaymentBrl)} (${fmtDec(f.downPct, 0)}%)`);
    setTxt('res-fin-cmp-cash-monthly', `+${fmtBrl(f.monthlyNetSavingsYear1)}/mês (sem parcela)`);
    setTxt('res-fin-cmp-fin-monthly', `${fmtBrl(f.firstInstallmentBrl)} vs ${fmtBrl(f.monthlyNetSavingsYear1)}/mês`);
    setTxt('res-fin-cmp-cash-total', fmtBrl(sim.totalCostBrl));
    setTxt('res-fin-cmp-fin-total', `${fmtBrl(f.totalPaidBrl)} (+${fmtBrl(f.totalInterestBrl)} juros)`);
    setTxt('res-fin-cmp-cash-payback', cashPbStr);
    setTxt('res-fin-cmp-fin-payback', finPbStr);
    setTxt('res-fin-cmp-cash-npv', fmtBrl(cf.npv25yBrl || 0));
    setTxt('res-fin-cmp-fin-npv', fmtBrl(f.npv25yBrl));
    const cashIrrStr = (cf.irrPct !== null && cf.irrPct !== undefined && Number.isFinite(cf.irrPct))
      ? `${fmtDec(cf.irrPct, 1)}% a.a.`
      : 'N/A';
    const finIrrStr = (f.financedIrrPct !== null && f.financedIrrPct !== undefined && Number.isFinite(f.financedIrrPct))
      ? `${fmtDec(f.financedIrrPct, 1)}% a.a.`
      : (f.noInitialOutlay ? 'Sem desembolso inicial' : 'N/A');
    setTxt('res-fin-cmp-cash-irr', cashIrrStr);
    setTxt('res-fin-cmp-fin-irr', finIrrStr);
  }


  function renderCircularSection(sim) {
    const circ = sim && sim.circularEconomy;
    if (!circ) return;

    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };

    const fmtSignedBrl = (val) => {
      const n = Number.isFinite(val) ? val : 0;
      if (n > 0) return '+' + fmtBrl(n);
      if (n < 0) return '-' + fmtBrl(Math.abs(n));
      return fmtBrl(0);
    };

    const pbText = (circ.repowerPaybackYears !== null && Number.isFinite(circ.repowerPaybackYears))
      ? (fmtDec(circ.repowerPaybackYears, 1) + ' anos')
      : '—';
    const incPbText = (circ.incrementalPaybackYears !== null && Number.isFinite(circ.incrementalPaybackYears))
      ? (fmtDec(circ.incrementalPaybackYears, 1) + ' anos')
      : '—';

    setTxt(
      'res-circ-summary-badge',
      fmtInt(Math.round(circ.totalMassKg)) + ' kg (' + fmtDec(circ.recoverableSharePct, 1) +
      '% recuperável) · Repowering ' + pbText
    );

    setTxt('res-circ-total-mass', fmtInt(Math.round(circ.totalMassKg)) + ' kg (' + fmtDec(circ.totalMassTonnes, 2) + ' t)');
    setTxt(
      'res-circ-total-mass-sub',
      circ.moduleCount + ' módulos × ' + fmtDec(circ.moduleWeightKg, 1) + ' kg/módulo (' + fmtDec(circ.kwp, 2) + ' kWp)'
    );

    setTxt(
      'res-circ-recoverable-mass',
      fmtInt(Math.round(circ.recoverableMassKg)) + ' kg (' + fmtDec(circ.recoverableSharePct, 1) + '%)'
    );
    setTxt(
      'res-circ-recoverable-sub',
      fmtDec(circ.recoverableMassTonnes, 2) + ' t recuperáveis · ' + fmtInt(Math.round(circ.nonRecoverableMassKg)) + ' kg fração não recuperável'
    );

    setTxt('res-circ-eol-balance', fmtSignedBrl(circ.netEndOfLifeBalanceBrl));
    setTxt(
      'res-circ-eol-sub',
      'Valor residual ' + fmtBrl(circ.residualValueBrl) + ' − Reciclagem ' + fmtBrl(circ.recyclingCostBrl)
    );

    setTxt('res-circ-repower-capex', fmtBrl(circ.repowerCapexBrl));
    setTxt(
      'res-circ-repower-payback',
      'Payback simples: ' + pbText + ' · Incremental: ' + incPbText
    );

    const recNote = document.getElementById('res-circ-rec-note');
    if (recNote) {
      while (recNote.firstChild) recNote.removeChild(recNote.firstChild);
      const strong = document.createElement('strong');
      strong.textContent = circ.recommendation.headline + ': ';
      recNote.appendChild(strong);
      recNote.appendChild(document.createTextNode(circ.recommendation.detail));
    }

    const matBody = document.getElementById('res-circ-materials-body');
    if (matBody) {
      while (matBody.firstChild) matBody.removeChild(matBody.firstChild);
      const appendMatRow = (label, share, mass, price, value, isTotal) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.scope = 'row';
        th.textContent = label;
        if (isTotal) th.style.fontWeight = '700';
        tr.appendChild(th);
        [share, mass, price, value].forEach((cellVal) => {
          const td = document.createElement('td');
          td.textContent = cellVal;
          if (isTotal) td.style.fontWeight = '700';
          tr.appendChild(td);
        });
        matBody.appendChild(tr);
      };

      circ.materials.forEach((m) => {
        appendMatRow(
          m.name,
          fmtDec(m.sharePct, 1) + '%',
          fmtDec(m.massKg, 2) + ' kg',
          fmtBrl(m.refPriceBrlPerKg) + '/kg',
          fmtBrl(m.residualValueBrl),
          false
        );
      });
      appendMatRow(
        'Total Recuperável',
        fmtDec(circ.recoverableSharePct, 1) + '%',
        fmtDec(circ.recoverableMassKg, 2) + ' kg',
        '—',
        fmtBrl(circ.residualValueBrl),
        true
      );
    }

    const repBody = document.getElementById('res-circ-repower-body');
    if (repBody) {
      while (repBody.firstChild) repBody.removeChild(repBody.firstChild);
      const repRows = [
        {
          label: 'Investimento no Ano 25 (CAPEX líquido c/ fim de vida)',
          degraded: fmtBrl(0),
          repower: fmtBrl(circ.repowerCapexBrl),
          diff: fmtSignedBrl(circ.repowerCapexBrl)
        },
        {
          label: 'Economia de BOS reutilizado (' + circ.bosReusePct + '% estrutura/civil/rede)',
          degraded: fmtBrl(0),
          repower: fmtBrl(circ.bosSavingsBrl),
          diff: fmtSignedBrl(circ.bosSavingsBrl)
        },
        {
          label: 'Geração anual estimada (kWh/ano)',
          degraded: fmtInt(Math.round(circ.degradedAnnualKwh)) + ' kWh',
          repower: fmtInt(Math.round(circ.repowerAnnualKwh)) + ' kWh',
          diff: (circ.deltaAnnualKwh >= 0 ? '+' : '') + fmtInt(Math.round(circ.deltaAnnualKwh)) + ' kWh'
        },
        {
          label: 'Economia anual estimada (R$/ano — moeda real Ano 1)',
          degraded: fmtBrl(circ.degradedAnnualSavingsBrl),
          repower: fmtBrl(circ.repowerAnnualSavingsBrl),
          diff: fmtSignedBrl(circ.deltaAnnualSavingsBrl)
        },
        {
          label: 'Payback simples do Repowering',
          degraded: '—',
          repower: pbText,
          diff: 'Incremental: ' + incPbText
        }
      ];
      repRows.forEach((r) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.scope = 'row';
        th.textContent = r.label;
        tr.appendChild(th);
        [r.degraded, r.repower, r.diff].forEach((val) => {
          const td = document.createElement('td');
          td.textContent = val;
          tr.appendChild(td);
        });
        repBody.appendChild(tr);
      });
    }

    setTxt(
      'res-circ-footnote',
      'Referências: PNRS (Lei 12.305/2010 — logística reversa de equipamentos eletroeletrônicos) e IRENA / IEA-PVPS Task 12 (composição média de módulos c-Si: ~76% vidro, ~10% alumínio, ~3% silício, ~1% cobre, ~0,1% prata). Preços de sucata e custo de reciclagem são referências de mercado editáveis; geração degradada usa fator de ' +
      fmtDec(circ.year25DegradationFactor * 100, 1) + '% no Ano 25 (' + fmtDec(circ.annualDegradationPct, 2) + '%/ano).'
    );
  }

  function renderFleetSection(sim) {
    const bench = (typeof window !== 'undefined' && (window.RenewHubBenchmarks || window.RENEWHUB_BENCHMARKS)) || null;
    const gridCo2Live = (bench && typeof bench.getBrazilCo2Factor === 'function')
      ? Number(bench.getBrazilCo2Factor('inventory'))
      : NaN;
    const solarKwp = sim ? (Number(sim.solarKwp) || 0) : 0;
    const solarKwh = sim ? (Number(sim.solarAnnualKwh || sim.totalAnnualKwh) || 0) : 0;
    const totalCapex = sim ? (Number(sim.totalCostBrl) || 0) : 0;
    const tariffVal = (tariffInput && tariffInput.value !== '' && Number.isFinite(Number(tariffInput.value)))
      ? Number(tariffInput.value)
      : FLEET_DEFAULTS.tariffBrlPerKwh;

    const fleet = (sim && sim.evFleetSolar) || computeEvFleetSolarCharging({
      vehicles: (fleetVehiclesInput && fleetVehiclesInput.value !== '') ? Number(fleetVehiclesInput.value) : FLEET_DEFAULTS.vehicles,
      kmPerDay: (fleetKmDayInput && fleetKmDayInput.value !== '') ? Number(fleetKmDayInput.value) : FLEET_DEFAULTS.kmPerDay,
      daysPerMonth: (fleetDaysMonthInput && fleetDaysMonthInput.value !== '') ? Number(fleetDaysMonthInput.value) : FLEET_DEFAULTS.daysPerMonth,
      iceKmPerLiter: (fleetIceKmlInput && fleetIceKmlInput.value !== '') ? Number(fleetIceKmlInput.value) : FLEET_DEFAULTS.iceKmPerLiter,
      fuelPriceBrlPerLiter: (fleetFuelPriceInput && fleetFuelPriceInput.value !== '') ? Number(fleetFuelPriceInput.value) : FLEET_DEFAULTS.fuelPriceBrlPerLiter,
      evKwhPer100Km: (fleetEvKwh100Input && fleetEvKwh100Input.value !== '') ? Number(fleetEvKwh100Input.value) : FLEET_DEFAULTS.evKwhPer100Km,
      solarChargePct: (fleetSolarPctInput && fleetSolarPctInput.value !== '') ? Number(fleetSolarPctInput.value) : FLEET_DEFAULTS.solarChargePct,
      chargerCapexPerVehicleBrl: (fleetChargerCapexInput && fleetChargerCapexInput.value !== '') ? Number(fleetChargerCapexInput.value) : FLEET_DEFAULTS.chargerCapexPerVehicleBrl,
      specificYieldKwhPerKwpYear: (solarKwp > 0 && solarKwh > 0) ? (solarKwh / solarKwp) : FLEET_DEFAULTS.specificYieldKwhPerKwpYear,
      capexPerKwpBrl: (solarKwp > 0 && totalCapex > 0) ? (totalCapex / solarKwp) : FLEET_DEFAULTS.capexPerKwpBrl,
      tariffBrlPerKwh: tariffVal,
      gridCo2KgPerKwh: (Number.isFinite(gridCo2Live) && gridCo2Live >= 0)
        ? gridCo2Live
        : (sim && sim.co2InventoryFactorKgPerKwh != null ? Number(sim.co2InventoryFactorKgPerKwh) : FLEET_DEFAULTS.gridCo2KgPerKwh)
    });

    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };
    const fmtSignedBrl = (v) => (v >= 0 ? '+' : '-') + fmtBrl(Math.abs(v));
    const pbText = (fleet.incrementalPaybackYears !== null && Number.isFinite(fleet.incrementalPaybackYears))
      ? (fmtDec(fleet.incrementalPaybackYears, 1) + ' anos')
      : (fleet.annualNetSavingsBrl <= 0 ? 'Sem retorno' : 'Imediato');

    setTxt(
      'res-fleet-summary-badge',
      '+' + fmtDec(fleet.additionalKwp, 2) + ' kWp · ' + fmtBrl(fleet.annualNetSavingsBrl) + '/ano · Payback ' + pbText
    );
    setTxt('res-fleet-kwp', '+' + fmtDec(fleet.additionalKwp, 2) + ' kWp');
    setTxt(
      'res-fleet-kwp-sub',
      fmtInt(Math.round(fleet.annualSolarKwh)) + ' kWh/ano solar (' + fmtInt(Math.round(fleet.solarChargePct)) + '% da frota)'
    );
    setTxt('res-fleet-savings', fmtSignedBrl(fleet.annualNetSavingsBrl) + '/ano');
    setTxt(
      'res-fleet-savings-sub',
      'Combustível ' + fmtBrl(fleet.annualFuelCostBrl) + ' − Rede ' + fmtBrl(fleet.annualGridChargeCostBrl)
    );
    setTxt('res-fleet-payback', pbText);
    setTxt(
      'res-fleet-payback-sub',
      'CAPEX incremental ' + fmtBrl(fleet.incrementalTotalCapexBrl) + ' (sem CAPEX dos veículos)'
    );
    setTxt('res-fleet-co2', fmtDec(fleet.netTco2AvoidedYear, 2) + ' tCO₂/ano');
    setTxt(
      'res-fleet-co2-sub',
      'Fóssil ' + fmtDec(fleet.fossilTco2AvoidedYear, 2) + ' − Rede ' + fmtDec(fleet.gridChargeTco2Year, 2) + ' tCO₂/ano'
    );

    const recText = fleet.annualNetSavingsBrl > 0
      ? ('A frota de ' + fmtInt(fleet.vehicles) + ' veículo(s) gera economia líquida estimada de ' + fmtBrl(fleet.annualNetSavingsBrl) +
        '/ano frente ao combustível fóssil, com payback incremental de ' + pbText +
        ' sobre ' + fmtBrl(fleet.incrementalTotalCapexBrl) + ' (FV adicional + carregadores; não inclui CAPEX dos veículos elétricos).')
      : ('Com os parâmetros atuais, o custo da recarga na rede (' + fmtBrl(fleet.annualGridChargeCostBrl) +
        '/ano) supera ou empata o gasto com combustível (' + fmtBrl(fleet.annualFuelCostBrl) +
        '/ano). Aumente a parcela de recarga solar diurna para viabilizar retorno sobre o CAPEX incremental (sem CAPEX dos veículos).');
    setTxt('res-fleet-rec-note', recText);

    const tbody = document.getElementById('res-fleet-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const rows = [
        {
          label: 'Quilometragem anual da frota & litros evitados',
          value: fmtInt(Math.round(fleet.annualKmTotal)) + ' km/ano · ' + fmtInt(Math.round(fleet.annualLitersReplaced)) + ' L/ano',
          detail: fmtInt(fleet.vehicles) + ' veíc. × ' + fmtDec(fleet.kmPerDay, 0) + ' km/dia × ' + fmtInt(fleet.daysPerMonth) + ' dias/mês (' + fmtDec(fleet.iceKmPerLiter, 1) + ' km/L)'
        },
        {
          label: 'Demanda elétrica total da frota EV',
          value: fmtInt(Math.round(fleet.annualEvKwhTotal)) + ' kWh/ano',
          detail: fmtDec(fleet.evKwhPer100Km, 1) + ' kWh/100 km (incl. perdas de recarga)'
        },
        {
          label: 'Recarga solar diurna vs. recarga na rede',
          value: fmtInt(Math.round(fleet.annualSolarKwh)) + ' kWh solar · ' + fmtInt(Math.round(fleet.annualGridKwh)) + ' kWh rede',
          detail: fmtInt(Math.round(fleet.solarChargePct)) + '% solar (+' + fmtDec(fleet.additionalKwp, 2) + ' kWp a ' + fmtInt(Math.round(fleet.specificYieldKwhPerKwpYear)) + ' kWh/kWp·ano) · ' + fmtInt(Math.round(100 - fleet.solarChargePct)) + '% rede'
        },
        {
          label: 'Custo anual evitado de combustível vs. recarga na rede',
          value: fmtBrl(fleet.annualFuelCostBrl) + ' − ' + fmtBrl(fleet.annualGridChargeCostBrl) + ' = ' + fmtSignedBrl(fleet.annualNetSavingsBrl) + '/ano',
          detail: 'Combustível ' + fmtBrl(fleet.fuelPriceBrlPerLiter) + '/L (ref. ANP) · Tarifa rede ' + fmtBrl(fleet.tariffBrlPerKwh) + '/kWh'
        },
        {
          label: 'CAPEX incremental (FV adicional + carregadores)',
          value: fmtBrl(fleet.incrementalTotalCapexBrl),
          detail: 'FV ' + fmtBrl(fleet.incrementalSolarCapexBrl) + ' (' + fmtBrl(fleet.capexPerKwpBrl) + '/kWp) + Carregadores ' + fmtBrl(fleet.chargersCapexBrl) + ' (exclui CAPEX dos veículos)'
        },
        {
          label: 'Emissões fósseis evitadas (combustível substituído)',
          value: fmtDec(fleet.fossilTco2AvoidedYear, 2) + ' tCO₂/ano',
          detail: 'Fator ref. ' + fmtDec(fleet.fuelCo2KgPerLiter, 2) + ' kg CO₂/L (IPCC / EPE)'
        },
        {
          label: 'Emissões da parcela recarregada na rede elétrica',
          value: fmtDec(fleet.gridChargeTco2Year, 2) + ' tCO₂/ano',
          detail: 'Fator médio SIN ' + fmtDec(fleet.gridCo2KgPerKwh, 4) + ' kg CO₂e/kWh (MCTI/SIRENE)'
        },
        {
          label: 'Saldo líquido de emissões evitadas (Fóssil − Rede)',
          value: fmtDec(fleet.netTco2AvoidedYear, 2) + ' tCO₂/ano',
          detail: 'Payback incremental (somente solar + recarga, sem veículos): ' + pbText
        }
      ];
      rows.forEach((r) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.scope = 'row';
        th.textContent = r.label;
        tr.appendChild(th);
        const tdVal = document.createElement('td');
        tdVal.textContent = r.value;
        tr.appendChild(tdVal);
        const tdDet = document.createElement('td');
        tdDet.textContent = r.detail;
        tr.appendChild(tdDet);
        tbody.appendChild(tr);
      });
    }

    setTxt(
      'res-fleet-footnote',
      'Nota metodológica (EPE / ANP / IPCC / MCTI-SIRENE): ' + fleet.paybackScopeNote +
      ' Fator de emissão fóssil de referência: ' + fmtDec(fleet.fuelCo2KgPerLiter, 2) +
      ' kg CO₂/L (gasolina C / diesel comercial médio); fator da rede elétrica: ' +
      fmtDec(fleet.gridCo2KgPerKwh, 4) + ' kg CO₂e/kWh (SIN).'
    );
  }

  function renderPeakShavingSection(sim) {
    const ps = (sim && sim.peakShavingBess) || computePeakShavingBess({
      peakKw: (psPeakKwInput && psPeakKwInput.value !== '') ? Number(psPeakKwInput.value) : PEAKSHAVING_DEFAULTS.peakKw,
      shavePct: (psShavePctInput && psShavePctInput.value !== '') ? Number(psShavePctInput.value) : PEAKSHAVING_DEFAULTS.shavePct,
      peakHours: (psPeakHoursInput && psPeakHoursInput.value !== '') ? Number(psPeakHoursInput.value) : PEAKSHAVING_DEFAULTS.peakHours,
      demandTariffBrlPerKwMonth: (psDemandTariffInput && psDemandTariffInput.value !== '') ? Number(psDemandTariffInput.value) : PEAKSHAVING_DEFAULTS.demandTariffBrlPerKwMonth,
      spreadBrlPerKwh: (psSpreadInput && psSpreadInput.value !== '') ? Number(psSpreadInput.value) : PEAKSHAVING_DEFAULTS.spreadBrlPerKwh,
      bessCapexPerKwhBrl: (psBessCapexInput && psBessCapexInput.value !== '') ? Number(psBessCapexInput.value) : PEAKSHAVING_DEFAULTS.bessCapexPerKwhBrl,
      wacc: (sim && sim.cashflow25y && Number.isFinite(Number(sim.cashflow25y.waccPct))) ? (Number(sim.cashflow25y.waccPct) / 100) : PEAKSHAVING_DEFAULTS.wacc,
      tariffEscalationPct: (sim && sim.cashflow25y && Number.isFinite(Number(sim.cashflow25y.tariffEscalationPct))) ? Number(sim.cashflow25y.tariffEscalationPct) : PEAKSHAVING_DEFAULTS.tariffEscalationPct
    });

    const setTxt = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    const fmtSignedBrl = (v) => (v >= 0 ? '' : '-') + fmtBrl(Math.abs(v));
    const fmtPlusMinusBrl = (v) => (v >= 0 ? '+' : '-') + fmtBrl(Math.abs(v));
    const pbText = (ps.simplePaybackYears !== null && Number.isFinite(ps.simplePaybackYears))
      ? (fmtDec(ps.simplePaybackYears, 1) + ' anos')
      : 'Sem retorno';

    setTxt(
      'res-ps-summary-badge',
      '-' + fmtDec(ps.shaveKw, 1) + ' kW · BESS ' + fmtDec(ps.nominalKwh, 1) + ' kWh · Payback ' + pbText
    );
    setTxt(
      'res-ps-shave-kw-hint',
      '= ' + fmtDec(ps.shaveKw, 1) + ' kW cortados (' + fmtDec(ps.shavePct, 0) + '% de ' + fmtDec(ps.peakKw, 0) + ' kW)'
    );

    setTxt('res-ps-bess-kwh', fmtDec(ps.usefulKwh, 1) + ' / ' + fmtDec(ps.nominalKwh, 1) + ' kWh');
    setTxt(
      'res-ps-bess-kwh-sub',
      'Útil (' + fmtDec(ps.peakHours, 1) + ' h) · Nominal com DoD ' + fmtInt(Math.round(ps.dod * 100)) + '%'
    );

    setTxt('res-ps-inverter-kw', fmtDec(ps.minInverterKw, 1) + ' kW');
    setTxt(
      'res-ps-inverter-kw-sub',
      'Potência ativa PCS p/ corte de ' + fmtDec(ps.shavePct, 0) + '% do pico (' + fmtDec(ps.peakKw, 0) + ' kW)'
    );

    setTxt('res-ps-savings', fmtSignedBrl(ps.annualNetSavingsYear1Brl) + '/ano');
    setTxt(
      'res-ps-savings-sub',
      'Demanda ' + fmtBrl(ps.annualDemandSavingsBrl) + ' + Arbitragem ' + fmtBrl(ps.annualArbitrageSavingsBrl) + ' − O&M ' + fmtBrl(ps.annualOmCostBrl)
    );

    setTxt('res-ps-payback-npv', pbText + ' · VPL ' + fmtPlusMinusBrl(ps.npv10yBrl));
    setTxt(
      'res-ps-payback-npv-sub',
      'CAPEX ' + fmtBrl(ps.bessCapexBrl) + ' · WACC ' + fmtDec(ps.wacc * 100, 1) + '% a.a. (' + fmtInt(ps.years) + ' anos)'
    );

    setTxt(
      'res-ps-rec-note',
      ps.recommendation.headline + ': ' + ps.recommendation.detail
    );

    const tbody = document.getElementById('res-ps-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const rows = [
        {
          label: 'Meta de Corte de Demanda',
          value: fmtDec(ps.shaveKw, 1) + ' kW (' + fmtDec(ps.shavePct, 1) + '%)',
          detail: 'Pico original ' + fmtDec(ps.peakKw, 1) + ' kW → pico residual ' + fmtDec(ps.peakKw - ps.shaveKw, 1) + ' kW'
        },
        {
          label: 'BESS Útil vs. Nominal (DoD ' + fmtInt(Math.round(ps.dod * 100)) + '%)',
          value: fmtDec(ps.usefulKwh, 1) + ' kWh útil · ' + fmtDec(ps.nominalKwh, 1) + ' kWh nominal',
          detail: 'Janela de ponta ' + fmtDec(ps.peakHours, 1) + ' h/dia útil · Nominal = Útil / ' + fmtDec(ps.dod, 2)
        },
        {
          label: 'Potência Mínima do Inversor (PCS)',
          value: fmtDec(ps.minInverterKw, 1) + ' kW',
          detail: 'Dimensionado para sustentar 100% da meta de corte de demanda na ponta'
        },
        {
          label: 'CAPEX BESS Estimado',
          value: fmtBrl(ps.bessCapexBrl),
          detail: fmtBrl(ps.bessCapexPerKwhBrl) + '/kWh nominal (BESS LFP comercial instalado)'
        },
        {
          label: 'Economia Anual — Demanda Ponta',
          value: fmtBrl(ps.annualDemandSavingsBrl) + '/ano',
          detail: fmtDec(ps.shaveKw, 1) + ' kW × ' + fmtBrl(ps.demandTariffBrlPerKwMonth) + '/kW·mês × 12 meses'
        },
        {
          label: 'Economia Anual — Arbitragem (η ' + fmtInt(Math.round(ps.roundTripEff * 100)) + '%)',
          value: fmtBrl(ps.annualArbitrageSavingsBrl) + '/ano',
          detail: fmtInt(Math.round(ps.annualArbitrageKwh)) + ' kWh/ano (' + fmtInt(ps.businessDaysPerMonth) + ' dias úteis/mês) × ' + fmtBrl(ps.spreadBrlPerKwh) + '/kWh × ' + fmtDec(ps.roundTripEff, 2)
        },
        {
          label: 'O&M Anual do BESS (' + fmtDec(ps.annualBessOmPct, 1) + '%/ano)',
          value: '-' + fmtBrl(ps.annualOmCostBrl) + '/ano',
          detail: 'Manutenção preventiva, monitoramento BMS/EMS e seguro operacional'
        },
        {
          label: 'Economia Líquida (Ano 1)',
          value: fmtSignedBrl(ps.annualNetSavingsYear1Brl) + '/ano',
          detail: 'Economia bruta ' + fmtBrl(ps.annualGrossSavingsBrl) + '/ano descontado O&M anual'
        },
        {
          label: 'Payback Simples',
          value: pbText,
          detail: 'CAPEX BESS / Economia Líquida Ano 1 (sem incentivos ou receitas ancilares)'
        },
        {
          label: 'VPL ' + fmtInt(ps.years) + ' anos',
          value: fmtPlusMinusBrl(ps.npv10yBrl),
          detail: 'WACC ' + fmtDec(ps.wacc * 100, 1) + '% a.a. · Reajuste tarifário ' + fmtDec(ps.tariffEscalationPct, 1) + '%/ano · Degradação arbitragem ' + fmtDec(ps.annualBessDegPct, 1) + '%/ano'
        }
      ];
      rows.forEach((r) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        th.textContent = r.label;
        tr.appendChild(th);
        const tdVal = document.createElement('td');
        tdVal.textContent = r.value;
        tr.appendChild(tdVal);
        const tdDet = document.createElement('td');
        tdDet.textContent = r.detail;
        tr.appendChild(tdDet);
        tbody.appendChild(tr);
      });
    }

    setTxt(
      'res-ps-footnote',
      'Nota metodológica (Grupo A / BESS LFP): DoD de ' + fmtInt(Math.round(ps.dod * 100)) +
      '%, eficiência round-trip de ' + fmtInt(Math.round(ps.roundTripEff * 100)) +
      '%, ' + fmtInt(ps.businessDaysPerMonth) + ' dias úteis/mês, O&M de ' + fmtDec(ps.annualBessOmPct, 1) +
      '%/ano do CAPEX e degradação de capacidade de ' + fmtDec(ps.annualBessDegPct, 1) +
      '%/ano sobre a parcela de arbitragem energética (margem nominal preserva o corte de demanda em 10 anos).'
    );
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

  function renderCommunitySection(sim) {
    const bench = typeof window !== 'undefined' ? window.RenewHubBenchmarks : null;
    const avoidedLive = (bench && typeof bench.getBrazilCo2Factor === 'function')
      ? Number(bench.getBrazilCo2Factor('avoided'))
      : COMMUNITY_DEFAULTS.avoidedCo2KgPerKwh;
    const inventoryLive = (bench && typeof bench.getBrazilCo2Factor === 'function')
      ? Number(bench.getBrazilCo2Factor('inventory'))
      : COMMUNITY_DEFAULTS.inventoryCo2KgPerKwh;
    const comm = (sim && sim.communitySolarImpact) || computeCommunitySolarImpact({
      annualKwh: sim ? sim.totalAnnualKwh : 0,
      totalCapex: sim ? sim.totalCostBrl : 0,
      tariffBrlPerKwh: sim ? sim.tariff : 0,
      unitMonthlyKwh: (commUnitKwhInput && commUnitKwhInput.value !== '') ? Number(commUnitKwhInput.value) : COMMUNITY_DEFAULTS.unitMonthlyKwh,
      communitySharePct: (commSharePctInput && commSharePctInput.value !== '') ? Number(commSharePctInput.value) : COMMUNITY_DEFAULTS.communitySharePct,
      sponsors: (commSponsorsInput && commSponsorsInput.value !== '') ? Number(commSponsorsInput.value) : COMMUNITY_DEFAULTS.sponsors,
      avoidedCo2KgPerKwh: Number.isFinite(avoidedLive) ? avoidedLive : COMMUNITY_DEFAULTS.avoidedCo2KgPerKwh,
      inventoryCo2KgPerKwh: Number.isFinite(inventoryLive) ? inventoryLive : COMMUNITY_DEFAULTS.inventoryCo2KgPerKwh
    });

    const setTxt = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    const capexBenefText = comm.capexPerBeneficiaryBrl !== null
      ? fmtBrl(comm.capexPerBeneficiaryBrl)
      : '—';

    setTxt(
      'res-comm-summary-badge',
      fmtInt(comm.beneficiaryUnitsServed) + ' famílias · ' + fmtBrl(comm.monthlySavingsPerUnitBrl) + '/mês · ' + fmtDec(comm.avoidedTco2Year, 2) + ' tCO₂/ano'
    );

    setTxt('res-comm-units', fmtInt(comm.beneficiaryUnitsServed) + ' famílias');
    setTxt(
      'res-comm-units-sub',
      fmtDec(comm.beneficiaryUnitsExact, 2) + ' unid. equiv. a ' + fmtInt(comm.unitMonthlyKwh) + ' kWh/mês (' + fmtInt(Math.round(comm.communitySharePct)) + '% da usina)'
    );

    setTxt('res-comm-savings-unit', fmtBrl(comm.monthlySavingsPerUnitBrl) + '/mês');
    setTxt(
      'res-comm-savings-unit-sub',
      fmtBrl(comm.annualSavingsPerUnitBrl) + '/ano por família · Total ' + fmtBrl(comm.totalCommunityAnnualSavingsBrl) + '/ano'
    );

    setTxt('res-comm-capex-sponsor', capexBenefText + ' / fam.');
    setTxt(
      'res-comm-capex-sponsor-sub',
      'Cota (' + fmtInt(comm.sponsors) + ' cotistas): ' + fmtBrl(comm.capexPerSponsorBrl) + ' (' + fmtInt(Math.round(comm.annualKwhPerSponsor)) + ' kWh/ano)'
    );

    setTxt('res-comm-co2', fmtDec(comm.avoidedTco2Year, 2) + ' tCO₂/ano');
    setTxt(
      'res-comm-co2-sub',
      'Margem SIN (' + fmtDec(comm.avoidedCo2KgPerKwh, 4) + ') · Inventário ' + fmtDec(comm.inventoryTco2Year, 2) + ' tCO₂/ano'
    );

    const tbody = document.getElementById('res-comm-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const rows = [
        {
          label: 'Geração Destinada à Comunidade',
          value: fmtInt(Math.round(comm.communityMonthlyKwh)) + ' kWh/mês · ' + fmtInt(Math.round(comm.communityAnnualKwh)) + ' kWh/ano',
          detail: fmtInt(Math.round(comm.communitySharePct)) + '% da geração anual total (' + fmtInt(Math.round(comm.annualKwh)) + ' kWh/ano)'
        },
        {
          label: 'Famílias / Salas Atendidas',
          value: fmtInt(comm.beneficiaryUnitsServed) + ' inteiras (' + fmtDec(comm.beneficiaryUnitsExact, 2) + ' equiv.)',
          detail: 'Consumo médio de referência: ' + fmtInt(comm.unitMonthlyKwh) + ' kWh/mês por unidade beneficiada'
        },
        {
          label: 'Economia Mensal / Anual por Família',
          value: fmtBrl(comm.monthlySavingsPerUnitBrl) + '/mês · ' + fmtBrl(comm.annualSavingsPerUnitBrl) + '/ano',
          detail: 'Tarifa de referência ' + fmtBrl(comm.tariffBrlPerKwh) + '/kWh (antes de ajustes da TSEE B1)'
        },
        {
          label: 'Economia Comunitária Total',
          value: fmtBrl(comm.totalCommunityAnnualSavingsBrl) + '/ano',
          detail: 'Valor anual bruto dos créditos compensáveis pela comunidade (Lei 14.300/2022)'
        },
        {
          label: 'CAPEX Alocado & CAPEX por Beneficiário',
          value: fmtBrl(comm.communityCapexAllocatedBrl) + ' · ' + capexBenefText + '/família',
          detail: comm.beneficiaryUnitsServed > 0
            ? (fmtInt(Math.round(comm.communitySharePct)) + '% do CAPEX total dividido por ' + fmtInt(comm.beneficiaryUnitsServed) + ' famílias inteiras')
            : 'Menos de 1 família inteira atendida na parcela selecionada'
        },
        {
          label: 'Cota por Cotista / Patrocinador (' + fmtInt(comm.sponsors) + ')',
          value: fmtBrl(comm.capexPerSponsorBrl) + ' · ' + fmtInt(Math.round(comm.annualKwhPerSponsor)) + ' kWh/ano',
          detail: 'Rateio igualitário do CAPEX comunitário e da geração anual entre ' + fmtInt(comm.sponsors) + ' cotistas'
        },
        {
          label: 'Emissões Evitadas vs. Inventário (SIN)',
          value: fmtDec(comm.avoidedTco2Year, 2) + ' tCO₂/ano evitadas · ' + fmtDec(comm.inventoryTco2Year, 2) + ' tCO₂/ano inventário',
          detail: 'MCTI/SIRENE 2025: Margem ' + fmtDec(comm.avoidedCo2KgPerKwh, 4) + ' kg/kWh vs. Inventário Escopo 2 ' + fmtDec(comm.inventoryCo2KgPerKwh, 4) + ' kg/kWh'
        }
      ];
      rows.forEach((r) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        th.textContent = r.label;
        const tdVal = document.createElement('td');
        tdVal.textContent = r.value;
        const tdDet = document.createElement('td');
        tdDet.textContent = r.detail;
        tr.appendChild(th);
        tr.appendChild(tdVal);
        tr.appendChild(tdDet);
        tbody.appendChild(tr);
      });
    }

    setTxt(
      'res-comm-footnote',
      'Modelagem determinística para projetos de Geração Compartilhada (cooperativas, consórcios, associações e escolas — Lei 14.300/2022). Não substitui estatuto social, cadastro de unidades consumidoras na distribuidora nem verificação de enquadramento na TSEE B1 (Lei 12.212/2010).'
    );
  }

  function renderPpaSection(sim) {
    if (!sim) return;
    const ppaTariffInput = document.getElementById('sim-ppa-tariff');
    const ppaTermInput = document.getElementById('sim-ppa-term');
    const ppaEscalationInput = document.getElementById('sim-ppa-escalation');
    const ppaTransferInput = document.getElementById('sim-ppa-transfer');
    const ppa = computeCorporatePpaVsCapex({
      ownCashflow: sim.cashflow25y,
      ppaTariffBrlPerMwh: (ppaTariffInput && ppaTariffInput.value !== '') ? Number(ppaTariffInput.value) : PPA_DEFAULTS.ppaTariffBrlPerMwh,
      termYears: (ppaTermInput && ppaTermInput.value !== '') ? Number(ppaTermInput.value) : PPA_DEFAULTS.termYears,
      ppaEscalationPct: (ppaEscalationInput && ppaEscalationInput.value !== '') ? Number(ppaEscalationInput.value) : PPA_DEFAULTS.ppaEscalationPct,
      transferAtEnd: ppaTransferInput ? Boolean(ppaTransferInput.checked) : PPA_DEFAULTS.transferAtEnd
    });

    const fmtSignedBrl = (v) => (v >= 0 ? '+' : '-') + fmtBrl(Math.abs(v));
    const fmtLcoe = (v) => (v !== null && Number.isFinite(v)) ? (fmtBrl(v) + '/MWh') : '—';
    const fmtLcoeDiff = (ownLcoe, ppaLcoe) => {
      if (ownLcoe === null || ppaLcoe === null || !Number.isFinite(ownLcoe) || !Number.isFinite(ppaLcoe)) return '—';
      return fmtSignedBrl(ownLcoe - ppaLcoe) + '/MWh';
    };

    setTxt(
      'res-ppa-summary-badge',
      fmtInt(ppa.ppaTariffBrlPerMwh) + ' R$/MWh · ' + fmtInt(ppa.termYears) + 'a · ' + ppa.recommendationTitle
    );

    setTxt('res-ppa-cum25', fmtBrl(ppa.ppaCum25yBrl));
    setTxt(
      'res-ppa-cum25-sub',
      'Própria (CAPEX): ' + fmtBrl(ppa.ownCum25yBrl) + ' · ' + (ppa.transferAtEnd ? 'Com BOOT no Ano ' + fmtInt(ppa.termYears + 1) : 'Sem transferência')
    );

    setTxt('res-ppa-npv25', fmtSignedBrl(ppa.ppaNpv25yBrl));
    setTxt(
      'res-ppa-npv25-sub',
      'Própria (CAPEX): ' + fmtSignedBrl(ppa.ownNpv25yBrl) + ' (WACC ' + fmtDec(ppa.waccPct, 1) + '%)'
    );

    setTxt('res-ppa-lcoe', fmtLcoe(ppa.ppaLcoePerMwh));
    setTxt(
      'res-ppa-lcoe-sub',
      'Própria (CAPEX): ' + fmtLcoe(ppa.ownLcoeBrlMwh) + ' · Tarifa PPA ' + fmtInt(ppa.ppaTariffBrlPerMwh) + ' R$/MWh'
    );

    setTxt('res-ppa-rec', ppa.recommendationTitle);
    setTxt(
      'res-ppa-rec-sub',
      'Δ VPL (Própria − PPA): ' + fmtSignedBrl(ppa.npvDeltaBrl)
    );

    const tbody = document.getElementById('res-ppa-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const rows = [
        {
          label: 'CAPEX Inicial',
          own: fmtBrl(ppa.ownCapexBrl),
          ppaVal: fmtBrl(0) + ' (0 CAPEX)',
          diff: fmtSignedBrl(ppa.ownCapexBrl)
        },
        {
          label: 'Economia Acumulada — 10 anos',
          own: fmtBrl(ppa.ownCum10yBrl),
          ppaVal: fmtBrl(ppa.ppaCum10yBrl),
          diff: fmtSignedBrl(ppa.ownCum10yBrl - ppa.ppaCum10yBrl)
        },
        {
          label: 'Economia Acumulada — 15 anos',
          own: fmtBrl(ppa.ownCum15yBrl),
          ppaVal: fmtBrl(ppa.ppaCum15yBrl),
          diff: fmtSignedBrl(ppa.ownCum15yBrl - ppa.ppaCum15yBrl)
        },
        {
          label: 'Economia Acumulada — 25 anos',
          own: fmtBrl(ppa.ownCum25yBrl),
          ppaVal: fmtBrl(ppa.ppaCum25yBrl),
          diff: fmtSignedBrl(ppa.ownCum25yBrl - ppa.ppaCum25yBrl)
        },
        {
          label: 'VPL (25 anos)',
          own: fmtSignedBrl(ppa.ownNpv25yBrl),
          ppaVal: fmtSignedBrl(ppa.ppaNpv25yBrl),
          diff: fmtSignedBrl(ppa.npvDeltaBrl)
        },
        {
          label: 'LCOE Efetivo (R$/MWh)',
          own: fmtLcoe(ppa.ownLcoeBrlMwh),
          ppaVal: fmtLcoe(ppa.ppaLcoePerMwh),
          diff: fmtLcoeDiff(ppa.ownLcoeBrlMwh, ppa.ppaLcoePerMwh)
        }
      ];
      rows.forEach((r) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        th.textContent = r.label;
        const tdOwn = document.createElement('td');
        tdOwn.textContent = r.own;
        const tdPpa = document.createElement('td');
        tdPpa.textContent = r.ppaVal;
        const tdDiff = document.createElement('td');
        tdDiff.textContent = r.diff;
        tr.appendChild(th);
        tr.appendChild(tdOwn);
        tr.appendChild(tdPpa);
        tr.appendChild(tdDiff);
        tbody.appendChild(tr);
      });
    }

    const recNoteEl = document.getElementById('res-ppa-rec-note');
    if (recNoteEl) {
      while (recNoteEl.firstChild) recNoteEl.removeChild(recNoteEl.firstChild);
      const strong = document.createElement('strong');
      strong.textContent = 'Recomendação (' + ppa.recommendationTitle + '): ';
      recNoteEl.appendChild(strong);
      recNoteEl.appendChild(document.createTextNode(ppa.recommendationText));
    }

    setTxt(
      'res-ppa-footnote',
      'Modelagem determinística reutilizando o fluxo de caixa 25a da Usina Própria (Lei 14.300/2022, degradação anual e WACC ' +
      fmtDec(ppa.waccPct, 1) + '% real). Durante o contrato PPA (' + fmtInt(ppa.termYears) +
      ' anos, reajuste ' + fmtDec(ppa.ppaEscalationPct, 1) +
      '%/ano), o O&M é coberto pelo fornecedor; ' +
      (ppa.transferAtEnd
        ? 'após o prazo, o cliente assume a usina sem custo de aquisição (BOOT), pagando apenas O&M.'
        : 'sem transferência ao término, o fluxo líquido após o Ano ' + fmtInt(ppa.termYears) + ' é considerado nulo.')
    );
  }

  function renderOmSlaSection(sim) {
    if (!sim) return;
    const om = computeInsuranceAndOmSla({
      totalCapex: sim.totalCostBrl,
      annualKwh: sim.totalAnnualKwh,
      tariffBrlPerKwh: sim.tariff,
      cashflow25y: sim.cashflow25y,
      insurancePct: (omSlaInsuranceInput && omSlaInsuranceInput.value !== '') ? Number(omSlaInsuranceInput.value) : OM_SLA_DEFAULTS.insurancePct,
      slaPct: (omSlaSlaInput && omSlaSlaInput.value !== '') ? Number(omSlaSlaInput.value) : OM_SLA_DEFAULTS.slaPct,
      downtimeDays: (omSlaDowntimeInput && omSlaDowntimeInput.value !== '') ? Number(omSlaDowntimeInput.value) : OM_SLA_DEFAULTS.downtimeDays,
      omPct: (omSlaOmInput && omSlaOmInput.value !== '') ? Number(omSlaOmInput.value) : OM_SLA_DEFAULTS.omPct
    });

    const beDaysLabel = om.breakevenDaysPerYear !== null
      ? (fmtDec(om.breakevenDaysPerYear, 1) + ' dias/ano')
      : '—';
    const bePctLabel = om.breakevenAvailabilityGainPct !== null
      ? (fmtDec(om.breakevenAvailabilityGainPct, 2) + '% de disponibilidade/ano')
      : 'Sem geração ativa';
    const insBeLabel = om.insuranceOnlyBreakevenDays !== null
      ? ('Somente seguro: ' + fmtDec(om.insuranceOnlyBreakevenDays, 1) + ' dias/ano')
      : 'Sem geração ativa';

    setTxt(
      'res-omsla-summary-badge',
      fmtBrl(om.revenuePerDayBrl) + '/dia · SLA ' + fmtDec(om.slaPct, 1) + '% · Breakeven ' + beDaysLabel
    );

    setTxt('res-omsla-rev-day', fmtBrl(om.revenuePerDayBrl) + '/dia');
    setTxt(
      'res-omsla-rev-day-sub',
      'Parada de ' + fmtInt(om.downtimeDays) + ' dias: ' + fmtBrl(om.simulatedDowntimeLossBrl)
    );

    setTxt('res-omsla-onepct-25y', fmtBrl(om.onePctUnavailability25yBrl));
    setTxt(
      'res-omsla-onepct-25y-sub',
      'Piso SLA (' + fmtDec(om.slaPct, 1) + '%): ' + fmtBrl(om.slaUnavailability25yBrl) + ' em 25a'
    );

    setTxt('res-omsla-annual-cost', fmtBrl(om.annualProtectionTotalBrl) + '/ano');
    setTxt(
      'res-omsla-annual-cost-sub',
      'Seguro ' + fmtBrl(om.annualInsuranceCostBrl) + ' + O&M ' + fmtBrl(om.annualOmCostBrl) + ' (' + fmtBrl(om.protection25yTotalBrl) + ' em 25a)'
    );

    setTxt('res-omsla-breakeven', beDaysLabel);
    setTxt(
      'res-omsla-breakeven-sub',
      bePctLabel + ' · ' + insBeLabel
    );

    const tbody = document.getElementById('res-omsla-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const rows = [
        {
          label: 'Receita Perdida por Dia Parado (Ano 1)',
          val: fmtBrl(om.revenuePerDayBrl) + '/dia',
          ref: 'Receita bruta Ano 1 (' + fmtBrl(om.year1GrossSavingsBrl) + ') ÷ 365 dias'
        },
        {
          label: 'Perda na Parada Simulada (' + fmtInt(om.downtimeDays) + ' dias)',
          val: fmtBrl(om.simulatedDowntimeLossBrl),
          ref: fmtInt(om.downtimeDays) + ' dias × ' + fmtBrl(om.revenuePerDayBrl) + '/dia'
        },
        {
          label: 'Exposição Anual no Limite do SLA (' + fmtDec(om.slaPct, 1) + '%)',
          val: fmtBrl(om.slaAnnualExposureBrl) + '/ano',
          ref: fmtDec(om.slaAllowedDowntimeDaysPerYear, 2) + ' dias/ano tolerados pelo SLA'
        },
        {
          label: 'Impacto de 1% de Indisponibilidade em 25 anos',
          val: fmtBrl(om.onePctUnavailability25yBrl),
          ref: '1% sobre receita acumulada de 25a (' + fmtBrl(om.totalGrossSavings25yBrl) + ')'
        },
        {
          label: 'Impacto Acumulado no Piso do SLA (25 anos)',
          val: fmtBrl(om.slaUnavailability25yBrl),
          ref: fmtDec(100 - om.slaPct, 1) + '% de indisponibilidade acumulada em 25a'
        },
        {
          label: 'Seguro FV Anual (' + fmtDec(om.insurancePct, 2) + '% do CAPEX — ref. editável)',
          val: fmtBrl(om.annualInsuranceCostBrl) + '/ano',
          ref: 'Base CAPEX: ' + fmtBrl(om.totalCapex) + ' · ' + insBeLabel
        },
        {
          label: 'O&M Preventivo Anual (' + fmtDec(om.omPct, 1) + '% do CAPEX — ref. editável)',
          val: fmtBrl(om.annualOmCostBrl) + '/ano',
          ref: 'Inspeção, limpeza, termografia e monitoramento'
        },
        {
          label: 'Total Proteção — Seguro + O&M (Ano 1 / 25 anos)',
          val: fmtBrl(om.annualProtectionTotalBrl) + '/ano',
          ref: 'Acumulado 25 anos: ' + fmtBrl(om.protection25yTotalBrl)
        },
        {
          label: 'Breakeven de Proteção (dias/ano e % disponibilidade)',
          val: beDaysLabel,
          ref: bePctLabel
        }
      ];
      rows.forEach((r) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        th.textContent = r.label;
        const tdVal = document.createElement('td');
        tdVal.textContent = r.val;
        const tdRef = document.createElement('td');
        tdRef.textContent = r.ref;
        tr.appendChild(th);
        tr.appendChild(tdVal);
        tr.appendChild(tdRef);
        tbody.appendChild(tr);
      });
    }

    const recNoteEl = document.getElementById('res-omsla-rec-note');
    if (recNoteEl) {
      while (recNoteEl.firstChild) recNoteEl.removeChild(recNoteEl.firstChild);
      const strong = document.createElement('strong');
      strong.textContent = 'Recomendação (' + om.recommendationTitle + '): ';
      recNoteEl.appendChild(strong);
      recNoteEl.appendChild(document.createTextNode(om.recommendationText));
    }

    setTxt(
      'res-omsla-footnote',
      'Nota metodológica: taxas de Seguro FV (' + fmtDec(om.insurancePct, 2) + '%/ano), O&M preventivo (' +
      fmtDec(om.omPct, 1) + '%/ano) e SLA (' + fmtDec(om.slaPct, 1) +
      '%) são referências editáveis de mercado. O custo de parada usa a economia bruta de energia (líquida de Fio B Lei 14.300) do Ano 1 e o acumulado de 25 anos com degradação anual.'
    );
  }

  function renderCurtailmentSection(sim) {
    if (!sim) return;
    const c = computeCurtailmentAndZeroGrid({
      annualKwh: sim.totalAnnualKwh,
      totalCapex: sim.totalCostBrl,
      tariffBrlPerKwh: sim.tariff,
      baseCashflow: sim.cashflow25y,
      cashflowBaseParams: sim.cashflowBaseParams || null,
      exportLimitPct: (curtExportLimitInput && curtExportLimitInput.value !== '') ? Number(curtExportLimitInput.value) : CURTAILMENT_DEFAULTS.exportLimitPct,
      monthlyCutPct: (curtMonthlyCutInput && curtMonthlyCutInput.value !== '') ? Number(curtMonthlyCutInput.value) : CURTAILMENT_DEFAULTS.monthlyCutPct,
      selfConsumptionPct: (curtSelfConsInput && curtSelfConsInput.value !== '') ? Number(curtSelfConsInput.value) : CURTAILMENT_DEFAULTS.selfConsumptionPct
    });

    const fmtPb = (yr) => (yr !== null ? (fmtDec(yr, 1) + ' anos') : '> 25 anos');
    const pbDelayText = c.paybackDelayYears !== null
      ? (c.paybackDelayYears > 0 ? ('+' + fmtDec(c.paybackDelayYears, 1) + ' anos') : 'Sem atraso')
      : (c.basePaybackYears !== null && c.curtailedPaybackYears === null ? 'Excede 25 anos' : 'N/D');

    setTxt(
      'res-curt-summary-badge',
      c.modeLabel + ' · Corte ' + fmtDec(c.curtailedPctOfGen, 1) + '% · ' + fmtBrl(c.annualFinancialLossBrl) + '/ano'
    );

    setTxt('res-curt-energy', fmtInt(c.curtailedAnnualKwh) + ' kWh/ano');
    setTxt(
      'res-curt-energy-sub',
      fmtDec(c.curtailedPctOfGen, 1) + '% da geração · Aproveitada: ' + fmtInt(c.effectiveAnnualKwh) + ' kWh/ano'
    );

    setTxt('res-curt-loss-yr1', fmtBrl(c.annualFinancialLossBrl) + '/ano');
    setTxt(
      'res-curt-loss-yr1-sub',
      'Receita Ano 1: ' + fmtBrl(c.curtailedYear1SavingsBrl) + ' vs. ' + fmtBrl(c.baseYear1SavingsBrl)
    );

    setTxt('res-curt-npv-delta', fmtBrl(c.npvDelta25yBrl));
    setTxt(
      'res-curt-npv-delta-sub',
      'Payback: ' + fmtPb(c.basePaybackYears) + ' → ' + fmtPb(c.curtailedPaybackYears) + ' (' + pbDelayText + ')'
    );

    setTxt('res-curt-bess', fmtDec(c.bessNominalKwh, 1) + ' kWh nom.');
    setTxt(
      'res-curt-bess-sub',
      'Útil: ' + fmtDec(c.bessUsefulKwh, 1) + ' kWh/dia · DoD ' + fmtInt(c.dod * 100) + '%'
    );

    const tbody = document.getElementById('res-curt-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const rows = [
        {
          label: 'Modo de Operação / Limite de Injeção',
          val: c.modeLabel,
          ref: 'Autoconsumo simultâneo base: ' + fmtInt(c.selfConsumptionPct) + '% (efetivo: ' + fmtDec(c.effectiveSelfConsPct, 1) + '%)'
        },
        {
          label: 'Geração Total vs. Aproveitada (kWh/ano)',
          val: fmtInt(c.effectiveAnnualKwh) + ' kWh/ano',
          ref: 'Base sem corte: ' + fmtInt(c.annualKwh) + ' kWh/ano'
        },
        {
          label: 'Corte por Limite de Injeção / Zero-Grid (kWh/ano)',
          val: fmtInt(c.curtailedByExportLimitKwh) + ' kWh/ano',
          ref: 'Excedente candidato: ' + fmtInt(c.surplusKwh) + ' kWh/ano · Limite CA: ' + fmtInt(c.exportLimitPct) + '%'
        },
        {
          label: 'Corte Mensal Adicional / Operacional (kWh/ano)',
          val: fmtInt(c.curtailedByMonthlyCutKwh) + ' kWh/ano',
          ref: fmtInt(c.monthlyCutPct) + '% sobre geração aproveitável pós-limite'
        },
        {
          label: 'Energia Cortada Total (kWh/ano e %)',
          val: fmtInt(c.curtailedAnnualKwh) + ' kWh/ano (' + fmtDec(c.curtailedPctOfGen, 1) + '%)',
          ref: 'Média diária cortada: ' + fmtDec(c.dailyCurtailedKwh, 1) + ' kWh/dia'
        },
        {
          label: 'Perda Financeira (Ano 1)',
          val: fmtBrl(c.annualFinancialLossBrl) + '/ano',
          ref: 'Economia Ano 1: ' + fmtBrl(c.baseYear1SavingsBrl) + ' (base) → ' + fmtBrl(c.curtailedYear1SavingsBrl) + ' (com corte)'
        },
        {
          label: 'VPL 25 anos (Base vs. Com Corte / ΔVPL)',
          val: fmtBrl(c.npvDelta25yBrl),
          ref: 'Base: ' + fmtBrl(c.baseNpv25yBrl) + ' → Com corte: ' + fmtBrl(c.curtailedNpv25yBrl)
        },
        {
          label: 'Payback Nominal (Base vs. Com Corte)',
          val: fmtPb(c.basePaybackYears) + ' → ' + fmtPb(c.curtailedPaybackYears),
          ref: 'Atraso estimado: ' + pbDelayText
        },
        {
          label: 'BESS para Absorção Diária (Útil / Nominal DoD ' + fmtInt(c.dod * 100) + '%)',
          val: fmtDec(c.bessUsefulKwh, 1) + ' / ' + fmtDec(c.bessNominalKwh, 1) + ' kWh',
          ref: 'Capacidade diária para deslocar o excedente cortado para consumo noturno'
        }
      ];
      rows.forEach((r) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        th.textContent = r.label;
        const tdVal = document.createElement('td');
        tdVal.textContent = r.val;
        const tdRef = document.createElement('td');
        tdRef.textContent = r.ref;
        tr.appendChild(th);
        tr.appendChild(tdVal);
        tr.appendChild(tdRef);
        tbody.appendChild(tr);
      });
    }

    const recNoteEl = document.getElementById('res-curt-rec-note');
    if (recNoteEl) {
      while (recNoteEl.firstChild) recNoteEl.removeChild(recNoteEl.firstChild);
      const strong = document.createElement('strong');
      strong.textContent = 'Recomendação (' + c.recommendationTitle + '): ';
      recNoteEl.appendChild(strong);
      recNoteEl.appendChild(document.createTextNode(c.recommendationText));
    }

    setTxt(
      'res-curt-footnote',
      'Nota regulatória (ANEEL REN 1000/2021 Art. 73 & REN 1059/2023): quando a distribuidora aponta inversão de fluxo de potência no orçamento de conexão, o consumidor pode optar por redução de potência injetável, modo Zero-Grid (Grid-Zero), deslocamento de cargas ou sistema de armazenamento (BESS). O fluxo de 25 anos reutiliza integralmente computeCashflow25y (degradação, WACC, O&M e Fio B).'
    );
  }

  function renderTaxSection(sim) {
    if (!sim) return;
    const t = computeB2bAfterTaxCashflow({
      annualKwh: sim.totalAnnualKwh,
      totalCapex: sim.totalCostBrl,
      tariffBrlPerKwh: sim.tariff,
      baseCashflow: sim.cashflow25y,
      cashflowBaseParams: sim.cashflowBaseParams || null,
      regime: taxRegimeInput ? taxRegimeInput.value : B2B_TAX_DEFAULTS.regime,
      taxRatePct: (taxRateInput && taxRateInput.value !== '') ? Number(taxRateInput.value) : B2B_TAX_DEFAULTS.taxRatePct,
      depYears: (taxDepYearsInput && taxDepYearsInput.value !== '') ? Number(taxDepYearsInput.value) : B2B_TAX_DEFAULTS.depYears,
      icmsMode: taxIcmsModeInput ? taxIcmsModeInput.value : B2B_TAX_DEFAULTS.icmsMode
    });

    const fmtIrr = (v) => (v !== null ? (fmtDec(v, 1) + '% a.a.') : 'N/D');
    const fmtPb = (yr) => (yr !== null ? (fmtDec(yr, 1) + ' anos') : '> 25 anos');
    const fmtSignedBrl = (v) => (v > 0 ? ('+' + fmtBrl(v)) : fmtBrl(v));
    const fmtSignedIrr = (v) => (v !== null ? ((v > 0 ? '+' : '') + fmtDec(v, 1) + ' p.p.') : 'N/D');
    const fmtSignedPb = (v) => (v !== null ? ((v > 0 ? '+' : '') + fmtDec(v, 1) + ' anos') : 'N/D');

    setTxt(
      'res-tax-summary-badge',
      t.regimeLabel + ' · VPL pós ' + fmtBrl(t.afterTaxNpvBrl) + ' · TIR ' + fmtIrr(t.afterTaxIrrPct)
    );

    setTxt('res-tax-npv', fmtBrl(t.afterTaxNpvBrl));
    setTxt(
      'res-tax-npv-sub',
      'Pré-impostos: ' + fmtBrl(t.preTaxNpvBrl) + ' · ΔVPL: ' + fmtSignedBrl(t.npvDeltaBrl)
    );

    setTxt('res-tax-irr', fmtIrr(t.afterTaxIrrPct));
    setTxt(
      'res-tax-irr-sub',
      'Pré-impostos: ' + fmtIrr(t.preTaxIrrPct) + ' · ΔTIR: ' + fmtSignedIrr(t.irrDeltaPct)
    );

    setTxt('res-tax-payback', fmtPb(t.afterTaxPaybackYears));
    setTxt(
      'res-tax-payback-sub',
      'Pré-impostos: ' + fmtPb(t.preTaxPaybackYears) + ' · Δ: ' + fmtSignedPb(t.paybackDeltaYears)
    );

    setTxt('res-tax-shield', fmtBrl(t.totalTaxShield25yBrl));
    setTxt(
      'res-tax-shield-sub',
      t.regime === 'lucro_real'
        ? ('Depreciação linear em ' + t.depYears + ' anos (' + fmtBrl(t.annualTaxShieldBrl) + '/ano)')
        : 'Não aplicável no Simples / Lucro Presumido'
    );

    const tbody = document.getElementById('res-tax-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const rows = [
        {
          label: 'VPL (25 anos, TMA ' + fmtDec(t.waccPct, 1) + '% a.a.)',
          pre: fmtBrl(t.preTaxNpvBrl),
          post: fmtBrl(t.afterTaxNpvBrl),
          diff: fmtSignedBrl(t.npvDeltaBrl)
        },
        {
          label: 'TIR (% a.a.)',
          pre: fmtIrr(t.preTaxIrrPct),
          post: fmtIrr(t.afterTaxIrrPct),
          diff: fmtSignedIrr(t.irrDeltaPct)
        },
        {
          label: 'Payback Estimado (nominal)',
          pre: fmtPb(t.preTaxPaybackYears),
          post: fmtPb(t.afterTaxPaybackYears),
          diff: fmtSignedPb(t.paybackDeltaYears)
        },
        {
          label: 'Fluxo Acumulado (25 anos)',
          pre: fmtBrl(t.preTaxCumulativeCash25yBrl),
          post: fmtBrl(t.afterTaxCumulativeCash25yBrl),
          diff: fmtSignedBrl(t.cumulativeCashDeltaBrl)
        },
        {
          label: 'Escudo Fiscal da Depreciação (' + t.depYears + ' anos)',
          pre: '—',
          post: fmtBrl(t.totalTaxShield25yBrl),
          diff: t.regime === 'lucro_real'
            ? ('Encerrada no Ano ' + t.depYears + ' (' + fmtBrl(t.annualDepreciationBrl) + '/ano depr.)')
            : 'Sem escudo fiscal neste regime'
        },
        {
          label: 'IRPJ / CSLL sobre Economia (25 anos)',
          pre: '—',
          post: fmtBrl(-t.totalIrpjCsllOnSavings25yBrl),
          diff: t.regime === 'lucro_real'
            ? ('Alíquota combinada: ' + fmtDec(t.taxRatePct, 0) + '%')
            : 'Sem tributação adicional sobre economia'
        },
        {
          label: 'Impacto ICMS Estadual (25 anos)',
          pre: '—',
          post: fmtBrl(-t.totalIcmsLoss25yBrl),
          diff: t.icmsModeLabel
        }
      ];
      rows.forEach((r) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        th.textContent = r.label;
        const tdPre = document.createElement('td');
        tdPre.textContent = r.pre;
        const tdPost = document.createElement('td');
        tdPost.textContent = r.post;
        const tdDiff = document.createElement('td');
        tdDiff.textContent = r.diff;
        tr.appendChild(th);
        tr.appendChild(tdPre);
        tr.appendChild(tdPost);
        tr.appendChild(tdDiff);
        tbody.appendChild(tr);
      });
    }

    setTxt(
      'res-tax-footnote',
      'Premissas aplicadas: ' + t.regimeLabel +
      ' · Alíquota IRPJ+CSLL ' + fmtDec(t.taxRatePct, 0) + '%' +
      ' · Depreciação linear ' + t.depYears + ' anos (zero após Ano ' + t.depYears + ')' +
      ' · ' + t.icmsModeLabel +
      ' · PIS/COFINS isentos na compensação SCEE (Lei 13.169/2015). Estimativa gerencial — valide com sua contabilidade.'
    );
  }

  function renderHvacDcSection(sim) {
    if (!sim) return;
    const h = computeHvacAndDataCenterSolar({
      annualKwh: sim.totalAnnualKwh,
      solarKwp: sim.solarKwp,
      ghiRef: sim.ghiRef,
      tariffBrlPerKwh: sim.tariff,
      baseSimultaneityPct: sim.lei14300 ? sim.lei14300.simultaneityPct : 35,
      fioBYear: sim.lei14300 ? sim.lei14300.ruleKey : '2026',
      fioBSharePct: sim.lei14300 ? sim.lei14300.fioBSharePct : 28,
      co2FactorKgPerKwh: sim.co2FactorKgPerKwh,
      itKw: (hvacItKwInput && hvacItKwInput.value !== '') ? Number(hvacItKwInput.value) : HVAC_DC_DEFAULTS.itKw,
      pue: (hvacPueInput && hvacPueInput.value !== '') ? Number(hvacPueInput.value) : HVAC_DC_DEFAULTS.pue,
      hvacTr: (hvacTrInput && hvacTrInput.value !== '') ? Number(hvacTrInput.value) : HVAC_DC_DEFAULTS.hvacTr,
      cop: (hvacCopInput && hvacCopInput.value !== '') ? Number(hvacCopInput.value) : HVAC_DC_DEFAULTS.cop,
      dayHours: (hvacHoursInput && hvacHoursInput.value !== '') ? Number(hvacHoursInput.value) : HVAC_DC_DEFAULTS.dayHours
    });

    setTxt(
      'res-hvac-summary-badge',
      fmtDec(h.totalElectricKw, 1) + ' kW_e · ' + fmtInt(h.coincidentMonthlyKwh) + ' kWh/mês · ' + fmtDec(h.suggestedKwp, 1) + ' kWp'
    );
    setTxt(
      'res-hvac-tr-equiv',
      fmtDec(h.hvacTr, 1) + ' TR = ' + fmtInt(h.btuh) + ' BTU/h = ' + fmtDec(h.hvacThermalKw, 2) + ' kW_t (1 TR = 12.000 BTU/h = 3,517 kW_t)'
    );

    setTxt('res-hvac-monthly-kwh', fmtInt(h.coincidentMonthlyKwh) + ' kWh/mês');
    setTxt(
      'res-hvac-demand-kw',
      'Demanda elétrica: ' + fmtDec(h.totalElectricKw, 2) + ' kW_e (' + fmtDec(h.dayHours, 1) + ' h/dia)'
    );

    setTxt('res-hvac-selfcons', fmtDec(h.effectiveSelfConsumptionPct, 1) + '%');
    setTxt(
      'res-hvac-selfcons-gain',
      '+' + fmtDec(h.selfConsumptionGainPp, 1) + ' p.p. vs. base (' + fmtDec(h.baseSimultaneityPct, 0) + '%) · Fio B evitado: ' + fmtBrl(h.avoidedFioBAnnualBrl) + '/ano'
    );

    setTxt('res-hvac-suggested-kwp', fmtDec(h.suggestedKwp, 1) + ' kWp');
    setTxt(
      'res-hvac-suggested-kwp-sub',
      'Produtividade ref.: ' + fmtInt(h.specificYieldKwhPerKwpYear) + ' kWh/kWp·ano'
    );

    setTxt('res-hvac-annual-savings', fmtBrl(h.annualSavingsBrl) + '/ano');
    setTxt(
      'res-hvac-co2',
      fmtDec(h.co2AvoidedTonsYear, 2) + ' tCO₂/ano evitadas (SIN ' + fmtDec(h.co2FactorKgPerKwh, 4) + ' kg/kWh)'
    );

    const tbody = document.getElementById('res-hvac-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const rows = [
        {
          label: 'Carga TI + Infraestrutura (PUE)',
          param: fmtDec(h.itKw, 1) + ' kW TI × PUE ' + fmtDec(h.pue, 2) + ' = ' + fmtDec(h.dcTotalKw, 2) + ' kW_e (infra: +' + fmtDec(h.dcOverheadKw, 2) + ' kW)',
          energy: fmtInt(h.dcMonthlyKwh) + ' kWh/mês (' + fmtInt(h.dcMonthlyKwh * 12) + ' kWh/ano)',
          impact: fmtBrl(h.dcMonthlyKwh * 12 * h.tariffBrlPerKwh) + '/ano em energia evitável'
        },
        {
          label: 'Climatização HVAC (TR → BTU/h → kW_t → kW_e)',
          param: fmtDec(h.hvacTr, 1) + ' TR · ' + fmtInt(h.btuh) + ' BTU/h · ' + fmtDec(h.hvacThermalKw, 2) + ' kW_t ÷ COP ' + fmtDec(h.cop, 1) + ' = ' + fmtDec(h.hvacElectricKw, 2) + ' kW_e',
          energy: fmtInt(h.hvacMonthlyKwh) + ' kWh/mês (' + fmtInt(h.hvacMonthlyKwh * 12) + ' kWh/ano)',
          impact: fmtBrl(h.hvacMonthlyKwh * 12 * h.tariffBrlPerKwh) + '/ano em energia evitável'
        },
        {
          label: 'Total Diurno Coincidente (Solar)',
          param: fmtDec(h.totalElectricKw, 2) + ' kW_e × ' + fmtDec(h.dayHours, 1) + ' h/dia × 30 d',
          energy: fmtInt(h.coincidentMonthlyKwh) + ' kWh/mês (' + fmtInt(h.coincidentAnnualKwh) + ' kWh/ano)',
          impact: 'FV sugerido: ' + fmtDec(h.suggestedKwp, 1) + ' kWp · ' + fmtBrl(h.annualSavingsBrl) + '/ano'
        },
        {
          label: 'Impacto no Autoconsumo e Fio B (Lei 14.300)',
          param: 'Base ' + fmtDec(h.baseSimultaneityPct, 0) + '% → Efetivo ' + fmtDec(h.effectiveSelfConsumptionPct, 1) + '% (+' + fmtDec(h.selfConsumptionGainPp, 1) + ' p.p.)',
          energy: 'Regra ' + h.fioBYear + ' (' + fmtDec(h.fioBMultiplier * 100, 0) + '% Fio B · ' + fmtDec(h.fioBSharePct, 0) + '% TUSD)',
          impact: 'Fio B evitado na usina: ' + fmtBrl(h.avoidedFioBAnnualBrl) + '/ano'
        },
        {
          label: 'Emissões Evitadas (Fator SIN)',
          param: fmtDec(h.co2FactorKgPerKwh, 4) + ' kgCO₂/kWh (margem operativa SIN)',
          energy: fmtInt(h.coincidentAnnualKwh) + ' kWh/ano solarizados',
          impact: fmtDec(h.co2AvoidedTonsYear, 2) + ' tCO₂/ano evitadas'
        }
      ];
      rows.forEach((r) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        th.textContent = r.label;
        const tdParam = document.createElement('td');
        tdParam.textContent = r.param;
        const tdEnergy = document.createElement('td');
        tdEnergy.textContent = r.energy;
        const tdImpact = document.createElement('td');
        tdImpact.textContent = r.impact;
        tr.appendChild(th);
        tr.appendChild(tdParam);
        tr.appendChild(tdEnergy);
        tr.appendChild(tdImpact);
        tbody.appendChild(tr);
      });
    }

    setTxt(
      'res-hvac-footnote',
      'Premissas aplicadas: TI ' + fmtDec(h.itKw, 1) + ' kW · PUE ' + fmtDec(h.pue, 2) +
      ' · HVAC ' + fmtDec(h.hvacTr, 1) + ' TR (' + fmtInt(h.btuh) + ' BTU/h · ' + fmtDec(h.hvacThermalKw, 2) + ' kW_t) · COP ' + fmtDec(h.cop, 1) +
      ' · ' + fmtDec(h.dayHours, 1) + ' h/dia · Tarifa ' + fmtBrl(h.tariffBrlPerKwh) + '/kWh · Lei 14.300 (' + h.fioBYear + ').'
    );
  }


  function renderEfficiencySection(sim) {
    const e = (sim && sim.efficiencyFirst) || computeEnergyEfficiencyFirst({
      baseKwp: sim ? sim.solarKwp : 0,
      baseMonthlyGenKwh: sim ? ((sim.solarAnnualKwh || sim.totalAnnualKwh || 0) / 12) : 0,
      baseCapex: sim ? sim.totalCostBrl : 0,
      costPerKwp: (sim && sim.solarKwp > 0 && sim.totalCostBrl > 0) ? (sim.totalCostBrl / sim.solarKwp) : 0,
      tariffBrlPerKwh: Number(tariffInput && tariffInput.value) || 0,
      solarAnnualSavingsBrl: sim ? sim.annualSavingsBrl : 0,
      ghiRef: sim ? sim.ghiRef : 0,
      ledQty: (effLedQtyInput && effLedQtyInput.value !== '') ? Number(effLedQtyInput.value) : EFFICIENCY_FIRST_DEFAULTS.ledQty,
      ledOldW: (effLedOldWInput && effLedOldWInput.value !== '') ? Number(effLedOldWInput.value) : EFFICIENCY_FIRST_DEFAULTS.ledOldW,
      ledNewW: (effLedNewWInput && effLedNewWInput.value !== '') ? Number(effLedNewWInput.value) : EFFICIENCY_FIRST_DEFAULTS.ledNewW,
      ledHours: (effLedHoursInput && effLedHoursInput.value !== '') ? Number(effLedHoursInput.value) : EFFICIENCY_FIRST_DEFAULTS.ledHours,
      motQty: (effMotQtyInput && effMotQtyInput.value !== '') ? Number(effMotQtyInput.value) : EFFICIENCY_FIRST_DEFAULTS.motQty,
      motCv: (effMotCvInput && effMotCvInput.value !== '') ? Number(effMotCvInput.value) : EFFICIENCY_FIRST_DEFAULTS.motCv,
      motLoadPct: (effMotLoadInput && effMotLoadInput.value !== '') ? Number(effMotLoadInput.value) : EFFICIENCY_FIRST_DEFAULTS.motLoadPct,
      motEtaOld: (effMotEtaOldInput && effMotEtaOldInput.value !== '') ? Number(effMotEtaOldInput.value) : EFFICIENCY_FIRST_DEFAULTS.motEtaOld,
      motEtaNew: (effMotEtaNewInput && effMotEtaNewInput.value !== '') ? Number(effMotEtaNewInput.value) : EFFICIENCY_FIRST_DEFAULTS.motEtaNew,
      motHours: (effMotHoursInput && effMotHoursInput.value !== '') ? Number(effMotHoursInput.value) : EFFICIENCY_FIRST_DEFAULTS.motHours,
      retrofitCapex: (effCapexInput && effCapexInput.value !== '') ? Number(effCapexInput.value) : EFFICIENCY_FIRST_DEFAULTS.retrofitCapex
    });

    const fmtPb = (yrs) => (yrs != null && Number.isFinite(yrs)) ? (fmtDec(yrs, 1) + ' anos') : 'N/D';
    const fmtSignedBrl = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + fmtBrl(Math.abs(v));

    setTxt(
      'res-eff-first-badge',
      '-' + fmtDec(e.kwpReduced, 2) + ' kWp · ' + fmtInt(e.totalSavedMonthlyKwh) + ' kWh/mês'
    );
    setTxt('res-eff-energy-kwh', fmtInt(e.totalSavedMonthlyKwh) + ' kWh/mês');
    setTxt(
      'res-eff-energy-brl',
      fmtBrl(e.efficiencyAnnualSavings) + '/ano · ΔP ' + fmtDec(e.totalSavedKw, 2) + ' kW'
    );

    setTxt('res-eff-kwp-reduced', '−' + fmtDec(e.kwpReduced, 2) + ' kWp');
    setTxt(
      'res-eff-kwp-lean',
      'Solar enxuto: ' + fmtDec(e.leanKwp, 2) + ' kWp (de ' + fmtDec(e.baseKwp, 2) + ' kWp)'
    );

    setTxt('res-eff-capex-avoided', fmtBrl(e.solarCapexAvoided));
    setTxt(
      'res-eff-capex-combined',
      'Combinado: ' + fmtBrl(e.combinedCapex) + ' (' + fmtSignedBrl(e.netCapexDelta) + ' vs. Solar)'
    );

    setTxt(
      'res-eff-payback-combined',
      fmtPb(e.combinedPaybackYears) + ' (Solar: ' + fmtPb(e.solarAlonePaybackYears) + ')'
    );
    setTxt(
      'res-eff-co2-avoided',
      fmtDec(e.efficiencyCo2TonYear, 2) + ' tCO₂/ano (Retrofit · ' + e.co2Source + ')'
    );

    const tbody = document.getElementById('res-eff-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const rows = [
        {
          label: 'Retrofit Iluminação LED (' + fmtInt(e.ledQty) + ' un. · ' + fmtInt(e.ledOldW) + 'W → ' + fmtInt(e.ledNewW) + 'W)',
          kwh: fmtInt(e.ledMonthlyKwh) + ' kWh/mês',
          kwp: '—',
          capex: 'Incluso no retrofit',
          annualBrl: fmtBrl(e.ledAnnualSavings),
          payback: '—',
          co2: fmtDec(e.ledCo2TonYear, 2) + ' t/ano'
        },
        {
          label: 'Retrofit Motores IR3/IR4 (' + fmtInt(e.motQty) + ' × ' + fmtDec(e.motCv, 1) + ' cv · η ' + fmtDec(e.etaOld, 2) + ' → ' + fmtDec(e.etaNew, 2) + ')',
          kwh: fmtInt(e.motorMonthlyKwh) + ' kWh/mês',
          kwp: '—',
          capex: 'Incluso no retrofit',
          annualBrl: fmtBrl(e.motorAnnualSavings),
          payback: '—',
          co2: fmtDec(e.motorCo2TonYear, 2) + ' t/ano'
        },
        {
          label: 'Solar Isolado (Atual)',
          kwh: fmtInt(e.baseMonthlyGenKwh) + ' kWh/mês',
          kwp: fmtDec(e.baseKwp, 2) + ' kWp',
          capex: fmtBrl(e.baseCapex),
          annualBrl: fmtBrl(e.solarAloneAnnualSavings),
          payback: fmtPb(e.solarAlonePaybackYears),
          co2: fmtDec(e.solarAloneCo2TonYear, 2) + ' t/ano'
        },
        {
          label: 'Eficiência + Solar Enxuto (Combinado)',
          kwh: fmtInt(e.totalSavedMonthlyKwh + (e.baseKwp > 0 ? e.baseMonthlyGenKwh * (e.leanKwp / e.baseKwp) : 0)) + ' kWh/mês',
          kwp: fmtDec(e.leanKwp, 2) + ' kWp',
          capex: fmtBrl(e.combinedCapex),
          annualBrl: fmtBrl(e.combinedAnnualSavings),
          payback: fmtPb(e.combinedPaybackYears),
          co2: fmtDec(e.combinedCo2TonYear, 2) + ' t/ano',
          highlight: true
        },
        {
          label: 'Diferença / Ganho Líquido (Combinado vs. Solar)',
          kwh: '+' + fmtInt(e.totalSavedMonthlyKwh) + ' kWh/mês (eficiência)',
          kwp: '−' + fmtDec(e.kwpReduced, 2) + ' kWp',
          capex: fmtSignedBrl(e.netCapexDelta),
          annualBrl: fmtSignedBrl(e.combinedAnnualSavings - e.solarAloneAnnualSavings),
          payback: e.paybackGainYears != null
            ? ((e.paybackGainYears >= 0 ? '−' : '+') + fmtDec(Math.abs(e.paybackGainYears), 1) + ' anos')
            : 'N/D',
          co2: fmtSignedBrl(0).slice(0, 0) + (e.combinedCo2TonYear - e.solarAloneCo2TonYear >= 0 ? '+' : '−') + fmtDec(Math.abs(e.combinedCo2TonYear - e.solarAloneCo2TonYear), 2) + ' t/ano'
        }
      ];

      rows.forEach((r) => {
        const tr = document.createElement('tr');
        if (r.highlight) tr.className = 'sim-orient-best-row';
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        th.textContent = r.label;
        tr.appendChild(th);
        [r.kwh, r.kwp, r.capex, r.annualBrl, r.payback, r.co2].forEach((val) => {
          const td = document.createElement('td');
          td.textContent = val;
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    }

    const parts = [];
    if (e.etaAdjusted) {
      parts.push('Aviso: rendimentos de motor ajustados automaticamente para manter 0,50 ≤ η_antiga (' + fmtDec(e.etaOld, 2) + ') < η_nova (' + fmtDec(e.etaNew, 2) + ') ≤ 0,98.');
    }
    if (e.netCapexDelta < 0) {
      parts.push('O CAPEX combinado (Eficiência + Solar enxuto) é ' + fmtBrl(Math.abs(e.netCapexDelta)) + ' menor que o Solar isolado.');
    } else if (e.netCapexDelta > 0) {
      parts.push('O CAPEX combinado exige +' + fmtBrl(e.netCapexDelta) + ' sobre o Solar isolado, com payback isolado do retrofit em ' + fmtPb(e.retrofitPaybackYears) + '.');
    } else {
      parts.push('CAPEX combinado equivalente ao Solar isolado.');
    }
    setTxt('res-eff-footnote', parts.join(' '));
  }

  function renderCarportSection(sim) {
    const c = (sim && sim.solarCarport) || computeSolarCarport({
      baseKwp: sim ? sim.solarKwp : 0,
      baseAnnualGenKwh: sim ? (sim.solarAnnualKwh || sim.totalAnnualKwh || 0) : 0,
      baseCapex: sim ? sim.totalCostBrl : 0,
      costPerKwp: (sim && sim.solarKwp > 0 && sim.totalCostBrl > 0) ? (sim.totalCostBrl / sim.solarKwp) : 0,
      m2PerKwp: (sim && sim.solarKwp > 0 && sim.totalAreaM2 > 0) ? (sim.totalAreaM2 / sim.solarKwp) : CARPORT_FALLBACK_M2_PER_KWP,
      gridTariff: tariffInput ? Number(tariffInput.value) : 0.85,
      ghiRef: sim ? sim.ghiRef : 0,
      co2FactorKgPerKwh: sim ? sim.co2FactorKgPerKwh : undefined,
      spaces: (carportSpacesInput && carportSpacesInput.value !== '') ? Number(carportSpacesInput.value) : CARPORT_DEFAULTS.spaces,
      areaPerSpaceM2: (carportAreaInput && carportAreaInput.value !== '') ? Number(carportAreaInput.value) : CARPORT_DEFAULTS.areaPerSpaceM2,
      structuralPremiumPct: (carportPremiumInput && carportPremiumInput.value !== '') ? Number(carportPremiumInput.value) : CARPORT_DEFAULTS.structuralPremiumPct,
      evKwhPerSpaceDay: (carportEvKwhInput && carportEvKwhInput.value !== '') ? Number(carportEvKwhInput.value) : CARPORT_DEFAULTS.evKwhPerSpaceDay,
      evPricePerKwh: (carportEvPriceInput && carportEvPriceInput.value !== '') ? Number(carportEvPriceInput.value) : CARPORT_DEFAULTS.evPricePerKwh
    });

    const fmtPb = (y) => (y != null && Number.isFinite(y)) ? (fmtDec(y, 1) + ' anos') : 'N/D';
    setTxt(
      'res-carport-badge',
      fmtDec(c.carportKwp, 1) + ' kWp · ' + fmtInt(c.spaces) + ' vagas · ' + fmtPb(c.carportWithEvPaybackYears)
    );
    setTxt('res-carport-kwp', fmtDec(c.carportKwp, 1) + ' kWp');
    setTxt(
      'res-carport-area',
      fmtDec(c.shadedAreaM2, 0) + ' m² sombreados (' + fmtDec(c.m2PerKwp, 2) + ' m²/kWp)'
    );
    setTxt('res-carport-mwh', fmtDec(c.annualGenMwh, 1) + ' MWh/ano');
    setTxt(
      'res-carport-co2',
      fmtDec(c.co2AvoidedTonYear, 2) + ' tCO₂/ano evitadas (SIN · ' + fmtDec(c.co2FactorKgPerKwh, 3) + ' kg/kWh)'
    );
    setTxt('res-carport-net-cash', fmtBrl(c.carportWithEvNetAnnualCash) + '/ano');
    setTxt(
      'res-carport-ev-balance',
      c.evExceedsPv
        ? ('Receita EV ' + fmtBrl(c.evGrossRevenueYear) + ' − Rede ' + fmtBrl(c.evGridImportCostYear))
        : ('Receita EV ' + fmtBrl(c.evGrossRevenueYear) + ' + Excedente ' + fmtBrl(c.surplusEnergySavingsYear))
    );
    setTxt(
      'res-carport-payback',
      fmtPb(c.carportWithEvPaybackYears) + ' vs. ' + fmtPb(c.roofPaybackYears)
    );
    if (c.paybackDeltaVsRoofYears != null) {
      const faster = c.paybackDeltaVsRoofYears <= 0;
      setTxt(
        'res-carport-payback-diff',
        faster
          ? ('Carport+EV ' + fmtDec(Math.abs(c.paybackDeltaVsRoofYears), 1) + ' anos mais rápido que telhado')
          : ('Carport+EV +' + fmtDec(c.paybackDeltaVsRoofYears, 1) + ' anos vs. telhado (sem EV: ' + fmtPb(c.carportNoEvPaybackYears) + ')')
      );
    } else {
      setTxt('res-carport-payback-diff', 'Sem EV: ' + fmtPb(c.carportNoEvPaybackYears));
    }

    const tbody = document.getElementById('res-carport-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const rows = [
        {
          label: 'Telhado Equivalente (sem sobrepreço nem EV)',
          energy: fmtDec(c.carportKwp, 1) + ' kWp · ' + fmtDec(c.annualGenMwh, 1) + ' MWh/ano',
          capex: fmtBrl(c.roofCapex),
          annualCash: fmtBrl(c.roofAnnualCash) + '/ano',
          payback: fmtPb(c.roofPaybackYears),
          co2: fmtDec(c.co2AvoidedTonYear, 2) + ' t/ano'
        },
        {
          label: 'Carport FV (sem receita EV · +' + fmtInt(c.structuralPremiumPct) + '% estrutura)',
          energy: fmtDec(c.carportKwp, 1) + ' kWp · ' + fmtDec(c.annualGenMwh, 1) + ' MWh/ano',
          capex: fmtBrl(c.carportCapex),
          annualCash: fmtBrl(c.carportNoEvAnnualCash) + '/ano',
          payback: fmtPb(c.carportNoEvPaybackYears),
          co2: fmtDec(c.co2AvoidedTonYear, 2) + ' t/ano'
        },
        {
          label: 'Carport FV + Recarga EV (Líquido)',
          energy: 'EV ' + fmtDec(c.evAnnualDemandKwh / 1000, 1) + ' MWh/ano · R$ ' + fmtDec(c.evPricePerKwh, 2) + '/kWh',
          capex: fmtBrl(c.carportCapex),
          annualCash: fmtBrl(c.carportWithEvNetAnnualCash) + '/ano',
          payback: fmtPb(c.carportWithEvPaybackYears),
          co2: fmtDec(c.co2AvoidedTonYear, 2) + ' t/ano',
          highlight: true
        },
        {
          label: 'Detalhamento Energético EV (FV → EV · Excedente · Rede)',
          energy: 'FV→EV: ' + fmtInt(Math.round(c.evSolarSuppliedKwh)) + ' kWh · Exc.: ' + fmtInt(Math.round(c.surplusPvKwh)) + ' kWh · Rede: ' + fmtInt(Math.round(c.evGridImportKwh)) + ' kWh/ano',
          capex: 'Sobrepreço: +' + fmtBrl(c.structuralPremiumBrl),
          annualCash: c.evExceedsPv
            ? ('Custo rede descontado: −' + fmtBrl(c.evGridImportCostYear) + '/ano')
            : ('Crédito excedente: +' + fmtBrl(c.surplusEnergySavingsYear) + '/ano'),
          payback: c.evExceedsPv ? 'Déficit FV → Rede' : '100% EV coberto por FV',
          co2: '—'
        }
      ];

      rows.forEach((r) => {
        const tr = document.createElement('tr');
        if (r.highlight) tr.className = 'sim-orient-best-row';
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        th.textContent = r.label;
        tr.appendChild(th);
        [r.energy, r.capex, r.annualCash, r.payback, r.co2].forEach((val) => {
          const td = document.createElement('td');
          td.textContent = val;
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    }

    const footnote = c.evExceedsPv
      ? ('Atenção: a demanda anual de recarga EV (' + fmtInt(Math.round(c.evAnnualDemandKwh)) + ' kWh/ano) supera a geração FV do carport (' + fmtInt(Math.round(c.annualGenKwh)) + ' kWh/ano); foram descontados ' + fmtInt(Math.round(c.evGridImportKwh)) + ' kWh/ano comprados da rede (' + fmtBrl(c.evGridImportCostYear) + '/ano à tarifa de R$ ' + fmtDec(c.gridTariff, 2) + '/kWh) do fluxo líquido anual.')
      : (c.evAnnualDemandKwh > 0
        ? ('A geração FV do carport supre 100% da recarga EV (' + fmtInt(Math.round(c.evSolarSuppliedKwh)) + ' kWh/ano) e ainda compensa ' + fmtInt(Math.round(c.surplusPvKwh)) + ' kWh/ano de excedente na conta de energia (+' + fmtBrl(c.surplusEnergySavingsYear) + '/ano).')
        : ('Recarga EV desativada (0 kWh/vaga·dia): toda a geração (' + fmtInt(Math.round(c.annualGenKwh)) + ' kWh/ano) é compensada na conta de energia, resultando em payback equivalente ao Carport FV sem EV (' + fmtPb(c.carportNoEvPaybackYears) + ').'));
    setTxt('res-carport-footnote', footnote);
  }

  function renderLandLeaseSection(sim) {
    const ll = (sim && sim.landLeaseB2b) || computeLandLeaseB2b({
      baseKwp: sim ? sim.solarKwp : 0,
      baseAnnualGenKwh: sim ? (sim.solarAnnualKwh || sim.totalAnnualKwh || 0) : 0,
      co2FactorKgPerKwh: sim ? sim.co2FactorKgPerKwh : undefined,
      areaHa: (llAreaInput && llAreaInput.value !== '') ? Number(llAreaInput.value) : LAND_LEASE_DEFAULTS.areaHa,
      tech: (llTechInput && (llTechInput.value === 'solar' || llTechInput.value === 'wind')) ? llTechInput.value : LAND_LEASE_DEFAULTS.tech,
      payModel: (llModelInput && (llModelInput.value === 'fixed' || llModelInput.value === 'revshare')) ? llModelInput.value : LAND_LEASE_DEFAULTS.payModel,
      fixedRatePerHaYear: (llFixedRateInput && llFixedRateInput.value !== '') ? Number(llFixedRateInput.value) : LAND_LEASE_DEFAULTS.fixedRatePerHaYear,
      revSharePct: (llRevPctInput && llRevPctInput.value !== '') ? Number(llRevPctInput.value) : LAND_LEASE_DEFAULTS.revSharePct,
      energyPriceMwh: (llPpaMwhInput && llPpaMwhInput.value !== '') ? Number(llPpaMwhInput.value) : LAND_LEASE_DEFAULTS.energyPriceMwh,
      termYears: (llTermInput && llTermInput.value !== '') ? Number(llTermInput.value) : LAND_LEASE_DEFAULTS.termYears,
      currentIncomePerHaYear: (llCurrentIncomeInput && llCurrentIncomeInput.value !== '') ? Number(llCurrentIncomeInput.value) : LAND_LEASE_DEFAULTS.currentIncomePerHaYear,
      discountRatePct: (llDiscountInput && llDiscountInput.value !== '') ? Number(llDiscountInput.value) : LAND_LEASE_DEFAULTS.discountRatePct
    });

    const fmtSignedBrl = (val) => {
      const n = Number.isFinite(val) ? val : 0;
      return (n >= 0 ? '+' : '−') + fmtBrl(Math.abs(n));
    };

    const alt = ll.altModality;
    setTxt(
      'res-ll-badge',
      fmtDec(ll.areaHa, 0) + ' ha · ' + fmtDec(ll.capacityMw, 1) + ' ' + ll.capacityUnit + ' · ' + fmtInt(ll.freeAreaPct) + '% livre'
    );
    setTxt('res-ll-capacity', fmtDec(ll.capacityMw, 2) + ' ' + ll.capacityUnit);
    setTxt(
      'res-ll-gen',
      fmtDec(ll.annualGenGwh, 2) + ' GWh/ano · ' + fmtDec(ll.co2AvoidedTonYear, 0) + ' tCO₂/ano'
    );
    setTxt('res-ll-annual-rev', fmtBrl(ll.leaseAnnualRevenue) + '/ano');
    const incPctTxt = ll.incrementalGainPct != null
      ? (' (' + (ll.incrementalGainPct >= 0 ? '+' : '−') + fmtDec(Math.abs(ll.incrementalGainPct), 0) + '%)')
      : '';
    setTxt(
      'res-ll-incremental',
      'Ganho vs. uso atual: ' + fmtSignedBrl(ll.incrementalAnnualGain) + '/ano' + incPctTxt
    );
    setTxt('res-ll-npv', fmtBrl(ll.contractNpv));
    setTxt(
      'res-ll-nominal',
      fmtInt(ll.termYears) + ' anos @ ' + fmtDec(ll.discountRatePct, 1) + '% · Nominal: ' + fmtBrl(ll.totalNominalRevenue)
    );
    setTxt(
      'res-ll-free-area',
      fmtInt(ll.freeAreaPct) + '% (' + fmtDec(ll.freeAreaHa, 1) + ' ha)'
    );
    setTxt(
      'res-ll-free-compare',
      'Eólica ~95% livre vs. Solar Solo ~15% livre · ' + alt.label + ': ' + fmtInt(alt.freeAreaPct) + '%'
    );

    const tbody = document.getElementById('res-ll-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const rows = [
        {
          label: 'Uso Atual da Terra (Base · R$ ' + fmtInt(Math.round(ll.currentIncomePerHaYear)) + '/ha·ano)',
          power: fmtDec(ll.areaHa, 0) + ' ha (uso agropecuário)',
          annualRev: fmtBrl(ll.currentTotalAnnualIncome) + '/ano',
          gain: 'Base (0%)',
          npv: fmtBrl(ll.currentIncomeNpv),
          freeArea: '100% (' + fmtDec(ll.areaHa, 1) + ' ha)'
        },
        {
          label: 'Arrendamento Selecionado — ' + ll.techLabel + (ll.payModel === 'revshare' ? (' (' + fmtDec(ll.revSharePct, 2) + '% rec. bruta)') : (' (Fixo R$ ' + fmtInt(Math.round(ll.fixedRatePerHaYear)) + '/ha·ano)')),
          power: fmtDec(ll.capacityMw, 2) + ' ' + ll.capacityUnit + ' · ' + fmtDec(ll.annualGenGwh, 2) + ' GWh/ano',
          annualRev: fmtBrl(ll.leaseAnnualRevenue) + '/ano',
          gain: fmtSignedBrl(ll.incrementalAnnualGain) + '/ano' + incPctTxt,
          npv: fmtBrl(ll.contractNpv),
          freeArea: fmtInt(ll.freeAreaPct) + '% (' + fmtDec(ll.freeAreaHa, 1) + ' ha livres)',
          highlight: true
        },
        {
          label: 'Comparativo Alternativo — ' + alt.label + ' (mesma área)',
          power: fmtDec(alt.capacityMw, 2) + ' ' + alt.unit + ' · ' + fmtDec(alt.annualGenGwh, 2) + ' GWh/ano',
          annualRev: fmtBrl(alt.leaseAnnualRevenue) + '/ano',
          gain: fmtSignedBrl(alt.incrementalAnnualGain) + '/ano' + (alt.incrementalGainPct != null ? (' (' + (alt.incrementalGainPct >= 0 ? '+' : '−') + fmtDec(Math.abs(alt.incrementalGainPct), 0) + '%)') : ''),
          npv: fmtBrl(alt.contractNpv),
          freeArea: fmtInt(alt.freeAreaPct) + '% (' + fmtDec(alt.freeAreaHa, 1) + ' ha livres)'
        },
        {
          label: 'Ganho Incremental (Arrendamento Selecionado vs. Uso Atual)',
          power: 'R$ ' + fmtInt(Math.round(ll.leasePerHaYear)) + '/ha·ano vs. R$ ' + fmtInt(Math.round(ll.currentIncomePerHaYear)) + '/ha·ano',
          annualRev: fmtSignedBrl(ll.incrementalAnnualGain) + '/ano',
          gain: ll.incrementalAnnualGain >= 0 ? 'Acima do uso atual' : 'Abaixo do uso atual',
          npv: fmtSignedBrl(ll.incrementalNpv),
          freeArea: 'Ocupação direta: ' + fmtInt(ll.directFootprintPct) + '% (' + fmtDec(ll.occupiedAreaHa, 1) + ' ha)'
        },
        {
          label: 'Coexistência / Área Livre Remanescente (Arrendamento + Agro)',
          power: 'Eólica ~95% livre vs. Solar Solo ~15% livre',
          annualRev: fmtBrl(ll.leaseAnnualRevenue + ll.retainedAgriIncomeYear) + '/ano',
          gain: fmtSignedBrl(ll.incrementalWithCoexistenceGain) + '/ano (com coexistência)',
          npv: fmtBrl(ll.contractNpv + ll.retainedAgriIncomeYear * ll.pvFactor),
          freeArea: fmtDec(ll.freeAreaHa, 1) + ' ha mantidos (+' + fmtBrl(ll.retainedAgriIncomeYear) + '/ano)'
        }
      ];

      rows.forEach((r) => {
        const tr = document.createElement('tr');
        if (r.highlight) tr.className = 'sim-orient-best-row';
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        th.textContent = r.label;
        tr.appendChild(th);
        [r.power, r.annualRev, r.gain, r.npv, r.freeArea].forEach((val) => {
          const td = document.createElement('td');
          td.textContent = val;
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    }

    const modeDesc = ll.payModel === 'revshare'
      ? ('Modelo % da receita bruta (' + fmtDec(ll.revSharePct, 2) + '% de ' + fmtBrl(ll.plantGrossRevenueYear) + '/ano @ R$ ' + fmtInt(Math.round(ll.energyPriceMwh)) + '/MWh)')
      : ('Modelo fixo (R$ ' + fmtInt(Math.round(ll.fixedRatePerHaYear)) + '/ha·ano)');
    const rateNote = ll.discountRatePct === 0
      ? ' Com taxa de desconto 0%, o VPL equivale à receita nominal acumulada (' + fmtBrl(ll.totalNominalRevenue) + ').'
      : '';
    setTxt(
      'res-ll-footnote',
      modeDesc + '. Em ' + ll.techLabel + ', ' + fmtInt(ll.freeAreaPct) + '% da propriedade (' + fmtDec(ll.freeAreaHa, 1) + ' ha) permanece livre para coexistência (contra ' + fmtInt(alt.freeAreaPct) + '% / ' + fmtDec(alt.freeAreaHa, 1) + ' ha em ' + alt.label + '), podendo reter até ' + fmtBrl(ll.retainedAgriIncomeYear) + '/ano da atividade atual.' + rateNote
    );
  }

  function renderSensitivitySection(sim) {
    const s = (sim && sim.sensitivityStressTest) || computeSensitivityStressTest({
      annualKwh: sim ? sim.totalAnnualKwh : 0,
      tariff: tariffInput ? Number(tariffInput.value) : 0.85,
      capexBrl: sim ? sim.totalCostBrl : 0,
      waccPct: (sim && sim.cashflow25y) ? sim.cashflow25y.waccPct : 8.0,
      swingPct: (sensSwingInput && sensSwingInput.value !== '') ? Number(sensSwingInput.value) : SENSITIVITY_DEFAULTS.swingPct,
      advCapexPct: (sensAdvCapexInput && sensAdvCapexInput.value !== '') ? Number(sensAdvCapexInput.value) : SENSITIVITY_DEFAULTS.advCapexPct,
      advGenPct: (sensAdvGenInput && sensAdvGenInput.value !== '') ? Number(sensAdvGenInput.value) : SENSITIVITY_DEFAULTS.advGenPct,
      advTariffPct: (sensAdvTariffInput && sensAdvTariffInput.value !== '') ? Number(sensAdvTariffInput.value) : SENSITIVITY_DEFAULTS.advTariffPct
    });

    const fmtSignedBrl = (val) => {
      const n = Number.isFinite(val) ? val : 0;
      return (n >= 0 ? '+' : '−') + fmtBrl(Math.abs(n));
    };
    const fmtIrrPb = (sc) => {
      const irrTxt = (sc && sc.irrPct != null && Number.isFinite(sc.irrPct))
        ? (fmtDec(sc.irrPct, 1) + '% a.a.')
        : 'N/D';
      const pbTxt = (sc && sc.paybackYears != null && Number.isFinite(sc.paybackYears))
        ? (fmtDec(sc.paybackYears, 1) + ' anos')
        : 'Sem payback em 25a';
      return irrTxt + ' · ' + pbTxt;
    };

    const top = s.topDriver;
    setTxt(
      'res-sens-summary-badge',
      '±' + fmtDec(s.swingPct, 0) + '% · ' + (s.adverse.isResilient ? 'Resiliente' : 'Sensível')
    );
    setTxt('res-sens-top-driver', top ? ('#1 ' + top.label) : '—');
    setTxt(
      'res-sens-top-spread',
      top ? ('Amplitude Δ VPL: ' + fmtBrl(top.spreadNpv) + ' (±' + fmtDec(s.swingPct, 0) + '%)') : '—'
    );

    setTxt('res-sens-adv-npv', fmtBrl(s.adverse.npv));
    setTxt(
      'res-sens-adv-npv-delta',
      fmtSignedBrl(s.adverse.deltaVsBaseNpv) + ' vs. Base (' + fmtBrl(s.base.npv) + ')'
    );

    setTxt(
      'res-sens-adv-irr',
      s.adverse.irrPct != null ? (fmtDec(s.adverse.irrPct, 1) + '% a.a.') : 'N/D'
    );
    setTxt(
      'res-sens-adv-payback',
      s.adverse.paybackYears != null
        ? ('Payback desc.: ' + fmtDec(s.adverse.paybackYears, 1) + ' anos')
        : 'Sem payback em 25a'
    );

    setTxt('res-sens-resilience', s.adverse.resilienceLabel);
    setTxt(
      'res-sens-resilience-sub',
      'CAPEX +' + fmtDec(s.advCapexPct, 0) + '% · Geração -' + fmtDec(s.advGenPct, 0) + '% · Tarifa -' + fmtDec(s.advTariffPct, 0) + '%'
    );
    const resEl = document.getElementById('res-sens-resilience');
    if (resEl) {
      resEl.classList.toggle('sim-sens-resilient', s.adverse.isResilient);
      resEl.classList.toggle('sim-sens-vulnerable', !s.adverse.isResilient);
    }

    const tornadoList = document.getElementById('sim-sens-tornado-list');
    if (tornadoList) {
      while (tornadoList.firstChild) tornadoList.removeChild(tornadoList.firstChild);
      const scaleMax = s.maxAbsDelta > 0 ? s.maxAbsDelta : 1;
      s.drivers.forEach((d) => {
        const row = document.createElement('div');
        row.className = 'sim-sens-tornado-row';
        row.setAttribute('role', 'listitem');

        const lbl = document.createElement('div');
        lbl.className = 'sim-sens-tornado-label';
        lbl.textContent = '#' + d.rank + ' ' + d.label + ' (' + d.unfavLabel + ' / ' + d.favLabel + ')';

        const track = document.createElement('div');
        track.className = 'sim-sens-tornado-track';
        track.setAttribute(
          'aria-label',
          d.label + ': impacto desfavorável ' + fmtSignedBrl(d.deltaUnfavorable) + ', favorável ' + fmtSignedBrl(d.deltaFavorable)
        );

        const negHalf = document.createElement('div');
        negHalf.className = 'sim-sens-tornado-half is-neg';
        const negBar = document.createElement('div');
        negBar.className = 'sim-sens-tornado-bar-neg';
        const negPct = Math.max(0, Math.min(100, (Math.abs(Math.min(0, d.deltaUnfavorable)) / scaleMax) * 100));
        negBar.style.width = negPct.toFixed(1) + '%';
        negHalf.appendChild(negBar);

        const posHalf = document.createElement('div');
        posHalf.className = 'sim-sens-tornado-half is-pos';
        const posBar = document.createElement('div');
        posBar.className = 'sim-sens-tornado-bar-pos';
        const posPct = Math.max(0, Math.min(100, (Math.max(0, d.deltaFavorable) / scaleMax) * 100));
        posBar.style.width = posPct.toFixed(1) + '%';
        posHalf.appendChild(posBar);

        track.appendChild(negHalf);
        track.appendChild(posHalf);

        const val = document.createElement('div');
        val.className = 'sim-sens-tornado-val';
        val.textContent = 'Δ ' + fmtBrl(d.spreadNpv);

        row.appendChild(lbl);
        row.appendChild(track);
        row.appendChild(val);
        tornadoList.appendChild(row);
      });
    }

    const tbody = document.getElementById('res-sens-table-body');
    if (tbody) {
      while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
      const tableRows = [
        {
          label: 'Cenário Base',
          unfavNpv: fmtBrl(s.base.npv),
          favNpv: fmtBrl(s.base.npv),
          spread: fmtBrl(0),
          irrPb: fmtIrrPb(s.base),
          resilient: s.base.isResilient ? 'Sim (VPL > 0)' : 'Não (VPL ≤ 0)'
        }
      ];
      s.drivers.forEach((d) => {
        tableRows.push({
          label: d.label + ' (' + d.unfavLabel + ' / ' + d.favLabel + ')',
          unfavNpv: fmtBrl(d.unfavorable.npv),
          favNpv: fmtBrl(d.favorable.npv),
          spread: fmtBrl(d.spreadNpv),
          irrPb: fmtIrrPb(d.unfavorable),
          resilient: d.unfavorable.isResilient ? 'Sim (VPL > 0)' : 'Não (VPL ≤ 0)'
        });
      });
      tableRows.push({
        label: 'Cenário Adverso Combinado (CAPEX +' + fmtDec(s.advCapexPct, 0) + '%, Geração -' + fmtDec(s.advGenPct, 0) + '%, Tarifa -' + fmtDec(s.advTariffPct, 0) + '%)',
        unfavNpv: fmtBrl(s.adverse.npv),
        favNpv: fmtBrl(s.base.npv),
        spread: fmtSignedBrl(s.adverse.deltaVsBaseNpv),
        irrPb: fmtIrrPb(s.adverse),
        resilient: s.adverse.resilienceLabel
      });

      tableRows.forEach((r) => {
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.setAttribute('scope', 'row');
        th.textContent = r.label;
        const tdUnfav = document.createElement('td');
        tdUnfav.textContent = r.unfavNpv;
        const tdFav = document.createElement('td');
        tdFav.textContent = r.favNpv;
        const tdSpread = document.createElement('td');
        tdSpread.textContent = r.spread;
        const tdIrr = document.createElement('td');
        tdIrr.textContent = r.irrPb;
        const tdRes = document.createElement('td');
        tdRes.textContent = r.resilient;
        tr.appendChild(th);
        tr.appendChild(tdUnfav);
        tr.appendChild(tdFav);
        tr.appendChild(tdSpread);
        tr.appendChild(tdIrr);
        tr.appendChild(tdRes);
        tbody.appendChild(tr);
      });
    }

    setTxt(
      'res-sens-footnote',
      'Motor 25 anos (Lei 14.300) · Tornado ±' + fmtDec(s.swingPct, 0) + '% · ' +
      'Adverso Combinado: CAPEX +' + fmtDec(s.advCapexPct, 0) + '%, Geração -' + fmtDec(s.advGenPct, 0) + '%, Tarifa -' + fmtDec(s.advTariffPct, 0) + '% · ' +
      'VPL Base ' + fmtBrl(s.base.npv) + ' → VPL Adverso ' + fmtBrl(s.adverse.npv) + ' (' + s.adverse.resilienceLabel + ').'
    );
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
    TARIFF_REGION_PRESETS,
    FIOB_RULES,
    computeLei14300Metrics,
    computeCashflow25y,
    SOLAR_FINANCING_PRESETS,
    computeSolarFinancing,
    computeBankabilityP50P75P90,
    computeLossWaterfallAndOrientation,
    GROUP_A_DEFAULTS,
    GROUP_A_PRESETS,
    computeGroupAAclComparison,
    computeNrelAtbComparison,
    computeSensitivityMatrix,
    computeMpptValidation,
    derivePanelQtyFromKwp,
    resolveSinCo2Factor,
    getBatteryRoundTripEff,
    resolveScaledLoad24h,
    computeBessWhiteTariff,
    MICROGRID_DEFAULTS,
    MICROGRID_PRESETS,
    computeHybridMicrogridDiesel,
    serializeSimulationParams,
    parseSimulationParams,
    DAYS_IN_MONTH,
    SCENARIO_A_STORAGE_KEY,
    resolveMonthlyResourceData,
    computeMonthlySceeBalance,
    buildScenarioSnapshot,
    computeScenarioComparison,
    runSimulationMath,
    sanitizeCsvCell,
    buildCsvContent,
    PROJECT_JSON_SCHEMA,
    PROJECT_JSON_MAX_BYTES,
    sanitizeLocationLabel,
    PROPOSAL_DEFAULTS,
    sanitizeProposalText,
    computeAneelHomologationSchedule,
    ESG_DEFAULTS,
    computeEsgAndCarbonCredits,
    SUBSCRIPTION_DEFAULTS,
    computeSubscriptionVsOwnPv,
    EXPANSION_DEFAULTS,
    computePhasedExpansion,
    CIRCULAR_DEFAULTS,
    computeCircularEconomyAndRepowering,
    FLEET_DEFAULTS,
    computeEvFleetSolarCharging,
    PEAKSHAVING_DEFAULTS,
    computePeakShavingBess,
    COMMUNITY_DEFAULTS,
    computeCommunitySolarImpact,
    PPA_DEFAULTS,
    computeCorporatePpaVsCapex,
    OM_SLA_DEFAULTS,
    computeInsuranceAndOmSla,
    CURTAILMENT_DEFAULTS,
    computeCurtailmentAndZeroGrid,
    B2B_TAX_DEFAULTS,
    computeB2bAfterTaxCashflow,
    HVAC_DC_DEFAULTS,
    computeHvacAndDataCenterSolar,
    SENSITIVITY_DEFAULTS,
    computeSensitivityStressTest,
    EFFICIENCY_FIRST_DEFAULTS,
    computeEnergyEfficiencyFirst,
    CARPORT_DEFAULTS,
    computeSolarCarport,
    LAND_LEASE_DEFAULTS,
    computeLandLeaseB2b,
    slugifyProjectName,
    computeTiltFactor,
    computeIrrPct,
    buildExecutiveSummary,
    buildProjectJsonPayload,
    validateAndSanitizeProjectJson
  };
}
