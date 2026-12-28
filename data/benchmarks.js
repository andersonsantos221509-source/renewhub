/**
 * RenewHub — Benchmarks Técnicos & Fontes Abertas de Energia
 * Dados reais verificados de:
 * - NREL ATB 2024 v3.0.0 (OEDI Data Lake, cenário Moderate, caso R&D, CRP 30 anos, USD 2022)
 * - NREL PVWatts v8 (parâmetros padrão de perdas do sistema)
 * - PVLIB-Python, PVGIS (EU JRC), NREL reView, PUDL (Catalyst Cooperative),
 *   awesome-energy-tools (BiaPri) e awesome-energy-models (rebase-energy).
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
      }
    ]
  };

  global.RenewHubBenchmarks = RenewHubBenchmarks;
  if (global.RenewHubCatalog) {
    global.RenewHubCatalog.benchmarks = RenewHubBenchmarks;
  }
})(typeof window !== "undefined" ? window : globalThis);
