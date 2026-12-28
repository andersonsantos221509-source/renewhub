[... earlier output omitted: 8150 lines, 364067 characters dropped from the start ...]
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
    slugifyProjectName,
    computeTiltFactor,
    computeIrrPct,
    buildExecutiveSummary,
    buildProjectJsonPayload,
    validateAndSanitizeProjectJson
  };
}
