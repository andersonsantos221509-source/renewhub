[... earlier output omitted: 10147 lines, 436272 characters dropped from the start ...]
          " A (" + res.parallelStrings + " string" + (res.parallelStrings > 1 ? "s" : "") + "/MPPT)";
      }

      if (kpiDps) {
        kpiDps.textContent = res.suggestedDpsUcpvV
          ? res.suggestedDpsUcpvV + " Vcc (" + res.dpsClassShort + ")"
          : "> 1.500 Vcc (" + res.dpsClassShort + ")";
      }
      if (kpiDpsSub) {
        kpiDpsSub.textContent =
          "Ucpv mín. (1,1× Voc_max): " + fmtNumBr(res.dpsMinUcpvV, 1) + " Vcc";
      }

      if (kpiIso) {
        kpiIso.textContent =
          res.suggestedIsolatorA + " A / " + (res.voltageClassVdc || 1500) + " Vcc";
      }
      if (kpiIsoSub) {
        kpiIsoSub.textContent =
          "Mín. (1,25× Isc_total): " + fmtNumBr(res.isolatorMinCurrentA, 2) +
          " A (Isc_total = " + fmtNumBr(res.iscTotalA, 1) + " A)";
      }

      if (tbodyEl) {
        tbodyEl.textContent = "";
        appendRow(
          "Voc do módulo a frio (" + fmtNumBr(res.tMinC, 0) + " °C)",
          fmtNumBr(res.vocColdModuleV, 2) + " V",
          "Voc_STC × [1 + β_Voc × (T_min - 25)]"
        );
        appendRow(
          "Voc_max da string (" + res.modulesPerString + " mód.)",
          fmtNumBr(res.vocMaxStringV, 2) + " Vcc",
          "STC: " + fmtNumBr(res.vocStcStringV, 1) + " V · Classe: " + (res.voltageClassVdc ? res.voltageClassVdc + " Vcc" : "Excede 1.500 Vcc")
        );
        appendRow(
          "Fusível gPV (IEC 60269-6)",
          res.fuseRequired ? res.suggestedFuseA + " A gPV (" + (res.voltageClassVdc || 1500) + " Vcc)" : "Dispensável (≤ 2 strings)",
          "Faixa 1,5×–2,4× Isc: " + fmtNumBr(res.fuseMinA, 2) + " a " + fmtNumBr(res.fuseMaxA, 2) + " A (polos + e -)"
        );
        appendRow(
          "DPS CC — Tensão Ucpv mínima",
          fmtNumBr(res.dpsMinUcpvV, 1) + " Vcc → " + (res.suggestedDpsUcpvV ? res.suggestedDpsUcpvV + " Vcc" : "> 1.500 Vcc"),
          "≥ 1,1× Voc_max · " + res.dpsClass
        );
        appendRow(
          "Seccionadora CC (IEC 60947-3 DC-PV2)",
          "≥ " + fmtNumBr(res.isolatorMinCurrentA, 2) + " A → " + res.suggestedIsolatorA + " A",
          "1,25× Isc_total (" + fmtNumBr(res.iscTotalA, 1) + " A) · Classe " + (res.voltageClassVdc || 1500) + " Vcc"
        );
      }

      if (fuseAlertEl) {
        fuseAlertEl.textContent = (res.exceeds1500V ? res.voltageAlert + " " : "") + res.fuseNote;
        fuseAlertEl.classList.remove("hidden");
        if (res.exceeds1500V) {
          fuseAlertEl.classList.add("calc-warn-danger");
        } else {
          fuseAlertEl.classList.remove("calc-warn-danger");
        }
      }

      if (noteEl) {
        noteEl.textContent =
          "Referência: ABNT NBR 16690, IEC 62548, IEC 60269-6 (fusível gPV), IEC 61643-31 (DPS CC) e IEC 60947-3 (DC-PV2). " +
          res.voltageAlert;
      }
    }

    form.addEventListener("input", render);
    form.addEventListener("change", render);
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      render();
    });

    root.querySelectorAll("[data-sb-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-sb-preset") || "").split(",");
        if (parts.length < 7) return;
        if (vocInput) vocInput.value = parts[0];
        if (betaInput) betaInput.value = parts[1];
        if (tminInput) tminInput.value = parts[2];
        if (modInput) modInput.value = parts[3];
        if (iscInput) iscInput.value = parts[4];
        if (strInput) strInput.value = parts[5];
        if (spdaSelect) spdaSelect.value = parts[6];
        render();
      });
    });

    render();
  }


  const SOLAR_DESALINATION_PROFILES = {
    salobra: {
      label: "Poço Salobro — Semiárido (1.500–8.000 mg/L TDS)",
      specificEnergyKwhM3: 1.5,
      recoveryPct: 55,
      capexBrlPerM3Day: 14000,
      omMembraneBrlM3: 2.20
    },
    mar: {
      label: "Água do Mar (~35.000 mg/L TDS, com ERD)",
      specificEnergyKwhM3: 3.8,
      recoveryPct: 42,
      capexBrlPerM3Day: 24000,
      omMembraneBrlM3: 3.60
    }
  };

  function calculateSolarDesalinationRo(input) {
    const src = input && typeof input === "object" ? input : {};
    const parseNum = (raw, fallback) => {
      if (raw === undefined) return fallback;
      if (raw === null || raw === "" || typeof raw === "boolean") return NaN;
      return Number(raw);
    };

    const sourceType = src.sourceType === undefined || src.sourceType === "" ? "salobra" : String(src.sourceType);
    const profile = SOLAR_DESALINATION_PROFILES[sourceType];
    if (!profile) {
      return { ok: false, error: "Tipo de fonte hídrica inválido. Selecione 'salobra' (Poço Salobro) ou 'mar' (Água do Mar)." };
    }

    const potableDemandM3Day = parseNum(src.potableDemandM3Day, 10);
    const specificEnergyKwhM3 = parseNum(src.specificEnergyKwhM3, profile.specificEnergyKwhM3);
    const recoveryPct = parseNum(src.recoveryPct, profile.recoveryPct);
    const hsp = parseNum(src.hsp, 5.6);
    const pr = parseNum(src.pr, 0.78);
    const storageDays = parseNum(src.storageDays, 2);
    const capexBrlPerM3Day = parseNum(src.capexBrlPerM3Day, profile.capexBrlPerM3Day);
    const omMembraneBrlM3 = parseNum(src.omMembraneBrlM3, profile.omMembraneBrlM3);
    const waccPct = parseNum(src.waccPct, 8);
    const lifetimeYears = parseNum(src.lifetimeYears, 15);
    const waterTruckBrlM3 = parseNum(src.waterTruckBrlM3, 35.0);

    if (!Number.isFinite(potableDemandM3Day) || potableDemandM3Day <= 0 || potableDemandM3Day > 50000) {
      return { ok: false, error: "Demanda de água potável deve ser um número finito maior que 0 e até 50.000 m³/dia." };
    }
    if (!Number.isFinite(specificEnergyKwhM3) || specificEnergyKwhM3 < 0.5 || specificEnergyKwhM3 > 8.0) {
      return { ok: false, error: "Consumo específico de energia (kWh/m³) deve estar estritamente entre 0,5 e 8,0 kWh/m³." };
    }
    if (!Number.isFinite(recoveryPct) || recoveryPct < 25 || recoveryPct > 85) {
      return { ok: false, error: "Taxa de recuperação da osmose reversa (%) deve estar estritamente entre 25% e 85%." };
    }
    if (!Number.isFinite(hsp) || hsp < 2.0 || hsp > 8.0) {
      return { ok: false, error: "Irradiação solar (HSP) deve estar entre 2,0 e 8,0 kWh/m²·dia." };
    }
    if (!Number.isFinite(pr) || pr < 0.60 || pr > 0.90) {
      return { ok: false, error: "Performance Ratio (PR) do sistema FV deve estar entre 0,60 e 0,90." };
    }
    if (!Number.isFinite(storageDays) || storageDays < 1 || storageDays > 3) {
      return { ok: false, error: "Autonomia do reservatório de água potável deve estar entre 1 e 3 dias." };
    }
    if (!Number.isFinite(capexBrlPerM3Day) || capexBrlPerM3Day <= 0) {
      return { ok: false, error: "CAPEX unitário (R$/(m³·dia)) deve ser um número finito maior que 0." };
    }
    if (!Number.isFinite(omMembraneBrlM3) || omMembraneBrlM3 < 0) {
      return { ok: false, error: "Custo de O&M e troca de membranas/pré-filtros (R$/m³) deve ser um número finito maior ou igual a 0." };
    }
    if (!Number.isFinite(waccPct) || waccPct < 0 || waccPct > 30) {
      return { ok: false, error: "Taxa de desconto / WACC (%) deve estar entre 0% e 30%." };
    }
    if (!Number.isFinite(lifetimeYears) || !Number.isInteger(lifetimeYears) || lifetimeYears < 5 || lifetimeYears > 30) {
      return { ok: false, error: "Vida útil do projeto deve ser um número inteiro entre 5 e 30 anos." };
    }
    if (!Number.isFinite(waterTruckBrlM3) || waterTruckBrlM3 <= 0) {
      return { ok: false, error: "Custo comparativo do caminhão-pipa (R$/m³) deve ser um número finito maior que 0." };
    }

    const recoveryFrac = recoveryPct / 100;
    const rawIntakeM3Day = potableDemandM3Day / recoveryFrac;
    const brineRejectM3Day = rawIntakeM3Day - potableDemandM3Day;
    const brineRejectM3Year = brineRejectM3Day * 365;
    const potableM3Year = potableDemandM3Day * 365;

    const dailyEnergyKwh = potableDemandM3Day * specificEnergyKwhM3;
    const annualEnergyKwh = dailyEnergyKwh * 365;
    const pvKwp = dailyEnergyKwh / (hsp * pr);
    const reservoirM3 = potableDemandM3Day * storageDays;

    const capexBrl = potableDemandM3Day * capexBrlPerM3Day;
    const wacc = waccPct / 100;
    const crf =
      wacc === 0
        ? 1 / lifetimeYears
        : (wacc * Math.pow(1 + wacc, lifetimeYears)) / (Math.pow(1 + wacc, lifetimeYears) - 1);
    const annualizedCapexBrl = capexBrl * crf;
    const capexComponentBrlM3 = annualizedCapexBrl / potableM3Year;
    const lcowBrlM3 = capexComponentBrlM3 + omMembraneBrlM3;
    const annualOmBrl = potableM3Year * omMembraneBrlM3;

    const annualTruckCostBrl = potableM3Year * waterTruckBrlM3;
    const annualSavingsVsTruckBrl = annualTruckCostBrl - annualOmBrl;
    const annualNetBenefitVsTruckBrl = (waterTruckBrlM3 - lcowBrlM3) * potableM3Year;
    const paybackYears = annualSavingsVsTruckBrl > 0 ? capexBrl / annualSavingsVsTruckBrl : null;

    const gridFactorTco2Mwh =
      typeof window !== "undefined" &&
      window.RenewHubBenchmarks &&
      typeof window.RenewHubBenchmarks.getBrazilCo2Factor === "function"
        ? window.RenewHubBenchmarks.getBrazilCo2Factor("avoided")
        : 0.2870;
    const avoidedTco2Year = (annualEnergyKwh / 1000) * gridFactorTco2Mwh;

    const brineEnvironmentalNote =
      "Nota ambiental obrigatória (Programa Água Doce / MMA): o rejeito salino (" +
      brineRejectM3Day.toFixed(1) +
      " m³/dia) NUNCA deve ser descartado diretamente no solo ou em corpos d'água doce (risco de salinização). Destine-o a tanques de evaporação impermeabilizados, aproveitamento produtivo integrado (cultivo de plantas halófitas como erva-sal / criação de tilápia-rosa em água salobra) ou emissário marinho licenciado (no caso de água do mar).";

    return {
      ok: true,
      sourceType,
      sourceLabel: profile.label,
      inputs: {
        sourceType,
        potableDemandM3Day,
        specificEnergyKwhM3,
        recoveryPct,
        hsp,
        pr,
        storageDays,
        capexBrlPerM3Day,
        omMembraneBrlM3,
        waccPct,
        lifetimeYears,
        waterTruckBrlM3
      },
      recoveryFrac,
      rawIntakeM3Day,
      brineRejectM3Day,
      brineRejectM3Year,
      potableM3Year,
      dailyEnergyKwh,
      annualEnergyKwh,
      pvKwp,
      reservoirM3,
      capexBrl,
      crf,
      annualizedCapexBrl,
      capexComponentBrlM3,
      lcowBrlM3,
      annualOmBrl,
      annualTruckCostBrl,
      annualSavingsVsTruckBrl,
      annualNetBenefitVsTruckBrl,
      paybackYears,
      gridFactorTco2Mwh,
      avoidedTco2Year,
      brineEnvironmentalNote
    };
  }

  function initSolarDesalinationRoCalculator() {
    const root = document.querySelector("[data-pvro-calc]");
    if (!root) return;

    const form = root.querySelector("#pvro-form");
    const sourceSelect = root.querySelector("#pvro-source");
    const demandInput = root.querySelector("#pvro-demand");
    const energyInput = root.querySelector("#pvro-energy");
    const recoveryInput = root.querySelector("#pvro-recovery");
    const hspInput = root.querySelector("#pvro-hsp");
    const storageInput = root.querySelector("#pvro-storage");
    const capexInput = root.querySelector("#pvro-capex");
    const omInput = root.querySelector("#pvro-om");
    const waccInput = root.querySelector("#pvro-wacc");
    const lifeInput = root.querySelector("#pvro-life");
    const truckInput = root.querySelector("#pvro-truck");

    const statusEl = root.querySelector("[data-pvro-status]");
    const alertEl = root.querySelector("[data-pvro-alert]");
    const kpiEnergy = root.querySelector("[data-pvro-kpi-energy]");
    const kpiEnergySub = root.querySelector("[data-pvro-kpi-energy-sub]");
    const kpiBrine = root.querySelector("[data-pvro-kpi-brine]");
    const kpiBrineSub = root.querySelector("[data-pvro-kpi-brine-sub]");
    const kpiLcow = root.querySelector("[data-pvro-kpi-lcow]");
    const kpiLcowSub = root.querySelector("[data-pvro-kpi-lcow-sub]");
    const kpiSavings = root.querySelector("[data-pvro-kpi-savings]");
    const kpiSavingsSub = root.querySelector("[data-pvro-kpi-savings-sub]");
    const tbodyEl = root.querySelector("[data-pvro-tbody]");
    const noteEl = root.querySelector("[data-pvro-note]");

    if (!form) return;

    function setAlert(msg, isError) {
      if (!alertEl) return;
      if (!msg) {
        alertEl.textContent = "";
        alertEl.classList.add("hidden");
        alertEl.classList.remove("calc-warn-danger");
      } else {
        alertEl.textContent = msg;
        alertEl.classList.remove("hidden");
        alertEl.classList.toggle("calc-warn-danger", Boolean(isError));
      }
    }

    function applySourceDefaults(sourceKey) {
      const prof = SOLAR_DESALINATION_PROFILES[sourceKey];
      if (!prof) return;
      if (energyInput) energyInput.value = String(prof.specificEnergyKwhM3);
      if (recoveryInput) recoveryInput.value = String(prof.recoveryPct);
      if (capexInput) capexInput.value = String(prof.capexBrlPerM3Day);
      if (omInput) omInput.value = String(prof.omMembraneBrlM3.toFixed(2));
    }

    function render() {
      const res = calculateSolarDesalinationRo({
        sourceType: sourceSelect ? sourceSelect.value : "salobra",
        potableDemandM3Day: demandInput ? demandInput.value : 10,
        specificEnergyKwhM3: energyInput ? energyInput.value : 1.5,
        recoveryPct: recoveryInput ? recoveryInput.value : 55,
        hsp: hspInput ? hspInput.value : 5.6,
        storageDays: storageInput ? storageInput.value : 2,
        capexBrlPerM3Day: capexInput ? capexInput.value : 14000,
        omMembraneBrlM3: omInput ? omInput.value : 2.20,
        waccPct: waccInput ? waccInput.value : 8,
        lifetimeYears: lifeInput ? lifeInput.value : 15,
        waterTruckBrlM3: truckInput ? truckInput.value : 35.0
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-err";
        }
        setAlert(res.error, true);
        if (kpiEnergy) kpiEnergy.textContent = "—";
        if (kpiEnergySub) kpiEnergySub.textContent = "";
        if (kpiBrine) kpiBrine.textContent = "—";
        if (kpiBrineSub) kpiBrineSub.textContent = "";
        if (kpiLcow) kpiLcow.textContent = "—";
        if (kpiLcowSub) kpiLcowSub.textContent = "";
        if (kpiSavings) kpiSavings.textContent = "—";
        if (kpiSavingsSub) kpiSavingsSub.textContent = "";
        if (noteEl) noteEl.textContent = "";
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

      const lcowCompetitive = res.lcowBrlM3 < res.inputs.waterTruckBrlM3;
      if (statusEl) {
        statusEl.textContent = lcowCompetitive
          ? "PV-RO viável vs. caminhão-pipa (" + (res.sourceType === "salobra" ? "Água Salobra" : "Água do Mar") + ")"
          : "LCOW acima do caminhão-pipa — revisar premissas";
        statusEl.className = "calc-status-badge " + (lcowCompetitive ? "calc-status-ok" : "calc-status-warn");
      }

      setAlert("", false);

      if (kpiEnergy) {
        kpiEnergy.textContent = fmtNumBr(res.dailyEnergyKwh, 1) + " kWh/dia · " + fmtNumBr(res.pvKwp, 2) + " kWp";
      }
      if (kpiEnergySub) {
        kpiEnergySub.textContent =
          fmtNumBr(res.annualEnergyKwh, 0) + " kWh/ano · HSP " + fmtNumBr(res.inputs.hsp, 1) + " · PR " + fmtNumBr(res.inputs.pr * 100, 0) + "%";
      }

      if (kpiBrine) {
        kpiBrine.textContent = fmtNumBr(res.rawIntakeM3Day, 1) + " m³/dia · Rejeito " + fmtNumBr(res.brineRejectM3Day, 1) + " m³/dia";
      }
      if (kpiBrineSub) {
        kpiBrineSub.textContent =
          "Recuperação " + fmtNumBr(res.inputs.recoveryPct, 0) + "% · " + fmtNumBr(res.brineRejectM3Year, 0) + " m³/ano de concentrado";
      }

      if (kpiLcow) {
        kpiLcow.textContent = "R$ " + fmtNumBr(res.lcowBrlM3, 2) + "/m³";
      }
      if (kpiLcowSub) {
        kpiLcowSub.textContent =
          "vs. Pipa R$ " + fmtNumBr(res.inputs.waterTruckBrlM3, 2) + "/m³ (CAPEX R$ " + fmtNumBr(res.capexComponentBrlM3, 2) + " + O&M R$ " + fmtNumBr(res.inputs.omMembraneBrlM3, 2) + ")";
      }

      if (kpiSavings) {
        kpiSavings.textContent = "R$ " + fmtNumBr(res.annualSavingsVsTruckBrl, 0) + "/ano";
      }
      if (kpiSavingsSub) {
        kpiSavingsSub.textContent =
          "CO₂ evitado (SIN): " + fmtNumBr(res.avoidedTco2Year, 2) + " tCO₂/ano · Payback " +
          (res.paybackYears !== null ? fmtNumBr(res.paybackYears, 1) + " anos" : "N/A");
      }

      if (noteEl) {
        noteEl.textContent = res.brineEnvironmentalNote;
      }

      if (tbodyEl) {
        tbodyEl.textContent = "";
        const rows = [
          [
            "Fonte hídrica & demanda potável",
            fmtNumBr(res.inputs.potableDemandM3Day, 1) + " m³/dia (" + fmtNumBr(res.potableM3Year, 0) + " m³/ano)",
            res.sourceLabel
          ],
          [
            "Captação de água bruta",
            fmtNumBr(res.rawIntakeM3Day, 2) + " m³/dia",
            "Taxa de recuperação RO = " + fmtNumBr(res.inputs.recoveryPct, 1) + "%"
          ],
          [
            "Volume de rejeito salino (concentrado)",
            fmtNumBr(res.brineRejectM3Day, 2) + " m³/dia (" + fmtNumBr(res.brineRejectM3Year, 0) + " m³/ano)",
            "Destinação ambiental obrigatória (tanque de evaporação / uso integrado / emissário licenciado)"
          ],
          [
            "Energia elétrica & sistema fotovoltaico",
            fmtNumBr(res.dailyEnergyKwh, 1) + " kWh/dia · " + fmtNumBr(res.pvKwp, 2) + " kWp",
            fmtNumBr(res.inputs.specificEnergyKwhM3, 2) + " kWh/m³ · " + fmtNumBr(res.annualEnergyKwh, 0) + " kWh/ano"
          ],
          [
            "Reservatório de água potável",
            fmtNumBr(res.reservoirM3, 1) + " m³ (" + fmtNumBr(res.reservoirM3 * 1000, 0) + " L)",
            "Autonomia de " + fmtNumBr(res.inputs.storageDays, 1) + " dia(s) (dispensa banco de baterias pesado)"
          ],
          [
            "CAPEX total & parcela anualizada",
            "R$ " + fmtNumBr(res.capexBrl, 0) + " · R$ " + fmtNumBr(res.capexComponentBrlM3, 2) + "/m³",
            "WACC " + fmtNumBr(res.inputs.waccPct, 1) + "% a.a. · Vida útil " + res.inputs.lifetimeYears + " anos · CRF = " + fmtNumBr(res.crf, 4)
          ],
          [
            "O&M + troca de membranas / pré-filtros",
            "R$ " + fmtNumBr(res.inputs.omMembraneBrlM3, 2) + "/m³ (R$ " + fmtNumBr(res.annualOmBrl, 0) + "/ano)",
            "Inclui limpeza química CIP, cartuchos e reposição periódica de membranas RO"
          ],
          [
            "Custo nivelado da água (LCOW) vs. Caminhão-pipa",
            "R$ " + fmtNumBr(res.lcowBrlM3, 2) + "/m³ vs. R$ " + fmtNumBr(res.inputs.waterTruckBrlM3, 2) + "/m³",
            "Benefício líquido anual: R$ " + fmtNumBr(res.annualNetBenefitVsTruckBrl, 0) + "/ano"
          ],
          [
            "Economia operacional anual & payback simples",
            "R$ " + fmtNumBr(res.annualSavingsVsTruckBrl, 0) + "/ano · " + (res.paybackYears !== null ? fmtNumBr(res.paybackYears, 1) + " anos" : "Sem retorno"),
            "Custo anual com pipa: R$ " + fmtNumBr(res.annualTruckCostBrl, 0) + "/ano"
          ],
          [
            "Emissões evitadas (Rede SIN — MCTI)",
            fmtNumBr(res.avoidedTco2Year, 2) + " tCO₂/ano",
            "Fator SIN = " + fmtNumBr(res.gridFactorTco2Mwh, 4) + " tCO₂/MWh (benchmarks.js)"
          ]
        ];

        rows.forEach(([label, val, note]) => {
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.setAttribute("scope", "row");
          th.textContent = label;
          const tdVal = document.createElement("td");
          tdVal.className = "num";
          tdVal.textContent = val;
          const tdNote = document.createElement("td");
          tdNote.textContent = note;
          tr.appendChild(th);
          tr.appendChild(tdVal);
          tr.appendChild(tdNote);
          tbodyEl.appendChild(tr);
        });
      }
    }

    if (sourceSelect) {
      sourceSelect.addEventListener("change", () => {
        applySourceDefaults(sourceSelect.value);
        render();
      });
    }

    form.addEventListener("input", render);
    form.addEventListener("change", (ev) => {
      if (ev.target === sourceSelect) return;
      render();
    });
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      render();
    });

    root.querySelectorAll("[data-pvro-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-pvro-preset") || "").split(",");
        if (parts.length < 9) return;
        if (sourceSelect) sourceSelect.value = parts[0];
        if (demandInput) demandInput.value = parts[1];
        if (energyInput) energyInput.value = parts[2];
        if (recoveryInput) recoveryInput.value = parts[3];
        if (hspInput) hspInput.value = parts[4];
        if (storageInput) storageInput.value = parts[5];
        if (capexInput) capexInput.value = parts[6];
        if (omInput) omInput.value = parts[7];
        if (truckInput) truckInput.value = parts[8];
        render();
      });
    });

    render();
  }


  const BIFACIAL_SURFACE_PRESETS = {
    asfalto: { label: "Asfalto / Telhado Escuro", albedo: 0.15 },
    solo: { label: "Solo / Grama / Concreto Cinza", albedo: 0.25 },
    brita: { label: "Brita Clara / Areia Clara", albedo: 0.35 },
    manta_branca: { label: "Manta Branca / Telhado Reflexivo (TPO)", albedo: 0.60 }
  };

  function calculateRowSpacingAndBifacial(input) {
    if (input !== undefined && (input === null || typeof input !== "object")) {
      return { ok: false, error: "Entrada inválida para a calculadora de espaçamento e ganho bifacial." };
    }
    const cfg = input || {};

    function parseParam(raw, fallback) {
      if (raw === undefined) return fallback;
      if (raw === null || raw === "" || typeof raw === "boolean") return NaN;
      const n = Number(raw);
      return Number.isFinite(n) ? n : NaN;
    }

    const tableLengthM = parseParam(cfg.tableLengthM, 2.38);
    const tiltDeg = parseParam(cfg.tiltDeg, 20);
    const absLatitudeDeg = parseParam(cfg.absLatitudeDeg, 23.5);
    const bifaciality = parseParam(cfg.bifaciality, 0.80);
    const clearanceHeightM = parseParam(cfg.clearanceHeightM, 0.8);
    const albedo = parseParam(cfg.albedo, 0.25);
    const modulePowerDensityWpM2 = parseParam(cfg.modulePowerDensityWpM2, 220);

    if (!Number.isFinite(tableLengthM) || tableLengthM < 0.5 || tableLengthM > 12.0) {
      return { ok: false, error: "Comprimento da mesa L deve estar entre 0,5 e 12,0 m." };
    }
    if (!Number.isFinite(tiltDeg) || tiltDeg < 5 || tiltDeg > 45) {
      return { ok: false, error: "Inclinação β deve estar entre 5° e 45°." };
    }
    if (!Number.isFinite(absLatitudeDeg) || absLatitudeDeg < 0 || absLatitudeDeg > 60) {
      return { ok: false, error: "Latitude absoluta |φ| deve estar entre 0° e 60°." };
    }
    if (!Number.isFinite(bifaciality) || bifaciality < 0.65 || bifaciality > 0.85) {
      return { ok: false, error: "Fator de bifacialidade deve estar entre 0,65 e 0,85." };
    }
    if (!Number.isFinite(clearanceHeightM) || clearanceHeightM < 0.3 || clearanceHeightM > 2.5) {
      return { ok: false, error: "Altura livre do solo h deve estar entre 0,3 e 2,5 m." };
    }
    if (!Number.isFinite(albedo) || albedo < 0.05 || albedo > 0.85) {
      return { ok: false, error: "Albedo da superfície deve estar entre 0,05 e 0,85." };
    }
    if (!Number.isFinite(modulePowerDensityWpM2) || modulePowerDensityWpM2 < 150 || modulePowerDensityWpM2 > 280) {
      return { ok: false, error: "Densidade de potência do módulo deve estar entre 150 e 280 Wp/m²." };
    }

    const deltaDeg = -23.44;
    const omegaDeg = 45;
    const latRad = (absLatitudeDeg * Math.PI) / 180;
    const deltaRad = (deltaDeg * Math.PI) / 180;
    const omegaRad = (omegaDeg * Math.PI) / 180;

    const sinAlpha =
      Math.sin(latRad) * Math.sin(deltaRad) +
      Math.cos(latRad) * Math.cos(deltaRad) * Math.cos(omegaRad);
    const rawSolarAltDeg = (Math.asin(Math.max(-1, Math.min(1, sinAlpha))) * 180) / Math.PI;

    const solarAltClamped = rawSolarAltDeg < 5;
    const effectiveSolarAltDeg = solarAltClamped ? 5 : rawSolarAltDeg;
    const clampWarning = solarAltClamped
      ? "Latitude elevada: ângulo solar às 9h/15h no solstício (" +
        rawSolarAltDeg.toFixed(1) +
        "°) está abaixo do limite mínimo de 5°; aplicado piso de 5° para evitar sombreamento infinito/divisão por zero (avalie janela 10h–14h ou menor inclinação)."
      : null;

    const noonSolarAltDeg = Math.max(5, 90 - absLatitudeDeg - 23.44);

    const tiltRad = (tiltDeg * Math.PI) / 180;
    const alphaRad = (effectiveSolarAltDeg * Math.PI) / 180;
    const tableHeightDeltaM = tableLengthM * Math.sin(tiltRad);
    const horizontalProjM = tableLengthM * Math.cos(tiltRad);
    const minClearDistanceM = tableHeightDeltaM / Math.tan(alphaRad);
    const pitchM = horizontalProjM + minClearDistanceM;
    const gcr = tableLengthM / pitchM;
    const landAreaM2PerKwp = 1000 / (modulePowerDensityWpM2 * gcr);
    const densityMwpPerHa = 10 / landAreaM2PerKwp;

    const heightFactor = Math.min(
      1.0,
      0.55 + 0.45 * Math.min(1, clearanceHeightM / Math.max(0.5, tableLengthM * 0.6))
    );
    const tiltFactor = 0.85 + 0.15 * (tiltDeg / 45);
    const bifacialGainPct =
      albedo * bifaciality * (1 - 0.65 * gcr) * heightFactor * tiltFactor * 0.90 * 100;

    let surfaceLabel = "Personalizado";
    if (cfg.surface && BIFACIAL_SURFACE_PRESETS[cfg.surface]) {
      surfaceLabel = BIFACIAL_SURFACE_PRESETS[cfg.surface].label;
    } else {
      for (const key of Object.keys(BIFACIAL_SURFACE_PRESETS)) {
        if (Math.abs(BIFACIAL_SURFACE_PRESETS[key].albedo - albedo) < 0.005) {
          surfaceLabel = BIFACIAL_SURFACE_PRESETS[key].label;
          break;
        }
      }
    }

    return {
      ok: true,
      tableLengthM,
      tiltDeg,
      absLatitudeDeg,
      bifaciality,
      clearanceHeightM,
      albedo,
      modulePowerDensityWpM2,
      surfaceLabel,
      rawSolarAltDeg,
      effectiveSolarAltDeg,
      solarAltClamped,
      clampWarning,
      noonSolarAltDeg,
      tableHeightDeltaM,
      horizontalProjM,
      minClearDistanceM,
      pitchM,
      gcr,
      landAreaM2PerKwp,
      densityMwpPerHa,
      heightFactor,
      tiltFactor,
      bifacialGainPct
    };
  }

  function initRowSpacingAndBifacialCalculator() {
    const root = document.querySelector("[data-pitch-bifacial-calc]");
    if (!root) return;

    const form = root.querySelector("#pb-form");
    const lengthInput = root.querySelector("#pb-length");
    const tiltInput = root.querySelector("#pb-tilt");
    const latInput = root.querySelector("#pb-lat");
    const bifInput = root.querySelector("#pb-bifaciality");
    const heightInput = root.querySelector("#pb-height");
    const surfaceSelect = root.querySelector("#pb-surface");
    const albedoInput = root.querySelector("#pb-albedo");
    const densityInput = root.querySelector("#pb-density");

    const statusEl = root.querySelector("[data-pb-status]");
    const errorEl = root.querySelector("[data-pb-error]");
    const kpiPitch = root.querySelector("[data-pb-kpi-pitch]");
    const kpiPitchSub = root.querySelector("[data-pb-kpi-pitch-sub]");
    const kpiGcr = root.querySelector("[data-pb-kpi-gcr]");
    const kpiGcrSub = root.querySelector("[data-pb-kpi-gcr-sub]");
    const kpiAlpha = root.querySelector("[data-pb-kpi-alpha]");
    const kpiAlphaSub = root.querySelector("[data-pb-kpi-alpha-sub]");
    const kpiGain = root.querySelector("[data-pb-kpi-gain]");
    const kpiGainSub = root.querySelector("[data-pb-kpi-gain-sub]");
    const tbodyEl = root.querySelector("[data-pb-tbody]");
    const clampWarnEl = root.querySelector("[data-pb-clamp-warn]");
    const noteEl = root.querySelector("[data-pb-note]");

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
      const res = calculateRowSpacingAndBifacial({
        tableLengthM: lengthInput ? lengthInput.value : 2.38,
        tiltDeg: tiltInput ? tiltInput.value : 20,
        absLatitudeDeg: latInput ? latInput.value : 23.5,
        bifaciality: bifInput ? bifInput.value : 0.80,
        clearanceHeightM: heightInput ? heightInput.value : 0.8,
        surface: surfaceSelect ? surfaceSelect.value : "solo",
        albedo: albedoInput ? albedoInput.value : 0.25,
        modulePowerDensityWpM2: densityInput ? densityInput.value : 220
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-err";
        }
        setError(res.error);
        if (kpiPitch) kpiPitch.textContent = "—";
        if (kpiPitchSub) kpiPitchSub.textContent = "";
        if (kpiGcr) kpiGcr.textContent = "—";
        if (kpiGcrSub) kpiGcrSub.textContent = "";
        if (kpiAlpha) kpiAlpha.textContent = "—";
        if (kpiAlphaSub) kpiAlphaSub.textContent = "";
        if (kpiGain) kpiGain.textContent = "—";
        if (kpiGainSub) kpiGainSub.textContent = "";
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
        if (clampWarnEl) {
          clampWarnEl.textContent = "";
          clampWarnEl.classList.add("hidden");
        }
        if (noteEl) noteEl.textContent = "";
        return;
      }

      setError("");

      if (statusEl) {
        if (res.solarAltClamped) {
          statusEl.textContent = "Piso α_s = 5° aplicado (alta latitude)";
          statusEl.className = "calc-status-badge calc-status-warn";
        } else {
          statusEl.textContent =
            "Pitch " + fmtNumBr(res.pitchM, 2) + " m · GCR " + fmtNumBr(res.gcr * 100, 1) + "%";
          statusEl.className = "calc-status-badge calc-status-ok";
        }
      }

      if (kpiPitch) {
        kpiPitch.textContent =
          fmtNumBr(res.pitchM, 2) + " m (d = " + fmtNumBr(res.minClearDistanceM, 2) + " m)";
      }
      if (kpiPitchSub) {
        kpiPitchSub.textContent =
          "Projeção horiz.: " + fmtNumBr(res.horizontalProjM, 2) + " m · ΔH: " + fmtNumBr(res.tableHeightDeltaM, 2) + " m";
      }

      if (kpiGcr) {
        kpiGcr.textContent =
          fmtNumBr(res.gcr, 3) + " (" + fmtNumBr(res.gcr * 100, 1) + "%)";
      }
      if (kpiGcrSub) {
        kpiGcrSub.textContent =
          fmtNumBr(res.landAreaM2PerKwp, 2) + " m²/kWp · " + fmtNumBr(res.densityMwpPerHa, 2) + " MWp/ha";
      }

      if (kpiAlpha) {
        kpiAlpha.textContent = fmtNumBr(res.effectiveSolarAltDeg, 1) + "°";
      }
      if (kpiAlphaSub) {
        kpiAlphaSub.textContent =
          "Solstício 9h–15h" + (res.solarAltClamped ? " (bruto " + fmtNumBr(res.rawSolarAltDeg, 1) + "°)" : "") +
          " · Meio-dia: " + fmtNumBr(res.noonSolarAltDeg, 1) + "°";
      }

      if (kpiGain) {
        kpiGain.textContent = "+" + fmtNumBr(res.bifacialGainPct, 2) + "%";
      }
      if (kpiGainSub) {
        kpiGainSub.textContent =
          "Albedo " + fmtNumBr(res.albedo, 2) + " · φ_bif " + fmtNumBr(res.bifaciality, 2) + " · h " + fmtNumBr(res.clearanceHeightM, 2) + " m";
      }

      if (tbodyEl) {
        tbodyEl.textContent = "";
        appendRow(
          "Ângulo solar mínimo α_s (9h–15h, solstício)",
          fmtNumBr(res.effectiveSolarAltDeg, 2) + "°" + (res.solarAltClamped ? " (piso 5°)" : ""),
          "δ = −23,44°, ω = 45° · Meio-dia solar: " + fmtNumBr(res.noonSolarAltDeg, 1) + "°"
        );
        appendRow(
          "Altura vertical da mesa ΔH (L·sen β)",
          fmtNumBr(res.tableHeightDeltaM, 2) + " m",
          "L = " + fmtNumBr(res.tableLengthM, 2) + " m · β = " + fmtNumBr(res.tiltDeg, 1) + "°"
        );
        appendRow(
          "Projeção horizontal da mesa (L·cos β)",
          fmtNumBr(res.horizontalProjM, 2) + " m",
          "Base ocupada pela fileira inclinada"
        );
        appendRow(
          "Distância livre mínima entre fileiras (d)",
          fmtNumBr(res.minClearDistanceM, 2) + " m",
          "d = ΔH / tan(α_s) sem auto-sombreamento (9h–15h)"
        );
        appendRow(
          "Pitch entre eixos de fileiras (L·cos β + d)",
          fmtNumBr(res.pitchM, 2) + " m",
          "Espaçamento centro-a-centro recomendado"
        );
        appendRow(
          "GCR — Ground Coverage Ratio (L / pitch)",
          fmtNumBr(res.gcr, 3) + " (" + fmtNumBr(res.gcr * 100, 1) + "%)",
          "Fator de cobertura do solo (0 < GCR ≤ 1)"
        );
        appendRow(
          "Área útil de terreno & densidade instalada",
          fmtNumBr(res.landAreaM2PerKwp, 2) + " m²/kWp (" + fmtNumBr(res.densityMwpPerHa, 2) + " MWp/ha)",
          "Base: " + fmtNumBr(res.modulePowerDensityWpM2, 0) + " Wp/m² líquidos"
        );
        appendRow(
          "Ganho bifacial estimado (View-Factor NREL)",
          "+" + fmtNumBr(res.bifacialGainPct, 2) + "%",
          res.surfaceLabel + " (albedo " + fmtNumBr(res.albedo, 2) + ", f_h=" + fmtNumBr(res.heightFactor, 2) + ", f_β=" + fmtNumBr(res.tiltFactor, 2) + ")"
        );
      }

      if (clampWarnEl) {
        if (res.solarAltClamped && res.clampWarning) {
          clampWarnEl.textContent = res.clampWarning;
          clampWarnEl.classList.remove("hidden");
        } else {
          clampWarnEl.textContent = "";
          clampWarnEl.classList.add("hidden");
        }
      }

      if (noteEl) {
        noteEl.textContent =
          "Modelo determinístico NREL Solar Geometry / Bifacial View-Factor & IEC 61724 (perda estrutural traseira 10%). Para usinas em tracker 1P/2P com backtracking, valide o GCR no PVsyst/SAM.";
      }
    }

    if (surfaceSelect && albedoInput) {
      surfaceSelect.addEventListener("change", () => {
        const preset = BIFACIAL_SURFACE_PRESETS[surfaceSelect.value];
        if (preset) {
          albedoInput.value = String(preset.albedo.toFixed(2));
        }
        render();
      });
    }

    form.addEventListener("input", render);
    form.addEventListener("change", render);

    root.querySelectorAll("[data-pb-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = (btn.getAttribute("data-pb-preset") || "").split(",");
        if (parts.length < 8) return;
        if (lengthInput) lengthInput.value = parts[0];
        if (tiltInput) tiltInput.value = parts[1];
        if (latInput) latInput.value = parts[2];
        if (bifInput) bifInput.value = parts[3];
        if (heightInput) heightInput.value = parts[4];
        if (surfaceSelect) surfaceSelect.value = parts[5];
        if (albedoInput) albedoInput.value = parts[6];
        if (densityInput) densityInput.value = parts[7];
        render();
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
      calculateMvTransformerSizing,
      calculateSolarColdStorage,
      calculateStringBoxProtection,
      calculateSolarDesalinationRo,
      calculateRowSpacingAndBifacial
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
      calculateMvTransformerSizing,
      calculateSolarColdStorage,
      calculateStringBoxProtection,
      calculateSolarDesalinationRo,
      calculateRowSpacingAndBifacial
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
      initSolarColdStorageCalculator();
      initStringBoxProtectionCalculator();
      initSolarDesalinationRoCalculator();
      initRowSpacingAndBifacialCalculator();
      initEsgMctiTable();
      initComparator(catalog);
    });
  }
})();

