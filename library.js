[... earlier output omitted: 8599 lines, 370975 characters dropped from the start ...]
        kpiFreedSub.textContent =
          "Redução de corrente: " + fmtNumBr(res.currentReductionPct, 1) + "% (S: " +
          fmtNumBr(res.sBeforeKva, 1) + " → " + fmtNumBr(res.sAfterKva, 1) + " kVA)";
      }

      if (kpiFine) kpiFine.textContent = fmtBrl(res.monthlyFineBrl) + "/mês";
      if (kpiFineSub) {
        kpiFineSub.textContent =
          res.ereMonthKvarh > 0
            ? fmtBrl(res.annualFineBrl) + "/ano · " + fmtNumBr(res.ereMonthKvarh, 0) + " kVArh/mês"
            : "FP atual ≥ 0,92 (sem multa ERE ANEEL)";
      }

      if (kpiPayback) {
        kpiPayback.textContent =
          res.paybackMonths !== null
            ? fmtNumBr(res.paybackMonths, 1) + " meses"
            : (res.alreadyCompliant ? "Não aplicável" : "Sem multa ERE");
      }
      if (kpiPaybackSub) {
        kpiPaybackSub.textContent =
          res.paybackYears !== null
            ? fmtNumBr(res.paybackYears, 2) + " anos · CAPEX " + fmtBrl(res.capexBrl)
            : "CAPEX estimado: " + fmtBrl(res.capexBrl);
      }

      if (tbodyEl) {
        tbodyEl.textContent = "";
        appendRow(
          "Reativo necessário (Q_banco)",
          fmtNumBr(res.requiredKvar, 2) + " kVAr",
          "P · (tan(acos(FP1)) − tan(acos(FP2))) · tan1=" + fmtNumBr(res.tan1, 3) + ", tan2=" + fmtNumBr(res.tan2, 3)
        );
        appendRow(
          "Banco comercial sugerido (múltiplo 5 kVAr)",
          fmtNumBr(res.suggestedBankKvar, 0) + " kVAr",
          res.recommendedStages + " · reator dessintonizado 7% (189 Hz) ou 14% (134 Hz)"
        );
        appendRow(
          "Potência aparente (Antes → Depois)",
          fmtNumBr(res.sBeforeKva, 2) + " → " + fmtNumBr(res.sAfterKva, 2) + " kVA",
          "Capacidade liberada em transformador/cabos: " + fmtNumBr(res.freedCapacityKva, 2) + " kVA (−" + fmtNumBr(res.currentReductionPct, 1) + "% I)"
        );
        appendRow(
          "Potência reativa (Antes → Depois)",
          fmtNumBr(res.qBeforeKvar, 2) + " → " + fmtNumBr(res.qAfterKvar, 2) + " kVAr",
          "FP1 = " + fmtNumBr(res.fpCurrent, 2) + " → FP2 = " + fmtNumBr(res.alreadyCompliant ? res.fpCurrent : res.fpTarget, 2)
        );
        appendRow(
          "Energia ativa mensal",
          fmtNumBr(res.activeEnergyMonthKwh, 0) + " kWh/mês",
          fmtNumBr(res.activePowerKw, 1) + " kW × " + fmtNumBr(res.hoursPerMonth, 0) + " h/mês"
        );
        appendRow(
          "Energia Reativa Excedente (ERE)",
          fmtNumBr(res.ereMonthKvarh, 1) + " kVArh/mês",
          "PRODIST Módulo 8 (FP_ref = 0,92): E_ativa · (0,92 / FP1 − 1) se FP1 < 0,92"
        );
        appendRow(
          "Multa ERE evitada (Mensal / Anual)",
          fmtBrl(res.monthlyFineBrl) + " / " + fmtBrl(res.annualFineBrl),
          "Tarifa ERE editável: " + fmtBrl(res.ereTariffBrlKvarh, "/kVArh")
        );
        appendRow(
          "CAPEX estimado & Payback",
          fmtBrl(res.capexBrl) + " · " + (res.paybackMonths !== null ? fmtNumBr(res.paybackMonths, 1) + " meses" : "—"),
          "Referência " + fmtBrl(res.capexBrlPerKvar, "/kVAr") + (res.paybackYears !== null ? " (" + fmtNumBr(res.paybackYears, 2) + " anos)" : " (sem multa ERE)")
        );
      }

      if (harmonicEl) {
        harmonicEl.textContent = res.harmonicAlert;
        harmonicEl.classList.remove("hidden");
      }

      if (noteEl) {
        noteEl.textContent =
          "Base regulatória: ANEEL PRODIST Módulo 8 e REN 1000/2021 (FP mínimo de referência = 0,92 indutivo das 6h às 24h e capacitivo das 0h às 6h). Confirme a tarifa ERE da distribuidora na fatura do Grupo A e dimensione o controlador com TC na entrada geral.";
      }
    }

    form.addEventListener("input", render);
    form.addEventListener("change", render);

    root.querySelectorAll("[data-pf-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-pf-preset") || "").split(",");
        if (parts.length >= 4) {
          if (powerInput) powerInput.value = parts[0];
          if (fp1Input) fp1Input.value = parts[1];
          if (fp2Input) fp2Input.value = parts[2];
          if (hoursInput) hoursInput.value = parts[3];
        }
        render();
      });
    });

    render();
  }


  /*
   * Calculadora de Agrivoltaico (APV — Uso Duplo do Solo & LER — Fraunhofer ISE / NREL InSPIRE / Embrapa).
   * Determinística, zero API externa, perfis de cultura explicitamente rotulados como referências editáveis.
   */
  const APV_CROP_PROFILES = {
    hortalicas: {
      label: "Hortaliças / Folhosas (referência editável)",
      apvDensityMwpHa: 0.45,
      yieldRetentionPct: 95,
      waterSavingsPct: 22,
      baseWaterM3HaYear: 4500,
      baseAgriRevenueBrlHaYear: 38000
    },
    cafe_fruticultura: {
      label: "Café / Fruticultura (referência editável)",
      apvDensityMwpHa: 0.40,
      yieldRetentionPct: 90,
      waterSavingsPct: 18,
      baseWaterM3HaYear: 3200,
      baseAgriRevenueBrlHaYear: 26000
    },
    pastagem: {
      label: "Pastagem / Pecuária (referência editável)",
      apvDensityMwpHa: 0.60,
      yieldRetentionPct: 88,
      waterSavingsPct: 15,
      baseWaterM3HaYear: 1200,
      baseAgriRevenueBrlHaYear: 6500
    }
  };

  const APV_REFERENCE_NOTE =
    "Nota metodológica: os perfis de cultura (densidade APV, retenção agrícola e economia de água) são referências editáveis baseadas em estudos Fraunhofer ISE, NREL InSPIRE e Embrapa; ajuste conforme microclima, espaçamento de fileiras e manejo agronômico local.";

  function calculateAgrivoltaicsLer(input) {
    const src = input && typeof input === "object" ? input : {};
    const parseNum = (raw, fallback) => {
      if (raw === undefined) return fallback;
      if (raw === null || raw === "" || typeof raw === "boolean") return NaN;
      return Number(raw);
    };

    const cropProfileKey = src.cropProfile === undefined ? "hortalicas" : String(src.cropProfile);
    const profile = Object.prototype.hasOwnProperty.call(APV_CROP_PROFILES, cropProfileKey)
      ? APV_CROP_PROFILES[cropProfileKey]
      : null;
    if (!profile) {
      return {
        ok: false,
        error: "Perfil de cultura inválido. Selecione 'hortalicas', 'cafe_fruticultura' ou 'pastagem'."
      };
    }

    const areaHa = parseNum(src.areaHa, 5);
    const apvDensityMwpHa = parseNum(src.apvDensityMwpHa, profile.apvDensityMwpHa);
    const monoPvDensityMwpHa = parseNum(src.monoPvDensityMwpHa, 1.0);
    const yieldRetentionPct = parseNum(src.yieldRetentionPct, profile.yieldRetentionPct);
    const waterSavingsPct = parseNum(src.waterSavingsPct, profile.waterSavingsPct);
    const baseWaterM3HaYear = parseNum(src.baseWaterM3HaYear, profile.baseWaterM3HaYear);
    const hsp = parseNum(src.hsp, 5.2);
    const pr = parseNum(src.pr, 0.80);
    const baseAgriRevenueBrlHaYear = parseNum(src.baseAgriRevenueBrlHaYear, profile.baseAgriRevenueBrlHaYear);
    const energyTariffBrlKwh = parseNum(src.energyTariffBrlKwh, 0.45);

    if (!Number.isFinite(areaHa) || areaHa <= 0 || areaHa > 50000) {
      return { ok: false, error: "Área cultivada (ha) deve ser um número finito maior que 0 e até 50.000 ha." };
    }
    if (!Number.isFinite(apvDensityMwpHa) || apvDensityMwpHa < 0.2 || apvDensityMwpHa > 0.8) {
      return { ok: false, error: "Densidade fotovoltaica em APV deve estar entre 0,2 e 0,8 MWp/ha." };
    }
    if (!Number.isFinite(monoPvDensityMwpHa) || monoPvDensityMwpHa < 0.5 || monoPvDensityMwpHa > 1.5) {
      return { ok: false, error: "Densidade FV convencional de referência (solo) deve estar entre 0,5 e 1,5 MWp/ha." };
    }
    if (!Number.isFinite(yieldRetentionPct) || yieldRetentionPct < 0 || yieldRetentionPct > 120) {
      return { ok: false, error: "Retenção de produtividade agrícola sob APV deve estar entre 0% e 120%." };
    }
    if (!Number.isFinite(waterSavingsPct) || waterSavingsPct < 0 || waterSavingsPct > 50) {
      return { ok: false, error: "Economia de água de irrigação deve estar entre 0% e 50%." };
    }
    if (!Number.isFinite(baseWaterM3HaYear) || baseWaterM3HaYear < 0) {
      return { ok: false, error: "Demanda base de irrigação (m³/ha·ano) deve ser um número finito maior ou igual a 0." };
    }
    if (!Number.isFinite(hsp) || hsp < 2.0 || hsp > 8.0) {
      return { ok: false, error: "Irradiação solar (HSP) deve estar entre 2,0 e 8,0 kWh/m²·dia." };
    }
    if (!Number.isFinite(pr) || pr < 0.60 || pr > 0.90) {
      return { ok: false, error: "Performance Ratio (PR) deve estar entre 0,60 e 0,90." };
    }
    if (!Number.isFinite(baseAgriRevenueBrlHaYear) || baseAgriRevenueBrlHaYear < 0) {
      return { ok: false, error: "Receita agrícola base (R$/ha·ano) deve ser um número finito maior ou igual a 0." };
    }
    if (!Number.isFinite(energyTariffBrlKwh) || energyTariffBrlKwh <= 0) {
      return { ok: false, error: "Tarifa/PPA de energia elétrica (R$/kWh) deve ser um número finito maior que 0." };
    }

    const apvPowerMwp = areaHa * apvDensityMwpHa;
    const apvPowerKwp = apvPowerMwp * 1000;
    const monoPvPowerMwp = areaHa * monoPvDensityMwpHa;
    const monoPvPowerKwp = monoPvPowerMwp * 1000;

    const apvAnnualMwh = (apvPowerKwp * hsp * 365 * pr) / 1000;
    const monoPvAnnualMwh = (monoPvPowerKwp * hsp * 365 * pr) / 1000;

    const agroRatio = yieldRetentionPct / 100;
    const pvRatio = monoPvAnnualMwh > 0 ? apvAnnualMwh / monoPvAnnualMwh : 0;
    const ler = agroRatio + pvRatio;
    const lerGainPct = (ler - 1) * 100;

    const baseWaterM3Year = areaHa * baseWaterM3HaYear;
    const waterSavedM3Year = baseWaterM3Year * (waterSavingsPct / 100);

    const monoAgriRevenueYearBrl = areaHa * baseAgriRevenueBrlHaYear;
    const apvAgriRevenueYearBrl = monoAgriRevenueYearBrl * agroRatio;
    const apvEnergyRevenueYearBrl = apvAnnualMwh * 1000 * energyTariffBrlKwh;
    const combinedApvRevenueYearBrl = apvAgriRevenueYearBrl + apvEnergyRevenueYearBrl;
    const revenueDeltaVsMonoAgriBrl = combinedApvRevenueYearBrl - monoAgriRevenueYearBrl;
    const revenueGainPctVsMonoAgri =
      monoAgriRevenueYearBrl > 0 ? (revenueDeltaVsMonoAgriBrl / monoAgriRevenueYearBrl) * 100 : null;

    const gridFactorTco2Mwh =
      typeof window !== "undefined" &&
      window.RenewHubBenchmarks &&
      typeof window.RenewHubBenchmarks.getBrazilCo2Factor === "function"
        ? window.RenewHubBenchmarks.getBrazilCo2Factor("avoided")
        : 0.2870;
    const avoidedTco2Year = apvAnnualMwh * gridFactorTco2Mwh;

    return {
      ok: true,
      cropProfile: cropProfileKey,
      cropLabel: profile.label,
      areaHa,
      apvDensityMwpHa,
      monoPvDensityMwpHa,
      yieldRetentionPct,
      waterSavingsPct,
      baseWaterM3HaYear,
      hsp,
      pr,
      baseAgriRevenueBrlHaYear,
      energyTariffBrlKwh,
      apvPowerMwp,
      apvPowerKwp,
      monoPvPowerMwp,
      monoPvPowerKwp,
      apvAnnualMwh,
      monoPvAnnualMwh,
      agroRatio,
      pvRatio,
      ler,
      lerGainPct,
      baseWaterM3Year,
      waterSavedM3Year,
      monoAgriRevenueYearBrl,
      apvAgriRevenueYearBrl,
      apvEnergyRevenueYearBrl,
      combinedApvRevenueYearBrl,
      revenueDeltaVsMonoAgriBrl,
      revenueGainPctVsMonoAgri,
      gridFactorTco2Mwh,
      avoidedTco2Year,
      referenceNote: APV_REFERENCE_NOTE
    };
  }

  function initAgrivoltaicsLerCalculator() {
    const root = document.querySelector("[data-apv-calc]");
    if (!root) return;

    const form = root.querySelector("#apv-form");
    const areaInput = root.querySelector("#apv-area");
    const profileSelect = root.querySelector("#apv-profile");
    const densityInput = root.querySelector("#apv-density");
    const monoDensityInput = root.querySelector("#apv-mono-density");
    const retentionInput = root.querySelector("#apv-retention");
    const waterSavInput = root.querySelector("#apv-water-savings");
    const baseWaterInput = root.querySelector("#apv-base-water");
    const hspInput = root.querySelector("#apv-hsp");
    const prInput = root.querySelector("#apv-pr");
    const agriRevInput = root.querySelector("#apv-agri-revenue");
    const tariffInput = root.querySelector("#apv-tariff");

    const statusEl = root.querySelector("[data-apv-status]");
    const alertEl = root.querySelector("[data-apv-alert]");
    const kpiPower = root.querySelector("[data-apv-kpi-power]");
    const kpiPowerSub = root.querySelector("[data-apv-kpi-power-sub]");
    const kpiLer = root.querySelector("[data-apv-kpi-ler]");
    const kpiLerSub = root.querySelector("[data-apv-kpi-ler-sub]");
    const kpiWater = root.querySelector("[data-apv-kpi-water]");
    const kpiWaterSub = root.querySelector("[data-apv-kpi-water-sub]");
    const kpiRev = root.querySelector("[data-apv-kpi-rev]");
    const kpiRevSub = root.querySelector("[data-apv-kpi-rev-sub]");
    const tbodyEl = root.querySelector("[data-apv-tbody]");
    const noteEl = root.querySelector("[data-apv-note]");

    if (!form) return;

    function applyCropProfileDefaults(profileKey) {
      const prof = Object.prototype.hasOwnProperty.call(APV_CROP_PROFILES, profileKey)
        ? APV_CROP_PROFILES[profileKey]
        : null;
      if (!prof) return;
      if (densityInput) densityInput.value = String(prof.apvDensityMwpHa);
      if (retentionInput) retentionInput.value = String(prof.yieldRetentionPct);
      if (waterSavInput) waterSavInput.value = String(prof.waterSavingsPct);
      if (baseWaterInput) baseWaterInput.value = String(prof.baseWaterM3HaYear);
      if (agriRevInput) agriRevInput.value = String(prof.baseAgriRevenueBrlHaYear);
    }

    function setAlert(msg, isError) {
      if (!alertEl) return;
      if (!msg) {
        alertEl.textContent = "";
        alertEl.classList.add("hidden");
      } else {
        alertEl.textContent = msg;
        alertEl.classList.remove("hidden");
        alertEl.classList.toggle("calc-warn-danger", Boolean(isError));
      }
    }

    function render() {
      const res = calculateAgrivoltaicsLer({
        areaHa: areaInput ? areaInput.value : 5,
        cropProfile: profileSelect ? profileSelect.value : "hortalicas",
        apvDensityMwpHa: densityInput ? densityInput.value : 0.45,
        monoPvDensityMwpHa: monoDensityInput ? monoDensityInput.value : 1.0,
        yieldRetentionPct: retentionInput ? retentionInput.value : 95,
        waterSavingsPct: waterSavInput ? waterSavInput.value : 22,
        baseWaterM3HaYear: baseWaterInput ? baseWaterInput.value : 4500,
        hsp: hspInput ? hspInput.value : 5.2,
        pr: prInput ? prInput.value : 0.80,
        baseAgriRevenueBrlHaYear: agriRevInput ? agriRevInput.value : 38000,
        energyTariffBrlKwh: tariffInput ? tariffInput.value : 0.45
      });

      if (noteEl) noteEl.textContent = APV_REFERENCE_NOTE;

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-err";
        }
        setAlert(res.error, true);
        if (kpiPower) kpiPower.textContent = "—";
        if (kpiPowerSub) kpiPowerSub.textContent = "";
        if (kpiLer) kpiLer.textContent = "—";
        if (kpiLerSub) kpiLerSub.textContent = "";
        if (kpiWater) kpiWater.textContent = "—";
        if (kpiWaterSub) kpiWaterSub.textContent = "";
        if (kpiRev) kpiRev.textContent = "—";
        if (kpiRevSub) kpiRevSub.textContent = "";
        if (tbodyEl) {
          tbodyEl.textContent = "";
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.setAttribute("scope", "row");
          th.textContent = "Corrija os campos";
          const td = document.createElement("td");
          td.setAttribute("colspan", "2");
          td.textContent = res.error;
          tr.appendChild(th);
          tr.appendChild(td);
          tbodyEl.appendChild(tr);
        }
        return;
      }

      const lerPositive = res.ler >= 1.0;
      if (statusEl) {
        const gainStr = (res.lerGainPct >= 0 ? "+" : "") + fmtNumBr(res.lerGainPct, 1) + "%";
        statusEl.textContent =
          "LER " + fmtNumBr(res.ler, 2) + " (" + gainStr + " uso do solo)";
        statusEl.className =
          "calc-status-badge " + (res.ler >= 1.2 ? "calc-status-ok" : lerPositive ? "calc-status-warn" : "calc-status-err");
      }
      setAlert(
        lerPositive
          ? ""
          : "LER abaixo de 1,00 indica menor eficiência de uso do solo que monoculturas separadas; revise densidade APV ou retenção agrícola.",
        !lerPositive
      );

      if (kpiPower) kpiPower.textContent = fmtNumBr(res.apvPowerKwp, 0) + " kWp";
      if (kpiPowerSub) {
        kpiPowerSub.textContent =
          fmtNumBr(res.apvAnnualMwh, 1) + " MWh/ano (" + fmtNumBr(res.apvPowerMwp, 2) + " MWp)";
      }
      if (kpiLer) kpiLer.textContent = fmtNumBr(res.ler, 2);
      if (kpiLerSub) {
        kpiLerSub.textContent =
          (res.lerGainPct >= 0 ? "+" : "") +
          fmtNumBr(res.lerGainPct, 1) +
          "% vs. monocultura (Agro " +
          fmtNumBr(res.agroRatio, 2) +
          " + FV " +
          fmtNumBr(res.pvRatio, 2) +
          ")";
      }
      if (kpiWater) kpiWater.textContent = fmtNumBr(res.waterSavedM3Year, 0) + " m³/ano";
      if (kpiWaterSub) {
        kpiWaterSub.textContent =
          fmtNumBr(res.waterSavingsPct, 1) + "% sobre " + fmtNumBr(res.baseWaterM3Year, 0) + " m³/ano";
      }
      if (kpiRev) kpiRev.textContent = "R$ " + fmtNumBr(res.combinedApvRevenueYearBrl, 0) + "/ano";
      if (kpiRevSub) {
        const deltaSign = res.revenueDeltaVsMonoAgriBrl >= 0 ? "+" : "";
        const pctTxt =
          res.revenueGainPctVsMonoAgri !== null
            ? " (" + deltaSign + fmtNumBr(res.revenueGainPctVsMonoAgri, 1) + "%)"
            : "";
        kpiRevSub.textContent =
          deltaSign +
          "R$ " +
          fmtNumBr(res.revenueDeltaVsMonoAgriBrl, 0) +
          pctTxt +
          " · " +
          fmtNumBr(res.avoidedTco2Year, 1) +
          " tCO₂/ano";
      }

      if (tbodyEl) {
        tbodyEl.textContent = "";
        const rows = [
          [
            "Perfil de cultura (referência editável)",
            res.cropLabel,
            "Área: " + fmtNumBr(res.areaHa, 2) + " ha · Densidade APV: " + fmtNumBr(res.apvDensityMwpHa, 2) + " MWp/ha"
          ],
          [
            "Potência FV instalada em APV",
            fmtNumBr(res.apvPowerKwp, 0) + " kWp (" + fmtNumBr(res.apvPowerMwp, 2) + " MWp)",
            "Ref. FV solo convencional: " + fmtNumBr(res.monoPvPowerKwp, 0) + " kWp (" + fmtNumBr(res.monoPvDensityMwpHa, 2) + " MWp/ha)"
          ],
          [
            "Geração elétrica anual em APV",
            fmtNumBr(res.apvAnnualMwh, 1) + " MWh/ano",
            "HSP " + fmtNumBr(res.hsp, 2) + " kWh/m²·dia · PR " + fmtNumBr(res.pr * 100, 0) + "% · Ref. solo: " + fmtNumBr(res.monoPvAnnualMwh, 1) + " MWh/ano"
          ],
          [
            "Parcela agrícola do LER (Y_agro,APV / Y_agro,mono)",
            fmtNumBr(res.agroRatio, 2),
            "Retenção agrícola editável: " + fmtNumBr(res.yieldRetentionPct, 1) + "% (faixa 0–120%)"
          ],
          [
            "Parcela FV do LER (E_FV,APV / E_FV,mono)",
            fmtNumBr(res.pvRatio, 2),
            "Razão de geração APV vs. usina solo convencional na mesma área"
          ],
          [
            "LER — Land Equivalent Ratio",
            fmtNumBr(res.ler, 2) + " (" + (res.lerGainPct >= 0 ? "+" : "") + fmtNumBr(res.lerGainPct, 1) + "%)",
            "LER > 1,00 comprova ganho de produtividade combinada do solo (Fraunhofer ISE / NREL InSPIRE)"
          ],
          [
            "Economia de água de irrigação",
            fmtNumBr(res.waterSavedM3Year, 0) + " m³/ano",
            fmtNumBr(res.waterSavingsPct, 1) + "% de redução por microclima/sombreamento sobre " + fmtNumBr(res.baseWaterM3Year, 0) + " m³/ano"
          ],
          [
            "Receita agrícola em monocultura vs. APV",
            "R$ " + fmtNumBr(res.monoAgriRevenueYearBrl, 0) + " → R$ " + fmtNumBr(res.apvAgriRevenueYearBrl, 0) + "/ano",
            "Base editável: R$ " + fmtNumBr(res.baseAgriRevenueBrlHaYear, 0) + "/ha·ano"
          ],
          [
            "Receita elétrica anual APV",
            "R$ " + fmtNumBr(res.apvEnergyRevenueYearBrl, 0) + "/ano",
            "Tarifa / PPA editável: R$ " + fmtNumBr(res.energyTariffBrlKwh, 2) + "/kWh"
          ],
          [
            "Receita combinada APV vs. monocultura agrícola",
            "R$ " + fmtNumBr(res.combinedApvRevenueYearBrl, 0) + "/ano",
            "Delta: " +
              (res.revenueDeltaVsMonoAgriBrl >= 0 ? "+" : "") +
              "R$ " +
              fmtNumBr(res.revenueDeltaVsMonoAgriBrl, 0) +
              "/ano" +
              (res.revenueGainPctVsMonoAgri !== null
                ? " (" + (res.revenueGainPctVsMonoAgri >= 0 ? "+" : "") + fmtNumBr(res.revenueGainPctVsMonoAgri, 1) + "%)"
                : "")
          ],
          [
            "Emissões evitadas no SIN",
            fmtNumBr(res.avoidedTco2Year, 2) + " tCO₂/ano",
            "Fator SIN (benchmarks.js): " + fmtNumBr(res.gridFactorTco2Mwh, 4) + " tCO₂/MWh"
          ]
        ];
        rows.forEach(([label, val, ref]) => {
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.setAttribute("scope", "row");
          th.textContent = label;
          const tdVal = document.createElement("td");
          tdVal.className = "num";
          tdVal.textContent = val;
          const tdRef = document.createElement("td");
          tdRef.textContent = ref;
          tr.appendChild(th);
          tr.appendChild(tdVal);
          tr.appendChild(tdRef);
          tbodyEl.appendChild(tr);
        });
      }
    }

    if (profileSelect) {
      profileSelect.addEventListener("change", () => {
        applyCropProfileDefaults(profileSelect.value);
        render();
      });
    }

    root.querySelectorAll("[data-apv-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = (btn.getAttribute("data-apv-preset") || "").split(",");
        const [profKey, areaVal] = parts;
        if (profileSelect && profKey) profileSelect.value = profKey;
        applyCropProfileDefaults(profKey);
        if (areaInput && areaVal) areaInput.value = areaVal;
        render();
      });
    });

    form.addEventListener("input", render);
    form.addEventListener("change", render);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      render();
    });

    render();
  }


  /* =========================================================
     Calculadora de Transformador Elevador MT (NBR 5356 / 5440)
     ========================================================= */
  const MV_TRANSFORMER_ABNT_TABLE = [
    { kva: 75, p0: 250, pk: 1200 },
    { kva: 112.5, p0: 340, pk: 1650 },
    { kva: 150, p0: 420, pk: 2050 },
    { kva: 225, p0: 570, pk: 2800 },
    { kva: 300, p0: 710, pk: 3550 },
    { kva: 500, p0: 1050, pk: 5400 },
    { kva: 750, p0: 1450, pk: 7600 },
    { kva: 1000, p0: 1800, pk: 9800 },
    { kva: 1250, p0: 2150, pk: 11800 },
    { kva: 1500, p0: 2500, pk: 13800 },
    { kva: 2000, p0: 3150, pk: 17500 },
    { kva: 2500, p0: 3750, pk: 21000 }
  ];

  const MV_TRANSFORMER_VOLTAGES_KV = [13.8, 23.1, 34.5];
  const MV_TRANSFORMER_LV_VOLTAGES_V = [220, 380, 480, 800];

  function parseStrictNum(val, fallback) {
    if (val === undefined) return fallback;
    if (val === null || typeof val === "boolean") return NaN;
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (!trimmed) return NaN;
      return Number(trimmed.replace(",", "."));
    }
    return Number(val);
  }

  function calculateMvTransformerSizing(input) {
    const cfg = input && typeof input === "object" ? input : {};
    const acPowerKw = parseStrictNum(cfg.acPowerKw, 500);
    const powerFactor = parseStrictNum(cfg.powerFactor, 0.95);
    const mvVoltageKv = parseStrictNum(cfg.mvVoltageKv, 13.8);
    const lvVoltageV = parseStrictNum(cfg.lvVoltageV, 380);
    const transformerType =
      cfg.transformerType === undefined ? "oleo" : String(cfg.transformerType).trim().toLowerCase();
    const equivHoursYear = parseStrictNum(cfg.equivHoursYear, 1650);

    if (!Number.isFinite(acPowerKw) || acPowerKw < 75 || acPowerKw > 5000) {
      return { ok: false, error: "Potência CA da usina deve estar entre 75 e 5.000 kW." };
    }
    if (!Number.isFinite(powerFactor) || powerFactor < 0.92 || powerFactor > 1.0) {
      return { ok: false, error: "Fator de potência deve estar entre 0,92 e 1,00." };
    }
    if (!Number.isFinite(mvVoltageKv) || !MV_TRANSFORMER_VOLTAGES_KV.includes(mvVoltageKv)) {
      return { ok: false, error: "Tensão MT deve ser 13,8 kV, 23,1 kV ou 34,5 kV." };
    }
    if (!Number.isFinite(lvVoltageV) || !MV_TRANSFORMER_LV_VOLTAGES_V.includes(lvVoltageV)) {
      return { ok: false, error: "Tensão BT deve ser 220 V, 380 V, 480 V ou 800 V." };
    }
    if (transformerType !== "oleo" && transformerType !== "seco") {
      return { ok: false, error: "Tipo de transformador deve ser 'oleo' (Óleo Mineral) ou 'seco' (Seco Epóxi)." };
    }
    if (!Number.isFinite(equivHoursYear) || equivHoursYear < 800 || equivHoursYear > 2800) {
      return { ok: false, error: "Horas equivalentes/ano devem estar entre 800 e 2.800 h/ano." };
    }

    const requiredKva = acPowerKw / powerFactor;
    const maxSingleKva = 2500;
    const unitCount = requiredKva <= maxSingleKva ? 1 : Math.ceil(requiredKva / maxSingleKva);
    const requiredPerUnitKva = requiredKva / unitCount;
    const selectedSpec =
      MV_TRANSFORMER_ABNT_TABLE.find((row) => row.kva >= requiredPerUnitKva) ||
      MV_TRANSFORMER_ABNT_TABLE[MV_TRANSFORMER_ABNT_TABLE.length - 1];

    const unitKva = selectedSpec.kva;
    const totalRatedKva = unitCount * unitKva;
    const loadingPct = (requiredKva / totalRatedKva) * 100;

    const sqrt3 = Math.sqrt(3);
    const lvCurrentTotalA = (requiredKva * 1000) / (sqrt3 * lvVoltageV);
    const mvCurrentTotalA = (requiredKva * 1000) / (sqrt3 * mvVoltageKv * 1000);
    const mvRatedCurrentPerUnitA = (unitKva * 1000) / (sqrt3 * mvVoltageKv * 1000);
    const lvRatedCurrentPerUnitA = (unitKva * 1000) / (sqrt3 * lvVoltageV);

    const p0UnitW = transformerType === "seco" ? selectedSpec.p0 * 1.25 : selectedSpec.p0;
    const pkUnitW = transformerType === "seco" ? selectedSpec.pk * 1.08 : selectedSpec.pk;
    const p0TotalW = p0UnitW * unitCount;
    const pkTotalW = pkUnitW * unitCount;

    const noLoadLossKwhYear = (p0TotalW * 8760) / 1000;
    const loadFactorSq = Math.pow(loadingPct / 100, 2);
    const loadLossKwhYear = (pkTotalW * loadFactorSq * equivHoursYear) / 1000;
    const totalLossKwhYear = noLoadLossKwhYear + loadLossKwhYear;
    const annualGenerationKwh = acPowerKw * equivHoursYear;
    const lossPctOfGeneration = (totalLossKwhYear / annualGenerationKwh) * 100;

    const mvVoltageLabel = String(mvVoltageKv).replace(".", ",");
    const protectionRecommendation =
      totalRatedKva <= 300
        ? "Subestação simplificada / poste: chave fusível indicadora com elo fusível tipo K/H dimensionado para inrush + para-raios ZnO de distribuição (" + mvVoltageKv + " kV) + seccionadora sob carga."
        : "Cabine primária / subestação abrigada (NBR 14039): disjuntor MT a vácuo/SF6 com relé digital multifunção (ANSI 50/51, 50N/51N, 27/59, 81U/O, 32/67 anti-ilhamento) + TCs/TPs de proteção + para-raios ZnO (" + mvVoltageKv + " kV) e malha de aterramento.";

    const typeLabel =
      transformerType === "seco"
        ? "Seco Resina Epóxi (AN — NBR 5356-11)"
        : "Óleo Mineral (ONAN — NBR 5440 / 5356)";

    const selectionLabel = unitCount + "× " + fmtNumBr(unitKva, unitKva % 1 === 0 ? 0 : 1) + " kVA";

    return {
      ok: true,
      acPowerKw,
      powerFactor,
      mvVoltageKv,
      mvVoltageLabel,
      lvVoltageV,
      transformerType,
      typeLabel,
      equivHoursYear,
      requiredKva,
      unitCount,
      unitKva,
      totalRatedKva,
      selectionLabel,
      loadingPct,
      lvCurrentTotalA,
      mvCurrentTotalA,
      mvRatedCurrentPerUnitA,
      lvRatedCurrentPerUnitA,
      p0UnitW,
      pkUnitW,
      p0TotalW,
      pkTotalW,
      noLoadLossKwhYear,
      loadFactorSq,
      loadLossKwhYear,
      totalLossKwhYear,
      annualGenerationKwh,
      lossPctOfGeneration,
      protectionRecommendation
    };
  }

  function initMvTransformerSizingCalculator() {
    const root = document.querySelector("[data-mv-trafo-calc]");
    if (!root) return;

    const form = root.querySelector("#mv-trafo-form");
    const powerInput = root.querySelector("#mv-trafo-power");
    const fpInput = root.querySelector("#mv-trafo-fp");
    const mvSelect = root.querySelector("#mv-trafo-mv");
    const lvSelect = root.querySelector("#mv-trafo-lv");
    const typeSelect = root.querySelector("#mv-trafo-type");
    const hoursInput = root.querySelector("#mv-trafo-hours");

    const statusEl = root.querySelector("[data-mv-trafo-status]");
    const errorEl = root.querySelector("[data-mv-trafo-error]");
    const kpiSpec = root.querySelector("[data-mv-trafo-kpi-spec]");
    const kpiSpecSub = root.querySelector("[data-mv-trafo-kpi-spec-sub]");
    const kpiLoad = root.querySelector("[data-mv-trafo-kpi-load]");
    const kpiLoadSub = root.querySelector("[data-mv-trafo-kpi-load-sub]");
    const kpiCurrent = root.querySelector("[data-mv-trafo-kpi-current]");
    const kpiCurrentSub = root.querySelector("[data-mv-trafo-kpi-current-sub]");
    const kpiLoss = root.querySelector("[data-mv-trafo-kpi-loss]");
    const kpiLossSub = root.querySelector("[data-mv-trafo-kpi-loss-sub]");
    const tbodyEl = root.querySelector("[data-mv-trafo-tbody]");
    const protEl = root.querySelector("[data-mv-trafo-protection]");
    const noteEl = root.querySelector("[data-mv-trafo-note]");

    if (!form) return;

    function setError(msg) {
      if (!errorEl) return;
      if (!msg) {
        errorEl.textContent = "";
        errorEl.classList.add("hidden");
        errorEl.classList.remove("calc-warn-danger");
      } else {
        errorEl.textContent = msg;
        errorEl.classList.remove("hidden");
        errorEl.classList.add("calc-warn-danger");
      }
    }

    function appendRow(label, value, ref) {
      if (!tbodyEl) return;
      const tr = document.createElement("tr");
      const th = document.createElement("th");
      th.setAttribute("scope", "row");
      th.textContent = label;
      const tdVal = document.createElement("td");
      tdVal.className = "num";
      tdVal.textContent = value;
      const tdRef = document.createElement("td");
      tdRef.textContent = ref;
      tr.appendChild(th);
      tr.appendChild(tdVal);
      tr.appendChild(tdRef);
      tbodyEl.appendChild(tr);
    }

    function render() {
      const res = calculateMvTransformerSizing({
        acPowerKw: powerInput ? powerInput.value : 500,
        powerFactor: fpInput ? fpInput.value : 0.95,
        mvVoltageKv: mvSelect ? mvSelect.value : 13.8,
        lvVoltageV: lvSelect ? lvSelect.value : 380,
        transformerType: typeSelect ? typeSelect.value : "oleo",
        equivHoursYear: hoursInput ? hoursInput.value : 1650
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-err";
        }
        setError(res.error);
        if (kpiSpec) kpiSpec.textContent = "—";
        if (kpiSpecSub) kpiSpecSub.textContent = "";
        if (kpiLoad) kpiLoad.textContent = "—";
        if (kpiLoadSub) kpiLoadSub.textContent = "";
        if (kpiCurrent) kpiCurrent.textContent = "—";
        if (kpiCurrentSub) kpiCurrentSub.textContent = "";
        if (kpiLoss) kpiLoss.textContent = "—";
        if (kpiLossSub) kpiLossSub.textContent = "";
        if (tbodyEl) {
          tbodyEl.textContent = "";
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.setAttribute("scope", "row");
          th.textContent = "Corrija os campos";
          const td = document.createElement("td");
          td.setAttribute("colspan", "2");
          td.textContent = res.error;
          tr.appendChild(th);
          tr.appendChild(td);
          tbodyEl.appendChild(tr);
        }
        if (protEl) {
          protEl.textContent = "";
          protEl.classList.add("hidden");
        }
        if (noteEl) noteEl.textContent = "";
        return;
      }

      setError("");

      if (statusEl) {
        if (res.loadingPct > 92) {
          statusEl.textContent = "Carregamento elevado (> 92%)";
          statusEl.className = "calc-status-badge calc-status-warn";
        } else {
          statusEl.textContent =
            res.unitCount > 1
              ? "Dimensionado — " + res.unitCount + "× trafos ABNT em paralelo"
              : "Dimensionado conforme ABNT NBR 5356 / 5440";
          statusEl.className = "calc-status-badge calc-status-ok";
        }
      }

      if (kpiSpec) kpiSpec.textContent = res.selectionLabel;
      if (kpiSpecSub) {
        kpiSpecSub.textContent =
          "Total " + fmtNumBr(res.totalRatedKva, res.totalRatedKva % 1 === 0 ? 0 : 1) + " kVA · " +
          res.mvVoltageLabel + " kV / " + fmtNumBr(res.lvVoltageV, 0) + " V · " +
          (res.transformerType === "seco" ? "Seco Epóxi" : "Óleo Mineral");
      }

      if (kpiLoad) kpiLoad.textContent = fmtNumBr(res.loadingPct, 1) + "%";
      if (kpiLoadSub) {
        kpiLoadSub.textContent =
          "Demanda aparente: " + fmtNumBr(res.requiredKva, 1) + " kVA (FP " + fmtNumBr(res.powerFactor, 2) + ")";
      }

      if (kpiCurrent) {
        kpiCurrent.textContent =
          fmtNumBr(res.lvCurrentTotalA, 1) + " A / " + fmtNumBr(res.mvCurrentTotalA, 2) + " A";
      }
      if (kpiCurrentSub) {
        kpiCurrentSub.textContent =
          "BT (" + fmtNumBr(res.lvVoltageV, 0) + " V) / MT (" + res.mvVoltageLabel + " kV) · Nominal/trafo MT: " +
          fmtNumBr(res.mvRatedCurrentPerUnitA, 2) + " A";
      }

      if (kpiLoss) kpiLoss.textContent = fmtNumBr(res.totalLossKwhYear, 0) + " kWh/ano";
      if (kpiLossSub) {
        kpiLossSub.textContent =
          fmtNumBr(res.lossPctOfGeneration, 2) + "% da geração anual (" +
          fmtNumBr(res.annualGenerationKwh / 1000, 1) + " MWh/ano)";
      }

      if (tbodyEl) {
        tbodyEl.textContent = "";
        appendRow(
          "Potência aparente requerida (S)",
          fmtNumBr(res.requiredKva, 2) + " kVA",
          "P_CA / FP = " + fmtNumBr(res.acPowerKw, 1) + " kW / " + fmtNumBr(res.powerFactor, 2)
        );
        appendRow(
          "Transformador ABNT selecionado",
          res.selectionLabel + " (" + fmtNumBr(res.totalRatedKva, res.totalRatedKva % 1 === 0 ? 0 : 1) + " kVA)",
          res.typeLabel + " · Carregamento " + fmtNumBr(res.loadingPct, 1) + "%"
        );
        appendRow(
          "Corrente total em BT (" + fmtNumBr(res.lvVoltageV, 0) + " V)",
          fmtNumBr(res.lvCurrentTotalA, 1) + " A",
          "S / (√3 · V_BT) · Nominal/trafo: " + fmtNumBr(res.lvRatedCurrentPerUnitA, 1) + " A"
        );
        appendRow(
          "Corrente total em MT (" + res.mvVoltageLabel + " kV)",
          fmtNumBr(res.mvCurrentTotalA, 2) + " A",
          "S / (√3 · V_MT) · Nominal/trafo: " + fmtNumBr(res.mvRatedCurrentPerUnitA, 2) + " A"
        );
        appendRow(
          "Perdas em vazio (P₀ — núcleo 8.760 h/ano)",
          fmtNumBr(res.noLoadLossKwhYear, 0) + " kWh/ano",
          fmtNumBr(res.p0TotalW, 0) + " W total (" + fmtNumBr(res.p0UnitW, 0) + " W/trafo · energizado 24h)"
        );
        appendRow(
          "Perdas em carga (Pₖ · (β²) · h_eq)",
          fmtNumBr(res.loadLossKwhYear, 0) + " kWh/ano",
          fmtNumBr(res.pkTotalW, 0) + " W nominal · β² = " + fmtNumBr(res.loadFactorSq, 3) + " · " + fmtNumBr(res.equivHoursYear, 0) + " h/ano"
        );
        appendRow(
          "Perdas anuais totais (P₀ + Pₖ)",
          fmtNumBr(res.totalLossKwhYear, 0) + " kWh/ano (" + fmtNumBr(res.lossPctOfGeneration, 2) + "%)",
          "Sobre geração estimada de " + fmtNumBr(res.annualGenerationKwh, 0) + " kWh/ano"
        );
        appendRow(
          "Proteção MT recomendada (NBR 14039)",
          res.totalRatedKva <= 300 ? "Chave fusível + Para-raios ZnO" : "Disjuntor MT + Relé ANSI + Para-raios ZnO",
          res.totalRatedKva <= 300 ? "Subestação simplificada / poste (≤ 300 kVA)" : "Cabine primária / subestação abrigada (> 300 kVA)"
        );
      }

      if (protEl) {
        protEl.classList.remove("hidden");
        protEl.textContent = "Proteção MT recomendada: " + res.protectionRecommendation;
      }

      if (noteEl) {
        noteEl.textContent =
          "Referência ABNT NBR 5440 / NBR 5356 (classe 15–36 kV). Perdas em vazio P₀ consideram energização contínua (8.760 h/ano) e perdas em carga Pₖ escalam com o quadrado do fator de carregamento (β²). Em usinas FV, confirme tap, grupo vetorial (Dyn1/YNd1) e coordenação de proteção com a norma da distribuidora local.";
      }
    }

    form.addEventListener("input", render);
    form.addEventListener("change", render);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      render();
    });

    root.querySelectorAll("[data-mv-trafo-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-mv-trafo-preset") || "").split(",");
        if (parts.length >= 6) {
          if (powerInput) powerInput.value = parts[0];
          if (fpInput) fpInput.value = parts[1];
          if (mvSelect) mvSelect.value = parts[2];
          if (lvSelect) lvSelect.value = parts[3];
          if (typeSelect) typeSelect.value = parts[4];
          if (hoursInput) hoursInput.value = parts[5];
          render();
        }
      });
    });

    render();
  }

  if (typeof window !== "undefined") {
    window.RenewHubLibrary = Object.assign(window.RenewHubLibrary || {}, {
      calculateCableDrop,
      calculatePanelFaimanDerating,
      calculatePanelRealPerformance,
      calculateBatteryBank,
      parsePanelLengthM,
      calculateProtectionSizing,
      searchCatalogGlobal,
      sanitizeCsvCell,
      calculateSharedSolar,
      buildSharedSolarCsv,
      checkHybridBatteryCompatibility,
      gammaFn,
      calculateWindWeibullAep,
      calculateWindGeneration,
      calculateSolarWaterPumping,
      calculateSolarThermal,
      calculateConduitAndGrounding,
      calculateOffGridBatteryTco,
      buildKitBomExport,
      calculateInverterClippingFdi,
      calculateGreenHydrogenLcoh,
      calculateBiogasCogeneration,
      calculateWindLoadNbr6123,
      calculateMicroHydroCgh,
      calculatePowerFactorCorrection,
      calculateAgrivoltaicsLer,
      calculateMvTransformerSizing
    });
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      calculateCableDrop,
      calculatePanelFaimanDerating,
      calculatePanelRealPerformance,
      calculateBatteryBank,
      parsePanelLengthM,
      calculateProtectionSizing,
      searchCatalogGlobal,
      sanitizeCsvCell,
      calculateSharedSolar,
      buildSharedSolarCsv,
      checkHybridBatteryCompatibility,
      gammaFn,
      calculateWindWeibullAep,
      calculateWindGeneration,
      calculateSolarWaterPumping,
      calculateSolarThermal,
      calculateConduitAndGrounding,
      calculateOffGridBatteryTco,
      buildKitBomExport,
      calculateInverterClippingFdi,
      calculateGreenHydrogenLcoh,
      calculateBiogasCogeneration,
      calculateWindLoadNbr6123,
      calculateMicroHydroCgh,
      calculatePowerFactorCorrection,
      calculateAgrivoltaicsLer,
      calculateMvTransformerSizing
    };
  }

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", () => {
      initOfflineBanner();
      initNav();
      renderKitBar();
      const catalog = initCatalogAndFilters();
      initCableCalculator(catalog);
      initBatteryCalculator(catalog);
      initOffGridBatteryTco(catalog);
      initStringMpptChecker(catalog);
      initInverterClippingFdiCalculator(catalog);
      initRowSpacingCalculator(catalog);
      initWindLoadNbr6123Calculator(catalog);
      initProtectionCalculator(catalog);
      initGlobalCatalogSearch(catalog);
      initPanelPerformanceCalculator(catalog);
      initSharedSolarCalculator();
      initHybridBatteryVerifier(catalog);
      initWindWeibullCalculator(catalog);
      initSolarWaterPumpingCalculator(catalog);
      initSolarThermalCalculator();
      initConduitAndGroundingCalculator();
      initKitBomBuilder(catalog);
      initGreenHydrogenCalculator();
      initBiogasCogenerationCalculator();
      initMicroHydroCghCalculator();
      initPowerFactorCorrectionCalculator();
      initMvTransformerSizingCalculator();
      initAgrivoltaicsLerCalculator();
      initEsgMctiTable();
      initComparator(catalog);
    });
  }
})();
