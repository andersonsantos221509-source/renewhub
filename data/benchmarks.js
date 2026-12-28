/**
 * RenewHub — Benchmarks Técnicos & Fontes Abertas de Energia
 * Dados reais verificados de:
 * - NREL ATB 2024 v3.0.0 (OEDI Data Lake, cenário Moderate, caso R&D, CRP 30 anos, USD 2022)
 * - NREL PVWatts v8 (parâmetros padrão de perdas do sistema)
 * - PVLIB-Python, PVGIS (EU JRC), NREL reView, PUDL (Catalyst Cooperative),
 *   awesome-energy-tools (BiaPri), awesome-energy-models (rebase-energy)
 * - MCTI / SIRENE (Fatores oficiais de emissão de CO₂ do SIN — Brasil, 2025)
 * - Perfis horários 24h de carga (EPE/ANEEL/NREL) e espaçamento inter-fileiras (PVLIB).
 */
(function (global) {
  "use strict";

  const RenewHubBenchmarks = {
    meta: {
      version: "2024.1",
      currency: "USD (2022 real — NREL ATB 2024 v3.0.0)",
      scenario: "Moderate · R&D · CRP 30 anos",
      updated: "2026-12-27",
      primarySource: "https://atb.nlr.gov/electricity/2024/data"
    },

    /**
     * Benchmarks reais do NREL Annual Technology Baseline (ATB 2024 v3.0.0)
     * Extraídos do dataset oficial OEDI (ATBe.csv — ano 2024, Moderate, R&D, CRP 30 anos).
     */
    atb: [
      {
        id: "atb-res-pv",
        technology: "Solar FV Residencial",
        atbClass: "ResPV · Class 5",
        category: "solar",
        capexUsdKw: 2601,
        fixedOmUsdKwYr: 29.53,
        capacityFactorPct: 15.3,
        lcoeUsdMwh: 135.49,
        degradationPctYr: 0.7,
        lifetimeYr: 30,
        notes: "Telhado residencial (DC), sem rastreador; referência para comparação com kits residenciais."
      },
      {
        id: "atb-comm-pv",
        technology: "Solar FV Comercial",
        atbClass: "CommPV · Class 5",
        category: "solar",
        capexUsdKw: 1795,
        fixedOmUsdKwYr: 18.39,
        capacityFactorPct: 15.8,
        lcoeUsdMwh: 89.14,
        degradationPctYr: 0.7,
        lifetimeYr: 30,
        notes: "Telhado comercial/industrial (200 kWdc–1 MWdc), ganho de escala em BoS e inversores string."
      },
      {
        id: "atb-util-pv",
        technology: "Solar FV Utility-Scale",
        atbClass: "UtilityPV · Class 5",
        category: "solar",
        capexUsdKw: 1551,
        fixedOmUsdKwYr: 21.61,
        capacityFactorPct: 26.6,
        lcoeUsdMwh: 47.00,
        degradationPctYr: 0.7,
        lifetimeYr: 30,
        notes: "Usina em solo com rastreador 1 eixo (ILR ~1,34); menor LCOE solar do ATB 2024."
      },
      {
        id: "atb-pv-batt",
        technology: "Solar FV + Bateria (Utility)",
        atbClass: "PV+Storage · Class 5",
        category: "hybrid",
        capexUsdKw: 2456,
        fixedOmUsdKwYr: 61.47,
        capacityFactorPct: 28.0,
        lcoeUsdMwh: 88.59,
        degradationPctYr: 0.7,
        lifetimeYr: 30,
        notes: "Usina FV acoplada a armazenamento 4 h para deslocamento de ponta e redução de curtailment."
      },
      {
        id: "atb-land-wind",
        technology: "Eólica Onshore (Utility)",
        atbClass: "LandbasedWind · Class 4",
        category: "wind",
        capexUsdKw: 1676,
        fixedOmUsdKwYr: 31.65,
        capacityFactorPct: 45.5,
        lcoeUsdMwh: 32.50,
        degradationPctYr: null,
        lifetimeYr: 30,
        notes: "Velocidade média moderada (~7,9 m/s a 100 m); menor LCOE renovável em larga escala."
      },
      {
        id: "atb-dist-wind",
        technology: "Eólica Distribuída Comercial",
        atbClass: "DistributedWind · Class 7",
        category: "wind",
        capexUsdKw: 5398,
        fixedOmUsdKwYr: 38.94,
        capacityFactorPct: 34.7,
        lcoeUsdMwh: 119.76,
        degradationPctYr: null,
        lifetimeYr: 30,
        notes: "Turbinas de pequeno/médio porte para propriedades rurais, agroindústria e microgrids."
      },
      {
        id: "atb-offshore-wind",
        technology: "Eólica Offshore (Fundo Fixo)",
        atbClass: "OffShoreWind · Class 3",
        category: "wind",
        capexUsdKw: 5990,
        fixedOmUsdKwYr: 85.27,
        capacityFactorPct: 46.1,
        lcoeUsdMwh: 111.72,
        degradationPctYr: null,
        lifetimeYr: 30,
        notes: "Fundações fixas em águas rasas; alto fator de capacidade com maior CAPEX/O&M marítimo."
      },
      {
        id: "atb-util-batt-4h",
        technology: "Bateria Utility-Scale (4 h)",
        atbClass: "Li-Ion · 4Hr Battery Storage",
        category: "storage",
        capexUsdKw: 1938,
        fixedOmUsdKwYr: 44.25,
        capacityFactorPct: null,
        lcoeUsdMwh: null,
        roundTripEffPct: 85,
        degradationPctYr: null,
        lifetimeYr: 15,
        notes: "~USD 485/kWh (4 h); eficiência round-trip 85%, vida útil de 15 anos antes de repotenciação."
      },
      {
        id: "atb-comm-batt-4h",
        technology: "Bateria Comercial (4 h)",
        atbClass: "Li-Ion · 4Hr Commercial",
        category: "storage",
        capexUsdKw: 2040,
        fixedOmUsdKwYr: 49.17,
        capacityFactorPct: null,
        lcoeUsdMwh: null,
        roundTripEffPct: 85,
        degradationPctYr: null,
        lifetimeYr: 15,
        notes: "~USD 510/kWh (4 h); gestão de demanda contratada, backup e arbitragem tarifária."
      },
      {
        id: "atb-res-batt",
        technology: "Bateria Residencial",
        atbClass: "Li-Ion · Short Duration",
        category: "storage",
        capexUsdKw: 3592,
        fixedOmUsdKwYr: 86.56,
        capacityFactorPct: null,
        lcoeUsdMwh: null,
        roundTripEffPct: 85,
        degradationPctYr: null,
        lifetimeYr: 15,
        notes: "Sistema residencial (LFP/NMC) para backup e autoconsumo noturno; eficiência ~85%."
      }
    ],

    /**
     * Perdas padrão do NREL PVWatts v8 (help_system_sysloss.php)
     * Cálculo multiplicativo: 1 - Π(1 - perda_i) = 14,08%.
     * Eficiência do inversor (96%) e perdas térmicas são modeladas separadamente.
     */
    pvwattsLosses: {
      version: "PVWatts v8",
      sourceUrl: "https://pvwatts.nlr.gov/docs/help_system_sysloss.php",
      totalMultiplicativePct: 14.08,
      inverterDefaultEffPct: 96.0,
      note: "Eficiência DC→AC do inversor (96%) e perdas por temperatura da célula são entradas separadas no PVWatts v8.",
      items: [
        { key: "soiling", label: "Sujeira (Soiling)", pct: 2.0, detail: "Poeira, folhas, fuligem e dejetos sobre o vidro do módulo." },
        { key: "shading", label: "Sombreamento (Shading)", pct: 3.0, detail: "Obstáculos próximos, chaminés, árvores e autosombreamento." },
        { key: "snow", label: "Neve (Snow)", pct: 0.0, detail: "Cobertura de neve (0% no padrão; irrelevante na maior parte do Brasil)." },
        { key: "mismatch", label: "Descasa­mento (Mismatch)", pct: 2.0, detail: "Tolerância elétrica entre módulos conectados em série na string." },
        { key: "wiring", label: "Cabeamento (Wiring)", pct: 2.0, detail: "Queda ôhmica (I²R) em cabos CC e CA conforme NBR 16612 / NBR 5410." },
        { key: "connections", label: "Conexões (Connections)", pct: 0.5, detail: "Resistência de contato em conectores MC4, barramentos e bornes." },
        { key: "lid", label: "Degradação LID", pct: 1.5, detail: "Light-Induced Degradation inicial nas primeiras horas de exposição solar." },
        { key: "nameplate", label: "Tolerância de Placa (Nameplate)", pct: 1.0, detail: "Diferença entre potência nominal de etiqueta e desempenho real em STC." },
        { key: "age", label: "Envelhecimento (Age)", pct: 0.0, detail: "Degradação plurianual (0% no ano 1; tipicamente 0,5–0,7%/ano)." },
        { key: "availability", label: "Disponibilidade (Availability)", pct: 3.0, detail: "Paradas de rede, manutenção preventiva e falhas temporárias." }
      ]
    },

    /**
     * Referências de modelagem física e dados geoespaciais
     */
    modelingReferences: [
      {
        id: "ref-pvlib",
        name: "pvlib-python",
        org: "PVLIB / Sandia · NREL",
        models: "SAPM (Sandia), CEC / De Soto (diodo único), Perez & Hay-Davies (transposição POA), Faiman & SAPM (temperatura de célula), Sandia Inverter",
        useCase: "Simulação horária/sub-horária de geração FV com bancos reais de módulos CEC e inversores Sandia.",
        url: "https://github.com/pvlib/pvlib-python"
      },
      {
        id: "ref-pvgis",
        name: "PVGIS 5.3 (EU JRC)",
        org: "European Commission JRC",
        models: "Irradiância satelital SARAH-3, reanálise ERA5, horizontes topográficos SRTM e séries TMY",
        useCase: "Estimativa de irradiação GHI/POA, ângulo ótimo de inclinação e produtividade específica (kWh/kWp).",
        url: "https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en"
      },
      {
        id: "ref-review",
        name: "NREL reView & reV",
        org: "NREL (National Renewable Energy Laboratory)",
        models: "Curvas de oferta geoespaciais (reV Supply Curve), exclusões de uso do solo e potencial técnico solar/eólico",
        useCase: "Análise espacial de potencial renovável, distância de transmissão e LCOE regionalizado.",
        url: "https://github.com/NREL/reView"
      },
      {
        id: "ref-pudl",
        name: "PUDL (Public Utility Data Liberation)",
        org: "Catalyst Cooperative",
        models: "Pipeline ETL aberto integrando dados públicos EIA (860/923), FERC (Form 1) e EPA CEMS",
        useCase: "Auditoria de custos reais de usinas, geração histórica, emissões e fator de capacidade observado.",
        url: "https://github.com/catalyst-cooperative/pudl"
      }
    ],

    /**
     * Catálogo verificado de repositórios GitHub e ferramentas oficiais de energia
     */
    openSources: [
      {
        id: "src-awesome-tools",
        name: "awesome-energy-tools",
        maintainer: "BiaPri",
        type: "Curadoria de Datasets & Ferramentas",
        description: "Hub central de datasets abertos e ferramentas para análise de sistemas de energia (OPSD, PyPSA, Open Energy Transition).",
        url: "https://github.com/BiaPri/awesome-energy-tools"
      },
      {
        id: "src-awesome-models",
        name: "awesome-energy-models",
        maintainer: "rebase-energy",
        type: "Catálogo de Modelos Python",
        description: "Catálogo categorizado de frameworks e bibliotecas open-source em Python para planejamento e operação de sistemas elétricos.",
        url: "https://github.com/rebase-energy/awesome-energy-models"
      },
      {
        id: "src-pudl",
        name: "PUDL",
        maintainer: "catalyst-cooperative",
        type: "Pipeline de Dados Públicos",
        description: "Dados limpos e prontos para análise (SQLite/Parquet) de usinas, custos e geração elétrica (EIA, FERC, EPA).",
        url: "https://github.com/catalyst-cooperative/pudl"
      },
      {
        id: "src-nrel-atb",
        name: "NREL ATB 2024",
        maintainer: "NREL",
        type: "Benchmarks CAPEX / OPEX / LCOE",
        description: "Annual Technology Baseline: referência anual de custos, fatores de capacidade e LCOE para solar, eólica e baterias.",
        url: "https://atb.nlr.gov/electricity/2024/data"
      },
      {
        id: "src-nrel-review",
        name: "NREL reView",
        maintainer: "NREL",
        type: "Portal Geoespacial (reV)",
        description: "Visualização interativa de mapas e curvas de oferta técnica do modelo Renewable Energy Potential (reV).",
        url: "https://github.com/NREL/reView"
      },
      {
        id: "src-pvwatts",
        name: "NREL PVWatts v8",
        maintainer: "NREL",
        type: "Calculadora & Perdas FV",
        description: "Modelo referência de geração solar FV com decomposição transparente de perdas de sistema (14,08%) e inversor (96%).",
        url: "https://pvwatts.nlr.gov/"
      },
      {
        id: "src-pvgis",
        name: "PVGIS (EU JRC)",
        maintainer: "European Commission JRC",
        type: "Irradiação & Simulação FV",
        description: "Aplicação gratuita com bases satelitais SARAH-3/ERA5, horizonte topográfico e cálculo de sistemas on-grid e off-grid.",
        url: "https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en"
      },
      {
        id: "src-pvlib",
        name: "pvlib-python",
        maintainer: "pvlib",
        type: "Biblioteca Física FV",
        description: "Conjunto documentado de funções Python para simulação física FV (Sandia SAPM, CEC, Perez, temperatura e sombreamento).",
        url: "https://github.com/pvlib/pvlib-python"
      }      ,
      {
        id: "src-mcti-sirene",
        name: "MCTI / SIRENE (Fatores de Emissão SIN)",
        maintainer: "Ministério da Ciência, Tecnologia e Inovação (Brasil)",
        type: "Fatores Oficiais de CO₂ (ESG)",
        description: "Fatores oficiais de emissão de CO₂ do Sistema Interligado Nacional (Fator Médio para inventários Escopo 2 e Margem de Operação para emissões evitadas).",
        url: "https://www.gov.br/mcti/pt-br/acompanhe-o-mcti/cgcl/paginas/fator-medio-inventarios-corporativos"
      }
    ],

    /**
     * Dataset oficial ESG de emissão de CO₂ do Sistema Interligado Nacional (SIN) — Brasil
     * Fonte: MCTI / SIRENE (ano-base completo oficial: 2025; planilhas publicadas no portal gov.br/mcti).
     * - Fator Médio (0,0461 tCO2/MWh = 0,0461 kgCO2/kWh): uso em inventários corporativos de GEE (Escopo 2 / GHG Protocol).
     * - Margem de Operação — Método Simples Ajustado (0,2870 tCO2/MWh = 0,2870 kgCO2/kWh): uso em emissões evitadas por projetos de geração renovável (MDL / VCS / ESG).
     */
    co2GridBrazil: {
      source: "MCTI / SIRENE",
      year: 2025,
      updated: "2026-06-18",
      url: "https://www.gov.br/mcti/pt-br/acompanhe-o-mcti/cgcl/paginas/fator-medio-inventarios-corporativos",
      operatingMarginUrl: "https://www.gov.br/mcti/pt-br/acompanhe-o-mcti/cgcl/paginas/metodo-simples-ajustado",
      methodologyNote: "Fator Médio considera todas as usinas gerando no SIN e deve ser usado em inventários corporativos (Escopo 2 / GHG Protocol). Margem de Operação (Método Simples Ajustado) reflete as usinas despachadas na margem e deve ser usada para quantificar emissões evitadas por projetos de geração renovável, substituindo o fator fixo genérico de 0,45 kgCO2/kWh.",
      averageFactor: {
        label: "Fator Médio Anual (SIN)",
        tCO2PerMWh: 0.0461,
        kgCO2PerKwh: 0.0461,
        useCase: "Inventários corporativos de GEE (Escopo 2 / GHG Protocol)"
      },
      operatingMargin: {
        label: "Margem de Operação (Método Simples Ajustado)",
        tCO2PerMWh: 0.2870,
        kgCO2PerKwh: 0.2870,
        useCase: "Emissões evitadas por projetos de geração renovável (MDL / VCS / ESG)"
      },
      historicalAnnual: [
        { year: 2018, averageFactorTco2Mwh: 0.0740, operatingMarginTco2Mwh: 0.3932 },
        { year: 2019, averageFactorTco2Mwh: 0.0750, operatingMarginTco2Mwh: 0.3896 },
        { year: 2020, averageFactorTco2Mwh: 0.0617, operatingMarginTco2Mwh: 0.3490 },
        { year: 2021, averageFactorTco2Mwh: 0.1263, operatingMarginTco2Mwh: 0.5004 },
        { year: 2022, averageFactorTco2Mwh: 0.0426, operatingMarginTco2Mwh: 0.2453 },
        { year: 2023, averageFactorTco2Mwh: 0.0385, operatingMarginTco2Mwh: 0.2601 },
        { year: 2024, averageFactorTco2Mwh: 0.0545, operatingMarginTco2Mwh: 0.2749 },
        { year: 2025, averageFactorTco2Mwh: 0.0461, operatingMarginTco2Mwh: 0.2870 }
      ],
      getBrazilCo2Factor: function (mode) {
        const key = String(mode || "avoided").toLowerCase().trim();
        if (key === "inventory" || key === "average" || key === "scope2" || key === "fator_medio" || key === "medio") {
          return this.averageFactor.kgCO2PerKwh;
        }
        return this.operatingMargin.kgCO2PerKwh;
      }
    },

    getBrazilCo2Factor: function (mode) {
      return this.co2GridBrazil.getBrazilCo2Factor(mode);
    },

    /**
     * Perfis horários normalizados de carga (24h: horas 0..23, soma exata = 1.0000)
     * Baseados em curvas típicas brasileiras (EPE / ANEEL / NREL) para alimentar simulador e gráfico 24h.
     */
    loadProfiles24h: {
      source: "Curvas típicas de carga Brasil (EPE / ANEEL / NREL)",
      residential: {
        id: "residential",
        name: "Residencial (Pico Noturno 18h–21h)",
        description: "Consumo baixo na madrugada, leve alta no almoço e pico acentuado no início da noite (chuveiro elétrico, iluminação, TV e climatização).",
        peakHours: [18, 19, 20, 21],
        hourlyShares: [0.022,0.019,0.018,0.017,0.018,0.022,0.032,0.04,0.038,0.035,0.034,0.038,0.044,0.041,0.037,0.036,0.04,0.052,0.078,0.088,0.084,0.072,0.056,0.039]
      },
      commercial: {
        id: "commercial",
        name: "Comercial / Serviços (Diurno 09h–18h)",
        description: "Carga base noturna (refrigeração/TI) com patamar elevado durante o expediente comercial (climatização, iluminação e equipamentos).",
        peakHours: [10, 11, 13, 14, 15, 16],
        hourlyShares: [0.016,0.015,0.015,0.015,0.015,0.017,0.022,0.036,0.055,0.068,0.073,0.07,0.064,0.07,0.075,0.075,0.071,0.062,0.045,0.034,0.027,0.023,0.02,0.017]
      },
      rural: {
        id: "rural",
        name: "Rural / Irrigação (Manhã + Fim de Tarde)",
        description: "Acionamento de irrigação e ordenha pela manhã (06h–10h), carga moderada à tarde e segundo pico doméstico/refrigeração no início da noite (18h–20h).",
        peakHours: [6, 7, 8, 9, 18, 19],
        hourlyShares: [0.018,0.016,0.015,0.015,0.018,0.032,0.068,0.076,0.072,0.062,0.05,0.044,0.04,0.038,0.038,0.04,0.046,0.056,0.066,0.062,0.046,0.034,0.026,0.022]
      },
      scaleLoadProfile24h: function (profileKey, dailyKwh) {
        const key = String(profileKey || "residential").toLowerCase().trim();
        const profile = (key === "commercial" || key === "rural" || key === "residential")
          ? this[key]
          : this.residential;
        const parsed = Number(dailyKwh);
        const safeDaily = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
        return profile.hourlyShares.map(function (share) {
          return Number((share * safeDaily).toFixed(4));
        });
      }
    },

    scaleLoadProfile24h: function (profileKey, dailyKwh) {
      return this.loadProfiles24h.scaleLoadProfile24h(profileKey, dailyKwh);
    },

    /**
     * Mini-calculadora determinística de espaçamento entre fileiras contra sombreamento inter-fileiras (PVLIB)
     * Geometria solar no solstício de inverno (janela solar configurável, padrão ±3h em torno do meio-dia solar).
     * Protegida contra latitudes extremas (círculo polar), inclinações extremas e divisão por zero.
     */
    calculateRowSpacing: function (params) {
      const input = params && typeof params === "object" ? params : {};
      const warnings = [];
      const DEG2RAD = Math.PI / 180;
      const RAD2DEG = 180 / Math.PI;
      const MIN_SAFE_ELEV_DEG = 5;

      const rawLength = input.moduleLengthM === undefined || input.moduleLengthM === null ? 2.278 : Number(input.moduleLengthM);
      const rawTilt = input.tiltDeg === undefined || input.tiltDeg === null ? 20 : Number(input.tiltDeg);
      const rawLat = input.latitudeDeg === undefined || input.latitudeDeg === null ? -23.5 : Number(input.latitudeDeg);
      const rawWindow = input.solarWindowHours === undefined || input.solarWindowHours === null ? 6 : Number(input.solarWindowHours);
      const rawMinElev = input.minSunElevationDeg === undefined || input.minSunElevationDeg === null ? null : Number(input.minSunElevationDeg);

      if (!Number.isFinite(rawLength) || rawLength <= 0) {
        warnings.push("Comprimento do módulo/fileira inválido ou <= 0 m; cálculo interrompido com geometria zerada.");
        return {
          ok: false,
          minPitchM: 0,
          clearGapM: 0,
          panelHeightM: 0,
          panelFootprintM: 0,
          gcr: 0,
          sunElevationDeg: MIN_SAFE_ELEV_DEG,
          solsticeNote: "Entrada inválida de comprimento do módulo.",
          warnings: warnings,
          standard: "PVLIB / Geometria Solar Solstício de Inverno"
        };
      }

      let tiltDeg = Number.isFinite(rawTilt) ? rawTilt : 20;
      if (!Number.isFinite(rawTilt)) {
        warnings.push("Inclinação inválida; aplicado padrão de 20°.");
      }
      if (tiltDeg < 0) {
        warnings.push("Inclinação negativa ajustada para 0°.");
        tiltDeg = 0;
      } else if (tiltDeg > 90) {
        warnings.push("Inclinação acima de 90° ajustada para 90°.");
        tiltDeg = 90;
      } else if (tiltDeg > 60) {
        warnings.push("Inclinação elevada (>60°) gera sombra longa e reduz a taxa de ocupação (GCR).");
      }

      let latDeg = Number.isFinite(rawLat) ? rawLat : -23.5;
      if (!Number.isFinite(rawLat)) {
        warnings.push("Latitude inválida; aplicado padrão de -23,5° (Brasil Sudeste).");
      }
      if (Math.abs(latDeg) > 89) {
        warnings.push("Latitude extrema (>|89°|) limitada a ±89° para estabilidade numérica.");
        latDeg = latDeg > 0 ? 89 : -89;
      }
      if (Math.abs(latDeg) > 66.5) {
        warnings.push("Latitude acima do círculo polar (|lat| > 66,5°): no solstício de inverno o sol pode não nascer; aplicada elevação solar mínima de segurança.");
      }

      let windowHours = Number.isFinite(rawWindow) ? rawWindow : 6;
      if (windowHours < 0) {
        warnings.push("Janela solar negativa ajustada para 0 h (meio-dia solar).");
        windowHours = 0;
      } else if (windowHours > 10) {
        warnings.push("Janela solar acima de 10 h limitada a 10 h.");
        windowHours = 10;
      }

      // Declinação no solstício de inverno: -23,44° (Hemisfério Norte, 21/dez) ou +23,44° (Hemisfério Sul, 21/jun)
      const deltaDeg = latDeg >= 0 ? -23.44 : 23.44;
      const solsticeDateLabel = latDeg >= 0 ? "21 de dezembro (Hemisfério Norte)" : "21 de junho (Hemisfério Sul)";
      const hourAngleDeg = (windowHours / 2) * 15;

      const phiRad = latDeg * DEG2RAD;
      const deltaRad = deltaDeg * DEG2RAD;
      const omegaRad = hourAngleDeg * DEG2RAD;

      const sinAlpha = Math.max(-1, Math.min(1,
        Math.sin(phiRad) * Math.sin(deltaRad) +
        Math.cos(phiRad) * Math.cos(deltaRad) * Math.cos(omegaRad)
      ));
      let sunElevationDeg = Math.asin(sinAlpha) * RAD2DEG;

      if (rawMinElev !== null && Number.isFinite(rawMinElev) && rawMinElev > 0) {
        const clampedCustom = Math.min(89, Math.max(MIN_SAFE_ELEV_DEG, rawMinElev));
        if (rawMinElev < MIN_SAFE_ELEV_DEG) {
          warnings.push("Elevação solar mínima informada (<5°) limitada a 5° para evitar sombra infinita.");
        }
        sunElevationDeg = clampedCustom;
      } else if (!Number.isFinite(sunElevationDeg) || sunElevationDeg < MIN_SAFE_ELEV_DEG) {
        warnings.push("Elevação solar calculada abaixo de 5° na borda da janela de solstício; limitada a 5° para evitar divisão por zero e espaçamento irreal.");
        sunElevationDeg = MIN_SAFE_ELEV_DEG;
      }

      const tiltRad = tiltDeg * DEG2RAD;
      const elevRad = sunElevationDeg * DEG2RAD;

      const panelHeightM = rawLength * Math.sin(tiltRad);
      const panelFootprintM = rawLength * Math.cos(tiltRad);
      const tanElev = Math.tan(elevRad);
      const shadowLengthM = panelHeightM <= 1e-9 || tanElev <= 1e-9 ? 0 : panelHeightM / tanElev;
      const minPitchM = Math.max(0, panelFootprintM + shadowLengthM);
      const gcr = minPitchM > 0 ? Math.min(1, rawLength / minPitchM) : 0;

      const round4 = function (n) {
        return Number.isFinite(n) ? Number(n.toFixed(4)) : 0;
      };

      return {
        ok: true,
        minPitchM: round4(minPitchM),
        clearGapM: round4(shadowLengthM),
        panelHeightM: round4(panelHeightM),
        panelFootprintM: round4(panelFootprintM),
        gcr: round4(gcr),
        sunElevationDeg: round4(sunElevationDeg),
        solsticeNote: "Solstício de inverno em " + solsticeDateLabel + " (δ = " + (deltaDeg > 0 ? "+" : "") + deltaDeg + "°, janela solar " + windowHours + "h).",
        warnings: warnings,
        standard: "PVLIB / Geometria Solar Solstício de Inverno"
      };
    },
    // =========================================================================
    // 7. Recarga de Veículo Elétrico (EV / Wallbox) + Excedente Solar
    //    Premissas padrão Brasil 2025/2026 (todas editáveis na interface)
    // =========================================================================
    evWallboxDefaults: {
      monthlyKm: 1200,
      evKwhPer100Km: 16.5,
      chargeEffPct: 90,
      batteryKwh: 50,
      solarSpecificYieldKwhPerKwpMonth: 125,
      solarLcoeBrlPerKwh: 0.25,
      gridTariffBrlPerKwh: 0.95,
      gasPriceBrlPerL: 6.10,
      gasKmPerL: 11.5
    },

    /**
     * Calculadora determinística de Recarga EV / Wallbox + Excedente Solar.
     * Valida estritamente todos os inputs > 0 (e chargeEffPct em (0, 100]) sem nunca retornar NaN ou Infinity.
     */
    calculateEvWallboxSolar: function (params) {
      const defaults = this.evWallboxDefaults;
      const input = (params && typeof params === "object") ? params : {};

      const readPositive = function (key, label) {
        const raw = Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined
          ? input[key]
          : defaults[key];
        if (raw === null || raw === "" || typeof raw === "boolean") {
          return { ok: false, error: label + " deve ser um número maior que zero." };
        }
        const num = Number(raw);
        if (!Number.isFinite(num) || num <= 0) {
          return { ok: false, error: label + " deve ser um número finito maior que zero." };
        }
        return { ok: true, value: num };
      };

      const fail = function (msg) {
        return {
          ok: false,
          error: msg,
          monthlyVehicleKwh: 0,
          monthlyChargerKwh: 0,
          extraSolarKwp: 0,
          extraPanels580W: 0,
          chargingTimes: [],
          solarBrlPerKm: 0,
          gridBrlPerKm: 0,
          gasBrlPerKm: 0,
          monthlySolarCostBrl: 0,
          monthlyGridCostBrl: 0,
          monthlyGasCostBrl: 0,
          monthlySavingsVsGasBrl: 0,
          annualSavingsVsGasBrl: 0,
          monthlySavingsVsGridBrl: 0,
          annualSavingsVsGridBrl: 0
        };
      };

      const fields = [
        ["monthlyKm", "Distância mensal (km/mês)"],
        ["evKwhPer100Km", "Consumo do EV (kWh/100 km)"],
        ["chargeEffPct", "Eficiência de carga (%)"],
        ["batteryKwh", "Capacidade da bateria do EV (kWh)"],
        ["solarSpecificYieldKwhPerKwpMonth", "Geração solar específica (kWh/kWp·mês)"],
        ["solarLcoeBrlPerKwh", "LCOE solar (R$/kWh)"],
        ["gridTariffBrlPerKwh", "Tarifa da rede elétrica (R$/kWh)"],
        ["gasPriceBrlPerL", "Preço da gasolina (R$/L)"],
        ["gasKmPerL", "Consumo a gasolina (km/L)"]
      ];

      const vals = {};
      for (let i = 0; i < fields.length; i++) {
        const res = readPositive(fields[i][0], fields[i][1]);
        if (!res.ok) return fail(res.error);
        vals[fields[i][0]] = res.value;
      }

      if (vals.chargeEffPct > 100) {
        return fail("Eficiência de carga (%) deve estar entre 0,1% e 100%.");
      }

      const round = function (n, dec) {
        if (!Number.isFinite(n)) return 0;
        const p = Math.pow(10, dec);
        return Math.round(n * p) / p;
      };

      const eff = vals.chargeEffPct / 100;
      const monthlyVehicleKwh = (vals.monthlyKm / 100) * vals.evKwhPer100Km;
      const monthlyChargerKwh = monthlyVehicleKwh / eff;
      const extraSolarKwp = monthlyChargerKwh / vals.solarSpecificYieldKwhPerKwpMonth;
      const extraPanels580W = Math.ceil((extraSolarKwp * 1000) / 580);

      const powerSpecs = [
        { powerKw: 3.7, circuitLabel: "Monofásico 16 A · 220 V", catalogId: null },
        { powerKw: 7.4, circuitLabel: "Monofásico 32 A · 220 V (Wallbox Residencial)", catalogId: "acc-weg-wemob-7kw" },
        { powerKw: 11,  circuitLabel: "Trifásico 16 A · 380 V", catalogId: null },
        { powerKw: 22,  circuitLabel: "Trifásico 32 A · 380 V (Estação Comercial)", catalogId: "acc-weg-wemob-22kw" }
      ];

      const chargingTimes = powerSpecs.map(function (spec) {
        const fullChargeHours = (vals.batteryKwh / eff) / spec.powerKw;
        const charge20to80Hours = fullChargeHours * 0.6;
        const kmPerChargeHour = ((spec.powerKw * eff) / vals.evKwhPer100Km) * 100;
        return {
          powerKw: spec.powerKw,
          circuitLabel: spec.circuitLabel,
          catalogId: spec.catalogId,
          fullChargeHours: round(fullChargeHours, 2),
          charge20to80Hours: round(charge20to80Hours, 2),
          kmPerChargeHour: round(kmPerChargeHour, 1)
        };
      });

      const monthlySolarCostBrl = monthlyChargerKwh * vals.solarLcoeBrlPerKwh;
      const monthlyGridCostBrl = monthlyChargerKwh * vals.gridTariffBrlPerKwh;
      const gasBrlPerKm = vals.gasPriceBrlPerL / vals.gasKmPerL;
      const monthlyGasCostBrl = gasBrlPerKm * vals.monthlyKm;
      const solarBrlPerKm = monthlySolarCostBrl / vals.monthlyKm;
      const gridBrlPerKm = monthlyGridCostBrl / vals.monthlyKm;
      const monthlySavingsVsGasBrl = (gasBrlPerKm - solarBrlPerKm) * vals.monthlyKm;
      const annualSavingsVsGasBrl = monthlySavingsVsGasBrl * 12;
      const monthlySavingsVsGridBrl = (gridBrlPerKm - solarBrlPerKm) * vals.monthlyKm;
      const annualSavingsVsGridBrl = monthlySavingsVsGridBrl * 12;

      return {
        ok: true,
        error: null,
        inputs: vals,
        monthlyVehicleKwh: round(monthlyVehicleKwh, 2),
        monthlyChargerKwh: round(monthlyChargerKwh, 2),
        extraSolarKwp: round(extraSolarKwp, 2),
        extraPanels580W: extraPanels580W,
        chargingTimes: chargingTimes,
        solarBrlPerKm: round(solarBrlPerKm, 4),
        gridBrlPerKm: round(gridBrlPerKm, 4),
        gasBrlPerKm: round(gasBrlPerKm, 4),
        monthlySolarCostBrl: round(monthlySolarCostBrl, 2),
        monthlyGridCostBrl: round(monthlyGridCostBrl, 2),
        monthlyGasCostBrl: round(monthlyGasCostBrl, 2),
        monthlySavingsVsGasBrl: round(monthlySavingsVsGasBrl, 2),
        annualSavingsVsGasBrl: round(annualSavingsVsGasBrl, 2),
        monthlySavingsVsGridBrl: round(monthlySavingsVsGridBrl, 2),
        annualSavingsVsGridBrl: round(annualSavingsVsGridBrl, 2)
      };
    }

  };

  global.RenewHubBenchmarks = RenewHubBenchmarks;
  if (global.RenewHubCatalog) {
    global.RenewHubCatalog.benchmarks = RenewHubBenchmarks;
  }
})(typeof window !== "undefined" ? window : globalThis);
