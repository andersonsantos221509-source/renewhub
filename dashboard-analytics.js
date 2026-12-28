/* RenewHub — Painel Analítico de Transição & Matriz Energética
 * Inspirado em: datashader_powergrid, Renewable Energy Data Analysis Dashboards e global-energy-transitions.
 * Benchmarks públicos de referência: EPE/BEN, IEA, IRENA e Ember (2015–2025).
 */
(function () {
  "use strict";

  const YEARS = ["2015", "2017", "2019", "2021", "2023", "2025"];
  const SOURCES = ["Solar PV", "Eólica Onshore", "Eólica Offshore", "Hidro", "BESS (Armaz.)"];
  const SOURCE_COLORS = ["#00d4ff", "#00ff88", "#38bdf8", "#6366f1", "#f59e0b"];

  const REGIONS = {
    brasil: {
      label: "Brasil (SIN)",
      sourceNote: "Ref.: EPE / BEN · ONS (2015–2025)",
      renewablePct: 89.0,
      renewableDelta: "+13,5 pp vs 2015",
      solarWindPct: 25.0,
      solarWindStatus: "Expansão acelerada",
      co2Intensity: 72,
      co2Status: "Muito baixa",
      refGhi: 5.3,
      refWind50: 6.4,
      series: {
        solar: [0.1, 0.2, 1.1, 2.6, 7.2, 10.5],
        wind: [3.7, 7.2, 8.9, 10.9, 13.4, 14.5],
        hydro: [64.0, 65.2, 64.9, 56.8, 60.1, 57.0],
        bio: [7.7, 7.6, 7.8, 7.9, 7.4, 7.0]
      },
      metrics: {
        mix: [10.5, 14.5, 0.0, 57.0, 0.3],
        cf: [22.5, 43.0, 48.0, 46.5, 18.0],
        lcoe: [34, 31, 88, 46, 128]
      }
    },
    global: {
      label: "Global",
      sourceNote: "Ref.: IEA / IRENA / Ember (2015–2025)",
      renewablePct: 34.0,
      renewableDelta: "+11,2 pp vs 2015",
      solarWindPct: 16.3,
      solarWindStatus: "Recorde anual",
      co2Intensity: 455,
      co2Status: "Em transição",
      refGhi: 4.5,
      refWind50: 5.8,
      series: {
        solar: [1.1, 1.8, 2.7, 3.7, 5.5, 7.5],
        wind: [3.5, 4.5, 5.3, 6.6, 7.8, 8.8],
        hydro: [16.0, 15.8, 15.7, 15.1, 14.3, 14.2],
        bio: [2.2, 2.5, 2.8, 3.0, 3.2, 3.5]
      },
      metrics: {
        mix: [7.5, 7.9, 0.9, 14.2, 1.1],
        cf: [17.5, 34.5, 43.0, 44.0, 20.0],
        lcoe: [40, 36, 78, 52, 122]
      }
    },
    latam: {
      label: "América Latina",
      sourceNote: "Ref.: IEA / OLADE / Ember (2015–2025)",
      renewablePct: 64.0,
      renewableDelta: "+9,8 pp vs 2015",
      solarWindPct: 17.0,
      solarWindStatus: "Forte tração solar/eólica",
      co2Intensity: 185,
      co2Status: "Baixa",
      refGhi: 5.1,
      refWind50: 6.1,
      series: {
        solar: [0.3, 0.7, 1.6, 2.9, 5.4, 7.8],
        wind: [1.9, 3.5, 4.9, 6.5, 8.1, 9.2],
        hydro: [48.1, 47.2, 46.5, 43.0, 43.2, 42.5],
        bio: [3.9, 4.1, 4.2, 4.4, 4.4, 4.5]
      },
      metrics: {
        mix: [7.8, 9.2, 0.0, 42.5, 0.5],
        cf: [21.5, 39.5, 45.0, 45.5, 18.5],
        lcoe: [36, 34, 86, 48, 130]
      }
    },
    europa: {
      label: "Europa",
      sourceNote: "Ref.: Ember / IEA Europe (2015–2025)",
      renewablePct: 48.0,
      renewableDelta: "+16,8 pp vs 2015",
      solarWindPct: 30.7,
      solarWindStatus: "Líder em eólica",
      co2Intensity: 225,
      co2Status: "Em queda rápida",
      refGhi: 3.4,
      refWind50: 6.8,
      series: {
        solar: [3.3, 3.9, 4.7, 6.1, 9.1, 11.2],
        wind: [9.8, 11.6, 13.8, 14.9, 17.6, 19.5],
        hydro: [14.2, 12.8, 13.1, 13.8, 12.9, 13.0],
        bio: [3.9, 4.1, 4.3, 4.5, 4.4, 4.3]
      },
      metrics: {
        mix: [11.2, 15.8, 3.7, 13.0, 1.8],
        cf: [13.5, 29.0, 44.5, 38.0, 21.0],
        lcoe: [46, 42, 72, 60, 118]
      }
    },
    na: {
      label: "América do Norte",
      sourceNote: "Ref.: EIA / IEA / Ember (2015–2025)",
      renewablePct: 26.0,
      renewableDelta: "+9,4 pp vs 2015",
      solarWindPct: 15.3,
      solarWindStatus: "Forte expansão BESS",
      co2Intensity: 360,
      co2Status: "Moderada",
      refGhi: 4.4,
      refWind50: 6.3,
      series: {
        solar: [0.8, 1.5, 2.2, 3.4, 4.6, 5.8],
        wind: [4.6, 6.0, 6.9, 8.2, 8.9, 9.5],
        hydro: [9.6, 10.3, 10.0, 9.1, 9.0, 9.2],
        bio: [1.6, 1.6, 1.5, 1.5, 1.5, 1.5]
      },
      metrics: {
        mix: [5.8, 9.3, 0.2, 9.2, 2.4],
        cf: [19.0, 36.5, 42.0, 41.0, 22.0],
        lcoe: [38, 33, 84, 54, 115]
      }
    }
  };

  const METRIC_META = {
    mix: {
      title: "Participação na Matriz Elétrica (%)",
      unit: "%",
      subtitle: "Fatia estimada por fonte na geração elétrica regional (BESS: % equiv. de capacidade despachável)."
    },
    cf: {
      title: "Fator de Capacidade Médio (%)",
      unit: "%",
      subtitle: "Relação entre energia gerada real e potência nominal instalada ao longo do ano."
    },
    lcoe: {
      title: "LCOE de Referência (US$/MWh)",
      unit: "US$/MWh",
      subtitle: "Custo nivelado de energia em projetos utility-scale (menor é mais competitivo)."
    }
  };

  let activeRegion = "brasil";
  let activeMetric = "mix";
  let transitionChart = null;
  let sourceChart = null;
  let latestSite = null;

  function fmt(num, digits) {
    return Number(num).toLocaleString("pt-BR", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  function updateKpis(region) {
    const elRen = document.getElementById("dash-kpi-ren");
    const elRenDelta = document.getElementById("dash-kpi-ren-delta");
    const elSw = document.getElementById("dash-kpi-sw");
    const elSwStatus = document.getElementById("dash-kpi-sw-status");
    const elCo2 = document.getElementById("dash-kpi-co2");
    const elCo2Status = document.getElementById("dash-kpi-co2-status");
    const elClimate = document.getElementById("dash-kpi-climate");
    const elSource = document.getElementById("dash-region-source");

    if (elRen) elRen.textContent = fmt(region.renewablePct, 1) + "%";
    if (elRenDelta) elRenDelta.textContent = region.renewableDelta;
    if (elSw) elSw.textContent = fmt(region.solarWindPct, 1) + "%";
    if (elSwStatus) elSwStatus.textContent = region.solarWindStatus;
    if (elCo2) elCo2.textContent = String(region.co2Intensity) + " g/kWh";
    if (elCo2Status) {
      elCo2Status.textContent = region.co2Status;
      elCo2Status.className = "dash-chip " + (region.co2Intensity <= 200 ? "dash-chip-up" : region.co2Intensity <= 350 ? "dash-chip-neutral" : "dash-chip-warn");
    }
    if (elClimate) {
      elClimate.textContent = fmt(region.refGhi, 1) + " · " + fmt(region.refWind50, 1) + " m/s";
    }
    if (elSource) {
      elSource.textContent = region.sourceNote;
    }
  }

  function updateLiveTelemetry() {
    const badge = document.getElementById("dash-live-telemetry");
    if (!badge) return;
    const region = REGIONS[activeRegion];
    const ghi = latestSite && Number.isFinite(latestSite.climatologyGhi) ? latestSite.climatologyGhi : null;
    const ws = latestSite && Number.isFinite(latestSite.ws50m) ? latestSite.ws50m : null;

    if (ghi === null && ws === null) {
      badge.classList.remove("is-synced");
      badge.innerHTML =
        '<span class="dash-dot" aria-hidden="true"></span>' +
        '<span>Telemetria ao vivo: clique em qualquer ponto no mapa para comparar GHI e Vento 50m com <strong>' +
        region.label + "</strong></span>";
      return;
    }

    const parts = [];
    if (ghi !== null) {
      const diffGhi = ((ghi - region.refGhi) / region.refGhi) * 100;
      const cls = diffGhi >= 0 ? "dash-chip-up" : "dash-chip-warn";
      const sign = diffGhi >= 0 ? "+" : "";
      parts.push(
        '<span class="dash-chip ' + cls + '">GHI ' + fmt(ghi, 2) + " (" + sign + fmt(diffGhi, 0) + "% vs " + region.label + ")</span>"
      );
    }
    if (ws !== null) {
      const diffWs = ((ws - region.refWind50) / region.refWind50) * 100;
      const cls = diffWs >= 0 ? "dash-chip-up" : "dash-chip-neutral";
      const sign = diffWs >= 0 ? "+" : "";
      parts.push(
        '<span class="dash-chip ' + cls + '">Vento 50m ' + fmt(ws, 1) + " m/s (" + sign + fmt(diffWs, 0) + "%)</span>"
      );
    }

    const loc = latestSite && latestSite.locationLabel ? latestSite.locationLabel : "Ponto selecionado";
    const safeLoc = String(loc).replace(/[<>&"]/g, function (ch) {
      return { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[ch] || ch;
    });

    badge.classList.add("is-synced");
    badge.innerHTML =
      '<span class="dash-dot is-live" aria-hidden="true"></span>' +
      '<span class="dash-live-loc">' + safeLoc + "</span>" +
      '<span class="dash-live-chips">' + parts.join("") + "</span>";
  }

  function renderCharts() {
    if (typeof window.Chart !== "function") return;
    const region = REGIONS[activeRegion];
    const meta = METRIC_META[activeMetric];

    const tTitle = document.getElementById("dash-transition-title");
    const sTitle = document.getElementById("dash-source-title");
    const sSub = document.getElementById("dash-source-sub");
    if (tTitle) tTitle.textContent = "Transição Renovável (2015–2025) · " + region.label;
    if (sTitle) sTitle.textContent = meta.title + " · " + region.label;
    if (sSub) sSub.textContent = meta.subtitle;

    const gridColor = "rgba(148, 163, 184, 0.12)";
    const tickColor = "#95a7c0";

    const tCanvas = document.getElementById("dash-transition-chart");
    if (tCanvas) {
      const datasets = [
        {
          label: "Solar PV",
          data: region.series.solar,
          borderColor: "#00d4ff",
          backgroundColor: "rgba(0, 212, 255, 0.18)",
          fill: true,
          tension: 0.32,
          borderWidth: 2,
          pointRadius: 3
        },
        {
          label: "Eólica",
          data: region.series.wind,
          borderColor: "#00ff88",
          backgroundColor: "rgba(0, 255, 136, 0.16)",
          fill: true,
          tension: 0.32,
          borderWidth: 2,
          pointRadius: 3
        },
        {
          label: "Hidro",
          data: region.series.hydro,
          borderColor: "#6366f1",
          backgroundColor: "rgba(99, 102, 241, 0.16)",
          fill: true,
          tension: 0.32,
          borderWidth: 2,
          pointRadius: 3
        },
        {
          label: "Bio / Outras",
          data: region.series.bio,
          borderColor: "#f59e0b",
          backgroundColor: "rgba(245, 158, 11, 0.15)",
          fill: true,
          tension: 0.32,
          borderWidth: 2,
          pointRadius: 3
        }
      ];

      if (transitionChart) {
        transitionChart.data.datasets = datasets;
        transitionChart.update();
      } else {
        transitionChart = new window.Chart(tCanvas.getContext("2d"), {
          type: "line",
          data: { labels: YEARS, datasets: datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            plugins: {
              legend: {
                position: "bottom",
                labels: { color: "#cbd5e1", boxWidth: 11, padding: 12, font: { size: 11 } }
              },
              tooltip: {
                backgroundColor: "#0b1220",
                borderColor: "#2c3d59",
                borderWidth: 1,
                callbacks: {
                  label: function (ctx) {
                    return " " + ctx.dataset.label + ": " + fmt(ctx.parsed.y, 1) + "%";
                  }
                }
              }
            },
            scales: {
              x: { grid: { color: gridColor }, ticks: { color: tickColor } },
              y: {
                stacked: true,
                beginAtZero: true,
                max: 100,
                grid: { color: gridColor },
                ticks: {
                  color: tickColor,
                  callback: function (v) { return v + "%"; }
                }
              }
            }
          }
        });
      }
    }

    const sCanvas = document.getElementById("dash-source-chart");
    if (sCanvas) {
      const values = region.metrics[activeMetric];
      const maxVal = activeMetric === "lcoe" ? 160 : activeMetric === "cf" ? 60 : 65;

      if (sourceChart) {
        sourceChart.data.datasets[0].data = values;
        sourceChart.data.datasets[0].label = meta.title;
        sourceChart.options.scales.x.max = maxVal;
        sourceChart.update();
      } else {
        sourceChart = new window.Chart(sCanvas.getContext("2d"), {
          type: "bar",
          data: {
            labels: SOURCES,
            datasets: [
              {
                label: meta.title,
                data: values,
                backgroundColor: SOURCE_COLORS.map(function (c) { return c + "cc"; }),
                borderColor: SOURCE_COLORS,
                borderWidth: 1.5,
                borderRadius: 6,
                barThickness: 22
              }
            ]
          },
          options: {
            indexAxis: "y",
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: "#0b1220",
                borderColor: "#2c3d59",
                borderWidth: 1,
                callbacks: {
                  label: function (ctx) {
                    const unit = METRIC_META[activeMetric].unit;
                    const decimals = activeMetric === "lcoe" ? 0 : 1;
                    return " " + fmt(ctx.parsed.x, decimals) + (unit === "%" ? "%" : " " + unit);
                  }
                }
              }
            },
            scales: {
              x: {
                beginAtZero: true,
                max: maxVal,
                grid: { color: gridColor },
                ticks: {
                  color: tickColor,
                  callback: function (v) {
                    return METRIC_META[activeMetric].unit === "%" ? v + "%" : "$" + v;
                  }
                }
              },
              y: {
                grid: { display: false },
                ticks: { color: "#e2e8f0", font: { size: 11 } }
              }
            }
          }
        });
      }
    }
  }

  function refreshAll() {
    const region = REGIONS[activeRegion];
    updateKpis(region);
    updateLiveTelemetry();
    renderCharts();
  }

  function bindControls() {
    document.querySelectorAll("[data-dash-region]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const key = btn.getAttribute("data-dash-region");
        if (!key || !REGIONS[key]) return;
        activeRegion = key;
        document.querySelectorAll("[data-dash-region]").forEach(function (b) {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        refreshAll();
      });
    });

    document.querySelectorAll("[data-dash-metric]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const key = btn.getAttribute("data-dash-metric");
        if (!key || !METRIC_META[key]) return;
        activeMetric = key;
        document.querySelectorAll("[data-dash-metric]").forEach(function (b) {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        renderCharts();
      });
    });
  }

  function syncFromContext(detail) {
    if (detail && (Number.isFinite(detail.climatologyGhi) || Number.isFinite(detail.ws50m))) {
      latestSite = detail;
      updateLiveTelemetry();
    }
  }

  function init() {
    if (!document.getElementById("analytics-dashboard")) return;
    bindControls();
    if (window.RenewHubContext && typeof window.RenewHubContext.getState === "function") {
      syncFromContext(window.RenewHubContext.getState());
    }
    window.addEventListener("renewhub:data-updated", function (ev) {
      syncFromContext(ev && ev.detail ? ev.detail : null);
    });
    refreshAll();
  }

  window.RenewHubAnalytics = {
    setRegion: function (r) { if (REGIONS[r]) { activeRegion = r; refreshAll(); } },
    setMetric: function (m) { if (METRIC_META[m]) { activeMetric = m; renderCharts(); } },
    refresh: refreshAll
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
