/**
 * RenewHub — Gráfico Interativo de Perfil Horário 24h (Duck Curve)
 * Geração Solar vs. Curva de Carga vs. Recarga/Descarga BESS
 * Módulo isolado: reutiliza Chart.js e data/benchmarks.js sem modificar simulador.js.
 */
(function (global) {
  "use strict";

  var LABELS_24H = [
    "00h", "01h", "02h", "03h", "04h", "05h",
    "06h", "07h", "08h", "09h", "10h", "11h",
    "12h", "13h", "14h", "15h", "16h", "17h",
    "18h", "19h", "20h", "21h", "22h", "23h"
  ];

  // Fallback normalizado caso data/benchmarks.js ainda não esteja disponível
  var FALLBACK_PROFILES = {
    residential: {
      name: "Residencial (Pico Noturno 18h–21h)",
      hourlyShares: [0.022, 0.019, 0.018, 0.017, 0.018, 0.022, 0.032, 0.04, 0.038, 0.035, 0.034, 0.038, 0.044, 0.041, 0.037, 0.036, 0.04, 0.052, 0.078, 0.088, 0.084, 0.072, 0.056, 0.039]
    },
    commercial: {
      name: "Comercial / Serviços (Diurno 09h–18h)",
      hourlyShares: [0.016, 0.015, 0.015, 0.015, 0.015, 0.017, 0.022, 0.036, 0.055, 0.068, 0.073, 0.07, 0.064, 0.07, 0.075, 0.075, 0.071, 0.062, 0.045, 0.034, 0.027, 0.023, 0.02, 0.017]
    },
    rural: {
      name: "Rural / Irrigação (Manhã + Fim de Tarde)",
      hourlyShares: [0.018, 0.016, 0.015, 0.015, 0.018, 0.032, 0.068, 0.076, 0.072, 0.062, 0.05, 0.044, 0.04, 0.038, 0.038, 0.04, 0.046, 0.056, 0.066, 0.062, 0.046, 0.034, 0.026, 0.022]
    }
  };

  // Curva solar horária normalizada (06h–18h, pico 12h, soma = 1.0000)
  var SOLAR_SHARES = (function () {
    var raw = [];
    var sum = 0;
    for (var h = 0; h < 24; h++) {
      var v = 0;
      if (h >= 6 && h <= 18) {
        var angle = ((h - 6) / 12) * Math.PI;
        v = Math.pow(Math.max(0, Math.sin(angle)), 1.35);
      }
      raw.push(v);
      sum += v;
    }
    return raw.map(function (v) { return sum > 0 ? v / sum : 0; });
  })();

  var chartInstance = null;
  var activeProfile = "residential";
  var debounceTimer = null;

  function prefersReducedMotion() {
    return Boolean(
      global.matchMedia &&
      global.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function parsePtBrNumber(text) {
    if (!text) return 0;
    var match = String(text).match(/-?\d{1,3}(?:\.\d{3})*(?:,\d+)?|-?\d+(?:[.,]\d+)?/);
    if (!match) return 0;
    var token = match[0];
    if (token.indexOf(",") !== -1) {
      token = token.replace(/\./g, "").replace(",", ".");
    } else if (/^\d{1,3}(\.\d{3})+$/.test(token)) {
      token = token.replace(/\./g, "");
    }
    var n = Number(token);
    return Number.isFinite(n) ? n : 0;
  }

  function fmtDec(val, digits) {
    var n = Number.isFinite(val) ? val : 0;
    return n.toLocaleString("pt-BR", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  function getScaledLoad24h(profileKey, dailyKwh) {
    var safeDaily = Number.isFinite(dailyKwh) && dailyKwh > 0 ? dailyKwh : 0;
    var bm = global.RenewHubBenchmarks;
    if (bm && typeof bm.scaleLoadProfile24h === "function") {
      return bm.scaleLoadProfile24h(profileKey, safeDaily);
    }
    if (bm && bm.loadProfiles24h && typeof bm.loadProfiles24h.scaleLoadProfile24h === "function") {
      return bm.loadProfiles24h.scaleLoadProfile24h(profileKey, safeDaily);
    }
    var prof = FALLBACK_PROFILES[profileKey] || FALLBACK_PROFILES.residential;
    return prof.hourlyShares.map(function (s) {
      return Number((s * safeDaily).toFixed(4));
    });
  }

  function readSimulatorInputs() {
    var solarAnnualEl = document.getElementById("res-solar-annual");
    var panelQtyEl = document.getElementById("sim-panel-qty");
    var dailyLoadEl = document.getElementById("sim-daily-load");
    var battSelectEl = document.getElementById("sim-battery-select");
    var battQtyEl = document.getElementById("sim-battery-qty");
    var battUsableEl = document.getElementById("res-battery-usable");

    var panelQty = panelQtyEl ? Number(panelQtyEl.value) : 0;
    var solarAnnualKwh = solarAnnualEl ? parsePtBrNumber(solarAnnualEl.textContent) : 0;
    if (panelQty <= 0) solarAnnualKwh = 0;
    var dailySolarKwh = solarAnnualKwh > 0 ? solarAnnualKwh / 365 : 0;

    var rawLoad = dailyLoadEl ? Number(dailyLoadEl.value) : 0;
    var dailyLoadKwh = Number.isFinite(rawLoad) && rawLoad > 0 ? rawLoad : 0;

    var battQty = battQtyEl ? Math.max(0, Math.round(Number(battQtyEl.value) || 0)) : 0;
    var hasBattSelected = Boolean(battSelectEl && battSelectEl.value);
    var usableBessKwh = 0;
    if (hasBattSelected && battQty > 0 && battUsableEl) {
      var txt = battUsableEl.textContent || "";
      if (txt.indexOf("kWh") !== -1) {
        usableBessKwh = Math.max(0, parsePtBrNumber(txt));
      }
    }

    return {
      dailySolarKwh: dailySolarKwh,
      dailyLoadKwh: dailyLoadKwh,
      usableBessKwh: usableBessKwh
    };
  }

  function simulate24h(dailySolarKwh, dailyLoadKwh, usableBessKwh, profileKey) {
    var solar = SOLAR_SHARES.map(function (s) {
      return Number((s * dailySolarKwh).toFixed(3));
    });
    var load = getScaledLoad24h(profileKey, dailyLoadKwh).map(function (v) {
      return Number(v.toFixed(3));
    });

    var bessActive = usableBessKwh > 0;
    var bess = new Array(24).fill(0);
    var gridImport = new Array(24).fill(0);
    var gridExport = new Array(24).fill(0);

    var directSolarUsed = 0;
    var totalChargedFromSolar = 0;
    var totalDischargedToLoad = 0;

    if (bessActive) {
      var etaRt = 0.9;
      var etaChg = Math.sqrt(etaRt);
      var etaDis = Math.sqrt(etaRt);
      var maxPowerKw = Math.max(1.5, usableBessKwh * 0.5);
      var soc = usableBessKwh * 0.2;

      // 2 ciclos consecutivos para equilíbrio de SoC entre fim da noite e madrugada
      for (var cycle = 0; cycle < 2; cycle++) {
        if (cycle === 1) {
          directSolarUsed = 0;
          totalChargedFromSolar = 0;
          totalDischargedToLoad = 0;
        }
        for (var h = 0; h < 24; h++) {
          var s = solar[h];
          var l = load[h];
          var direct = Math.min(s, l);
          var surplus = Math.max(0, s - l);
          var deficit = Math.max(0, l - s);
          var bFlow = 0;
          var exp = surplus;
          var imp = deficit;

          if (surplus > 0) {
            var maxChargeRoom = Math.max(0, (usableBessKwh - soc) / etaChg);
            var chargeKw = Math.min(surplus, maxPowerKw, maxChargeRoom);
            soc += chargeKw * etaChg;
            bFlow = -chargeKw; // negativo = recarga no excedente solar
            exp = Math.max(0, surplus - chargeKw);
            if (cycle === 1) totalChargedFromSolar += chargeKw;
          } else if (deficit > 0) {
            var maxDischargeAvail = Math.max(0, soc * etaDis);
            var dischargeKw = Math.min(deficit, maxPowerKw, maxDischargeAvail);
            soc -= dischargeKw / etaDis;
            bFlow = dischargeKw; // positivo = descarga no pico
            imp = Math.max(0, deficit - dischargeKw);
            if (cycle === 1) totalDischargedToLoad += dischargeKw;
          }

          if (cycle === 1) {
            directSolarUsed += direct;
            bess[h] = Number(bFlow.toFixed(3));
            gridImport[h] = Number(imp.toFixed(3));
            gridExport[h] = Number(exp.toFixed(3));
          }
        }
      }
    } else {
      for (var i = 0; i < 24; i++) {
        var directNoBess = Math.min(solar[i], load[i]);
        directSolarUsed += directNoBess;
        gridImport[i] = Number(Math.max(0, load[i] - solar[i]).toFixed(3));
        gridExport[i] = Number(Math.max(0, solar[i] - load[i]).toFixed(3));
      }
    }

    var totalExported = gridExport.reduce(function (a, b) { return a + b; }, 0);
    var peakGridKw = 0;
    var peakGridHour = 0;
    for (var k = 0; k < 24; k++) {
      if (gridImport[k] > peakGridKw) {
        peakGridKw = gridImport[k];
        peakGridHour = k;
      }
    }

    var selfConsumptionPct = dailySolarKwh > 0
      ? Math.min(100, Math.max(0, ((directSolarUsed + totalChargedFromSolar) / dailySolarKwh) * 100))
      : null;

    return {
      solar: solar,
      load: load,
      bess: bess,
      bessActive: bessActive,
      selfConsumptionPct: selfConsumptionPct,
      peakGridKw: peakGridKw,
      peakGridHour: peakGridHour,
      totalExportedKwh: totalExported,
      totalStoredKwh: totalChargedFromSolar,
      totalDischargedKwh: totalDischargedToLoad
    };
  }

  function buildDatasets(sim24) {
    var datasets = [
      {
        type: "line",
        label: "● Geração Solar (kW)",
        data: sim24.solar,
        borderColor: "#22d3ee",
        backgroundColor: "rgba(34, 211, 238, 0.14)",
        borderWidth: 2.5,
        borderDash: [],
        fill: true,
        tension: 0.34,
        pointStyle: "circle",
        pointRadius: 2.5,
        pointHoverRadius: 5,
        pointBackgroundColor: "#22d3ee",
        order: 2
      },
      {
        type: "line",
        label: "▲ Curva de Carga (kW)",
        data: sim24.load,
        borderColor: "#f59e0b",
        backgroundColor: "transparent",
        borderWidth: 2.25,
        borderDash: [7, 4],
        fill: false,
        tension: 0.28,
        pointStyle: "triangle",
        pointRadius: 3,
        pointHoverRadius: 5.5,
        pointBackgroundColor: "#f59e0b",
        order: 1
      }
    ];

    if (sim24.bessActive) {
      datasets.push({
        type: "bar",
        label: "■ BESS (+Descarga / −Recarga kW)",
        data: sim24.bess,
        backgroundColor: sim24.bess.map(function (v) {
          return v >= 0 ? "rgba(16, 185, 129, 0.62)" : "rgba(56, 189, 248, 0.52)";
        }),
        borderColor: sim24.bess.map(function (v) {
          return v >= 0 ? "#10b981" : "#38bdf8";
        }),
        borderWidth: 1.5,
        borderRadius: 3,
        barPercentage: 0.68,
        categoryPercentage: 0.82,
        order: 3
      });
    }

    return datasets;
  }

  function destroyChartSafely(canvas) {
    if (chartInstance) {
      chartInstance.destroy();
      chartInstance = null;
    }
    if (canvas && global.Chart && typeof global.Chart.getChart === "function") {
      var orphan = global.Chart.getChart(canvas);
      if (orphan) orphan.destroy();
    }
  }

  function updateDomAndChart() {
    var card = document.getElementById("sim-24h-card");
    var canvas = document.getElementById("sim-24h-chart");
    if (!card || !canvas) return;

    var chartWrap = document.getElementById("sim-24h-chart-wrap");
    var emptyBox = document.getElementById("sim-24h-empty");
    var legendEl = document.getElementById("sim-24h-legend");
    var bessLegendItem = document.getElementById("sim-24h-legend-bess");
    var bessNoteEl = document.getElementById("sim-24h-bess-note");
    var kpiSelfEl = document.getElementById("res-24h-self");
    var kpiPeakEl = document.getElementById("res-24h-peak");
    var kpiSurplusEl = document.getElementById("res-24h-surplus");

    var state = readSimulatorInputs();
    var isEmpty = state.dailySolarKwh <= 0 && state.dailyLoadKwh <= 0;

    if (isEmpty) {
      if (chartWrap) chartWrap.classList.add("hidden");
      if (legendEl) legendEl.classList.add("hidden");
      if (bessNoteEl) bessNoteEl.classList.add("hidden");
      if (emptyBox) emptyBox.classList.remove("hidden");
      if (kpiSelfEl) kpiSelfEl.textContent = "—";
      if (kpiPeakEl) kpiPeakEl.textContent = "—";
      if (kpiSurplusEl) kpiSurplusEl.textContent = "—";
      destroyChartSafely(canvas);
      return;
    }

    if (chartWrap) chartWrap.classList.remove("hidden");
    if (legendEl) legendEl.classList.remove("hidden");
    if (emptyBox) emptyBox.classList.add("hidden");

    var sim24 = simulate24h(
      state.dailySolarKwh,
      state.dailyLoadKwh,
      state.usableBessKwh,
      activeProfile
    );

    // Atualiza KPIs
    if (kpiSelfEl) {
      kpiSelfEl.textContent = sim24.selfConsumptionPct !== null
        ? fmtDec(sim24.selfConsumptionPct, 1) + "%"
        : "0,0%";
    }
    if (kpiPeakEl) {
      kpiPeakEl.textContent = sim24.peakGridKw > 0
        ? fmtDec(sim24.peakGridKw, 2) + " kW (" + LABELS_24H[sim24.peakGridHour] + ")"
        : "0,00 kW";
    }
    if (kpiSurplusEl) {
      kpiSurplusEl.textContent = sim24.bessActive
        ? fmtDec(sim24.totalExportedKwh, 1) + " kWh inj. · " + fmtDec(sim24.totalStoredKwh, 1) + " kWh BESS"
        : fmtDec(sim24.totalExportedKwh, 1) + " kWh injetado";
    }

    // Legenda e nota BESS
    if (bessLegendItem) {
      bessLegendItem.classList.toggle("hidden", !sim24.bessActive);
    }
    if (bessNoteEl) {
      bessNoteEl.classList.remove("hidden");
      if (sim24.bessActive) {
        bessNoteEl.textContent =
          "BESS ativo (" + fmtDec(state.usableBessKwh, 2) + " kWh úteis · η 90%): barras negativas = recarga no excedente solar; positivas = descarga no pico.";
        bessNoteEl.classList.add("is-active");
      } else {
        bessNoteEl.textContent = "BESS desativado — exibindo geração solar vs carga líquida.";
        bessNoteEl.classList.remove("is-active");
      }
    }

    if (typeof global.Chart === "undefined") return;

    var reduced = prefersReducedMotion();
    var datasets = buildDatasets(sim24);

    if (chartInstance && chartInstance.canvas === canvas) {
      chartInstance.data.labels = LABELS_24H;
      chartInstance.data.datasets = datasets;
      chartInstance.options.animation = reduced ? false : { duration: 220 };
      chartInstance.update(reduced ? "none" : undefined);
      return;
    }

    destroyChartSafely(canvas);

    chartInstance = new global.Chart(canvas.getContext("2d"), {
      type: "line",
      data: {
        labels: LABELS_24H,
        datasets: datasets
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: reduced ? false : { duration: 220 },
        interaction: {
          mode: "index",
          intersect: false
        },
        plugins: {
          legend: {
            display: false
          },
          tooltip: {
            backgroundColor: "rgba(15, 23, 42, 0.96)",
            titleColor: "#f8fafc",
            bodyColor: "#e2e8f0",
            borderColor: "rgba(148, 163, 184, 0.28)",
            borderWidth: 1,
            padding: 10,
            callbacks: {
              label: function (ctx) {
                var val = Number(ctx.parsed.y) || 0;
                if (ctx.dataset.type === "bar") {
                  var dir = val > 0 ? "descarga" : (val < 0 ? "recarga" : "neutro");
                  return " " + ctx.dataset.label + ": " + fmtDec(val, 2) + " kW (" + dir + ")";
                }
                return " " + ctx.dataset.label + ": " + fmtDec(val, 2) + " kW";
              }
            }
          }
        },
        scales: {
          x: {
            grid: {
              color: "rgba(148, 163, 184, 0.1)"
            },
            ticks: {
              color: "#b6c5d9",
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: 12,
              font: {
                family: "'IBM Plex Mono', monospace",
                size: 11
              }
            }
          },
          y: {
            grid: {
              color: "rgba(148, 163, 184, 0.12)"
            },
            ticks: {
              color: "#b6c5d9",
              font: {
                family: "'IBM Plex Mono', monospace",
                size: 11
              },
              callback: function (value) {
                return fmtDec(Number(value), 1) + " kW";
              }
            },
            title: {
              display: true,
              text: "Potência média horária (kW)",
              color: "#cbd5e1",
              font: {
                family: "'IBM Plex Sans', sans-serif",
                size: 11,
                weight: "600"
              }
            }
          }
        }
      }
    });
  }

  function scheduleUpdate() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(function () {
      debounceTimer = null;
      updateDomAndChart();
    }, 120);
  }

  function setActiveProfile(profileKey) {
    if (profileKey !== "residential" && profileKey !== "commercial" && profileKey !== "rural") {
      return;
    }
    activeProfile = profileKey;
    var tabs = document.querySelectorAll(".sim-24h-tab[data-profile]");
    tabs.forEach(function (btn) {
      var selected = btn.getAttribute("data-profile") === activeProfile;
      btn.classList.toggle("is-active", selected);
      btn.setAttribute("aria-selected", selected ? "true" : "false");
    });
    updateDomAndChart();
  }

  function init() {
    var card = document.getElementById("sim-24h-card");
    if (!card) return;

    // Tabs de perfil de carga
    var tabs = card.querySelectorAll(".sim-24h-tab[data-profile]");
    tabs.forEach(function (btn) {
      btn.addEventListener("click", function () {
        setActiveProfile(btn.getAttribute("data-profile"));
      });
    });

    // Ações do estado vazio
    var focusInputsBtn = document.getElementById("sim-24h-focus-inputs");
    if (focusInputsBtn) {
      focusInputsBtn.addEventListener("click", function () {
        var target = document.getElementById("sim-panel-qty") || document.getElementById("sim-daily-load");
        if (target) {
          target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
          target.focus();
        }
      });
    }

    var loadPresetBtn = document.getElementById("sim-24h-load-preset");
    if (loadPresetBtn) {
      loadPresetBtn.addEventListener("click", function () {
        var preset = document.getElementById("preset-res-5kwp");
        if (preset) preset.click();
      });
    }

    // Sincronizar perfil ao clicar nos kits pré-configurados
    var presetProfileMap = {
      "preset-res-5kwp": "residential",
      "preset-rural-hibrido": "rural",
      "preset-comercial-15kwp": "commercial"
    };
    Object.keys(presetProfileMap).forEach(function (id) {
      var btn = document.getElementById(id);
      if (btn) {
        btn.addEventListener("click", function () {
          activeProfile = presetProfileMap[id];
          var tabEls = card.querySelectorAll(".sim-24h-tab[data-profile]");
          tabEls.forEach(function (t) {
            var isSel = t.getAttribute("data-profile") === activeProfile;
            t.classList.toggle("is-active", isSel);
            t.setAttribute("aria-selected", isSel ? "true" : "false");
          });
          scheduleUpdate();
        });
      }
    });

    // Escutar entradas do simulador
    var controlIds = [
      "sim-panel-select",
      "sim-panel-qty",
      "sim-inverter-select",
      "sim-battery-select",
      "sim-battery-qty",
      "sim-daily-load",
      "sim-tariff-region"
    ];
    controlIds.forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", scheduleUpdate);
      el.addEventListener("change", scheduleUpdate);
    });

    var resetBtn = document.getElementById("sim-reset-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", scheduleUpdate);
    }

    // MutationObserver leve nos nós de resultado atualizados por simulador.js
    if (typeof MutationObserver !== "undefined") {
      var observer = new MutationObserver(scheduleUpdate);
      ["res-solar-annual", "res-battery-usable"].forEach(function (id) {
        var node = document.getElementById(id);
        if (node) {
          observer.observe(node, { childList: true, characterData: true, subtree: true });
        }
      });
    }

    // Renderização inicial (aguarda um tick para simulador.js popular os KPIs)
    setTimeout(updateDomAndChart, 60);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(typeof window !== "undefined" ? window : globalThis);
