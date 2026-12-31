(() => {
  const STORAGE_KEY = "renewhub_selected_kit";

  const FALLBACK_CATALOG = {
    panels: [
      { id: "panel-450-perc", name: "Placa Solar 450W Mono PERC", watts: 450, efficiency: 20.7, tempCoeff: -0.35, areaM2: 2.17, warrantyYears: 25, priceBrl: 620, useCase: "Telhados residenciais compactos e sistemas de entrada (3 a 6 kWp)" },
      { id: "panel-550-perc", name: "Placa Solar 550W Mono PERC Half-Cell", watts: 550, efficiency: 21.3, tempCoeff: -0.34, areaM2: 2.58, warrantyYears: 25, priceBrl: 740, useCase: "Residências de médio/alto consumo e pequenos comércios" },
      { id: "panel-580-topcon", name: "Placa Solar 580W N-Type TOPCon", watts: 580, efficiency: 22.5, tempCoeff: -0.29, areaM2: 2.58, warrantyYears: 30, priceBrl: 830, useCase: "Regiões quentes (menor perda térmica) e menor degradação anual" },
      { id: "panel-600-bifacial", name: "Placa Solar 600W Bifacial N-Type", watts: 600, efficiency: 22.8, tempCoeff: -0.29, areaM2: 2.63, warrantyYears: 30, priceBrl: 890, useCase: "Usinas em solo, carports e superfícies claras com ganho traseiro" }
    ],
    turbines: [
      { id: "turbine-600w", name: "Aerogerador 600W Micro Horizontal", ratedKw: 0.6, cutInMs: 2.5, ratedMs: 11.0, cutOutMs: 25.0, rotorM: 1.75, priceBrl: 3800, useCase: "Sítios off-grid, bombeamento e complemento noturno a sistemas solares" },
      { id: "turbine-2kw", name: "Aerogerador 2 kW Residencial/Rural", ratedKw: 2.0, cutInMs: 3.0, ratedMs: 10.5, cutOutMs: 25.0, rotorM: 3.2, priceBrl: 14500, useCase: "Propriedades rurais e litorâneas com vento médio acima de 4,5 m/s" },
      { id: "turbine-10kw", name: "Aerogerador 10 kW Comercial", ratedKw: 10.0, cutInMs: 3.0, ratedMs: 11.0, cutOutMs: 25.0, rotorM: 7.4, priceBrl: 68000, useCase: "Fazendas, pousadas costeiras e pequenos empreendimentos" },
      { id: "turbine-50kw", name: "Aerogerador 50 kW Industrial/Fazenda", ratedKw: 50.0, cutInMs: 3.2, ratedMs: 11.5, cutOutMs: 25.0, rotorM: 15.0, priceBrl: 310000, useCase: "Agronegócio, cooperativas e microgeração em áreas abertas" }
    ],
    cables: [
      { id: "cable-solar-4mm", name: "Cabo Solar 4 mm² 1500V DC", gaugeMm2: 4, resistanceOhmKm: 4.95, maxCurrentA: 55, pricePerMBrl: 5.9, useCase: "Strings fotovoltaicos curtos até 25 m (cobre estanhado UV, NBR 16612)" },
      { id: "cable-solar-6mm", name: "Cabo Solar 6 mm² 1500V DC", gaugeMm2: 6, resistanceOhmKm: 3.3, maxCurrentA: 70, pricePerMBrl: 8.6, useCase: "Padrão técnico para trechos de 25 a 60 m com baixa queda de tensão" },
      { id: "cable-solar-10mm", name: "Cabo Solar 10 mm² 1500V DC", gaugeMm2: 10, resistanceOhmKm: 1.91, maxCurrentA: 98, pricePerMBrl: 14.5, useCase: "Trechos longos (>60 m), barramentos CC e usinas em solo" },
      { id: "cable-ca-6mm", name: "Cabo Flexível CA 6 mm² 750V", gaugeMm2: 6, resistanceOhmKm: 3.39, maxCurrentA: 41, pricePerMBrl: 7.4, useCase: "Interligação CA do inversor ao quadro geral (QGD)" }
    ],
    inverters: [
      { id: "inv-string-5kw", name: "Inversor String 5 kW Monofásico (2 MPPT)", subtype: "string", ratedKw: 5.0, efficiency: 97.5, specs: "220V CA · IP65 · Wi-Fi integrado", priceBrl: 3900, useCase: "Sistemas residenciais de 3 a 6,5 kWp sem sombreamento parcial" },
      { id: "inv-micro-2kw", name: "Microinversor 2 kW (4 entradas MLPE)", subtype: "micro", ratedKw: 2.0, efficiency: 96.5, specs: "MPPT individual por módulo · 220V CA · IP67", priceBrl: 2350, useCase: "Telhados com múltiplas águas ou sombreamento parcial" },
      { id: "inv-hibrido-8kw", name: "Inversor Híbrido 8 kW (On-Grid + Backup)", subtype: "hibrido", ratedKw: 8.0, efficiency: 97.8, specs: "2 MPPT · Compatível com baterias 48V LiFePO4 · <10 ms", priceBrl: 9800, useCase: "Projetos com backup de energia e gestão de armazenamento" }
    ],
    batteries: [
      { id: "mat-bateria-lifepo4", name: "Bateria LiFePO4 5,12 kWh 48V", subtype: "lifepo4", capacityKwh: 5.12, cycles: 6000, specs: "6.000 ciclos @ 80% DoD · BMS integrado · 100 Ah", priceBrl: 7900, useCase: "Backup noturno ou redução de demanda de ponta com inversor híbrido" },
      { id: "bat-lifepo4-15kwh", name: "Banco Modular LiFePO4 15 kWh", subtype: "lifepo4", capacityKwh: 15.0, cycles: 6000, specs: "6.000+ ciclos @ 90% DoD · CAN/RS485 · IP54", priceBrl: 23500, useCase: "Empresas, clínicas e propriedades rurais com rede instável" }
    ],
    structures: [
      { id: "mat-estrutura-aluminio", name: "Estrutura de Fixação Alumínio Anodizado (kit p/ 4 placas)", subtype: "telhado", specs: "Trilhos 6005-T5, grampos e parafusos inox 304 · Telha cerâmica/metálica", priceBrl: 680, useCase: "Fixação mecânica escalonada conforme quantidade de módulos" },
      { id: "str-solo-galvanizado", name: "Estrutura de Solo / Carport Galvanizada a Fogo", subtype: "solo", specs: "Inclinação 15°–25° · Aço galvanizado / alumínio · Ideal para bifacial", priceBrl: 1360, useCase: "Quando o telhado não comporta carga ou em usinas de solo" },
      { id: "str-torre-eolica-18m", name: "Torre Estaiada Galvanizada 18 m para Aerogerador", subtype: "torre", specs: "Aço galvanizado a fogo · Cabos de aço e esticadores · Ventos até 160 km/h", priceBrl: 9200, useCase: "Eleva o rotor acima de árvores e edificações para dobrar a geração eólica" }
    ],
    protections: [
      { id: "mat-stringbox-dps", name: "String Box CC/CA com DPS Classe II e Disjuntor", subtype: "stringbox", specs: "2 entradas/2 saídas · 1000V CC · Proteção contra surtos NBR 16690", priceBrl: 650, useCase: "Seccionamento seguro e proteção contra descargas atmosféricas" },
      { id: "prot-fusivel-gpv", name: "Kit Porta-Fusível + Fusível gPV 15A 1000V DC", subtype: "fusivel", specs: "Curva gPV específica fotovoltaica · Proteção de strings em paralelo", priceBrl: 140, useCase: "Obrigatório quando 3 ou mais strings são conectadas em paralelo" },
      { id: "prot-aterramento-bep", name: "Kit Aterramento e Equipotencialização (Haste + BEP)", subtype: "aterramento", specs: "Hastes cobreadas 2,4 m + barramento BEP + cabo verde 16 mm² (NBR 5410)", priceBrl: 480, useCase: "Garante escoamento seguro de surtos dos DPS e trilhos de alumínio" }
    ],
    accessories: [
      { id: "acc-mppt-60a", name: "Controlador de Carga MPPT 60A 12/24/48V", subtype: "mppt", specs: "Eficiência de rastreio 99% · Entrada até 150V DC · Compatível LiFePO4", priceBrl: 1450, useCase: "Sistemas off-grid com banco de baterias" },
      { id: "acc-smart-meter", name: "Smart Meter Bidirecional RS485 (Grid-Zero)", subtype: "monitoramento", specs: "Medição em tempo real · Controle de injeção zero · Compatível híbridos", priceBrl: 890, useCase: "Empresas com controle de demanda ou sistemas sem injeção na rede" },
      { id: "acc-wallbox-7kw", name: "Wallbox Carregador Veicular EV 7,4 kW (Tipo 2)", subtype: "wallbox", specs: "Monofásico 32A · Integração solar excedente · IP65 · RFID/App", priceBrl: 3850, useCase: "Carregamento de veículos elétricos usando excedente solar" },
      { id: "acc-otimizador-600w", name: "Otimizador de Potência MLPE 600W", subtype: "otimizador", specs: "MPPT por módulo em inversores string · Desligamento rápido de segurança", priceBrl: 320, useCase: "Mitiga sombreamento pontual em telhados com chaminés ou platibandas" }
    ]
  };

  const GROUP_META = {
    panels: { label: "Placa Solar", accent: "cyan", slot: "panel" },
    turbines: { label: "Aerogerador", accent: "emerald", slot: "turbine" },
    cables: { label: "Cabo / Fio", accent: "cyan", slot: "cable" },
    inverters: { label: "Inversor", accent: "cyan", slot: "inverter" },
    batteries: { label: "Bateria", accent: "emerald", slot: "extra" },
    structures: { label: "Estrutura / Torre", accent: "cyan", slot: "extra" },
    protections: { label: "Proteção Elétrica", accent: "cyan", slot: "extra" },
    accessories: { label: "Acessório / Controle", accent: "emerald", slot: "extra" }
  };

  function inferSubtype(item, group) {
    const raw = String(item.subtype || item.type || item.tech || item.technology || item.tag || "").toLowerCase();
    if (raw) return raw;
    const text = (String(item.name || "") + " " + String(item.specs || "") + " " + String(item.useCase || "")).toLowerCase();
    if (group === "panels") {
      if (text.includes("bifacial")) return "bifacial";
      if (text.includes("topcon") || text.includes("n-type") || text.includes("hjt")) return "topcon";
      return "perc";
    }
    if (group === "turbines") {
      const kw = Number(item.ratedKw || item.powerKw || 0);
      if (kw <= 3) return "micro";
      if (kw <= 25) return "pequeno";
      return "comercial";
    }
    if (group === "cables") {
      if (text.includes("mc4") || text.includes("conector")) return "conector";
      if (text.includes(" ca ") || text.includes("750v") || text.includes("ac")) return "ca";
      return "cc";
    }
    if (group === "inverters") {
      if (text.includes("micro")) return "micro";
      if (text.includes("híbrido") || text.includes("hibrido") || text.includes("off-grid") || text.includes("offgrid")) return "hibrido";
      return "string";
    }
    if (group === "batteries") {
      if (text.includes("chumbo") || text.includes("agm") || text.includes("gel")) return "chumbo";
      return "lifepo4";
    }
    if (group === "structures") {
      if (text.includes("torre") || text.includes("mastro")) return "torre";
      if (text.includes("solo") || text.includes("carport") || text.includes("tracker")) return "solo";
      return "telhado";
    }
    if (group === "protections") {
      if (text.includes("string") || text.includes("box")) return "stringbox";
      if (text.includes("fusível") || text.includes("fusivel") || text.includes("gpv")) return "fusivel";
      if (text.includes("aterramento") || text.includes("haste") || text.includes("bep")) return "aterramento";
      return "dps";
    }
    if (group === "accessories") {
      if (text.includes("wallbox") || text.includes("ev") || text.includes("veicular")) return "wallbox";
      if (text.includes("mppt") || text.includes("controlador")) return "mppt";
      if (text.includes("otimizador") || text.includes("mlpe")) return "otimizador";
      return "monitoramento";
    }
    return group;
  }

  function mapLegacyMaterialGroup(m) {
    const c = String(m.category || "").toLowerCase();
    if (c.includes("invers")) return "inverters";
    if (c.includes("bater")) return "batteries";
    if (c.includes("estrut") || c.includes("torre")) return "structures";
    if (c.includes("prote") || c.includes("dps") || c.includes("string")) return "protections";
    return "accessories";
  }

  function normalizeItem(raw, group) {
    const meta = GROUP_META[group] || { label: group, accent: "cyan", slot: "extra" };
    const subtype = inferSubtype(raw, group);
    return {
      ...raw,
      id: raw.id || (group + "-" + String(raw.name || "item").toLowerCase().replace(/[^a-z0-9]+/g, "-")),
      _group: group,
      _subtype: subtype,
      _accent: meta.accent,
      _slot: meta.slot,
      _badge: raw.badge || raw.brand || meta.label
    };
  }

  function getCatalog() {
    const ext = window.RenewHubCatalog;
    const legacyByGroup = { inverters: [], batteries: [], structures: [], protections: [], accessories: [] };
    if (ext && Array.isArray(ext.materials)) {
      ext.materials.forEach((m) => {
        const g = mapLegacyMaterialGroup(m);
        legacyByGroup[g].push(m);
      });
    }

    const pickList = (group, ...extKeys) => {
      if (ext && typeof ext === "object") {
        for (const k of extKeys) {
          if (Array.isArray(ext[k]) && ext[k].length) return ext[k].map((it) => normalizeItem(it, group));
        }
        if (legacyByGroup[group] && legacyByGroup[group].length) {
          return legacyByGroup[group].map((it) => normalizeItem(it, group));
        }
      }
      return (FALLBACK_CATALOG[group] || []).map((it) => normalizeItem(it, group));
    };

    return {
      panels: pickList("panels", "panels", "solarPanels", "placas", "solar"),
      turbines: pickList("turbines", "turbines", "windTurbines", "wind", "eolicos"),
      cables: pickList("cables", "cables", "fios", "cabos"),
      inverters: pickList("inverters", "inverters", "inversores"),
      batteries: pickList("batteries", "batteries", "baterias"),
      structures: pickList("structures", "structures", "estruturas"),
      protections: pickList("protections", "protections", "protection", "protecoes"),
      accessories: pickList("accessories", "accessories", "acessorios")
    };
  }

  function readKit() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveItemToKit(item) {
    const kit = readKit();
    if (!kit.items || typeof kit.items !== "object") kit.items = {};
    if (!Array.isArray(kit.extras)) kit.extras = [];

    const group = item._group || "panels";
    if (group === "panels") kit.panelId = item.id;
    else if (group === "turbines") { kit.turbineId = item.id; if (!kit.turbineQty) kit.turbineQty = 1; }
    else if (group === "cables") kit.cableId = item.id;
    else if (group === "inverters") kit.inverterId = item.id;
    else if (group === "batteries") { kit.batteryId = item.id; if (!kit.batteryQty) kit.batteryQty = 1; }
    else if (group === "structures") kit.structureId = item.id;
    else if (!kit.extras.includes(item.id)) kit.extras.push(item.id);

    kit.items[group] = {
      id: item.id,
      group,
      name: item.name,
      priceBrl: item.priceBrl ?? item.pricePerMBrl ?? null
    };
    kit.lastSelected = kit.items[group];
    kit.updatedAt = new Date().toISOString();

    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(kit)); } catch {}
    window.location.href = "simulador.html";
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtBrl(val, unit) {
    if (val == null || Number.isNaN(Number(val))) return "Sob consulta";
    const n = Number(val);
    const formatted = n.toLocaleString("pt-BR", { minimumFractionDigits: n < 100 ? 2 : 0, maximumFractionDigits: 2 });
    return "R$ " + formatted + (unit ? " " + unit : "");
  }

  function specsForItem(item) {
    const g = item._group;
    if (g === "panels") {
      const w = item.watts || item.powerW;
      const tc = item.tempCoeff != null ? (typeof item.tempCoeff === "number" ? item.tempCoeff + " %/°C" : item.tempCoeff) : "-0,32 %/°C";
      const vocIsc = (item.vocV != null && item.iscA != null) ? (item.vocV + "V / " + item.iscA + "A") : (item.warrantyYears ? item.warrantyYears + " anos" : "25 anos");
      return [
        ["Potência", w ? w + " Wp" : "—"],
        ["Eficiência", item.efficiency ? item.efficiency + " %" : "—"],
        ["Voc / Isc", vocIsc],
        ["Temp. / Área", tc + (item.areaM2 ? " · " + item.areaM2 + " m²" : "")]
      ];
    }
    if (g === "turbines") {
      const kw = item.ratedKw ?? item.powerKw;
      const kwText = kw != null ? (kw >= 1000 ? (kw / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " MW" : kw + " kW") : "—";
      return [
        ["Potência", kwText],
        ["Cut-in / Nom.", (item.cutInMs ?? "—") + " / " + (item.ratedMs ?? "—") + " m/s"],
        ["Rotor", item.rotorM != null ? item.rotorM + " m" : "—"],
        ["Torre / Classe", item.hubHeightM || item.iecClass || "IEC 61400"]
      ];
    }
    if (g === "cables") {
      const mm = item.gaugeMm2 ?? item.sectionMm2;
      return [
        ["Seção", mm != null ? mm + " mm²" : "—"],
        ["Ampacidade", (item.maxCurrentA ?? item.currentA ?? "—") + " A"],
        ["R (20 °C)", item.resistanceOhmKm != null ? item.resistanceOhmKm + " Ω/km" : "—"],
        ["Tensão", item.voltageRating || (item._subtype === "ca" ? "750 V / 1 kV" : "1500 V DC")]
      ];
    }
    if (g === "inverters") {
      const kw = item.ratedKw ?? item.powerKw;
      const kwText = kw != null ? (kw >= 1000 ? (kw / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 3 }) + " MW" : kw + " kW") : "—";
      return [
        ["Potência", kwText],
        ["Eficiência", item.efficiency ? item.efficiency + " %" : "—"],
        ["MPPT / Vmáx", (item.mppt ? item.mppt + " MPPT" : "—") + (item.maxInputV ? " · " + item.maxInputV + "V" : "")],
        ["Rede / IP", (item.voltageV || "220/380V") + (item.ipRating ? " · " + item.ipRating : "")]
      ];
    }
    if (g === "batteries") {
      const cap = item.capacityKwh ? (item.capacityKwh >= 1000 ? (item.capacityKwh / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " MWh" : item.capacityKwh + " kWh") : "—";
      return [
        ["Capacidade", cap],
        ["Ciclos / DoD", (item.cycles ? item.cycles.toLocaleString("pt-BR") : "6.000") + (item.dodPct ? " · " + item.dodPct + "%" : "")],
        ["Tensão", item.voltageV ? item.voltageV + " V" : "48 V / 51,2 V"],
        ["Eficiência RT", item.roundTripEffPct ? item.roundTripEffPct + " %" : item._subtype.toUpperCase()]
      ];
    }
    if (g === "structures") {
      return [
        ["Subtipo", item._subtype.toUpperCase()],
        ["Vento máx.", item.windLoadMs ? item.windLoadMs + " m/s" : "45 m/s"],
        ["Garantia", item.warrantyYears ? item.warrantyYears + " anos" : "12 anos"],
        ["Norma", item.norm || "ABNT NBR 6123"]
      ];
    }
    if (g === "protections") {
      return [
        ["Tensão", item.voltageRating || "1000 V DC"],
        ["Capacidade", item.breakingCapacity || "Classe II 40 kA"],
        ["Proteção IP", item.ipRating || "IP65 / DIN"],
        ["Norma", item.norm || "ABNT NBR 16690"]
      ];
    }
    return [
      ["Categoria", GROUP_META[g] ? GROUP_META[g].label : g],
      ["Subtipo", item._subtype.toUpperCase()],
      ["Norma / IP", item.norm || item.ipRating || "IEC / ABNT"],
      ["Fabricante", item.brand || "Referência técnica"]
    ];
  }

  function fullSpecsForModal(item) {
    const rows = [];
    const add = (label, val) => { if (val != null && val !== "") rows.push([label, String(val)]); };
    add("Fabricante", item.brand);
    add("Categoria", GROUP_META[item._group] ? GROUP_META[item._group].label : item._group);
    add("Subtipo / Tecnologia", item._subtype ? item._subtype.toUpperCase() : null);
    if (item.watts != null) add("Potência Nominal (STC)", item.watts + " Wp");
    if (item.ratedKw != null) add("Potência Nominal", item.ratedKw >= 1000 ? (item.ratedKw / 1000) + " MW (" + item.ratedKw + " kW)" : item.ratedKw + " kW");
    if (item.efficiency != null) add("Eficiência Máxima", item.efficiency + " %");
    if (item.tempCoeff != null) add("Coeficiente Térmico (Pmax)", item.tempCoeff + " %/°C");
    if (item.vocV != null) add("Tensão Circuito Aberto (Voc)", item.vocV + " V");
    if (item.iscA != null) add("Corrente Curto-Circuito (Isc)", item.iscA + " A");
    if (item.vmpV != null) add("Tensão Máx. Potência (Vmp)", item.vmpV + " V");
    if (item.impA != null) add("Corrente Máx. Potência (Imp)", item.impA + " A");
    if (item.areaM2 != null) add("Área do Módulo", item.areaM2 + " m²");
    add("Dimensões (mm)", item.dimensionsMm);
    if (item.weightKg != null) add("Peso", item.weightKg + " kg");
    if (item.degradationAnnualPct != null) add("Degradação Linear Anual", item.degradationAnnualPct + " %/ano");
    if (item.cutInMs != null) add("Velocidade Cut-in", item.cutInMs + " m/s");
    if (item.ratedMs != null) add("Velocidade Nominal", item.ratedMs + " m/s");
    if (item.cutOutMs != null) add("Velocidade Cut-out", item.cutOutMs + " m/s");
    if (item.rotorM != null) add("Diâmetro do Rotor", item.rotorM + " m");
    if (item.sweptAreaM2 != null) add("Área Varrida", item.sweptAreaM2.toLocaleString("pt-BR") + " m²");
    add("Altura de Torre (Hub)", item.hubHeightM);
    add("Classe de Vento IEC", item.iecClass);
    if (item.gaugeMm2 != null) add("Seção Nominal", item.gaugeMm2 + " mm²");
    if (item.resistanceOhmKm != null) add("Resistência CC (20 °C)", item.resistanceOhmKm + " Ω/km");
    if (item.maxCurrentA != null) add("Ampacidade Máxima", item.maxCurrentA + " A");
    add("Tensão Nominal", item.voltageRating || (item.voltageV != null ? item.voltageV + " V" : null));
    add("Isolação / Condutor", item.insulation);
    add("Faixa de Temperatura", item.tempRangeC);
    if (item.mppt) add("Rastreadores MPPT", item.mppt + " MPPT");
    if (item.maxInputV != null) add("Tensão Máx. Entrada CC", item.maxInputV + " V");
    if (item.mpptMinV != null && item.mpptMaxV != null) add("Faixa de Tensão MPPT", item.mpptMinV + "–" + item.mpptMaxV + " V");
    else if (item._group === "inverters") add("Faixa de Tensão MPPT", "Sem MPPT FV integrado (controlador externo)");
    if (item.maxInputCurrentA != null) add("Corrente Máx. Entrada / MPPT", item.maxInputCurrentA + " A");
    if (item.maxShortCircuitCurrentA != null) add("Corrente Máx. Curto-Circuito (Isc)", item.maxShortCircuitCurrentA + " A");
    if (item.capacityKwh != null) add("Capacidade Energética", item.capacityKwh + " kWh");
    if (item.cycles != null) add("Vida Útil (Ciclos)", item.cycles.toLocaleString("pt-BR") + " ciclos");
    if (item.dodPct != null) add("Profundidade de Descarga (DoD)", item.dodPct + " %");
    if (item.roundTripEffPct != null) add("Eficiência Round-Trip", item.roundTripEffPct + " %");
    add("Taxa de Carga/Descarga", item.cRate);
    add("Material Estrutural", item.material);
    if (item.windLoadMs != null) add("Resistência ao Vento", "Até " + item.windLoadMs + " m/s");
    add("Capacidade / Proteção", item.breakingCapacity);
    add("Grau de Proteção", item.ipRating);
    if (item.warrantyYears != null) add("Garantia de Referência", item.warrantyYears + " anos");
    add("Normas / Certificações", item.norm);
    add("Fonte Técnica", item.source);
    return rows;
  }

  function ensureModal() {
    let modal = document.getElementById("rh-spec-modal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "rh-spec-modal";
    modal.className = "spec-modal hidden";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "rh-spec-modal-title");
    modal.innerHTML =
      '<div class="spec-modal-backdrop" data-modal-close></div>' +
      '<div class="spec-modal-panel" tabindex="-1">' +
      '<div class="spec-modal-head">' +
      '<div><span class="item-badge" id="rh-spec-modal-badge"></span>' +
      '<h2 id="rh-spec-modal-title" class="spec-modal-title"></h2></div>' +
      '<button type="button" class="spec-modal-close" data-modal-close aria-label="Fechar ficha técnica">×</button>' +
      '</div>' +
      '<div class="spec-modal-body" id="rh-spec-modal-body"></div>' +
      '<div class="spec-modal-foot" id="rh-spec-modal-foot"></div>' +
      '</div>';
    document.body.appendChild(modal);
    modal.addEventListener("click", (e) => {
      if (e.target.closest("[data-modal-close]")) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.classList.contains("hidden")) closeModal();
    });
    return modal;
  }

  let lastModalTrigger = null;

  function closeModal() {
    const modal = document.getElementById("rh-spec-modal");
    if (modal) modal.classList.add("hidden");
    const trigger = lastModalTrigger;
    lastModalTrigger = null;
    if (trigger && document.contains(trigger) && typeof trigger.focus === "function") {
      trigger.focus();
    }
  }

  function openSpecModal(item, triggerEl) {
    lastModalTrigger = (triggerEl && typeof triggerEl.focus === "function")
      ? triggerEl
      : (document.activeElement && typeof document.activeElement.focus === "function" ? document.activeElement : null);
    const modal = ensureModal();
    const badgeEl = document.getElementById("rh-spec-modal-badge");
    const titleEl = document.getElementById("rh-spec-modal-title");
    const bodyEl = document.getElementById("rh-spec-modal-body");
    const footEl = document.getElementById("rh-spec-modal-foot");

    badgeEl.textContent = item._badge + " · " + item._subtype.toUpperCase();
    titleEl.textContent = item.name;

    const priceText = item.priceLabel || (item.pricePerMBrl != null ? fmtBrl(item.pricePerMBrl, "/ m") : fmtBrl(item.priceBrl ?? item.costBrl, ""));
    const rowsHtml = fullSpecsForModal(item)
      .map(([k, v]) => "<div><dt>" + esc(k) + "</dt><dd>" + esc(v) + "</dd></div>")
      .join("");

    bodyEl.innerHTML =
      (item.specs ? '<p class="spec-modal-summary">' + esc(item.specs) + "</p>" : "") +
      '<dl class="spec-modal-grid">' + rowsHtml + "</dl>" +
      (item.useCase ? '<p class="item-when"><strong>Aplicação recomendada:</strong> ' + esc(item.useCase) + "</p>" : "");

    footEl.innerHTML =
      '<div class="item-price"><span>Referência de mercado</span><strong>' + esc(priceText) + "</strong></div>" +
      '<div class="spec-modal-actions">' +
      '<button type="button" class="btn btn-secondary btn-sm" data-modal-close>Fechar</button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-use-kit="' + esc(item.id) + '">Usar no Simulador</button>' +
      "</div>";

    modal.classList.remove("hidden");
    const focusTarget = modal.querySelector(".spec-modal-close") || modal.querySelector(".spec-modal-panel");
    if (focusTarget && typeof focusTarget.focus === "function") focusTarget.focus();
  }

  function renderCard(item) {
    const isEmerald = item._accent === "emerald";
    const specs = specsForItem(item)
      .map(([k, v]) => "<div><dt>" + esc(k) + "</dt><dd>" + esc(v) + "</dd></div>")
      .join("");
    const desc = item.specs || item.desc || item.description || "";
    const when = item.useCase || item.when || "";
    const priceText = item.priceLabel || (item.pricePerMBrl != null ? fmtBrl(item.pricePerMBrl, "/ m") : fmtBrl(item.priceBrl ?? item.costBrl, ""));
    const searchBlob = [item.name, item._badge, item._group, item._subtype, desc, when, item.brand, item.norm, item.source]
      .filter(Boolean).join(" ").toLowerCase();

    return '<article class="item-card ' + (isEmerald ? "accent-emerald" : "") + '"' +
      ' data-filter-item data-group="' + esc(item._group) + '"' +
      ' data-tag="' + esc(item._subtype) + '"' +
      ' data-search="' + esc(searchBlob) + '">' +
      '<div><div class="item-head">' +
      '<span class="item-badge">' + esc(item._badge) + "</span>" +
      '<span class="item-audience">' + esc(item._subtype.toUpperCase()) + "</span>" +
      '</div><h3 class="item-title">' + esc(item.name) + "</h3>" +
      (desc ? '<p class="item-desc">' + esc(desc) + "</p>" : "") +
      "</div>" +
      '<dl class="spec-list">' + specs + "</dl>" +
      (when ? '<p class="item-when"><strong>Aplicação:</strong> ' + esc(when) + "</p>" : "") +
      '<div class="item-footer">' +
      '<div class="item-price"><span>Referência de mercado</span><strong>' + esc(priceText) + "</strong></div>" +
      '<div class="item-actions">' +
      '<button type="button" class="btn btn-compare btn-sm" data-compare-toggle="' + esc(item.id) + '" aria-pressed="false">Comparar</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-view-spec="' + esc(item.id) + '">Ficha</button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-use-kit="' + esc(item.id) + '">Usar no Simulador</button>' +
      "</div></div></article>";
  }

  function initNav() {
    const toggle = document.querySelector(".nav-toggle");
    const nav = document.getElementById("primary-nav");
    if (!toggle || !nav) return;
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", String(open));
    });
  }

  function renderKitBar() {
    const bar = document.getElementById("kit-bar");
    if (!bar) return;
    const kit = readKit();
    const items = kit.items && typeof kit.items === "object" ? kit.items : {};
    const idMap = {
      panels: kit.panelId,
      turbines: kit.turbineId,
      cables: kit.cableId,
      inverters: kit.inverterId,
      batteries: kit.batteryId,
      structures: kit.structureId
    };
    let catalogCache = null;
    const resolveName = (g) => {
      if (items[g] && items[g].name) return items[g].name;
      const id = idMap[g];
      if (!id) return null;
      if (!catalogCache) catalogCache = getCatalog();
      const found = (catalogCache[g] || []).find((it) => it.id === id);
      return found ? found.name : id;
    };
    const entries = Object.keys(GROUP_META)
      .map((g) => [g, resolveName(g)])
      .filter(([, name]) => Boolean(name))
      .map(([g, name]) => "<span class=\"kit-chip\"><strong>" + GROUP_META[g].label + ":</strong> " + esc(name) + "</span>");

    if (!entries.length) {
      bar.classList.add("hidden");
      return;
    }
    let compatHtml = "";
    const panelId = kit.panelId || (items.panels && items.panels.id);
    const inverterId = kit.inverterId || (items.inverters && items.inverters.id);
    const validator = window.RenewHubCatalog && typeof window.RenewHubCatalog.validateStringInverter === "function"
      ? window.RenewHubCatalog.validateStringInverter
      : null;

    if (panelId && inverterId && validator) {
      const probe = validator({ panel: panelId, inverter: inverterId, modulesPerSeries: 1 });
      const rec = probe.recommendedSeriesRange || {};
      const isMicro = probe.inverter && probe.inverter.subtype === "micro";
      const seriesCount = isMicro
        ? 1
        : (rec.compatible && rec.min != null && rec.max != null
          ? Math.round((rec.min + rec.max) / 2)
          : (rec.min || 1));
      const res = validator({ panel: panelId, inverter: inverterId, modulesPerSeries: seriesCount });
      const status = res.status || (res.ok ? "ok" : "error");
      const icon = status === "ok" ? "✓" : (status === "warn" ? "⚠" : "✕");
      const rangeLabel = res.recommendedSeriesRange && res.recommendedSeriesRange.compatible
        ? " (" + res.recommendedSeriesRange.min + "–" + res.recommendedSeriesRange.max + " mód./string)"
        : "";
      const summary = status === "ok"
        ? "NBR 16690 OK" + rangeLabel
        : (status === "warn"
          ? "NBR 16690 Alerta" + rangeLabel
          : "NBR 16690 Incompatível");
      const tip = [...(res.errors || []), ...(res.warnings || [])].join(" | ")
        || (res.metrics ? "Voc frio: " + res.metrics.stringVocColdV + " V · Vmp: " + res.metrics.stringVmpHotV + "–" + res.metrics.stringVmpColdV + " V (" + seriesCount + " mód./série)" : "");
      compatHtml = '<span class="kit-compat kit-compat-' + esc(status) + '" title="' + esc(tip) + '">' + icon + " " + esc(summary) + "</span>";
    }

    bar.classList.remove("hidden");
    bar.innerHTML = "<div class=\"container kit-bar-inner\">" +
      "<div class=\"kit-bar-items\"><span>Kit no Simulador:</span>" + entries.join("") + compatHtml + "</div>" +
      "<div class=\"kit-bar-actions\">" +
      "<a class=\"btn btn-primary btn-sm\" href=\"simulador.html\">Abrir no Simulador</a>" +
      "<button type=\"button\" class=\"btn btn-secondary btn-sm\" id=\"kit-clear-btn\">Limpar</button>" +
      "</div></div>";

    const clearBtn = document.getElementById("kit-clear-btn");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        try { localStorage.removeItem(STORAGE_KEY); } catch {}
        bar.classList.add("hidden");
      });
    }
  }

  function initCatalogAndFilters() {
    const catalog = getCatalog();
    const allGroups = Object.keys(GROUP_META);
    const allItems = allGroups.flatMap((g) => catalog[g] || []);
    const byId = new Map(allItems.map((it) => [it.id, it]));

    // Update dynamic counts on hub cards if present
    document.querySelectorAll("[data-count-groups]").forEach((el) => {
      const groups = (el.getAttribute("data-count-groups") || "").split(",").map((s) => s.trim()).filter(Boolean);
      const total = groups.reduce((acc, g) => acc + ((catalog[g] || []).length), 0);
      el.textContent = total + (total === 1 ? " item" : " itens");
    });

    const mount = document.querySelector("[data-catalog-mount]");
    if (mount) {
      const spec = (mount.getAttribute("data-catalog-mount") || "").trim();
      let list = [];
      if (spec === "all") list = allItems;
      else if (spec === "bos") list = [...catalog.inverters, ...catalog.batteries, ...catalog.structures, ...catalog.protections, ...catalog.accessories];
      else list = spec.split(",").map((s) => s.trim()).flatMap((g) => catalog[g] || []);
      mount.innerHTML = list.map(renderCard).join("");
    }

    document.addEventListener("click", (e) => {
      const specBtn = e.target.closest("[data-view-spec]");
      if (specBtn) {
        const item = byId.get(specBtn.getAttribute("data-view-spec"));
        if (item) openSpecModal(item, specBtn);
        return;
      }
      const btn = e.target.closest("[data-use-kit]");
      if (!btn) return;
      const id = btn.getAttribute("data-use-kit");
      const item = byId.get(id);
      if (item) saveItemToKit(item);
    });

    const searchInput = document.querySelector("[data-search-input]");
    const filterBtns = Array.from(document.querySelectorAll("[data-filter-btn]"));
    const countEl = document.querySelector("[data-result-count]");
    const emptyEl = document.querySelector("[data-empty-state]");
    let activeFilter = "all";

    function normalizeSearchText(str) {
      return String(str || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    }

    function applyFilter() {
      const q = normalizeSearchText((searchInput ? searchInput.value : "").trim());
      const cards = Array.from(document.querySelectorAll("[data-filter-item]"));
      const rows = Array.from(document.querySelectorAll("[data-filter-row]"));
      let visible = 0;

      cards.forEach((el) => {
        const tag = (el.getAttribute("data-tag") || "").toLowerCase();
        const grp = (el.getAttribute("data-group") || "").toLowerCase();
        const hay = normalizeSearchText(el.getAttribute("data-search") || el.textContent || "");
        const matchTag = activeFilter === "all" || tag === activeFilter || grp === activeFilter;
        const matchQuery = !q || hay.includes(q);
        const show = matchTag && matchQuery;
        el.style.display = show ? "" : "none";
        if (show) visible++;
      });

      rows.forEach((row) => {
        const tag = (row.getAttribute("data-tag") || "").toLowerCase();
        const hay = normalizeSearchText(row.textContent || "");
        const matchTag = activeFilter === "all" || tag === activeFilter;
        const matchQuery = !q || hay.includes(q);
        row.style.display = matchTag && matchQuery ? "" : "none";
      });

      if (countEl) countEl.textContent = visible + " de " + cards.length + " itens";
      if (emptyEl) emptyEl.style.display = visible === 0 && cards.length > 0 ? "" : "none";
    }

    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeFilter = (btn.getAttribute("data-filter-btn") || "all").toLowerCase();
        filterBtns.forEach((b) => b.classList.toggle("active", b === btn));
        applyFilter();
      });
    });

    if (searchInput) searchInput.addEventListener("input", applyFilter);
    if (mount || searchInput || filterBtns.length) applyFilter();
    return catalog;
  }


  const STANDARD_GAUGES = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];

  const AMPACITY_TABLE = {
    dc:  { 4: 55, 6: 70, 10: 98, 16: 132, 25: 176, 35: 218, 50: 276, 70: 347, 95: 416, 120: 488, 150: 566, 185: 644, 240: 775 },
    ac1: { 1.5: 17.5, 2.5: 24, 4: 32, 6: 41, 10: 57, 16: 76, 25: 101, 35: 125, 50: 151, 70: 192, 95: 232, 120: 269, 150: 309, 185: 353, 240: 415 },
    ac3: { 1.5: 15.5, 2.5: 21, 4: 28, 6: 36, 10: 50, 16: 68, 25: 89, 35: 110, 50: 134, 70: 171, 95: 207, 120: 239, 150: 275, 185: 314, 240: 370 }
  };

  function calculateCableDrop(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const rawType = String(o.circuitType || "dc").toLowerCase();
    const circuitType = (rawType === "ac3" || rawType === "ca3" || rawType === "3f")
      ? "ac3"
      : ((rawType === "ac1" || rawType === "ca1" || rawType === "1f" || rawType === "ca") ? "ac1" : "dc");

    const currentA = Number(o.currentA);
    const voltageV = Number(o.voltageV);
    const distanceM = Number(o.distanceM);
    const targetDropPct = Number(o.targetDropPct) > 0 ? Number(o.targetDropPct) : 2;

    if (!Number.isFinite(currentA) || currentA <= 0 || !Number.isFinite(voltageV) || voltageV <= 0 || !Number.isFinite(distanceM) || distanceM <= 0) {
      return { ok: false, error: "Informe valores positivos de corrente (A), tensão (V) e distância (m)." };
    }

    const isDc = circuitType === "dc";
    const is3F = circuitType === "ac3";
    const k = is3F ? Math.sqrt(3) : 2;
    const rho = isDc ? 0.0225 : 0.0217; // Ω·mm²/m: cobre 90 °C (NBR 16612) / 70 °C (NBR 5410)
    const tempC = isDc ? 90 : 70;
    const norm = isDc ? "ABNT NBR 16612" : "ABNT NBR 5410";
    const ampTable = AMPACITY_TABLE[circuitType];
    const minNormGauge = isDc ? 4 : 1.5;

    const theoreticalMinMm2 = (k * rho * distanceM * currentA) / (voltageV * (targetDropPct / 100));
    const eligibleGauges = STANDARD_GAUGES.filter((g) => g >= minNormGauge);

    let recommendedGaugeMm2 = null;
    let limitingFactor = "drop";

    for (const g of eligibleGauges) {
      const amp = ampTable[g] || 0;
      const dropV = (k * rho * distanceM * currentA) / g;
      const dropPct = (dropV / voltageV) * 100;
      if (dropPct <= targetDropPct && currentA <= amp) {
        recommendedGaugeMm2 = g;
        limitingFactor = theoreticalMinMm2 > g * 0.5 ? "drop" : (g === minNormGauge && theoreticalMinMm2 < minNormGauge ? "norm_min" : "ampacity");
        // Determine exact governing criterion
        const prevIdx = eligibleGauges.indexOf(g) - 1;
        if (prevIdx >= 0) {
          const prevG = eligibleGauges[prevIdx];
          const prevDropPct = ((k * rho * distanceM * currentA) / prevG / voltageV) * 100;
          const prevAmp = ampTable[prevG] || 0;
          if (currentA > prevAmp && prevDropPct <= targetDropPct) limitingFactor = "ampacity";
          else if (prevDropPct > targetDropPct && currentA <= prevAmp) limitingFactor = "drop";
          else if (currentA > prevAmp && prevDropPct > targetDropPct) limitingFactor = "both";
        }
        break;
      }
    }

    const exceedsMaxGauge = recommendedGaugeMm2 === null;
    const evalGauge = exceedsMaxGauge ? eligibleGauges[eligibleGauges.length - 1] : recommendedGaugeMm2;
    const ampacityA = ampTable[evalGauge] || 0;
    const voltageDropV = (k * rho * distanceM * currentA) / evalGauge;
    const voltageDropPct = (voltageDropV / voltageV) * 100;
    // Resistive power loss: 2*I^2*R = ΔV*I for DC/1F; 3*I^2*R = √3*ΔV_LL*I for 3F
    const powerLossW = is3F ? (Math.sqrt(3) * voltageDropV * currentA) : (voltageDropV * currentA);
    const totalPowerW = is3F ? (Math.sqrt(3) * voltageV * currentA) : (voltageV * currentA);

    const status = exceedsMaxGauge
      ? "error"
      : (voltageDropPct <= 2 ? "ok" : (voltageDropPct <= targetDropPct ? "warn" : "error"));

    const round = (n, d) => Number(n.toFixed(d));

    return {
      ok: true,
      circuitType,
      norm,
      tempC,
      k: round(k, 4),
      rho,
      currentA,
      voltageV,
      distanceM,
      targetDropPct,
      theoreticalMinMm2: round(theoreticalMinMm2, 2),
      recommendedGaugeMm2: evalGauge,
      ampacityA,
      voltageDropV: round(voltageDropV, 2),
      voltageDropPct: round(voltageDropPct, 2),
      powerLossW: round(powerLossW, 1),
      totalPowerW: round(totalPowerW, 1),
      limitingFactor,
      exceedsMaxGauge,
      status
    };
  }

  function findMatchingCatalogCable(res, cables) {
    if (!res || !res.ok || !Array.isArray(cables) || !cables.length) return null;
    const wantSubtype = res.circuitType === "dc" ? "cc" : "ca";
    const pool = cables.filter((c) => c._subtype === wantSubtype && c.gaugeMm2 != null);
    if (!pool.length) return null;

    const exact = pool.filter((c) => Number(c.gaugeMm2) === res.recommendedGaugeMm2);
    if (exact.length) {
      if (res.circuitType === "dc" && res.voltageV <= 60) {
        const bat = exact.find((c) => /bat|bateria/i.test(c.id + " " + c.name));
        if (bat) return bat;
      }
      return exact[0];
    }
    const larger = pool
      .filter((c) => Number(c.gaugeMm2) >= res.recommendedGaugeMm2 && (c.maxCurrentA == null || c.maxCurrentA >= res.currentA))
      .sort((a, b) => Number(a.gaugeMm2) - Number(b.gaugeMm2));
    return larger[0] || null;
  }

  function initCableCalculator(catalog) {
    const root = document.querySelector("[data-cable-calc]");
    if (!root) return;

    const circuitEl = document.getElementById("cc-circuit");
    const currentEl = document.getElementById("cc-current");
    const voltageEl = document.getElementById("cc-voltage");
    const distanceEl = document.getElementById("cc-distance");
    const targetEl = document.getElementById("cc-target");

    const statusEl = root.querySelector("[data-cc-status]");
    const normEl = root.querySelector("[data-cc-norm]");
    const gaugeEl = root.querySelector("[data-cc-gauge]");
    const dropEl = root.querySelector("[data-cc-drop]");
    const lossEl = root.querySelector("[data-cc-loss]");
    const ampEl = root.querySelector("[data-cc-amp]");
    const noteEl = root.querySelector("[data-cc-note]");
    const matchEl = root.querySelector("[data-cc-match]");

    const defaultVoltage = { dc: 600, ac1: 220, ac3: 380 };
    let lastDefaultV = 600;

    function update() {
      const res = calculateCableDrop({
        circuitType: circuitEl.value,
        currentA: currentEl.value,
        voltageV: voltageEl.value,
        distanceM: distanceEl.value,
        targetDropPct: targetEl.value
      });

      if (!res.ok) {
        statusEl.textContent = "Dados inválidos";
        statusEl.className = "calc-status-badge calc-status-error";
        gaugeEl.textContent = "—";
        dropEl.textContent = "—";
        lossEl.textContent = "—";
        ampEl.textContent = "—";
        noteEl.textContent = res.error;
        matchEl.innerHTML = "";
        return;
      }

      normEl.textContent = res.norm + " · " + res.tempC + " °C";
      if (res.exceedsMaxGauge) {
        statusEl.textContent = "✕ Excede 240 mm² — usar condutores em paralelo";
        statusEl.className = "calc-status-badge calc-status-error";
      } else if (res.voltageDropPct <= 2) {
        statusEl.textContent = "✓ Conforme " + res.norm + " (≤ 2%)";
        statusEl.className = "calc-status-badge calc-status-ok";
      } else {
        statusEl.textContent = "⚠ Acima de 2% (dentro da meta ≤ " + res.targetDropPct + "%)";
        statusEl.className = "calc-status-badge calc-status-warn";
      }

      gaugeEl.textContent = res.recommendedGaugeMm2.toLocaleString("pt-BR") + " mm²" + (res.exceedsMaxGauge ? "+" : "");
      dropEl.textContent = res.voltageDropV.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
        " V (" + res.voltageDropPct.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%)";
      lossEl.textContent = res.powerLossW.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " W";
      ampEl.textContent = res.ampacityA + " A · Sₘᵢₙ " + res.theoreticalMinMm2.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " mm²";

      const critText = res.limitingFactor === "ampacity"
        ? "Critério limitante: ampacidade térmica."
        : (res.limitingFactor === "norm_min"
          ? (res.circuitType === "dc"
            ? "Critério limitante: bitola mínima normativa FV (4 mm² — NBR 16612)."
            : "Critério limitante: bitola mínima normativa CA (1,5 mm² — NBR 5410).")
          : "Critério limitante: queda de tensão (≤ " + res.targetDropPct + "%).");
      noteEl.textContent = "Cobre ρ = " + String(res.rho).replace(".", ",") + " Ω·mm²/m (" + res.tempC + " °C) · fator k = " +
        (res.circuitType === "ac3" ? "√3" : "2") + " · " + critText;

      const match = findMatchingCatalogCable(res, catalog.cables || []);
      if (match) {
        const priceText = match.pricePerMBrl != null ? fmtBrl(match.pricePerMBrl, "/ m") : fmtBrl(match.priceBrl, "");
        matchEl.innerHTML =
          '<div class="calc-match-info">' +
          '<span class="calc-match-label">Cabo compatível no catálogo</span>' +
          '<strong>' + esc(match.name) + '</strong>' +
          '<span class="calc-match-meta">' + esc(match.gaugeMm2 + " mm² · " + (match.maxCurrentA || "—") + " A · " + priceText) + '</span>' +
          '</div>' +
          '<div class="calc-match-actions">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-view-spec="' + esc(match.id) + '">Ficha</button>' +
          '<button type="button" class="btn btn-primary btn-sm" data-use-kit="' + esc(match.id) + '">Usar no Simulador</button>' +
          '</div>';
      } else {
        matchEl.innerHTML =
          '<div class="calc-match-info">' +
          '<span class="calc-match-label">Catálogo</span>' +
          '<span class="calc-match-meta">Bitola ' + esc(res.recommendedGaugeMm2) + ' mm² acima dos cabos padrão listados — avalie condutores em paralelo ou barramento.</span>' +
          '</div>';
      }
    }

    circuitEl.addEventListener("change", () => {
      const nextDef = defaultVoltage[circuitEl.value] || 220;
      if (Number(voltageEl.value) === lastDefaultV) {
        voltageEl.value = String(nextDef);
      }
      lastDefaultV = nextDef;
      update();
    });

    [currentEl, voltageEl, distanceEl, targetEl].forEach((el) => {
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    });

    root.querySelectorAll("[data-calc-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [ct, cur, vol, dist, tgt] = (btn.getAttribute("data-calc-preset") || "").split(",");
        circuitEl.value = ct;
        currentEl.value = cur;
        voltageEl.value = vol;
        distanceEl.value = dist;
        targetEl.value = tgt;
        lastDefaultV = Number(vol);
        update();
      });
    });

    update();
  }


  function toFiniteNum(v) {
    if (v === null || v === undefined || v === "" || typeof v === "boolean") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function calculatePanelFaimanDerating(panel, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const tAmbC = toFiniteNum(o.tAmbC) ?? 30;
    const irradianceWm2 = toFiniteNum(o.irradianceWm2) ?? 1000;
    const windMs = Math.max(0, toFiniteNum(o.windMs) ?? 1.5);
    const years = Math.max(0, toFiniteNum(o.years) ?? 25);
    const u0 = 25.0;
    const u1 = 6.84;
    const denom = u0 + u1 * windMs;
    const round = (n, d) => (n == null || !Number.isFinite(n) ? null : Number(n.toFixed(d)));

    const tCellC = denom > 0 && irradianceWm2 >= 0 ? round(tAmbC + irradianceWm2 / denom, 2) : null;

    if (!panel || typeof panel !== "object") {
      return {
        tAmbC,
        irradianceWm2,
        windMs,
        years,
        tCellC,
        powerW: null,
        betaPctPerC: null,
        deltaPct: null,
        realPowerW: null,
        degradationAnnualPct: null,
        retentionPct: null,
        powerAtYearsW: null
      };
    }

    const rawPower = toFiniteNum(panel.watts ?? panel.powerW);
    const powerW = rawPower != null && rawPower > 0 ? rawPower : null;

    const rawTempCoeff = toFiniteNum(panel.tempCoeff);
    // Support both %/°C (e.g. -0.29) and fractional 1/°C (e.g. -0.0029)
    const betaPerC = rawTempCoeff != null
      ? (Math.abs(rawTempCoeff) > 0.05 ? rawTempCoeff / 100 : rawTempCoeff)
      : null;
    const betaPctPerC = betaPerC != null ? round(betaPerC * 100, 3) : null;

    let deltaPct = null;
    let realPowerW = null;
    if (powerW != null && betaPerC != null && tCellC != null) {
      const deltaT = tCellC - 25;
      deltaPct = round(deltaT * betaPerC * 100, 2);
      const factor = Math.max(0, 1 + deltaT * betaPerC);
      realPowerW = round(powerW * factor, 1);
    }

    const rawDeg = toFiniteNum(panel.degradationAnnualPct);
    const degradationAnnualPct = rawDeg != null && rawDeg >= 0 && rawDeg < 100 ? rawDeg : null;
    const retentionPct = degradationAnnualPct != null
      ? round(Math.max(0, Math.min(100, 100 - years * degradationAnnualPct)), 2)
      : null;
    const powerAtYearsW = (powerW != null && retentionPct != null)
      ? round(powerW * (retentionPct / 100), 1)
      : null;

    return {
      tAmbC,
      irradianceWm2,
      windMs,
      years,
      tCellC,
      powerW,
      betaPctPerC,
      deltaPct,
      realPowerW,
      degradationAnnualPct,
      retentionPct,
      powerAtYearsW
    };
  }

  const COMPARE_KEY = "renewhub_compare_ids";
  const MAX_COMPARE = 3;

  function initComparator(catalog) {
    if (!document.querySelector("[data-catalog-mount]")) return;

    const allGroups = Object.keys(GROUP_META);
    const allItems = allGroups.flatMap((g) => catalog[g] || []);
    const byId = new Map(allItems.map((it) => [it.id, it]));

    let selectedIds = [];
    try {
      const saved = JSON.parse(sessionStorage.getItem(COMPARE_KEY) || "[]");
      if (Array.isArray(saved)) {
        selectedIds = saved.filter((id) => byId.has(id)).slice(0, MAX_COMPARE);
      }
    } catch {}

    let feedbackMsg = "";
    let feedbackTimer = null;
    let lastCompareTrigger = null;

    function persist() {
      try { sessionStorage.setItem(COMPARE_KEY, JSON.stringify(selectedIds)); } catch {}
    }

    function ensureCompareBar() {
      let bar = document.getElementById("rh-compare-bar");
      if (bar) return bar;
      bar = document.createElement("div");
      bar.id = "rh-compare-bar";
      bar.className = "compare-bar hidden";
      bar.setAttribute("role", "region");
      bar.setAttribute("aria-label", "Comparação rápida de equipamentos");
      document.body.appendChild(bar);
      return bar;
    }

    function ensureCompareModal() {
      let modal = document.getElementById("rh-compare-modal");
      if (modal) return modal;
      modal = document.createElement("div");
      modal.id = "rh-compare-modal";
      modal.className = "spec-modal compare-modal hidden";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", "rh-compare-modal-title");
      modal.innerHTML =
        '<div class="spec-modal-backdrop" data-compare-close></div>' +
        '<div class="spec-modal-panel compare-modal-panel" tabindex="-1">' +
        '<div class="spec-modal-head">' +
        '<div><span class="item-badge">Comparação técnica</span>' +
        '<h2 id="rh-compare-modal-title" class="spec-modal-title">Comparação lado a lado</h2></div>' +
        '<button type="button" class="spec-modal-close" data-compare-close aria-label="Fechar comparação">×</button>' +
        '</div>' +
        '<div class="spec-modal-body compare-modal-body" id="rh-compare-modal-body"></div>' +
        '<div class="spec-modal-foot">' +
        '<span class="compare-foot-hint" id="rh-compare-modal-hint"></span>' +
        '<div class="spec-modal-actions">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-compare-close>Fechar</button>' +
        '</div></div></div>';
      document.body.appendChild(modal);
      modal.addEventListener("click", (e) => {
        if (e.target.closest("[data-compare-close]")) closeCompareModal();
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !modal.classList.contains("hidden")) closeCompareModal();
      });
      return modal;
    }

    function closeCompareModal() {
      const modal = document.getElementById("rh-compare-modal");
      if (modal) modal.classList.add("hidden");
      const trigger = lastCompareTrigger;
      lastCompareTrigger = null;
      if (trigger && document.contains(trigger) && typeof trigger.focus === "function") {
        trigger.focus();
      }
    }

    function openCompareModal(triggerEl) {
      const items = selectedIds.map((id) => byId.get(id)).filter(Boolean);
      if (items.length < 2) return;
      lastCompareTrigger = (triggerEl && typeof triggerEl.focus === "function")
        ? triggerEl
        : (document.activeElement && typeof document.activeElement.focus === "function" ? document.activeElement : null);

      const modal = ensureCompareModal();
      const bodyEl = document.getElementById("rh-compare-modal-body");
      const hintEl = document.getElementById("rh-compare-modal-hint");

      const hasPanels = items.some((it) => it._group === "panels" || it.watts != null || it.powerW != null);
      const faimanByItem = new Map();
      if (hasPanels) {
        items.forEach((it) => {
          const isPanel = it._group === "panels" || it.watts != null || it.powerW != null;
          faimanByItem.set(it.id, isPanel ? calculatePanelFaimanDerating(it) : null);
        });
      }

      // Collect ordered union of all spec keys
      const specLabels = [];
      const specMaps = items.map((it) => {
        const m = new Map();
        fullSpecsForModal(it).forEach(([k, v]) => {
          if (!m.has(k)) m.set(k, v);
          if (!specLabels.includes(k)) specLabels.push(k);
        });
        return m;
      });

      const headerCols = items.map((it) => {
        const priceText = it.priceLabel || (it.pricePerMBrl != null ? fmtBrl(it.pricePerMBrl, "/ m") : fmtBrl(it.priceBrl ?? it.costBrl, ""));
        return '<th scope="col">' +
          '<span class="compare-col-badge">' + esc(it._badge) + '</span>' +
          '<div class="compare-col-name">' + esc(it.name) + '</div>' +
          '<div class="compare-col-price">' + esc(priceText) + '</div>' +
          '</th>';
      }).join("");

      const rows = [];

      if (hasPanels) {
        const faimanCells = items.map((it) => {
          const f = faimanByItem.get(it.id);
          if (!f || f.realPowerW == null || f.deltaPct == null) return '<td class="num">—</td>';
          const sign = f.deltaPct > 0 ? "+" : "";
          return '<td class="num tag-cyan"><strong>' +
            f.realPowerW.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' W</strong> ' +
            '<span class="compare-subval">(' + sign + f.deltaPct.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%)</span></td>';
        }).join("");
        rows.push('<tr><th scope="row">Potência real Faiman (T<sub>cél</sub> 58,4 °C)</th>' + faimanCells + '</tr>');

        const retCells = items.map((it) => {
          const f = faimanByItem.get(it.id);
          if (!f || f.retentionPct == null) return '<td class="num">—</td>';
          const wStr = f.powerAtYearsW != null
            ? ' <span class="compare-subval">(' + f.powerAtYearsW.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' W)</span>'
            : "";
          return '<td class="num tag-ok"><strong>' +
            f.retentionPct.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + '%</strong>' + wStr + '</td>';
        }).join("");
        rows.push('<tr><th scope="row">Retenção estimada (25 anos)</th>' + retCells + '</tr>');
      }

      specLabels.forEach((label) => {
        const cells = specMaps.map((m) => '<td>' + esc(m.get(label) || "—") + '</td>').join("");
        rows.push('<tr><th scope="row">' + esc(label) + '</th>' + cells + '</tr>');
      });

      const actionCells = items.map((it) =>
        '<td><div class="compare-cell-actions">' +
        '<button type="button" class="btn btn-primary btn-sm" data-use-kit="' + esc(it.id) + '">Usar no Simulador</button>' +
        '</div></td>'
      ).join("");
      rows.push('<tr class="compare-action-row"><th scope="row">Simulador</th>' + actionCells + '</tr>');

      const faimanNote = hasPanels
        ? '<p class="compare-model-note"><strong>Modelo Faiman (PVLIB):</strong> T<sub>cél</sub> = 30 + 1000 / (25,0 + 6,84 × 1,5) = 58,36 °C · P<sub>real</sub> = P<sub>STC</sub> × [1 + (T<sub>cél</sub> − 25) × β] · Retenção 25 anos = 100 − 25 × degradação anual.</p>'
        : "";

      bodyEl.innerHTML =
        faimanNote +
        '<div class="table-wrap compare-table-wrap">' +
        '<table class="spec-table compare-table">' +
        '<thead><tr><th scope="col">Especificação</th>' + headerCols + '</tr></thead>' +
        '<tbody>' + rows.join("") + '</tbody>' +
        '</table></div>';

      hintEl.textContent = items.length + " modelos selecionados";
      modal.classList.remove("hidden");
      const focusTarget = modal.querySelector(".spec-modal-close") || modal.querySelector(".compare-modal-panel");
      if (focusTarget && typeof focusTarget.focus === "function") focusTarget.focus();
    }

    function syncCardButtons() {
      document.querySelectorAll("[data-compare-toggle]").forEach((btn) => {
        const id = btn.getAttribute("data-compare-toggle");
        const active = selectedIds.includes(id);
        btn.setAttribute("aria-pressed", String(active));
        btn.classList.toggle("is-selected", active);
        btn.textContent = active ? "✓ Comparar" : "Comparar";
      });
    }

    function renderCompareBar() {
      const bar = ensureCompareBar();
      syncCardButtons();
      if (!selectedIds.length) {
        bar.classList.add("hidden");
        document.body.classList.remove("has-compare-bar");
        return;
      }
      document.body.classList.add("has-compare-bar");
      bar.classList.remove("hidden");

      const chips = selectedIds.map((id) => {
        const it = byId.get(id);
        if (!it) return "";
        return '<span class="compare-chip">' +
          '<span>' + esc(it.name) + '</span>' +
          '<button type="button" class="compare-chip-remove" data-compare-remove="' + esc(id) + '" aria-label="Remover ' + esc(it.name) + ' da comparação">×</button>' +
          '</span>';
      }).join("");

      const canCompare = selectedIds.length >= 2;
      bar.innerHTML =
        '<div class="container compare-bar-inner">' +
        '<div class="compare-bar-left">' +
        '<span class="compare-count">' + selectedIds.length + '/' + MAX_COMPARE + '</span>' +
        '<div class="compare-chips">' + chips + '</div>' +
        (feedbackMsg ? '<span class="compare-feedback" role="status" aria-live="polite">' + esc(feedbackMsg) + '</span>' : '') +
        '</div>' +
        '<div class="compare-bar-actions">' +
        '<button type="button" class="btn btn-primary btn-sm" id="rh-compare-open-btn"' + (canCompare ? '' : ' disabled') + '>Comparar agora</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" id="rh-compare-clear-btn">Limpar</button>' +
        '</div></div>';

      const openBtn = document.getElementById("rh-compare-open-btn");
      if (openBtn) openBtn.addEventListener("click", () => openCompareModal(openBtn));
      const clearBtn = document.getElementById("rh-compare-clear-btn");
      if (clearBtn) {
        clearBtn.addEventListener("click", () => {
          selectedIds = [];
          feedbackMsg = "";
          persist();
          renderCompareBar();
        });
      }
    }

    function showFeedback(msg) {
      feedbackMsg = msg;
      renderCompareBar();
      if (feedbackTimer) clearTimeout(feedbackTimer);
      feedbackTimer = setTimeout(() => {
        feedbackMsg = "";
        renderCompareBar();
      }, 3500);
    }

    document.addEventListener("click", (e) => {
      const toggleBtn = e.target.closest("[data-compare-toggle]");
      if (toggleBtn) {
        const id = toggleBtn.getAttribute("data-compare-toggle");
        if (!byId.has(id)) return;
        const idx = selectedIds.indexOf(id);
        if (idx >= 0) {
          selectedIds.splice(idx, 1);
          feedbackMsg = "";
        } else if (selectedIds.length >= MAX_COMPARE) {
          showFeedback("Máximo de " + MAX_COMPARE + " modelos — remova um para adicionar outro.");
          return;
        } else {
          selectedIds.push(id);
          feedbackMsg = "";
        }
        persist();
        renderCompareBar();
        return;
      }

      const remBtn = e.target.closest("[data-compare-remove]");
      if (remBtn) {
        const id = remBtn.getAttribute("data-compare-remove");
        selectedIds = selectedIds.filter((x) => x !== id);
        feedbackMsg = "";
        persist();
        renderCompareBar();
      }
    });

    renderCompareBar();
  }


  function calculateBatteryBank(opts) {
    const raw = opts || {};
    const dailyKwh = Number(raw.dailyKwh);
    const autonomyDays = Number(raw.autonomyDays);
    const systemVoltageV = Number(raw.systemVoltageV);
    const dodPct = Number(raw.dodPct);
    const inverterEffPct = Number(raw.inverterEffPct != null ? raw.inverterEffPct : 92);

    if (!Number.isFinite(dailyKwh) || dailyKwh <= 0) {
      return { ok: false, error: "Informe um consumo diário positivo (kWh/dia)." };
    }
    if (!Number.isFinite(autonomyDays) || autonomyDays <= 0 || autonomyDays > 15) {
      return { ok: false, error: "Informe dias de autonomia entre 0,25 e 15 dias." };
    }
    if (!Number.isFinite(systemVoltageV) || systemVoltageV <= 0) {
      return { ok: false, error: "Selecione uma tensão válida para o banco (12V, 24V ou 48V)." };
    }
    if (!Number.isFinite(dodPct) || dodPct < 20 || dodPct > 95) {
      return { ok: false, error: "Informe uma profundidade de descarga (DoD) entre 20% e 95%." };
    }
    if (!Number.isFinite(inverterEffPct) || inverterEffPct < 50 || inverterEffPct > 99.5) {
      return { ok: false, error: "Informe uma eficiência do inversor entre 50% e 99,5%." };
    }

    const round = (n, d) => Number(n.toFixed(d));
    const usableKwh = (dailyKwh * autonomyDays) / (inverterEffPct / 100);
    const grossKwh = usableKwh / (dodPct / 100);
    const requiredAh = (grossKwh * 1000) / systemVoltageV;

    let pool = Array.isArray(raw.batteries) ? raw.batteries : null;
    if (!pool) {
      const ext = typeof window !== "undefined" ? window.RenewHubCatalog : null;
      pool = (ext && Array.isArray(ext.batteries) && ext.batteries.length)
        ? ext.batteries
        : FALLBACK_CATALOG.batteries;
    }

    const filteredPool = pool.filter((b) => {
      if (!b || !Number.isFinite(Number(b.capacityKwh)) || Number(b.capacityKwh) <= 0) return false;
      const isUtilityBess = String(b.subtype || "").toLowerCase() === "bess" || Number(b.capacityKwh) >= 100;
      return grossKwh >= 80 ? true : !isUtilityBess;
    });

    const matches = filteredPool.map((b) => {
      const cap = Number(b.capacityKwh);
      const units = Math.max(1, Math.ceil(grossKwh / cap));
      const totalKwh = round(units * cap, 2);
      const priceNum = Number(b.priceBrl);
      const estimatedCostBrl = (Number.isFinite(priceNum) && priceNum > 0) ? Math.round(units * priceNum) : null;
      const cycles = (Number.isFinite(Number(b.cycles)) && Number(b.cycles) > 0) ? Number(b.cycles) : 3000;
      const lifespanYears = Math.min(20, round(cycles / (365 * (1 / Math.max(1, autonomyDays))), 1));
      const lifespanDailyYears = Math.min(20, round(cycles / 365, 1));
      const batV = Number(b.voltageV);
      let voltageCompat = "hv";
      let voltageLabel = Number.isFinite(batV) ? (batV + " V") : "—";

      if (Number.isFinite(batV)) {
        if (systemVoltageV === 48 && batV >= 44 && batV <= 56) {
          voltageCompat = "exact";
          voltageLabel = batV + " V (compatível 48V)";
        } else if (systemVoltageV === 24 && (batV === 24 || batV === 12)) {
          voltageCompat = batV === 24 ? "exact" : "series";
          voltageLabel = batV === 24 ? "24 V (direto)" : "12 V (2× em série p/ 24V)";
        } else if (systemVoltageV === 12 && batV === 12) {
          voltageCompat = "exact";
          voltageLabel = "12 V (direto)";
        } else if (batV >= 100) {
          voltageCompat = "hv";
          voltageLabel = batV + " V (inversor híbrido HV)";
        } else {
          voltageCompat = "adapt";
          voltageLabel = batV + " V (requer arranjo/inversor " + batV + "V)";
        }
      }

      return {
        id: b.id,
        name: b.name,
        brand: b.brand || "",
        subtype: b.subtype || "lifepo4",
        capacityKwh: cap,
        voltageV: Number.isFinite(batV) ? batV : null,
        dodPct: Number.isFinite(Number(b.dodPct)) ? Number(b.dodPct) : null,
        cycles,
        units,
        totalKwh,
        estimatedCostBrl,
        lifespanYears,
        lifespanDailyYears,
        voltageCompat,
        voltageLabel
      };
    });

    const compatRank = { exact: 0, series: 1, hv: 2, adapt: 3 };
    matches.sort((a, b) => {
      const rDiff = (compatRank[a.voltageCompat] ?? 9) - (compatRank[b.voltageCompat] ?? 9);
      if (rDiff !== 0) return rDiff;
      const costA = a.estimatedCostBrl != null ? a.estimatedCostBrl : Infinity;
      const costB = b.estimatedCostBrl != null ? b.estimatedCostBrl : Infinity;
      return costA - costB;
    });

    return {
      ok: true,
      dailyKwh: round(dailyKwh, 2),
      autonomyDays: round(autonomyDays, 2),
      systemVoltageV: round(systemVoltageV, 1),
      dodPct: round(dodPct, 1),
      inverterEffPct: round(inverterEffPct, 1),
      usableKwh: round(usableKwh, 2),
      grossKwh: round(grossKwh, 2),
      requiredAh: round(requiredAh, 0),
      matches: matches.slice(0, 6)
    };
  }

  function initBatteryCalculator(catalog) {
    const root = document.querySelector("[data-battery-calc]");
    if (!root) return;

    const dailyEl = document.getElementById("bc-daily");
    const autonomyEl = document.getElementById("bc-autonomy");
    const voltageEl = document.getElementById("bc-voltage");
    const dodEl = document.getElementById("bc-dod");
    const effEl = document.getElementById("bc-eff");

    const statusEl = root.querySelector("[data-bc-status]");
    const usableEl = root.querySelector("[data-bc-usable]");
    const grossEl = root.querySelector("[data-bc-gross]");
    const ahEl = root.querySelector("[data-bc-ah]");
    const noteEl = root.querySelector("[data-bc-note]");
    const matchesEl = root.querySelector("[data-bc-matches]");

    if (!dailyEl || !autonomyEl || !voltageEl || !dodEl || !effEl || !matchesEl) return;

    function update() {
      const res = calculateBatteryBank({
        dailyKwh: dailyEl.value,
        autonomyDays: autonomyEl.value,
        systemVoltageV: voltageEl.value,
        dodPct: dodEl.value,
        inverterEffPct: effEl.value,
        batteries: catalog.batteries || []
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = res.error;
          statusEl.className = "calc-status-badge status-error";
        }
        if (usableEl) usableEl.textContent = "—";
        if (grossEl) grossEl.textContent = "—";
        if (ahEl) ahEl.textContent = "—";
        if (noteEl) noteEl.textContent = "";
        matchesEl.innerHTML = "";
        return;
      }

      if (statusEl) {
        statusEl.textContent = "Banco " + res.systemVoltageV + " V · DoD " + res.dodPct + "% · " + res.matches.length + " opções do catálogo";
        statusEl.className = "calc-status-badge status-ok";
      }
      if (usableEl) usableEl.textContent = res.usableKwh.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kWh";
      if (grossEl) grossEl.textContent = res.grossKwh.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kWh";
      if (ahEl) ahEl.textContent = res.requiredAh.toLocaleString("pt-BR") + " Ah @ " + res.systemVoltageV + "V";
      if (noteEl) {
        noteEl.textContent = "Energia útil = (" + res.dailyKwh.toLocaleString("pt-BR") + " kWh/dia × " +
          res.autonomyDays.toLocaleString("pt-BR") + " dias) ÷ " + (res.inverterEffPct / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) +
          " · Banco bruto considera DoD de " + res.dodPct + "%.";
      }

      if (!res.matches.length) {
        matchesEl.innerHTML = '<div class="empty-state">Nenhuma bateria compatível encontrada no catálogo.</div>';
        return;
      }

      matchesEl.innerHTML = res.matches.map((m) => {
        const compatClass = m.voltageCompat === "exact" ? "status-pill-ok" : (m.voltageCompat === "series" || m.voltageCompat === "hv" ? "status-pill-warn" : "status-pill-muted");
        const costTxt = m.estimatedCostBrl != null ? fmtBrl(m.estimatedCostBrl, "") : "Sob consulta";
        return '<article class="calc-match-card">' +
          '<div class="calc-match-head">' +
          '<div><span class="item-badge">' + esc(m.brand || m.subtype.toUpperCase()) + '</span>' +
          '<h4>' + esc(m.name) + '</h4></div>' +
          '<span class="status-pill ' + compatClass + '">' + esc(m.voltageLabel) + '</span>' +
          '</div>' +
          '<dl class="calc-match-specs">' +
          '<div><dt>Unidades</dt><dd>' + m.units + '× (' + m.totalKwh.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + ' kWh)</dd></div>' +
          '<div><dt>Investimento est.</dt><dd>' + esc(costTxt) + '</dd></div>' +
          '<div><dt>Ciclos / Vida útil</dt><dd>' + m.cycles.toLocaleString("pt-BR") + ' ciclos (~' + m.lifespanDailyYears.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + ' anos @ 1 ciclo/dia)</dd></div>' +
          '<div><dt>DoD nominal</dt><dd>' + (m.dodPct != null ? m.dodPct + "%" : "—") + '</dd></div>' +
          '</dl>' +
          '<div class="calc-match-actions">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-view-spec="' + esc(m.id) + '">Ficha</button>' +
          '<button type="button" class="btn btn-primary btn-sm" data-use-kit="' + esc(m.id) + '">Usar no Simulador</button>' +
          '</div>' +
          '</article>';
      }).join("");
    }

    [dailyEl, autonomyEl, voltageEl, dodEl, effEl].forEach((el) => {
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    });

    root.querySelectorAll("[data-bc-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-bc-preset") || "").split(",");
        if (parts.length < 5) return;
        dailyEl.value = parts[0];
        autonomyEl.value = parts[1];
        voltageEl.value = parts[2];
        dodEl.value = parts[3];
        effEl.value = parts[4];
        update();
      });
    });

    update();
  }

  function initStringMpptChecker(catalog) {
    const root = document.querySelector("[data-string-checker]");
    if (!root) return;

    const ext = typeof window !== "undefined" ? window.RenewHubCatalog : null;
    const validateFn = ext && typeof ext.validateStringInverter === "function" ? ext.validateStringInverter : null;
    if (!validateFn) return;

    const panelSel = document.getElementById("sc-panel");
    const vocEl = document.getElementById("sc-voc");
    const vmpEl = document.getElementById("sc-vmp");
    const iscEl = document.getElementById("sc-isc");
    const impEl = document.getElementById("sc-imp");
    const betaEl = document.getElementById("sc-beta");
    const seriesEl = document.getElementById("sc-series");
    const parallelEl = document.getElementById("sc-parallel");
    const tminEl = document.getElementById("sc-tmin");
    const tmaxEl = document.getElementById("sc-tmax");

    const statusEl = root.querySelector("[data-sc-status]");
    const vocColdEl = root.querySelector("[data-sc-voc-cold]");
    const vmpRangeEl = root.querySelector("[data-sc-vmp-range]");
    const currEl = root.querySelector("[data-sc-current]");
    const powerEl = root.querySelector("[data-sc-power]");
    const listEl = root.querySelector("[data-sc-results]");
    const summaryEl = root.querySelector("[data-sc-summary]");

    if (!panelSel || !vocEl || !vmpEl || !iscEl || !impEl || !seriesEl || !listEl) return;

    const panels = (catalog.panels || []).filter((p) => p && Number.isFinite(Number(p.vocV)) && Number.isFinite(Number(p.vmpV)));
    const inverters = catalog.inverters || [];

    panelSel.innerHTML = panels.map((p) =>
      '<option value="' + esc(p.id) + '">' + esc(p.name) + " (" + esc(p.watts || "") + "W · Voc " + esc(p.vocV) + "V)</option>"
    ).join("") + '<option value="__custom__">Personalizado (editar valores abaixo)</option>';

    const defaultPanel = panels.find((p) => p.id === "panel-635-jinko-topcon") || panels.find((p) => p.id === "panel-580-topcon") || panels[0];
    if (defaultPanel) panelSel.value = defaultPanel.id;

    function fillFromPanel(id) {
      const p = panels.find((x) => x.id === id);
      if (!p) return;
      vocEl.value = p.vocV;
      vmpEl.value = p.vmpV;
      iscEl.value = p.iscA;
      impEl.value = p.impA;
      if (betaEl) betaEl.value = p.tempCoeffVoc != null ? p.tempCoeffVoc : (p.tempCoeff != null ? p.tempCoeff : -0.25);
    }

    if (defaultPanel) fillFromPanel(defaultPanel.id);

    function update() {
      const vocV = Number(vocEl.value);
      const vmpV = Number(vmpEl.value);
      const iscA = Number(iscEl.value);
      const impA = Number(impEl.value);
      const betaVoc = betaEl ? Number(betaEl.value) : -0.25;
      const nSeries = Math.max(1, Math.min(30, Math.floor(Number(seriesEl.value) || 1)));
      const nParallel = Math.max(1, Math.min(4, Math.floor(Number(parallelEl && parallelEl.value) || 1)));
      const tMinC = tminEl ? Number(tminEl.value) : 5;
      const tMaxC = tmaxEl ? Number(tmaxEl.value) : 65;

      if (!Number.isFinite(vocV) || vocV <= 0 || !Number.isFinite(vmpV) || vmpV <= 0 || !Number.isFinite(iscA) || iscA <= 0 || !Number.isFinite(impA) || impA <= 0 || !Number.isFinite(tMinC) || !Number.isFinite(tMaxC)) {
        if (statusEl) {
          statusEl.textContent = "Preencha Voc, Vmp, Isc, Imp e temperaturas válidas.";
          statusEl.className = "calc-status-badge status-error";
        }
        listEl.innerHTML = "";
        return;
      }

      const selPanel = panels.find((p) => p.id === panelSel.value);
      const panelObj = {
        id: selPanel ? selPanel.id : "custom-panel",
        name: selPanel ? selPanel.name : "Módulo Personalizado",
        watts: selPanel && Number.isFinite(Number(selPanel.watts)) ? Number(selPanel.watts) : Math.round(vmpV * impA),
        vocV,
        vmpV,
        iscA,
        impA,
        tempCoeff: selPanel && Number.isFinite(Number(selPanel.tempCoeff)) ? Number(selPanel.tempCoeff) : -0.29,
        tempCoeffVoc: Number.isFinite(betaVoc) ? betaVoc : -0.25
      };

      const evaluations = inverters.map((inv) => ({
        inv,
        res: validateFn({
          panel: panelObj,
          inverter: inv,
          modulesPerSeries: nSeries,
          stringsPerMppt: nParallel,
          tMinC,
          tMaxC
        })
      }));

      const okList = evaluations.filter((e) => e.res.status === "ok");
      const warnList = evaluations.filter((e) => e.res.status === "warn");
      const errList = evaluations.filter((e) => e.res.status === "error");

      const sampleMetrics = (evaluations[0] && evaluations[0].res.metrics) || null;
      const stringKw = ((panelObj.watts * nSeries * nParallel) / 1000);

      if (sampleMetrics) {
        if (vocColdEl) vocColdEl.textContent = sampleMetrics.stringVocColdV.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " V";
        if (vmpRangeEl) vmpRangeEl.textContent = sampleMetrics.stringVmpHotV.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " – " + sampleMetrics.stringVmpColdV.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " V";
        if (currEl) currEl.textContent = sampleMetrics.arrayImpA.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " A / Isc " + sampleMetrics.arrayIscA.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " A";
        if (powerEl) powerEl.textContent = stringKw.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kWp/MPPT";
      }

      if (statusEl) {
        if (okList.length > 0) {
          statusEl.textContent = okList.length + " compatíveis · " + warnList.length + " com alerta · " + errList.length + " incompatíveis";
          statusEl.className = "calc-status-badge status-ok";
        } else if (warnList.length > 0) {
          statusEl.textContent = "0 ideais · " + warnList.length + " com alerta · " + errList.length + " incompatíveis";
          statusEl.className = "calc-status-badge status-warn";
        } else {
          statusEl.textContent = "Nenhum inversor compatível com essa configuração (" + errList.length + " fora dos limites)";
          statusEl.className = "calc-status-badge status-error";
        }
      }

      if (summaryEl) {
        summaryEl.textContent = "Checagem ABNT NBR 16690 a Tmin " + tMinC + " °C / Tmáx célula " + tMaxC + " °C · " +
          nSeries + " módulos em série × " + nParallel + " string(s)/MPPT.";
      }

      const shown = [...okList, ...warnList];
      if (!shown.length) {
        const bestSuggestions = errList
          .filter((e) => e.res.recommendedSeriesRange && e.res.recommendedSeriesRange.compatible)
          .slice(0, 4);
        listEl.innerHTML = '<div class="empty-state">' +
          '<p>Nenhum inversor atende ' + nSeries + ' módulos em série sem violar Voc máximo, janela MPPT ou Isc.</p>' +
          (bestSuggestions.length
            ? '<p><strong>Faixas recomendadas para este módulo:</strong> ' +
              bestSuggestions.map((e) => esc(e.inv.name) + " (" + e.res.recommendedSeriesRange.min + "–" + e.res.recommendedSeriesRange.max + " mód.)").join(" · ") +
              "</p>"
            : "") +
          "</div>";
        return;
      }

      listEl.innerHTML = shown.map(({ inv, res }) => {
        const isOk = res.status === "ok";
        const pillClass = isOk ? "status-pill-ok" : "status-pill-warn";
        const pillLabel = isOk ? "Compatível NBR 16690" : "Compatível com alerta";
        const range = res.recommendedSeriesRange;
        const rangeTxt = range && range.compatible ? (range.min + " a " + range.max + " módulos/string") : "Controlador MPPT externo";
        const mpptTxt = (inv.mpptMinV != null && inv.mpptMaxV != null) ? (inv.mpptMinV + "–" + inv.mpptMaxV + " V (Vmáx " + (inv.maxInputV || "—") + " V)") : "Sem MPPT FV integrado";
        const warnNote = !isOk && res.warnings.length ? '<p class="calc-warn-note">' + esc(res.warnings[0]) + "</p>" : "";

        return '<article class="calc-match-card">' +
          '<div class="calc-match-head">' +
          '<div><span class="item-badge">' + esc(inv.brand || inv._subtype.toUpperCase()) + ' · ' + esc(inv.ratedKw != null ? inv.ratedKw + " kW" : "") + '</span>' +
          '<h4>' + esc(inv.name) + '</h4></div>' +
          '<span class="status-pill ' + pillClass + '">' + esc(pillLabel) + '</span>' +
          '</div>' +
          '<dl class="calc-match-specs">' +
          '<div><dt>Janela MPPT</dt><dd>' + esc(mpptTxt) + '</dd></div>' +
          '<div><dt>Faixa recomendada</dt><dd>' + esc(rangeTxt) + '</dd></div>' +
          '<div><dt>Corrente MPPT</dt><dd>' + (inv.maxInputCurrentA != null ? inv.maxInputCurrentA + " A (Isc " + (inv.maxShortCircuitCurrentA || "—") + " A)" : "—") + '</dd></div>' +
          '<div><dt>Preço ref.</dt><dd>' + esc(fmtBrl(inv.priceBrl, "")) + '</dd></div>' +
          '</dl>' +
          warnNote +
          '<div class="calc-match-actions">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-view-spec="' + esc(inv.id) + '">Ficha</button>' +
          '<button type="button" class="btn btn-primary btn-sm" data-use-kit="' + esc(inv.id) + '">Usar no Simulador</button>' +
          '</div>' +
          '</article>';
      }).join("");
    }

    panelSel.addEventListener("change", () => {
      if (panelSel.value !== "__custom__") fillFromPanel(panelSel.value);
      update();
    });

    [vocEl, vmpEl, iscEl, impEl, betaEl].filter(Boolean).forEach((el) => {
      el.addEventListener("input", () => {
        panelSel.value = "__custom__";
        update();
      });
    });

    [seriesEl, parallelEl, tminEl, tmaxEl].filter(Boolean).forEach((el) => {
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    });

    root.querySelectorAll("[data-sc-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-sc-preset") || "").split(",");
        if (parts.length < 5) return;
        const [pid, nSer, nPar, tMin, tMax] = parts;
        if (panels.some((p) => p.id === pid)) {
          panelSel.value = pid;
          fillFromPanel(pid);
        }
        seriesEl.value = nSer;
        if (parallelEl) parallelEl.value = nPar;
        if (tminEl) tminEl.value = tMin;
        if (tmaxEl) tmaxEl.value = tMax;
        update();
      });
    });

    update();
  }


  function parsePanelLengthM(panel) {
    if (!panel || typeof panel !== "object") return 2.278;
    const raw = String(panel.dimensionsMm || panel.dimensions || "");
    const m = raw.match(/(\d{3,4}(?:[.,]\d+)?)/);
    if (m) {
      const mm = Number(m[1].replace(",", "."));
      if (Number.isFinite(mm) && mm >= 500 && mm <= 5000) {
        return Number((mm / 1000).toFixed(3));
      }
    }
    return 2.278;
  }

  function initRowSpacingCalculator(catalog) {
    const root = document.querySelector("[data-row-spacing-calc]");
    if (!root) return;
    const benchmarks = typeof window !== "undefined" ? window.RenewHubBenchmarks : null;
    if (!benchmarks || typeof benchmarks.calculateRowSpacing !== "function") return;

    const panelSel = root.querySelector("#rs-panel");
    const lengthEl = root.querySelector("#rs-length");
    const latEl = root.querySelector("#rs-lat");
    const tiltEl = root.querySelector("#rs-tilt");
    const windowEl = root.querySelector("#rs-window");

    const statusEl = root.querySelector("[data-rs-status]");
    const pitchEl = root.querySelector("[data-rs-pitch]");
    const gapEl = root.querySelector("[data-rs-gap]");
    const gcrEl = root.querySelector("[data-rs-gcr]");
    const elevEl = root.querySelector("[data-rs-elev]");
    const heightEl = root.querySelector("[data-rs-height]");
    const footprintEl = root.querySelector("[data-rs-footprint]");
    const noteEl = root.querySelector("[data-rs-note]");
    const warnEl = root.querySelector("[data-rs-warnings]");

    const panels = (catalog && Array.isArray(catalog.panels)) ? catalog.panels : [];
    if (panelSel && panels.length) {
      const opts = ['<option value="__custom__">Personalizado (entrada manual em metros)</option>']
        .concat(panels.map((p) => {
          const lenM = parsePanelLengthM(p);
          const wattsTxt = p.watts ? " · " + p.watts + "W" : "";
          return '<option value="' + esc(p.id) + '">' + esc(p.name) + wattsTxt + " (" + lenM.toFixed(3).replace(".", ",") + " m)</option>";
        }));
      panelSel.innerHTML = opts.join("");
    }

    function fmtNum(val, digits) {
      const n = Number(val);
      if (!Number.isFinite(n)) return "0";
      return n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
    }

    function update() {
      const res = benchmarks.calculateRowSpacing({
        moduleLengthM: lengthEl ? Number(lengthEl.value) : 2.278,
        latitudeDeg: latEl ? Number(latEl.value) : -23.5,
        tiltDeg: tiltEl ? Number(tiltEl.value) : 20,
        solarWindowHours: windowEl ? Number(windowEl.value) : 6
      });

      const hasWarnings = Array.isArray(res.warnings) && res.warnings.length > 0;
      if (statusEl) {
        if (!res.ok) {
          statusEl.textContent = "Entrada inválida";
          statusEl.className = "calc-status-badge status-error";
        } else if (hasWarnings) {
          statusEl.textContent = "Calculado com alerta geométrico";
          statusEl.className = "calc-status-badge status-warn";
        } else {
          statusEl.textContent = "Layout livre de sombreamento";
          statusEl.className = "calc-status-badge status-ok";
        }
      }

      if (pitchEl) pitchEl.textContent = fmtNum(res.minPitchM, 2) + " m";
      if (gapEl) gapEl.textContent = fmtNum(res.clearGapM, 2) + " m";
      if (gcrEl) gcrEl.textContent = fmtNum(res.gcr, 2) + " (" + fmtNum(res.gcr * 100, 1) + "%)";
      if (elevEl) elevEl.textContent = fmtNum(res.sunElevationDeg, 1) + "°";
      if (heightEl) heightEl.textContent = fmtNum(res.panelHeightM, 2) + " m";
      if (footprintEl) footprintEl.textContent = fmtNum(res.panelFootprintM, 2) + " m";
      if (noteEl) noteEl.textContent = res.solsticeNote || "";

      if (warnEl) {
        if (hasWarnings) {
          warnEl.innerHTML = res.warnings.map((w) => "<li>" + esc(w) + "</li>").join("");
          warnEl.classList.remove("hidden");
        } else {
          warnEl.innerHTML = "";
          warnEl.classList.add("hidden");
        }
      }
    }

    if (panelSel) {
      panelSel.addEventListener("change", () => {
        if (panelSel.value !== "__custom__") {
          const found = panels.find((p) => p.id === panelSel.value);
          if (found && lengthEl) {
            lengthEl.value = String(parsePanelLengthM(found));
          }
        }
        update();
      });
    }

    if (lengthEl) {
      lengthEl.addEventListener("input", () => {
        if (panelSel) panelSel.value = "__custom__";
        update();
      });
    }

    [latEl, tiltEl, windowEl].filter(Boolean).forEach((el) => {
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    });

    root.querySelectorAll("[data-rs-lat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lat = btn.getAttribute("data-rs-lat");
        const tilt = btn.getAttribute("data-rs-tilt");
        if (latEl && lat != null) latEl.value = lat;
        if (tiltEl && tilt != null) tiltEl.value = tilt;
        update();
      });
    });

    update();
  }

  function initEsgMctiTable() {
    const tbody = document.querySelector("[data-esg-mcti-tbody]");
    if (!tbody) return;
    const benchmarks = typeof window !== "undefined" ? window.RenewHubBenchmarks : null;
    const data = benchmarks && benchmarks.co2GridBrazil;
    if (!data || !Array.isArray(data.historicalAnnual) || !data.historicalAnnual.length) return;

    const avgEl = document.querySelector("[data-esg-avg-2025]");
    const omEl = document.querySelector("[data-esg-om-2025]");
    if (avgEl && data.averageFactor && Number.isFinite(data.averageFactor.tCO2PerMWh)) {
      avgEl.textContent = data.averageFactor.tCO2PerMWh.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 }) + " tCO₂/MWh";
    }
    if (omEl && data.operatingMargin && Number.isFinite(data.operatingMargin.tCO2PerMWh)) {
      omEl.textContent = data.operatingMargin.tCO2PerMWh.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 }) + " tCO₂/MWh";
    }

    tbody.innerHTML = data.historicalAnnual.map((row) => {
      const avg = Number(row.averageFactorTco2Mwh);
      const om = Number(row.operatingMarginTco2Mwh);
      const ratio = (Number.isFinite(avg) && avg > 0 && Number.isFinite(om)) ? (om / avg) : 0;
      const isLatest = row.year === data.year;
      return '<tr' + (isLatest ? ' class="esg-row-latest"' : '') + '>' +
        '<th scope="row">' + esc(String(row.year)) + (isLatest ? ' <span class="bench-badge bench-badge-em">Atual</span>' : '') + '</th>' +
        '<td class="num">' + avg.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 }) + '</td>' +
        '<td class="num">' + om.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 }) + '</td>' +
        '<td class="num">' + ratio.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '×</td>' +
        '</tr>';
    }).join("");
  }


  // ==========================================================
  // Protection / String-Box Sizing Calculator (NBR 16690 / NBR 5410)
  // ==========================================================
  const PHASE_CONFIGS = {
    "1f_220": {
      code: "1f_220",
      label: "Monofásico / Bifásico 220V",
      defaultV: 220,
      factor: 1,
      breakerPoles: "2P",
      dpsPoles: "2P",
      dpsUc: "275 V CA"
    },
    "3f_220": {
      code: "3f_220",
      label: "Trifásico 220V",
      defaultV: 220,
      factor: Math.sqrt(3),
      breakerPoles: "3P",
      dpsPoles: "4P (3F+N)",
      dpsUc: "275 V CA"
    },
    "3f_380": {
      code: "3f_380",
      label: "Trifásico 380V",
      defaultV: 380,
      factor: Math.sqrt(3),
      breakerPoles: "3P",
      dpsPoles: "4P (3F+N)",
      dpsUc: "275 V (F-N) / 440 V (F-F)"
    }
  };

  function pickStandardRating(minVal, standards) {
    for (let i = 0; i < standards.length; i++) {
      if (standards[i] >= minVal) return standards[i];
    }
    return null;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function matchProtectionCatalogItems(sizing, protectionsList) {
    const list = Array.isArray(protectionsList) ? protectionsList : [];
    if (!list.length) return [];
    const seen = new Set();
    const matched = [];
    const pushItem = (role, item, note) => {
      if (!item || seen.has(item.id)) return;
      seen.add(item.id);
      matched.push({ role, item, note });
    };

    const byId = new Map(list.map((p) => [p.id, p]));
    const voc = sizing.inputs.vocColdV;
    const strings = sizing.inputs.stringsPerMppt;
    const is3F = sizing.inputs.phase !== "1f_220";
    const reqBreaker = sizing.acBreaker.recommendedA || sizing.acBreaker.minAcBreakerA;

    // 1. String Box CC (up to 1040V CC)
    if (voc <= 1040) {
      const sb = strings >= 2 ? (byId.get("mat-stringbox-dps") || byId.get("prot-clamper-sb-1e1s")) : (byId.get("prot-clamper-sb-1e1s") || byId.get("mat-stringbox-dps"));
      if (sb) pushItem("String Box CC", sb, "Compatível com " + Math.round(voc) + " V CC");
    }

    // 2. DPS CC
    if (sizing.dpsDc.recommendedUcV != null && sizing.dpsDc.recommendedUcV <= 1040) {
      const dpsCc = byId.get("prot-clamper-dps-cc-1000v") || byId.get("prot-weg-spw02-cc");
      if (dpsCc) pushItem("DPS CC Classe II", dpsCc, "Uc 1000V CC · 40 kA");
      const dpsT1 = byId.get("prot-phoenix-dps-t1t2");
      if (dpsT1) pushItem("DPS CC Classe I+II (SPDA)", dpsT1, "Indicado se houver para-raios (NBR 5419)");
    }

    // 3. Fusível gPV
    if (voc <= 1000) {
      const fuse = byId.get("prot-eti-fusivel-gpv");
      if (fuse) {
        const fuseNote = sizing.fuseGpv.fuseRequired
          ? "Obrigatório (" + strings + " strings/MPPT) — selecionar cartucho " + (sizing.fuseGpv.recommendedA ? sizing.fuseGpv.recommendedA + " A" : "> 32 A")
          : "Opcional para " + strings + " string(s) conforme I_rev_max";
        pushItem("Fusível gPV", fuse, fuseNote);
      }
    }

    // 4. Seccionadora CC
    if (voc <= 1200) {
      const sw = voc <= 1000 ? (byId.get("prot-abb-otdc32") || byId.get("prot-abb-s804pv")) : byId.get("prot-abb-s804pv");
      if (sw) {
        const swNote = sizing.dcSwitch.minDcSwitchA <= 32
          ? "Atende " + sizing.dcSwitch.minDcSwitchA + " A / " + Math.round(voc) + " V CC"
          : "Ref. catálogo 32 A (para " + sizing.dcSwitch.minDcSwitchA + " A, usar seccionadora " + (sizing.dcSwitch.recommendedA ? sizing.dcSwitch.recommendedA + " A" : "> 125 A") + ")";
        pushItem("Seccionadora CC", sw, swNote);
      }
    }

    // 5. Disjuntor CA
    let acBreakerItem = null;
    if (is3F) {
      acBreakerItem = byId.get("prot-siemens-5sy-63a");
    } else if (reqBreaker <= 32) {
      acBreakerItem = byId.get("prot-weg-mdw-c32") || byId.get("prot-schneider-ic60n-40a");
    } else {
      acBreakerItem = byId.get("prot-schneider-ic60n-40a") || byId.get("prot-weg-mdw-c32");
    }
    if (acBreakerItem) {
      const cap = acBreakerItem.id.includes("63a") ? 63 : acBreakerItem.id.includes("40a") ? 40 : 32;
      const bNote = cap >= reqBreaker
        ? "Compatível (" + sizing.acBreaker.poles + " · " + sizing.acBreaker.ratingLabel + ")"
        : "Ref. catálogo " + cap + " A (projeto exige " + sizing.acBreaker.ratingLabel + ")";
      pushItem("Disjuntor CA", acBreakerItem, bNote);
    }

    // 6. DPS CA + IDR Tipo A
    const dpsCa = byId.get("prot-clamper-dps-ca-275v");
    if (dpsCa) pushItem("DPS CA Classe II", dpsCa, "Usar " + sizing.dpsAc.poles + " · " + sizing.dpsAc.ucLabel);
    const idr = byId.get("prot-schneider-idr-tipoa");
    if (idr) pushItem("IDR Tipo A 30 mA", idr, "Proteção diferencial complementar (NBR 5410)");

    return matched;
  }

  function calculateProtectionSizing(params) {
    const p = params && typeof params === "object" ? params : {};
    const vocColdV = Number(p.vocColdV);
    const iscA = Number(p.iscA);
    const rawStrings = p.stringsPerMppt === undefined || p.stringsPerMppt === null || p.stringsPerMppt === "" ? 1 : Number(p.stringsPerMppt);
    const acPowerKw = p.acPowerKw === undefined || p.acPowerKw === null || p.acPowerKw === "" ? 5 : Number(p.acPowerKw);
    const phaseKey = PHASE_CONFIGS[p.phase] ? p.phase : "1f_220";
    const phaseCfg = PHASE_CONFIGS[phaseKey];
    const rawAcV = p.acVoltageV === undefined || p.acVoltageV === null || p.acVoltageV === "" ? phaseCfg.defaultV : Number(p.acVoltageV);
    const rawPf = p.powerFactor === undefined || p.powerFactor === null || p.powerFactor === "" ? 0.98 : Number(p.powerFactor);

    if (
      !Number.isFinite(vocColdV) || vocColdV <= 0 ||
      !Number.isFinite(iscA) || iscA <= 0 ||
      !Number.isFinite(rawStrings) || rawStrings < 1 ||
      !Number.isFinite(acPowerKw) || acPowerKw <= 0 ||
      !Number.isFinite(rawAcV) || rawAcV <= 0 ||
      !Number.isFinite(rawPf) || rawPf <= 0
    ) {
      return {
        valid: false,
        error: "Informe valores numéricos positivos válidos para Voc frio (V), Isc (A), nº de strings e potência CA (kW).",
        warnings: [],
        matchedItems: []
      };
    }

    const stringsPerMppt = Math.max(1, Math.round(rawStrings));
    const powerFactor = Math.min(1, Math.max(0.5, rawPf));
    const acVoltageV = rawAcV;
    const warnings = [];

    if (vocColdV > 1500) {
      warnings.push("Voc frio acima de 1500 V CC excede o limite normativo de módulos/inversores FV (ABNT NBR 16690). Reduza o nº de módulos por string.");
    }

    // 1. Fusível gPV (ABNT NBR 16690)
    const minFuseA = round2(1.56 * iscA);
    const fuseStd = pickStandardRating(minFuseA, [10, 12, 15, 16, 20, 25, 30, 32]);
    const fuseVoltageV = vocColdV > 1000 ? 1500 : 1000;
    const fuseRequired = stringsPerMppt >= 3;
    const fuseGpv = {
      minFuseA,
      recommendedA: fuseStd,
      customRating: fuseStd === null,
      ratingLabel: fuseStd !== null ? fuseStd + " A gPV" : "> 32 A (fusível NH gPV)",
      voltageV: fuseVoltageV,
      fuseRequired,
      statusLabel: fuseRequired
        ? "Obrigatório (≥ 3 strings em paralelo/MPPT)"
        : "Opcional / verificar I_rev_max do módulo (1–2 strings)",
      norm: "ABNT NBR 16690 / IEC 60269-6"
    };
    if (fuseStd === null) {
      warnings.push("Corrente mínima do fusível gPV (" + minFuseA + " A) excede cartucho 10×38 mm (32 A). Especificar porta-fusível NH gPV.");
    }

    // 2. DPS CC (ABNT NBR 16690 / IEC 61643-31)
    const minDpsDcV = round2(1.15 * vocColdV);
    const dpsDcUcV = pickStandardRating(minDpsDcV, [600, 1000, 1040, 1500]);
    const dpsDc = {
      minDpsDcV,
      recommendedUcV: dpsDcUcV,
      exceeds1500V: dpsDcUcV === null,
      ucLabel: dpsDcUcV !== null ? dpsDcUcV + " V CC" : "> 1500 V CC (acima do limite comercial)",
      recommendedClass: "Classe II (In ≥ 20 kA · Imax ≥ 40 kA) ou Classe I+II com SPDA",
      norm: "ABNT NBR 16690 / IEC 61643-31"
    };
    if (dpsDcUcV === null) {
      warnings.push("Tensão mínima do DPS CC (" + minDpsDcV + " V CC) ultrapassa 1500 V CC comerciais.");
    }

    // 3. Seccionadora CC (DC-21B)
    const minDcSwitchA = round2(1.25 * iscA * stringsPerMppt);
    const dcSwitchStd = pickStandardRating(minDcSwitchA, [16, 25, 32, 40, 50, 63, 80, 100, 125]);
    const dcSwitch = {
      minDcSwitchA,
      recommendedA: dcSwitchStd,
      customRating: dcSwitchStd === null,
      ratingLabel: dcSwitchStd !== null ? dcSwitchStd + " A DC-21B" : "> 125 A (seccionadora industrial DC-21B)",
      voltageV: fuseVoltageV,
      norm: "ABNT NBR 16690 / IEC 60947-3"
    };

    // 4. Disjuntor CA (ABNT NBR 5410)
    const acCurrentA = round2((acPowerKw * 1000) / (acVoltageV * phaseCfg.factor * powerFactor));
    const minAcBreakerA = round2(1.25 * acCurrentA);
    const acBreakerStd = pickStandardRating(minAcBreakerA, [10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400]);
    const acBreaker = {
      acCurrentA,
      minAcBreakerA,
      recommendedA: acBreakerStd,
      customRating: acBreakerStd === null,
      poles: phaseCfg.breakerPoles,
      curve: "Curva C",
      ratingLabel: acBreakerStd !== null ? acBreakerStd + " A " + phaseCfg.breakerPoles + " Curva C" : "> 400 A (Disjuntor Caixa Moldada)",
      norm: "ABNT NBR 5410 / NBR NM 60898"
    };

    // 5. DPS CA (ABNT NBR 5410)
    const dpsAc = {
      ucLabel: phaseCfg.dpsUc,
      poles: phaseCfg.dpsPoles,
      recommendedClass: "Classe II (20–45 kA)",
      norm: "ABNT NBR 5410 / IEC 61643-11"
    };

    const result = {
      valid: true,
      inputs: {
        vocColdV: round2(vocColdV),
        iscA: round2(iscA),
        stringsPerMppt,
        acPowerKw: round2(acPowerKw),
        phase: phaseKey,
        phaseLabel: phaseCfg.label,
        acVoltageV: round2(acVoltageV),
        powerFactor: round2(powerFactor)
      },
      fuseGpv,
      dpsDc,
      dcSwitch,
      acBreaker,
      dpsAc,
      warnings,
      matchedItems: []
    };

    const protectionsList = Array.isArray(p.protections)
      ? p.protections
      : (typeof window !== "undefined" && window.RenewHubCatalog && Array.isArray(window.RenewHubCatalog.protections)
        ? getCatalog().protections
        : []);
    result.matchedItems = matchProtectionCatalogItems(result, protectionsList);

    return result;
  }

  function initProtectionCalculator(catalog) {
    const root = document.getElementById("protection-calc");
    if (!root) return;

    const vocInput = document.getElementById("pc-voc");
    const iscInput = document.getElementById("pc-isc");
    const stringsInput = document.getElementById("pc-strings");
    const kwInput = document.getElementById("pc-kw");
    const phaseSelect = document.getElementById("pc-phase");
    const pfInput = document.getElementById("pc-pf");
    const outputEl = document.getElementById("pc-results");
    const warningsEl = document.getElementById("pc-warnings");
    const matchesEl = document.getElementById("pc-matches");
    const presetBtns = Array.from(root.querySelectorAll("[data-pc-preset]"));

    const PRESETS = {
      residencial: { voc: 500, isc: 13.9, strings: 2, kw: 5, phase: "1f_220", pf: 0.98 },
      comercial: { voc: 850, isc: 15.0, strings: 3, kw: 15, phase: "3f_220", pf: 0.98 },
      usina: { voc: 1300, isc: 18.5, strings: 4, kw: 75, phase: "3f_380", pf: 0.98 }
    };

    function render() {
      const res = calculateProtectionSizing({
        vocColdV: vocInput ? vocInput.value : 500,
        iscA: iscInput ? iscInput.value : 13.9,
        stringsPerMppt: stringsInput ? stringsInput.value : 2,
        acPowerKw: kwInput ? kwInput.value : 5,
        phase: phaseSelect ? phaseSelect.value : "1f_220",
        powerFactor: pfInput ? pfInput.value : 0.98,
        protections: catalog ? catalog.protections : []
      });

      if (!res.valid) {
        if (outputEl) {
          outputEl.innerHTML = '<div class="pc-error" role="alert">' + esc(res.error) + "</div>";
        }
        if (warningsEl) {
          warningsEl.innerHTML = "";
          warningsEl.classList.add("hidden");
        }
        if (matchesEl) matchesEl.innerHTML = "";
        return;
      }

      if (outputEl) {
        const fuseBadge = res.fuseGpv.fuseRequired
          ? '<span class="pc-badge pc-badge-warn">Obrigatório</span>'
          : '<span class="pc-badge pc-badge-ok">Opcional (1–2 strings)</span>';

        outputEl.innerHTML =
          '<div class="pc-kpi-grid">' +
            '<article class="pc-kpi">' +
              '<div class="pc-kpi-head"><span class="pc-kpi-label">Fusível gPV (CC)</span>' + fuseBadge + '</div>' +
              '<strong class="pc-kpi-val">' + esc(res.fuseGpv.ratingLabel) + ' · ' + res.fuseGpv.voltageV + ' V CC</strong>' +
              '<p class="pc-kpi-meta">Mín. 1,56×Isc = ' + res.fuseGpv.minFuseA.toLocaleString("pt-BR") + ' A · ' + esc(res.fuseGpv.norm) + '</p>' +
            '</article>' +
            '<article class="pc-kpi">' +
              '<div class="pc-kpi-head"><span class="pc-kpi-label">DPS CC (Surtos FV)</span><span class="pc-badge">Classe II</span></div>' +
              '<strong class="pc-kpi-val">' + esc(res.dpsDc.ucLabel) + '</strong>' +
              '<p class="pc-kpi-meta">Mín. 1,15×Voc = ' + res.dpsDc.minDpsDcV.toLocaleString("pt-BR") + ' V · ' + esc(res.dpsDc.recommendedClass) + '</p>' +
            '</article>' +
            '<article class="pc-kpi">' +
              '<div class="pc-kpi-head"><span class="pc-kpi-label">Seccionadora CC</span><span class="pc-badge">DC-21B</span></div>' +
              '<strong class="pc-kpi-val">' + esc(res.dcSwitch.ratingLabel) + ' · ' + res.dcSwitch.voltageV + ' V CC</strong>' +
              '<p class="pc-kpi-meta">Mín. 1,25×Isc×N = ' + res.dcSwitch.minDcSwitchA.toLocaleString("pt-BR") + ' A (' + res.inputs.stringsPerMppt + ' string' + (res.inputs.stringsPerMppt > 1 ? 's' : '') + ')</p>' +
            '</article>' +
            '<article class="pc-kpi pc-kpi-em">' +
              '<div class="pc-kpi-head"><span class="pc-kpi-label">Disjuntor CA</span><span class="pc-badge pc-badge-ok">' + esc(res.acBreaker.poles) + '</span></div>' +
              '<strong class="pc-kpi-val">' + esc(res.acBreaker.ratingLabel) + '</strong>' +
              '<p class="pc-kpi-meta">I_CA = ' + res.acBreaker.acCurrentA.toLocaleString("pt-BR") + ' A · 1,25×I = ' + res.acBreaker.minAcBreakerA.toLocaleString("pt-BR") + ' A (' + esc(res.inputs.phaseLabel) + ')</p>' +
            '</article>' +
            '<article class="pc-kpi pc-kpi-em">' +
              '<div class="pc-kpi-head"><span class="pc-kpi-label">DPS CA (QGD)</span><span class="pc-badge pc-badge-ok">' + esc(res.dpsAc.poles) + '</span></div>' +
              '<strong class="pc-kpi-val">' + esc(res.dpsAc.ucLabel) + '</strong>' +
              '<p class="pc-kpi-meta">' + esc(res.dpsAc.recommendedClass) + ' · ' + esc(res.dpsAc.norm) + '</p>' +
            '</article>' +
          '</div>';
      }

      if (warningsEl) {
        if (res.warnings.length) {
          warningsEl.innerHTML = res.warnings.map((w) => "<li>" + esc(w) + "</li>").join("");
          warningsEl.classList.remove("hidden");
        } else {
          warningsEl.innerHTML = "";
          warningsEl.classList.add("hidden");
        }
      }

      if (matchesEl) {
        if (!res.matchedItems.length) {
          matchesEl.innerHTML = '<p class="pc-empty">Nenhum item de proteção compatível encontrado para essa faixa de tensão no catálogo atual.</p>';
        } else {
          matchesEl.innerHTML = res.matchedItems.map((m) => {
            const it = m.item;
            return (
              '<article class="pc-match-card">' +
                '<div class="pc-match-top">' +
                  '<span class="pc-match-role">' + esc(m.role) + '</span>' +
                  '<span class="pc-match-price">' + esc(fmtBrl(it.priceBrl)) + '</span>' +
                '</div>' +
                '<h4 class="pc-match-name">' + esc(it.name) + '</h4>' +
                '<p class="pc-match-note">' + esc(m.note) + '</p>' +
                '<div class="pc-match-actions">' +
                  '<button type="button" class="btn btn-secondary btn-sm" data-view-spec="' + esc(it.id) + '">Ficha</button>' +
                  '<button type="button" class="btn btn-primary btn-sm" data-use-kit="' + esc(it.id) + '">Usar no Simulador</button>' +
                '</div>' +
              '</article>'
            );
          }).join("");
        }
      }
    }

    [vocInput, iscInput, stringsInput, kwInput, phaseSelect, pfInput].forEach((el) => {
      if (!el) return;
      el.addEventListener("input", render);
      el.addEventListener("change", render);
    });

    presetBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-pc-preset");
        const pr = PRESETS[key];
        if (!pr) return;
        presetBtns.forEach((b) => b.classList.toggle("active", b === btn));
        if (vocInput) vocInput.value = String(pr.voc);
        if (iscInput) iscInput.value = String(pr.isc);
        if (stringsInput) stringsInput.value = String(pr.strings);
        if (kwInput) kwInput.value = String(pr.kw);
        if (phaseSelect) phaseSelect.value = pr.phase;
        if (pfInput) pfInput.value = String(pr.pf);
        render();
      });
    });

    render();
  }

  // ==========================================================
  // Instant Global Catalog Search (all 8 canonical categories)
  // ==========================================================
  const CANONICAL_CATEGORIES = [
    "panels",
    "turbines",
    "cables",
    "inverters",
    "batteries",
    "structures",
    "protections",
    "accessories"
  ];

  const CATEGORY_PAGE_MAP = {
    panels: "placas-solares.html",
    turbines: "geradores-eolicos.html",
    cables: "fios-cabos.html",
    inverters: "inversores.html",
    batteries: "baterias.html",
    structures: "estruturas.html",
    protections: "estruturas-protecoes.html",
    accessories: "materiais.html"
  };

  function normalizeSearchText(str) {
    return String(str ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function buildItemMainSpec(item, group) {
    if (group === "panels") {
      const w = item.watts || item.powerW;
      return [w ? w + " Wp" : null, item.efficiency ? item.efficiency + "%" : null, item.technology || item._subtype].filter(Boolean).join(" · ");
    }
    if (group === "turbines") {
      const kw = item.ratedKw || item.powerKw;
      return [kw ? kw + " kW" : null, item.rotorM ? "Rotor " + item.rotorM + " m" : null, item.cutInMs ? "Cut-in " + item.cutInMs + " m/s" : null].filter(Boolean).join(" · ");
    }
    if (group === "cables") {
      const mm = item.gaugeMm2 || item.sectionMm2;
      return [mm ? mm + " mm²" : null, item.maxCurrentA ? item.maxCurrentA + " A" : null, item.norm || item.standards].filter(Boolean).join(" · ");
    }
    if (group === "inverters") {
      const kw = item.ratedKw || item.powerKw;
      return [kw ? kw + " kW" : null, item.efficiency ? item.efficiency + "%" : null, item.mpptMinV && item.mpptMaxV ? "MPPT " + item.mpptMinV + "–" + item.mpptMaxV + "V" : null].filter(Boolean).join(" · ");
    }
    if (group === "batteries") {
      return [item.capacityKwh ? item.capacityKwh + " kWh" : null, item.voltageV ? item.voltageV + " V" : null, item.cycles ? item.cycles + " ciclos" : null].filter(Boolean).join(" · ");
    }
    return [item.norm || item.standards || null, item.specs ? String(item.specs).slice(0, 72) : null].filter(Boolean).join(" · ") || "Especificação técnica";
  }

  function searchCatalogGlobal(query, options) {
    const opts = options && typeof options === "object" ? options : {};
    const category = opts.category && opts.category !== "all" && CANONICAL_CATEGORIES.includes(opts.category) ? opts.category : "all";
    const rawLimit = opts.limit === undefined || opts.limit === null ? 24 : Number(opts.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(200, Math.floor(rawLimit)) : 24;
    const catalog = opts.catalog && typeof opts.catalog === "object" ? opts.catalog : getCatalog();

    const seen = new Set();
    const allItems = [];
    CANONICAL_CATEGORIES.forEach((grp) => {
      const arr = Array.isArray(catalog[grp]) ? catalog[grp] : [];
      arr.forEach((raw) => {
        if (!raw || !raw.id || seen.has(raw.id)) return;
        seen.add(raw.id);
        const item = raw._group ? raw : normalizeItem(raw, grp);
        const meta = GROUP_META[grp] || { label: grp, accent: "cyan" };
        allItems.push({
          item,
          category: grp,
          categoryLabel: meta.label,
          accent: meta.accent,
          pageUrl: CATEGORY_PAGE_MAP[grp] || "biblioteca.html",
          mainSpec: buildItemMainSpec(item, grp)
        });
      });
    });

    const pool = category === "all" ? allItems : allItems.filter((e) => e.category === category);
    const normQuery = normalizeSearchText(query);
    if (!normQuery) {
      return {
        query: "",
        category,
        totalMatches: pool.length,
        totalCatalog: allItems.length,
        items: pool.slice(0, limit)
      };
    }

    const tokens = normQuery.split(/\s+/).filter(Boolean);
    const scored = [];
    pool.forEach((entry) => {
      const it = entry.item;
      const watts = it.watts || it.powerW || "";
      const kw = it.ratedKw || it.powerKw || "";
      const kwh = it.capacityKwh || "";
      const mm2 = it.gaugeMm2 || it.sectionMm2 || "";
      const haystack = normalizeSearchText([
        it.id,
        it.name,
        it.brand,
        it.manufacturer,
        it.model,
        entry.category,
        entry.categoryLabel,
        it.category,
        it._subtype,
        it.subtype,
        it.type,
        it.technology,
        it.tech,
        it.standards,
        it.norm,
        watts,
        watts ? watts + "w" : "",
        watts ? watts + "wp" : "",
        kw,
        kw ? kw + "kw" : "",
        kwh,
        kwh ? kwh + "kwh" : "",
        mm2,
        mm2 ? mm2 + "mm2" : "",
        mm2 ? mm2 + "mm" : "",
        it.specs,
        it.description,
        it.useCase
      ].filter(Boolean).join(" "));

      for (let i = 0; i < tokens.length; i++) {
        if (!haystack.includes(tokens[i])) return;
      }

      const nameNorm = normalizeSearchText(it.name);
      const brandNorm = normalizeSearchText(it.brand || it.manufacturer || "");
      let score = 1;
      if (nameNorm.includes(normQuery)) score += 6;
      if (brandNorm && tokens.some((t) => brandNorm.includes(t))) score += 3;
      if (nameNorm.startsWith(tokens[0])) score += 2;
      scored.push({ entry, score });
    });

    scored.sort((a, b) => b.score - a.score || String(a.entry.item.name).localeCompare(String(b.entry.item.name), "pt-BR"));
    return {
      query: String(query ?? "").trim(),
      category,
      totalMatches: scored.length,
      totalCatalog: allItems.length,
      items: scored.slice(0, limit).map((s) => s.entry)
    };
  }

  function initGlobalCatalogSearch(catalog) {
    const input = document.getElementById("global-catalog-search");
    const resultsEl = document.getElementById("global-search-results");
    const statusEl = document.getElementById("global-search-status");
    const clearBtn = document.getElementById("global-search-clear");
    if (!input || !resultsEl || !statusEl) return;

    const catBtns = Array.from(document.querySelectorAll("[data-global-cat]"));
    const chipBtns = Array.from(document.querySelectorAll("[data-global-chip]"));
    let activeCategory = "all";

    function render() {
      const q = input.value || "";
      const hasQuery = q.trim().length > 0;
      if (clearBtn) clearBtn.classList.toggle("hidden", !hasQuery);

      const res = searchCatalogGlobal(q, { category: activeCategory, limit: 24, catalog });

      if (!hasQuery && activeCategory === "all") {
        statusEl.textContent = "Pronto para buscar nos " + res.totalCatalog + " equipamentos técnicos (8 categorias).";
        resultsEl.innerHTML = "";
        resultsEl.classList.add("hidden");
        return;
      }

      resultsEl.classList.remove("hidden");
      if (res.totalMatches === 0) {
        statusEl.textContent = "Nenhum equipamento encontrado para \"" + q.trim() + "\".";
        resultsEl.innerHTML = '<div class="gs-empty">Nenhum item encontrado. Tente outro termo (ex: TOPCon, Deye, eólica, NBR 16612, LiFePO4, Clamper).</div>';
        return;
      }

      const shown = res.items.length;
      statusEl.textContent = res.totalMatches === 1
        ? "1 equipamento encontrado (de " + res.totalCatalog + ")."
        : (res.totalMatches > shown
          ? "Mostrando " + shown + " de " + res.totalMatches + " equipamentos encontrados (catálogo total: " + res.totalCatalog + ")."
          : res.totalMatches + " equipamentos encontrados (de " + res.totalCatalog + ").");

      resultsEl.innerHTML = res.items.map((entry) => {
        const it = entry.item;
        const price = it.pricePerMBrl != null ? fmtBrl(it.pricePerMBrl, "/m") : fmtBrl(it.priceBrl);
        const badgeCls = entry.accent === "emerald" ? "gs-cat-badge gs-cat-em" : "gs-cat-badge";
        return (
          '<article class="gs-row">' +
            '<div class="gs-row-main">' +
              '<div class="gs-row-top">' +
                '<span class="' + badgeCls + '">' + esc(entry.categoryLabel) + '</span>' +
                (it.brand ? '<span class="gs-brand">' + esc(it.brand) + '</span>' : '') +
                '<span class="gs-price">' + esc(price) + '</span>' +
              '</div>' +
              '<h3 class="gs-name">' + esc(it.name) + '</h3>' +
              '<p class="gs-spec">' + esc(entry.mainSpec) + '</p>' +
            '</div>' +
            '<div class="gs-row-actions">' +
              '<button type="button" class="btn btn-secondary btn-sm" data-view-spec="' + esc(it.id) + '">Ficha técnica</button>' +
              '<a class="btn btn-ghost btn-sm" href="' + esc(entry.pageUrl) + '">Abrir categoria</a>' +
              '<button type="button" class="btn btn-primary btn-sm" data-use-kit="' + esc(it.id) + '">Usar no Simulador</button>' +
            '</div>' +
          '</article>'
        );
      }).join("");
    }

    input.addEventListener("input", render);
    input.addEventListener("search", render);

    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        input.value = "";
        input.focus();
        render();
      });
    }

    catBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCategory = btn.getAttribute("data-global-cat") || "all";
        catBtns.forEach((b) => {
          const isAct = b === btn;
          b.classList.toggle("active", isAct);
          b.setAttribute("aria-pressed", isAct ? "true" : "false");
        });
        render();
      });
    });

    chipBtns.forEach((chip) => {
      chip.addEventListener("click", () => {
        input.value = chip.getAttribute("data-global-chip") || "";
        input.focus();
        render();
      });
    });

    render();
  }


  function calculatePanelRealPerformance(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const warnings = [];
    const round = (n, d) => (n == null || !Number.isFinite(n) ? 0 : Number(n.toFixed(d)));

    let panel = null;
    if (o.panel && typeof o.panel === "object") {
      panel = o.panel;
    } else if (typeof o.panel === "string" || typeof o.panelId === "string") {
      const targetId = typeof o.panel === "string" ? o.panel : o.panelId;
      const list = typeof window !== "undefined" && window.RenewHubCatalog && Array.isArray(window.RenewHubCatalog.panels)
        ? window.RenewHubCatalog.panels
        : [];
      panel = list.find((p) => p && p.id === targetId) || null;
    }

    if (!panel) {
      return {
        ok: false,
        panelId: null,
        panelName: "—",
        isBifacial: false,
        powerW: 0,
        tCellC: 0,
        thermalDeltaPct: 0,
        bifacialGainPct: 0,
        realFieldWp: 0,
        effectivePrPct: 0,
        kwhPerKwpYear: 0,
        moduleAnnualKwhYear1: 0,
        retention25Pct: 0,
        pYear25W: 0,
        realFieldWpYear25: 0,
        moduleAnnualKwhYear25: 0,
        warnings: ["Módulo fotovoltaico não encontrado no catálogo."]
      };
    }

    const rawGhi = toFiniteNum(o.ghiKwhM2Day);
    let ghiKwhM2Day = 5.4;
    if (rawGhi == null || rawGhi <= 0) {
      if (o.ghiKwhM2Day !== undefined) warnings.push("GHI inválido; adotado padrão de 5,4 kWh/m²·dia.");
    } else {
      ghiKwhM2Day = Math.min(10, rawGhi);
      if (rawGhi > 10) warnings.push("GHI limitado ao teto físico de 10,0 kWh/m²·dia.");
    }

    const rawTamb = toFiniteNum(o.tAmbC);
    let tAmbC = 30;
    if (rawTamb == null) {
      if (o.tAmbC !== undefined) warnings.push("Temperatura ambiente inválida; adotado 30 °C.");
    } else {
      tAmbC = Math.max(-40, Math.min(70, rawTamb));
      if (rawTamb < -40 || rawTamb > 70) warnings.push("Temperatura ambiente ajustada para a faixa [-40, 70] °C.");
    }

    const rawWind = toFiniteNum(o.windMs);
    let windMs = 1.5;
    if (rawWind == null) {
      if (o.windMs !== undefined) warnings.push("Velocidade do vento inválida; adotado 1,5 m/s.");
    } else if (rawWind < 0) {
      windMs = 0;
      warnings.push("Velocidade do vento negativa ajustada para 0 m/s.");
    } else {
      windMs = Math.min(30, rawWind);
    }

    const rawAlbedo = toFiniteNum(o.albedo);
    let albedo = 0.25;
    if (rawAlbedo == null) {
      if (o.albedo !== undefined) warnings.push("Albedo inválido; adotado 0,25.");
    } else {
      albedo = Math.max(0.05, Math.min(0.85, rawAlbedo));
      if (rawAlbedo < 0.05 || rawAlbedo > 0.85) warnings.push("Albedo limitado à faixa física [0,05; 0,85].");
    }

    const rawIrrad = toFiniteNum(o.irradianceWm2);
    let irradianceWm2 = 1000;
    if (rawIrrad == null || rawIrrad <= 0) {
      if (o.irradianceWm2 !== undefined) warnings.push("Irradiância inválida; adotado 1000 W/m².");
    } else {
      irradianceWm2 = Math.max(50, Math.min(1500, rawIrrad));
    }

    const rawLoss = toFiniteNum(o.systemLossPct);
    const systemLossPct = rawLoss != null && rawLoss >= 0 && rawLoss < 80 ? rawLoss : 14.08;

    const faiman = calculatePanelFaimanDerating(panel, { tAmbC, irradianceWm2, windMs, years: 25 });
    const powerW = faiman.powerW != null && faiman.powerW > 0 ? faiman.powerW : 0;
    if (powerW <= 0) {
      return {
        ok: false,
        panelId: panel.id || null,
        panelName: panel.name || "—",
        isBifacial: false,
        powerW: 0,
        tCellC: faiman.tCellC ?? 25,
        thermalDeltaPct: 0,
        bifacialGainPct: 0,
        realFieldWp: 0,
        effectivePrPct: 0,
        kwhPerKwpYear: 0,
        moduleAnnualKwhYear1: 0,
        retention25Pct: 0,
        pYear25W: 0,
        realFieldWpYear25: 0,
        moduleAnnualKwhYear25: 0,
        warnings: ["Potência nominal (Wp) ausente ou inválida no módulo selecionado."]
      };
    }

    const tCellC = faiman.tCellC != null ? faiman.tCellC : round(tAmbC + irradianceWm2 / (25.0 + 6.84 * windMs), 2);
    const thermalDeltaPct = faiman.deltaPct != null ? faiman.deltaPct : 0;
    const pThermalW = faiman.realPowerW != null ? faiman.realPowerW : round(powerW * Math.max(0, 1 + thermalDeltaPct / 100), 1);

    const textMeta = [panel.subtype, panel.technology, panel.name, panel.specs].filter(Boolean).join(" ");
    const explicitBif = toFiniteNum(panel.bifaciality);
    const isBifacial = Boolean(panel.bifacial) || (explicitBif != null && explicitBif > 0) || /bifacial/i.test(textMeta);

    let bifacialityFactor = 0.75;
    if (explicitBif != null && explicitBif > 0) {
      bifacialityFactor = explicitBif > 1 ? explicitBif / 100 : explicitBif;
      bifacialityFactor = Math.max(0.5, Math.min(0.95, bifacialityFactor));
    } else if (isBifacial) {
      const m = String(panel.specs || "").match(/bifacial\s*(\d{2})\s*%/i);
      if (m) {
        const parsed = Number(m[1]) / 100;
        if (Number.isFinite(parsed) && parsed >= 0.5 && parsed <= 0.95) bifacialityFactor = parsed;
      }
    }

    const bifacialGainPct = isBifacial ? round(Math.min(25, albedo * bifacialityFactor * 30), 2) : 0;
    const realFieldWp = round(pThermalW * (1 + bifacialGainPct / 100), 1);

    const nonThermalPR = 1 - systemLossPct / 100;
    const effectivePR = Math.min(0.95, Math.max(0.50, nonThermalPR * (realFieldWp / powerW)));
    const effectivePrPct = round(effectivePR * 100, 1);

    const kwhPerKwpYear = round(ghiKwhM2Day * 365 * effectivePR, 0);
    const moduleAnnualKwhYear1 = round((powerW / 1000) * kwhPerKwpYear, 1);

    const retention25Pct = faiman.retentionPct != null ? faiman.retentionPct : 85;
    if (faiman.retentionPct == null) warnings.push("Degradação anual não informada; adotada retenção de referência de 85% em 25 anos.");

    const pYear25W = faiman.powerAtYearsW != null ? faiman.powerAtYearsW : round(powerW * (retention25Pct / 100), 1);
    const realFieldWpYear25 = round(realFieldWp * (retention25Pct / 100), 1);
    const moduleAnnualKwhYear25 = round(moduleAnnualKwhYear1 * (retention25Pct / 100), 1);

    if (tCellC >= 65) warnings.push("Temperatura de célula elevada (≥ 65 °C): priorize módulos N-Type (TOPCon/HJT) e boa ventilação traseira.");

    return {
      ok: true,
      panelId: panel.id || null,
      panelName: panel.name || "Módulo FV",
      isBifacial,
      powerW,
      tCellC,
      thermalDeltaPct,
      bifacialGainPct,
      realFieldWp,
      effectivePrPct,
      kwhPerKwpYear,
      moduleAnnualKwhYear1,
      retention25Pct,
      pYear25W,
      realFieldWpYear25,
      moduleAnnualKwhYear25,
      warnings
    };
  }

  function initPanelPerformanceCalculator(catalog) {
    const root = document.querySelector("[data-panel-perf-calc]");
    if (!root) return;

    const form = root.querySelector("#panel-perf-form");
    const panelSelect = root.querySelector("#pp-panel");
    const ghiInput = root.querySelector("#pp-ghi");
    const tambInput = root.querySelector("#pp-tamb");
    const windInput = root.querySelector("#pp-wind");
    const albedoInput = root.querySelector("#pp-albedo");

    const statusEl = root.querySelector("[data-pp-status]");
    const tcellEl = root.querySelector("[data-pp-tcell]");
    const realWpEl = root.querySelector("[data-pp-realwp]");
    const yieldEl = root.querySelector("[data-pp-yield]");
    const y25El = root.querySelector("[data-pp-y25]");
    const tbodyEl = root.querySelector("[data-pp-table-body]");
    const noteEl = root.querySelector("[data-pp-note]");
    const warningsEl = root.querySelector("[data-pp-warnings]");
    const specBtn = root.querySelector("[data-pp-spec]");
    const simBtn = root.querySelector("[data-pp-sim]");

    const panels = Array.isArray(catalog && catalog.panels) ? catalog.panels : [];
    if (!panels.length || !panelSelect) return;

    panelSelect.innerHTML = panels.map((p) => {
      const tag = /bifacial/i.test([p.subtype, p.name, p.specs].join(" ")) ? " · Bifacial" : "";
      return `<option value="${esc(p.id)}">${esc(p.name)} (${esc(p.watts ?? p.powerW)} Wp${tag})</option>`;
    }).join("");

    const fmtNum = (n, d = 1) => Number(n).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
    const fmtSign = (n, d = 1) => (n > 0 ? "+" : "") + fmtNum(n, d);

    let currentPanel = panels[0];

    function update() {
      currentPanel = panels.find((p) => p.id === panelSelect.value) || panels[0];
      const res = calculatePanelRealPerformance({
        panel: currentPanel,
        ghiKwhM2Day: ghiInput ? ghiInput.value : 5.4,
        tAmbC: tambInput ? tambInput.value : 30,
        windMs: windInput ? windInput.value : 1.5,
        albedo: albedoInput ? albedoInput.value : 0.25
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Dados inválidos";
          statusEl.className = "calc-status-badge status-warn";
        }
        return;
      }

      if (statusEl) {
        statusEl.textContent = res.isBifacial
          ? `Bifacial · +${fmtNum(res.bifacialGainPct, 1)}% ganho traseiro`
          : "Monofacial · Derating Faiman";
        statusEl.className = "calc-status-badge status-ok";
      }

      if (tcellEl) tcellEl.textContent = `${fmtNum(res.tCellC, 1)} °C`;
      if (realWpEl) realWpEl.textContent = `${fmtNum(res.realFieldWp, 1)} Wp`;
      if (yieldEl) yieldEl.textContent = `${fmtNum(res.kwhPerKwpYear, 0)} kWh/kWp·ano`;
      if (y25El) y25El.textContent = `${fmtNum(res.retention25Pct, 1)}% (${fmtNum(res.pYear25W, 0)} Wp)`;

      if (tbodyEl) {
        const netFieldPct = res.powerW > 0 ? ((res.realFieldWp - res.powerW) / res.powerW) * 100 : 0;
        tbodyEl.innerHTML = `
          <tr>
            <th scope="row">Potência do módulo</th>
            <td class="num">${fmtNum(res.powerW, 0)} Wp</td>
            <td class="num"><strong>${fmtNum(res.realFieldWp, 1)} Wp</strong></td>
            <td class="num">${fmtNum(res.realFieldWpYear25, 1)} Wp <small>(STC: ${fmtNum(res.pYear25W, 0)} Wp)</small></td>
          </tr>
          <tr>
            <th scope="row">Temperatura da célula (Tcell)</th>
            <td class="num">25,0 °C</td>
            <td class="num">${fmtNum(res.tCellC, 1)} °C</td>
            <td class="num">${fmtNum(res.tCellC, 1)} °C</td>
          </tr>
          <tr>
            <th scope="row">Derating térmico / Bifacial</th>
            <td class="num">0,0% / 0,0%</td>
            <td class="num">${fmtSign(res.thermalDeltaPct, 1)}% / ${res.isBifacial ? "+" + fmtNum(res.bifacialGainPct, 1) + "%" : "0,0%"}</td>
            <td class="num">${fmtSign(netFieldPct, 1)}% líq. × ${fmtNum(res.retention25Pct, 1)}%</td>
          </tr>
          <tr>
            <th scope="row">Geração anual por módulo</th>
            <td class="num">—</td>
            <td class="num"><strong>${fmtNum(res.moduleAnnualKwhYear1, 0)} kWh/ano</strong></td>
            <td class="num">${fmtNum(res.moduleAnnualKwhYear25, 0)} kWh/ano</td>
          </tr>
          <tr>
            <th scope="row">PR efetivo / Retenção</th>
            <td class="num">100,0%</td>
            <td class="num">${fmtNum(res.effectivePrPct, 1)}% PR</td>
            <td class="num">${fmtNum(res.retention25Pct, 1)}% retenção</td>
          </tr>
        `;
      }

      if (noteEl) {
        noteEl.textContent = `Modelo Faiman (U₀=25,0 · U₁=6,84) com perdas base PVWatts v8 (14,08%). ${res.isBifacial ? "Módulo bifacial aproveita o albedo da superfície traseira." : "Módulo monofacial (ganho bifacial = 0%)."}`;
      }

      if (warningsEl) {
        if (res.warnings.length) {
          warningsEl.innerHTML = res.warnings.map((w) => `<li>${esc(w)}</li>`).join("");
          warningsEl.classList.remove("hidden");
        } else {
          warningsEl.innerHTML = "";
          warningsEl.classList.add("hidden");
        }
      }
    }

    if (form) {
      form.addEventListener("input", update);
      form.addEventListener("change", update);
      form.addEventListener("submit", (e) => { e.preventDefault(); update(); });
    }

    root.querySelectorAll("[data-pp-ghi-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (ghiInput) ghiInput.value = btn.getAttribute("data-pp-ghi-preset") || "5.4";
        update();
      });
    });

    root.querySelectorAll("[data-pp-albedo-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (albedoInput) albedoInput.value = btn.getAttribute("data-pp-albedo-preset") || "0.25";
        update();
      });
    });

    if (specBtn) {
      specBtn.addEventListener("click", () => {
        if (currentPanel) openSpecModal(Object.assign({ _group: "panels" }, currentPanel), specBtn);
      });
    }

    if (simBtn) {
      simBtn.addEventListener("click", () => {
        if (currentPanel) saveItemToKit(Object.assign({ _group: "panels" }, currentPanel));
      });
    }

    update();
  }

  // =========================================================================
  // Shared Solar / Condomínio & Consórcio Calculator (Lei 14.300 / REN 1000)
  // =========================================================================
  const SHARED_SOLAR_AVAILABILITY_KWH = { mono: 30, bi: 50, tri: 100 };
  const SHARED_SOLAR_PHASE_LABELS = { mono: "Monofásica (30 kWh)", bi: "Bifásica (50 kWh)", tri: "Trifásica (100 kWh)" };
  const SHARED_SOLAR_FIO_B_SCHEDULE = {
    2023: 15,
    2024: 30,
    2025: 45,
    2026: 60,
    2027: 75,
    2028: 90,
    2029: 100
  };

  function getFioBTransitionPct(year) {
    const y = Math.round(Number(year));
    if (!Number.isFinite(y)) return 60;
    if (y <= 2023) return 15;
    if (y >= 2029) return 100;
    return SHARED_SOLAR_FIO_B_SCHEDULE[y] != null ? SHARED_SOLAR_FIO_B_SCHEDULE[y] : 60;
  }

  function sanitizeCsvCell(v) {
    const raw = String(v == null ? "" : v);
    const safe = /^[\t\r ]*[=+\-@]|^[\t\r]/.test(raw) ? "'" + raw : raw;
    return /[";,\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
  }

  function calculateSharedSolar(input) {
    if (!input || typeof input !== "object") {
      return { ok: false, error: "Dados de entrada inválidos." };
    }

    const generationMonthlyKwh = Number(input.generationMonthlyKwh);
    const capexTotalBrl = Number(input.capexTotalBrl);
    const tariffBrlKwh = Number(input.tariffBrlKwh);
    const fioBSharePct = input.fioBSharePct == null || input.fioBSharePct === "" ? 28 : Number(input.fioBSharePct);
    const fioBYear = input.fioBYear == null || input.fioBYear === "" ? 2026 : Number(input.fioBYear);
    const simultaneityPct = input.simultaneityPct == null || input.simultaneityPct === "" ? 20 : Number(input.simultaneityPct);
    const mode = input.mode === "consumption" ? "consumption" : "percent";
    const rawUnits = Array.isArray(input.units) ? input.units : [];

    if (!Number.isFinite(generationMonthlyKwh) || generationMonthlyKwh <= 0) {
      return { ok: false, error: "A geração mensal da usina deve ser maior que 0 kWh." };
    }
    if (!Number.isFinite(capexTotalBrl) || capexTotalBrl <= 0) {
      return { ok: false, error: "O CAPEX total deve ser maior que R$ 0." };
    }
    if (!Number.isFinite(tariffBrlKwh) || tariffBrlKwh <= 0) {
      return { ok: false, error: "A tarifa de energia deve ser maior que R$ 0/kWh." };
    }
    if (!Number.isFinite(fioBSharePct) || fioBSharePct < 0 || fioBSharePct > 100) {
      return { ok: false, error: "A parcela TUSD Fio B deve estar entre 0% e 100%." };
    }
    if (!Number.isFinite(fioBYear) || fioBYear < 2023 || fioBYear > 2050) {
      return { ok: false, error: "O ano de referência Lei 14.300 deve ser >= 2023." };
    }
    if (!Number.isFinite(simultaneityPct) || simultaneityPct < 0 || simultaneityPct > 100) {
      return { ok: false, error: "A simultaneidade deve estar entre 0% e 100%." };
    }
    if (rawUnits.length === 0) {
      return { ok: false, error: "Adicione pelo menos uma Unidade Consumidora (UC)." };
    }

    const parsedUnits = [];
    let totalConsumptionKwh = 0;
    let rawShareSum = 0;

    for (let i = 0; i < rawUnits.length; i++) {
      const u = rawUnits[i];
      if (!u || typeof u !== "object") {
        return { ok: false, error: `Unidade Consumidora #${i + 1} inválida.` };
      }
      const name = String(u.name != null && String(u.name).trim() ? u.name : `UC ${i + 1}`).trim();
      const phase = u.phase === "tri" || u.phase === "bi" || u.phase === "mono" ? u.phase : "mono";
      const monthlyConsumptionKwh = Number(u.monthlyConsumptionKwh);

      if (!Number.isFinite(monthlyConsumptionKwh) || monthlyConsumptionKwh <= 0) {
        return { ok: false, error: `Consumo mensal da unidade "${name}" deve ser maior que 0 kWh.` };
      }

      let sharePct = 0;
      if (mode === "percent") {
        sharePct = Number(u.sharePct);
        if (!Number.isFinite(sharePct) || sharePct <= 0) {
          return { ok: false, error: `Rateio da unidade "${name}" deve ser maior que 0%.` };
        }
        rawShareSum += sharePct;
      }

      totalConsumptionKwh += monthlyConsumptionKwh;
      parsedUnits.push({ name, phase, monthlyConsumptionKwh, sharePct });
    }

    if (mode === "percent" && Math.abs(rawShareSum - 100) > 0.01) {
      const formattedSum = rawShareSum.toFixed(2).replace(".", ",");
      return {
        ok: false,
        error: `A soma do rateio deve ser exatamente 100% (atual: ${formattedSum}%).`,
        totalSharePct: Number(rawShareSum.toFixed(4))
      };
    }

    const fioBTransitionPct = getFioBTransitionPct(fioBYear);
    const fioBUnitBrlKwh = tariffBrlKwh * (fioBSharePct / 100) * (fioBTransitionPct / 100);

    const unitsOut = [];
    let totalSharePct = 0;
    let totalAllocatedKwh = 0;
    let totalCompensatedKwh = 0;
    let totalSurplusKwh = 0;
    let totalFioBMonthlyBrl = 0;
    let totalBillBeforeBrl = 0;
    let totalBillAfterBrl = 0;
    let totalMonthlySavingsBrl = 0;
    let totalAnnualSavingsBrl = 0;

    for (let i = 0; i < parsedUnits.length; i++) {
      const u = parsedUnits[i];
      const sharePct = mode === "consumption"
        ? (u.monthlyConsumptionKwh / totalConsumptionKwh) * 100
        : u.sharePct;

      const availKwh = SHARED_SOLAR_AVAILABILITY_KWH[u.phase];
      const availabilityCostBrl = availKwh * tariffBrlKwh;
      const allocatedKwh = generationMonthlyKwh * (sharePct / 100);
      const compensableLimitKwh = Math.max(0, u.monthlyConsumptionKwh - availKwh);
      const compensatedKwh = Math.min(allocatedKwh, compensableLimitKwh);
      const creditSurplusKwh = Math.max(0, allocatedKwh - compensatedKwh);
      const injectedCompensatedKwh = compensatedKwh * (1 - simultaneityPct / 100);
      const fioBMonthlyBrl = injectedCompensatedKwh * fioBUnitBrlKwh;

      const billBeforeBrl = Math.max(u.monthlyConsumptionKwh, availKwh) * tariffBrlKwh;
      const remainingConsumptionKwh = Math.max(0, u.monthlyConsumptionKwh - compensatedKwh);
      const billAfterBrl = Math.max(remainingConsumptionKwh, availKwh) * tariffBrlKwh + fioBMonthlyBrl;

      const monthlySavingsBrl = Math.max(0, billBeforeBrl - billAfterBrl);
      const annualSavingsBrl = monthlySavingsBrl * 12;
      const capexShareBrl = capexTotalBrl * (sharePct / 100);
      const paybackYears = annualSavingsBrl > 0 ? capexShareBrl / annualSavingsBrl : null;

      totalSharePct += sharePct;
      totalAllocatedKwh += allocatedKwh;
      totalCompensatedKwh += compensatedKwh;
      totalSurplusKwh += creditSurplusKwh;
      totalFioBMonthlyBrl += fioBMonthlyBrl;
      totalBillBeforeBrl += billBeforeBrl;
      totalBillAfterBrl += billAfterBrl;
      totalMonthlySavingsBrl += monthlySavingsBrl;
      totalAnnualSavingsBrl += annualSavingsBrl;

      unitsOut.push({
        name: u.name,
        phase: u.phase,
        phaseLabel: SHARED_SOLAR_PHASE_LABELS[u.phase],
        availKwh,
        availabilityCostBrl,
        monthlyConsumptionKwh: u.monthlyConsumptionKwh,
        sharePct,
        allocatedKwh,
        compensableLimitKwh,
        compensatedKwh,
        creditSurplusKwh,
        injectedCompensatedKwh,
        fioBMonthlyBrl,
        billBeforeBrl,
        billAfterBrl,
        monthlySavingsBrl,
        annualSavingsBrl,
        capexShareBrl,
        paybackYears
      });
    }

    const blendedPaybackYears = totalAnnualSavingsBrl > 0 ? capexTotalBrl / totalAnnualSavingsBrl : null;

    return {
      ok: true,
      mode,
      inputs: {
        generationMonthlyKwh,
        capexTotalBrl,
        tariffBrlKwh,
        fioBSharePct,
        fioBYear: Math.round(fioBYear),
        simultaneityPct
      },
      fioBTransitionPct,
      fioBUnitBrlKwh,
      units: unitsOut,
      totals: {
        totalConsumptionKwh,
        totalSharePct,
        totalAllocatedKwh,
        totalCompensatedKwh,
        totalSurplusKwh,
        totalFioBMonthlyBrl,
        totalBillBeforeBrl,
        totalBillAfterBrl,
        totalMonthlySavingsBrl,
        totalAnnualSavingsBrl,
        capexTotalBrl,
        blendedPaybackYears
      }
    };
  }

  function buildSharedSolarCsv(result) {
    if (!result || !result.ok || !Array.isArray(result.units)) return "";
    const n2 = (v) => (Number.isFinite(v) ? v.toFixed(2).replace(".", ",") : "0,00");
    const n1 = (v) => (Number.isFinite(v) ? v.toFixed(1).replace(".", ",") : "—");
    const headers = [
      "Unidade Consumidora",
      "Fase",
      "Disponibilidade (kWh/mes)",
      "Consumo (kWh/mes)",
      "Rateio (%)",
      "Energia Alocada (kWh/mes)",
      "Compensada (kWh/mes)",
      "Excedente Creditos (kWh/mes)",
      "Fio B (R$/mes)",
      "Fatura Antes (R$/mes)",
      "Fatura Depois (R$/mes)",
      "Economia Mensal (R$)",
      "Economia Anual (R$)",
      "CAPEX Rateado (R$)",
      "Payback (anos)"
    ];

    const rows = [headers];
    for (const u of result.units) {
      rows.push([
        u.name,
        u.phase.toUpperCase(),
        String(u.availKwh),
        n2(u.monthlyConsumptionKwh),
        n2(u.sharePct),
        n2(u.allocatedKwh),
        n2(u.compensatedKwh),
        n2(u.creditSurplusKwh),
        n2(u.fioBMonthlyBrl),
        n2(u.billBeforeBrl),
        n2(u.billAfterBrl),
        n2(u.monthlySavingsBrl),
        n2(u.annualSavingsBrl),
        n2(u.capexShareBrl),
        u.paybackYears != null && Number.isFinite(u.paybackYears) ? n1(u.paybackYears) : "N/A"
      ]);
    }

    const t = result.totals;
    rows.push([
      "TOTAL CONSOLIDADO",
      "-",
      "-",
      n2(t.totalConsumptionKwh),
      n2(t.totalSharePct),
      n2(t.totalAllocatedKwh),
      n2(t.totalCompensatedKwh),
      n2(t.totalSurplusKwh),
      n2(t.totalFioBMonthlyBrl),
      n2(t.totalBillBeforeBrl),
      n2(t.totalBillAfterBrl),
      n2(t.totalMonthlySavingsBrl),
      n2(t.totalAnnualSavingsBrl),
      n2(t.capexTotalBrl),
      t.blendedPaybackYears != null && Number.isFinite(t.blendedPaybackYears) ? n1(t.blendedPaybackYears) : "N/A"
    ]);

    return "\uFEFF" + rows.map((row) => row.map(sanitizeCsvCell).join(";")).join("\r\n");
  }

  function initSharedSolarCalculator() {
    const root = document.querySelector("[data-shared-solar-calc]");
    if (!root) return;

    const form = root.querySelector("#shared-solar-form");
    const genInput = root.querySelector("#ss-gen");
    const capexInput = root.querySelector("#ss-capex");
    const tariffInput = root.querySelector("#ss-tariff");
    const fioBShareInput = root.querySelector("#ss-fiob-share");
    const fioBYearSelect = root.querySelector("#ss-fiob-year");
    const simultInput = root.querySelector("#ss-simult");
    const modeSelect = root.querySelector("#ss-mode");
    const unitsContainer = root.querySelector("[data-ss-units]");
    const addUcBtn = root.querySelector("[data-ss-add-uc]");
    const normBtn = root.querySelector("[data-ss-normalize]");
    const csvBtn = root.querySelector("[data-ss-export-csv]");

    const statusEl = root.querySelector("[data-ss-status]");
    const alertEl = root.querySelector("[data-ss-alert]");
    const kpiSavingsEl = root.querySelector("[data-ss-kpi-savings]");
    const kpiAnnualEl = root.querySelector("[data-ss-kpi-annual]");
    const kpiFioBEl = root.querySelector("[data-ss-kpi-fiob]");
    const kpiPaybackEl = root.querySelector("[data-ss-kpi-payback]");
    const tbodyEl = root.querySelector("[data-ss-tbody]");
    const noteEl = root.querySelector("[data-ss-note]");

    let ucState = [
      { id: 1, name: "UC 1 — Condomínio / Área Comum", phase: "tri", monthlyConsumptionKwh: 1800, sharePct: 40 },
      { id: 2, name: "UC 2 — Loja / Bloco A", phase: "bi", monthlyConsumptionKwh: 1350, sharePct: 30 },
      { id: 3, name: "UC 3 — Unidade B", phase: "mono", monthlyConsumptionKwh: 1350, sharePct: 30 }
    ];
    let nextId = 4;
    let lastValidResult = null;

    const fmtNum = (n, d = 1) => Number.isFinite(n)
      ? n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d })
      : "—";
    const fmtMoney = (n) => Number.isFinite(n)
      ? "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : "—";

    function renderUnitRows() {
      if (!unitsContainer) return;
      const isConsumptionMode = modeSelect && modeSelect.value === "consumption";
      unitsContainer.innerHTML = ucState.map((u, idx) => `
        <div class="calc-match-box" data-uc-row="${u.id}" style="margin-top:0.5rem;padding:0.65rem 0.75rem;display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:0.5rem;align-items:end;">
          <div class="calc-field" style="margin:0;">
            <label for="ss-uc-name-${u.id}">Unidade #${idx + 1}</label>
            <input type="text" id="ss-uc-name-${u.id}" data-uc-field="name" value="${esc(u.name)}" maxlength="80">
          </div>
          <div class="calc-field" style="margin:0;">
            <label for="ss-uc-phase-${u.id}">Fase (Disp.)</label>
            <select id="ss-uc-phase-${u.id}" data-uc-field="phase">
              <option value="mono"${u.phase === "mono" ? " selected" : ""}>Mono (30 kWh)</option>
              <option value="bi"${u.phase === "bi" ? " selected" : ""}>Bi (50 kWh)</option>
              <option value="tri"${u.phase === "tri" ? " selected" : ""}>Tri (100 kWh)</option>
            </select>
          </div>
          <div class="calc-field" style="margin:0;">
            <label for="ss-uc-cons-${u.id}">Consumo (kWh/mês)</label>
            <input type="number" id="ss-uc-cons-${u.id}" data-uc-field="monthlyConsumptionKwh" value="${esc(u.monthlyConsumptionKwh)}" min="1" step="10" inputmode="decimal">
          </div>
          <div class="calc-field" style="margin:0;">
            <label for="ss-uc-share-${u.id}">Rateio (%)</label>
            <input type="number" id="ss-uc-share-${u.id}" data-uc-field="sharePct" value="${esc(u.sharePct)}" min="0.01" max="100" step="0.5" inputmode="decimal"${isConsumptionMode ? " disabled" : ""}>
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" class="btn btn-secondary btn-sm" data-uc-remove="${u.id}" aria-label="Remover ${esc(u.name)}"${ucState.length <= 1 ? " disabled" : ""}>Remover</button>
          </div>
        </div>
      `).join("");
    }

    function update() {
      const mode = modeSelect ? modeSelect.value : "percent";
      const res = calculateSharedSolar({
        generationMonthlyKwh: genInput ? Number(genInput.value) : 4500,
        capexTotalBrl: capexInput ? Number(capexInput.value) : 165000,
        tariffBrlKwh: tariffInput ? Number(tariffInput.value) : 0.95,
        fioBSharePct: fioBShareInput ? Number(fioBShareInput.value) : 28,
        fioBYear: fioBYearSelect ? Number(fioBYearSelect.value) : 2026,
        simultaneityPct: simultInput ? Number(simultInput.value) : 20,
        mode,
        units: ucState
      });

      if (!res.ok) {
        lastValidResult = null;
        if (csvBtn) csvBtn.disabled = true;
        if (statusEl) {
          statusEl.textContent = "Ação necessária";
          statusEl.className = "calc-status-badge calc-status-error";
        }
        if (alertEl) {
          alertEl.textContent = res.error;
          alertEl.classList.remove("hidden");
        }
        if (kpiSavingsEl) kpiSavingsEl.textContent = "—";
        if (kpiAnnualEl) kpiAnnualEl.textContent = "—";
        if (kpiFioBEl) kpiFioBEl.textContent = "—";
        if (kpiPaybackEl) kpiPaybackEl.textContent = "—";
        if (tbodyEl) {
          tbodyEl.innerHTML = `<tr><td colspan="9">${esc(res.error)}</td></tr>`;
        }
        return;
      }

      lastValidResult = res;
      if (csvBtn) csvBtn.disabled = false;
      if (alertEl) {
        alertEl.textContent = "";
        alertEl.classList.add("hidden");
      }
      if (statusEl) {
        statusEl.textContent = `Rateio 100% · Lei 14.300 (${res.inputs.fioBYear}: ${res.fioBTransitionPct}% Fio B)`;
        statusEl.className = "calc-status-badge calc-status-ok";
      }

      const t = res.totals;
      if (kpiSavingsEl) kpiSavingsEl.textContent = fmtMoney(t.totalMonthlySavingsBrl) + "/mês";
      if (kpiAnnualEl) kpiAnnualEl.textContent = fmtMoney(t.totalAnnualSavingsBrl) + "/ano";
      if (kpiFioBEl) kpiFioBEl.textContent = fmtMoney(t.totalFioBMonthlyBrl) + "/mês";
      if (kpiPaybackEl) {
        kpiPaybackEl.textContent = t.blendedPaybackYears != null
          ? fmtNum(t.blendedPaybackYears, 1) + " anos"
          : "N/A";
      }

      if (tbodyEl) {
        const rowsHtml = res.units.map((u) => `
          <tr>
            <th scope="row">${esc(u.name)}</th>
            <td>${esc(u.phase.toUpperCase())} <small>(${u.availKwh} kWh)</small></td>
            <td class="num">${fmtNum(u.sharePct, 1)}%</td>
            <td class="num">${fmtNum(u.allocatedKwh, 0)}</td>
            <td class="num">${fmtNum(u.compensatedKwh, 0)}</td>
            <td class="num">${fmtMoney(u.fioBMonthlyBrl)}</td>
            <td class="num"><strong>${fmtMoney(u.monthlySavingsBrl)}</strong></td>
            <td class="num">${fmtMoney(u.capexShareBrl)}</td>
            <td class="num">${u.paybackYears != null ? fmtNum(u.paybackYears, 1) + " a" : "—"}</td>
          </tr>
        `).join("");

        const totalRowHtml = `
          <tr>
            <th scope="row"><strong>Total (${res.units.length} UCs)</strong></th>
            <td>—</td>
            <td class="num"><strong>${fmtNum(t.totalSharePct, 1)}%</strong></td>
            <td class="num"><strong>${fmtNum(t.totalAllocatedKwh, 0)}</strong></td>
            <td class="num"><strong>${fmtNum(t.totalCompensatedKwh, 0)}</strong></td>
            <td class="num"><strong>${fmtMoney(t.totalFioBMonthlyBrl)}</strong></td>
            <td class="num"><strong>${fmtMoney(t.totalMonthlySavingsBrl)}</strong></td>
            <td class="num"><strong>${fmtMoney(t.capexTotalBrl)}</strong></td>
            <td class="num"><strong>${t.blendedPaybackYears != null ? fmtNum(t.blendedPaybackYears, 1) + " a" : "—"}</strong></td>
          </tr>
        `;
        tbodyEl.innerHTML = rowsHtml + totalRowHtml;
      }

      if (noteEl) {
        const surplusNote = t.totalSurplusKwh > 0.5
          ? ` Excedente mensal de ${fmtNum(t.totalSurplusKwh, 0)} kWh convertido em créditos válidos por 60 meses (REN 1000).`
          : "";
        noteEl.textContent = `TUSD Fio B efetivo em ${res.inputs.fioBYear}: R$ ${fmtNum(res.fioBUnitBrlKwh, 4)}/kWh injetado (${res.fioBTransitionPct}% de ${fmtNum(res.inputs.fioBSharePct, 0)}% da tarifa), com ${fmtNum(res.inputs.simultaneityPct, 0)}% de simultaneidade.${surplusNote}`;
      }
    }

    if (unitsContainer) {
      unitsContainer.addEventListener("input", (e) => {
        const row = e.target.closest("[data-uc-row]");
        if (!row) return;
        const id = Number(row.getAttribute("data-uc-row"));
        const field = e.target.getAttribute("data-uc-field");
        const uc = ucState.find((x) => x.id === id);
        if (!uc || !field) return;
        uc[field] = field === "name" || field === "phase" ? e.target.value : Number(e.target.value);
        update();
      });

      unitsContainer.addEventListener("change", (e) => {
        const row = e.target.closest("[data-uc-row]");
        if (!row) return;
        const id = Number(row.getAttribute("data-uc-row"));
        const field = e.target.getAttribute("data-uc-field");
        const uc = ucState.find((x) => x.id === id);
        if (!uc || !field) return;
        uc[field] = field === "name" || field === "phase" ? e.target.value : Number(e.target.value);
        update();
      });

      unitsContainer.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-uc-remove]");
        if (!btn || ucState.length <= 1) return;
        const id = Number(btn.getAttribute("data-uc-remove"));
        ucState = ucState.filter((x) => x.id !== id);
        renderUnitRows();
        update();
      });
    }

    if (addUcBtn) {
      addUcBtn.addEventListener("click", () => {
        const idx = ucState.length + 1;
        ucState.push({
          id: nextId++,
          name: `UC ${idx} — Unidade Participante`,
          phase: "mono",
          monthlyConsumptionKwh: 500,
          sharePct: 10
        });
        renderUnitRows();
        update();
      });
    }

    if (normBtn) {
      normBtn.addEventListener("click", () => {
        const mode = modeSelect ? modeSelect.value : "percent";
        const weights = ucState.map((u) => {
          const w = mode === "consumption" ? Number(u.monthlyConsumptionKwh) : Number(u.sharePct);
          return Number.isFinite(w) && w > 0 ? w : 1;
        });
        const sum = weights.reduce((a, b) => a + b, 0);
        let acc = 0;
        ucState.forEach((u, i) => {
          if (i === ucState.length - 1) {
            u.sharePct = Number(Math.max(0.01, 100 - acc).toFixed(2));
          } else {
            const pct = Number(((weights[i] / sum) * 100).toFixed(2));
            u.sharePct = pct;
            acc += pct;
          }
        });
        renderUnitRows();
        update();
      });
    }

    if (csvBtn) {
      csvBtn.addEventListener("click", () => {
        if (!lastValidResult) return;
        const csv = buildSharedSolarCsv(lastValidResult);
        if (!csv) return;
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `renewhub-geracao-compartilhada-lei14300-${lastValidResult.inputs.fioBYear}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
    }

    if (modeSelect) {
      modeSelect.addEventListener("change", () => {
        renderUnitRows();
        update();
      });
    }

    if (form) {
      form.addEventListener("input", (e) => {
        if (!e.target.closest("[data-uc-row]")) update();
      });
      form.addEventListener("change", (e) => {
        if (!e.target.closest("[data-uc-row]") && e.target !== modeSelect) update();
      });
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        update();
      });
    }

    renderUnitRows();
    update();
  }


  // =========================================================================
  // Hybrid Inverter <-> LFP Battery Compatibility Verifier (LV 48V vs HV)
  // =========================================================================
  function safePosNum(val, fallback) {
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  }

  function safeRound(val, decimals = 2) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    const f = Math.pow(10, decimals);
    return Math.round(n * f) / f;
  }

  function normalizeBmsProtocols(list, fallback) {
    if (Array.isArray(list)) {
      const cleaned = list
        .map((p) => String(p || "").trim().toUpperCase())
        .filter((p) => p === "CAN" || p === "RS485");
      return Array.from(new Set(cleaned));
    }
    return fallback;
  }

  function inferInverterBatteryMeta(inv) {
    const specsText = String((inv && (inv.specs || inv.name || "")) || "");
    let vClass = inv && inv.batteryVoltageClass ? String(inv.batteryVoltageClass).toUpperCase() : "";
    if (vClass !== "LV" && vClass !== "HV") {
      vClass = /\bHV\b|150[–-]455|200[–-]500|alta tens/i.test(specsText) ? "HV" : "LV";
    }
    const powerKw = safePosNum(inv && (inv.powerKw || inv.ratedKw), 5);
    const minV = safePosNum(inv && inv.batteryVoltageMinV, vClass === "HV" ? 150 : 40);
    const maxV = safePosNum(inv && inv.batteryVoltageMaxV, vClass === "HV" ? 500 : 60);
    const refV = vClass === "HV" ? 300 : 48;
    const fallbackCurr = Math.max(10, Math.round((powerKw * 1000) / refV));
    const maxChargeA = safePosNum(inv && inv.maxBatteryChargeCurrentA, fallbackCurr);
    const maxDischargeA = safePosNum(inv && inv.maxBatteryDischargeCurrentA, maxChargeA);
    const bmsProtocols = normalizeBmsProtocols(inv && inv.bmsProtocols, ["CAN", "RS485"]);
    return { vClass, powerKw, minV, maxV, maxChargeA, maxDischargeA, bmsProtocols };
  }

  function inferBatteryMeta(bat) {
    const specsText = String((bat && (bat.specs || bat.name || "")) || "");
    const nomV = safePosNum(bat && (bat.nominalVoltageV || bat.voltageV), 51.2);
    let vClass = bat && bat.batteryVoltageClass ? String(bat.batteryVoltageClass).toUpperCase() : "";
    if (vClass !== "LV" && vClass !== "HV") {
      vClass = nomV >= 100 || /\bHV\b|alta tens/i.test(specsText) ? "HV" : "LV";
    }
    const minV = safePosNum(bat && bat.voltageMinV, safeRound(nomV * 0.875, 1));
    const maxV = safePosNum(bat && bat.voltageMaxV, safeRound(nomV * 1.125, 1));
    const capacityKwh = safePosNum(bat && bat.capacityKwh, 5.12);
    const dodPct = Math.min(100, Math.max(20, safePosNum(bat && bat.dodPct, 90)));
    const fallbackCurr = Math.max(10, Math.round((capacityKwh * 1000 * 0.5) / nomV));
    const maxChargeA = safePosNum(bat && bat.maxChargeCurrentA, fallbackCurr);
    const maxDischargeA = safePosNum(bat && bat.maxDischargeCurrentA, maxChargeA);
    const defaultBms = /chumbo|vrla|opzv/i.test(String((bat && bat.subtype) || "") + " " + specsText) ? [] : ["CAN", "RS485"];
    const bmsProtocols = normalizeBmsProtocols(bat && bat.bmsProtocols, defaultBms);
    return { vClass, nomV, minV, maxV, capacityKwh, dodPct, maxChargeA, maxDischargeA, bmsProtocols };
  }

  function resolveCatalogItem(ref, group) {
    if (ref && typeof ref === "object") return ref;
    const id = typeof ref === "string" ? ref : "";
    if (!id) return null;
    const cat = getCatalog();
    const list = (cat && Array.isArray(cat[group])) ? cat[group] : [];
    return list.find((x) => x && x.id === id) || null;
  }

  function checkHybridBatteryCompatibility(opts) {
    const input = opts && typeof opts === "object" ? opts : {};
    const inv = resolveCatalogItem(input.inverter, "inverters");
    const bat = resolveCatalogItem(input.battery, "batteries");

    const rawQty = Number(input.batteryQty);
    const batteryQty = Number.isFinite(rawQty) && rawQty >= 1 ? Math.min(64, Math.floor(rawQty)) : 1;
    const backupLoadKw = safeRound(safePosNum(input.backupLoadKw, 3.0), 2);

    if (!inv || !bat) {
      return {
        status: "incompatible",
        statusLabel: "Seleção inválida",
        inverter: inv ? { id: inv.id, name: inv.name } : null,
        battery: bat ? { id: bat.id, name: bat.name } : null,
        inputs: { batteryQty, backupLoadKw },
        voltage: { inverterClass: "LV", batteryClass: "LV", inverterMinV: 0, inverterMaxV: 0, bankVoltageV: 0, batteryMinV: 0, batteryMaxV: 0, classMatch: false, withinWindow: false },
        current: { inverterMaxChargeA: 0, inverterMaxDischargeA: 0, bankMaxChargeA: 0, bankMaxDischargeA: 0, effectiveChargeA: 0, effectiveDischargeA: 0, bankMaxChargeKw: 0, bankMaxDischargeKw: 0, effectivePowerKw: 0 },
        bms: { mode: "open-loop", status: "warn", label: "Indisponível", sharedProtocols: [], inverterProtocols: [], batteryProtocols: [] },
        storage: { totalCapacityKwh: 0, usableKwh: 0, dodPct: 0, autonomyHours: 0 },
        recommendedMinQty: 1,
        checks: [],
        warnings: [],
        errors: ["Selecione um inversor híbrido e uma bateria válidos do catálogo."],
        summary: "Selecione um inversor híbrido e uma bateria para verificar compatibilidade."
      };
    }

    const im = inferInverterBatteryMeta(inv);
    const bm = inferBatteryMeta(bat);

    const errors = [];
    const warnings = [];
    const checks = [];

    // 1. Architecture & Voltage Window check
    const classMatch = im.vClass === bm.vClass;
    const nomInWindow = bm.nomV >= im.minV && bm.nomV <= im.maxV;
    const rangeFullyInWindow = bm.minV >= im.minV && bm.maxV <= im.maxV;

    let voltageStatus = "ok";
    let voltageMsg = "";
    if (!classMatch) {
      voltageStatus = "error";
      voltageMsg = `Incompatibilidade crítica ${im.vClass} ↔ ${bm.vClass}: inversor opera em ${im.vClass} (${im.minV}–${im.maxV} V) e a bateria é ${bm.vClass} (${bm.nomV} V). Conexão direta proibida.`;
      errors.push(voltageMsg);
    } else if (!nomInWindow) {
      voltageStatus = "error";
      if (bm.nomV < im.minV) {
        voltageMsg = `Tensão nominal da bateria (${bm.nomV} V) abaixo da janela do inversor (${im.minV}–${im.maxV} V). Exige arranjo em série compatível ou bateria ${im.vClass} dedicada.`;
      } else {
        voltageMsg = `Tensão nominal da bateria (${bm.nomV} V) excede o limite máximo do inversor (${im.maxV} V) — risco de dano por sobretensão.`;
      }
      errors.push(voltageMsg);
    } else if (!rangeFullyInWindow) {
      voltageStatus = "warn";
      voltageMsg = `Tensão nominal (${bm.nomV} V) dentro da janela (${im.minV}–${im.maxV} V), mas limites da bateria (${bm.minV}–${bm.maxV} V) extrapolam levemente; configure limites de corte no BMS.`;
      warnings.push(voltageMsg);
    } else {
      voltageMsg = `Mesma arquitetura ${im.vClass}: ${bm.nomV} V (${bm.minV}–${bm.maxV} V) dentro da janela ${im.minV}–${im.maxV} V.`;
    }

    checks.push({
      id: "voltage",
      label: "Classe & Janela de Tensão",
      inverterVal: `${im.vClass} · ${im.minV}–${im.maxV} V`,
      batteryVal: `${bm.vClass} · ${bm.nomV} V (${bm.minV}–${bm.maxV} V)`,
      status: voltageStatus,
      message: voltageMsg
    });

    // 2. Current & Power check
    const bankVoltageV = bm.nomV;
    const bankMaxChargeA = safeRound(batteryQty * bm.maxChargeA, 1);
    const bankMaxDischargeA = safeRound(batteryQty * bm.maxDischargeA, 1);
    const bankMaxChargeKw = safeRound((bankVoltageV * bankMaxChargeA) / 1000, 2);
    const bankMaxDischargeKw = safeRound((bankVoltageV * bankMaxDischargeA) / 1000, 2);

    const effectiveChargeA = safeRound(Math.min(bankMaxChargeA, im.maxChargeA), 1);
    const effectiveDischargeA = safeRound(Math.min(bankMaxDischargeA, im.maxDischargeA), 1);
    const effectivePowerKw = safeRound(Math.min(im.powerKw, (bankVoltageV * effectiveDischargeA) / 1000), 2);

    const qtyForInvCurrent = Math.ceil(im.maxDischargeA / Math.max(0.1, bm.maxDischargeA));
    const targetLoadKw = Math.min(im.powerKw, backupLoadKw);
    const qtyForLoad = Math.ceil((targetLoadKw * 1000) / Math.max(1, bankVoltageV * bm.maxDischargeA));
    const recommendedMinQty = Math.max(1, Math.min(64, Math.max(qtyForInvCurrent, qtyForLoad)));

    let chargeStatus = "ok";
    let chargeMsg = `Banco aceita ${bankMaxChargeA} A (${bankMaxChargeKw} kW) frente ao inversor (${im.maxChargeA} A).`;
    if (bankMaxChargeA < im.maxChargeA) {
      chargeStatus = "warn";
      chargeMsg = `Corrente de carga do banco (${bankMaxChargeA} A) limita o carregador do inversor (${im.maxChargeA} A); BMS reduzirá a recarga para ${effectiveChargeA} A.`;
      if (classMatch && nomInWindow) warnings.push(chargeMsg);
    }

    checks.push({
      id: "charge-current",
      label: "Corrente Máx. de Carga (A)",
      inverterVal: `${im.maxChargeA} A`,
      batteryVal: `${bankMaxChargeA} A (${batteryQty}× ${bm.maxChargeA} A)`,
      status: voltageStatus === "error" ? "error" : chargeStatus,
      message: chargeMsg
    });

    let dischargeStatus = "ok";
    let dischargeMsg = `Banco entrega ${bankMaxDischargeA} A (${bankMaxDischargeKw} kW) cobrindo o inversor (${im.maxDischargeA} A).`;
    if (bankMaxDischargeA < im.maxDischargeA) {
      dischargeStatus = "warn";
      dischargeMsg = `Corrente de descarga do banco (${bankMaxDischargeA} A) abaixo do máximo do inversor (${im.maxDischargeA} A). Para potência plena, recomenda-se ≥ ${recommendedMinQty} módulo(s).`;
      if (classMatch && nomInWindow) warnings.push(dischargeMsg);
    }

    checks.push({
      id: "discharge-current",
      label: "Corrente Máx. de Descarga (A)",
      inverterVal: `${im.maxDischargeA} A`,
      batteryVal: `${bankMaxDischargeA} A (${batteryQty}× ${bm.maxDischargeA} A)`,
      status: voltageStatus === "error" ? "error" : dischargeStatus,
      message: dischargeMsg
    });

    // 3. BMS Communication Protocol check
    const sharedProtocols = im.bmsProtocols.filter((p) => bm.bmsProtocols.includes(p));
    let bmsMode = "open-loop";
    let bmsStatus = "warn";
    let bmsLabel = "Open-Loop (Somente Tensão)";
    let bmsMsg = "Sem protocolo BMS comum (CAN/RS485): operação apenas em malha aberta por tensão, sem leitura nativa de SoC.";

    if (sharedProtocols.includes("CAN")) {
      bmsMode = "closed-loop-can";
      bmsStatus = "ok";
      bmsLabel = "Closed-Loop CAN";
      bmsMsg = `Comunicação nativa em malha fechada via CAN (${sharedProtocols.join(" / ")}) com telemetria de SoC e limites dinâmicos.`;
    } else if (sharedProtocols.includes("RS485")) {
      bmsMode = "closed-loop-rs485";
      bmsStatus = "ok";
      bmsLabel = "Closed-Loop RS485";
      bmsMsg = "Comunicação em malha fechada via RS485 (verifique pinagem e terminação do cabo RJ45).";
    } else if (classMatch && nomInWindow) {
      warnings.push(bmsMsg);
    }

    checks.push({
      id: "bms",
      label: "Protocolo BMS (CAN / RS485)",
      inverterVal: im.bmsProtocols.length ? im.bmsProtocols.join(" / ") : "Sem BMS",
      batteryVal: bm.bmsProtocols.length ? bm.bmsProtocols.join(" / ") : "Sem BMS (Estacionária)",
      status: voltageStatus === "error" ? "error" : bmsStatus,
      message: bmsMsg
    });

    // 4. Usable Storage & Backup Power check
    const totalCapacityKwh = safeRound(batteryQty * bm.capacityKwh, 2);
    const usableKwh = safeRound(totalCapacityKwh * (bm.dodPct / 100), 2);
    const autonomyHours = backupLoadKw > 0 ? safeRound(usableKwh / backupLoadKw, 2) : 0;

    let powerStatus = "ok";
    let powerMsg = `Potência efetiva de backup ${effectivePowerKw} kW atende a carga desejada (${backupLoadKw} kW) com ${autonomyHours} h de autonomia.`;
    if (effectivePowerKw < backupLoadKw) {
      powerStatus = "warn";
      powerMsg = `Carga de backup (${backupLoadKw} kW) excede a potência contínua disponível (${effectivePowerKw} kW). Reduza cargas críticas ou amplie para ≥ ${recommendedMinQty} módulo(s).`;
      if (classMatch && nomInWindow) warnings.push(powerMsg);
    }

    checks.push({
      id: "storage-power",
      label: "Potência & Energia Útil",
      inverterVal: `${im.powerKw} kW CA`,
      batteryVal: `${effectivePowerKw} kW · ${usableKwh} kWh úteis (${bm.dodPct}% DoD)`,
      status: voltageStatus === "error" ? "error" : powerStatus,
      message: powerMsg
    });

    const status = errors.length > 0 ? "incompatible" : (warnings.length > 0 ? "warning" : "compatible");
    const statusLabel = status === "incompatible"
      ? `Incompatível (${im.vClass} ↔ ${bm.vClass})`
      : (status === "warning" ? "Compatível com ressalvas" : "Compatível (Closed-Loop)");

    const summary = status === "incompatible"
      ? errors[0]
      : (status === "warning"
        ? `Par ${im.vClass} compatível em tensão, com ${warnings.length} ponto(s) de atenção (corrente/carga/BMS).`
        : `Par ${im.vClass} totalmente compatível (${bmsLabel}): ${effectivePowerKw} kW contínuos e ${autonomyHours} h a ${backupLoadKw} kW.`);

    return {
      status,
      statusLabel,
      inverter: { id: inv.id, name: inv.name, brand: inv.brand || "", powerKw: im.powerKw, batteryVoltageClass: im.vClass },
      battery: { id: bat.id, name: bat.name, brand: bat.brand || "", capacityKwh: bm.capacityKwh, batteryVoltageClass: bm.vClass },
      inputs: { batteryQty, backupLoadKw },
      voltage: {
        inverterClass: im.vClass,
        batteryClass: bm.vClass,
        inverterMinV: im.minV,
        inverterMaxV: im.maxV,
        bankVoltageV,
        batteryMinV: bm.minV,
        batteryMaxV: bm.maxV,
        classMatch,
        withinWindow: classMatch && nomInWindow
      },
      current: {
        inverterMaxChargeA: im.maxChargeA,
        inverterMaxDischargeA: im.maxDischargeA,
        bankMaxChargeA,
        bankMaxDischargeA,
        effectiveChargeA,
        effectiveDischargeA,
        bankMaxChargeKw,
        bankMaxDischargeKw,
        effectivePowerKw
      },
      bms: {
        mode: bmsMode,
        status: bmsStatus,
        label: bmsLabel,
        sharedProtocols,
        inverterProtocols: im.bmsProtocols,
        batteryProtocols: bm.bmsProtocols
      },
      storage: {
        totalCapacityKwh,
        usableKwh,
        dodPct: bm.dodPct,
        autonomyHours
      },
      recommendedMinQty,
      checks,
      warnings,
      errors,
      summary
    };
  }

  function initHybridBatteryVerifier(catalog) {
    const root = document.querySelector("[data-hybrid-battery-verifier]");
    if (!root) return;

    const form = root.querySelector("#hybrid-bat-form");
    const invSelect = root.querySelector("#hb-inverter");
    const batSelect = root.querySelector("#hb-battery");
    const qtyInput = root.querySelector("#hb-qty");
    const loadInput = root.querySelector("#hb-load");

    const badgeEl = root.querySelector("[data-hb-status-badge]");
    const normEl = root.querySelector("[data-hb-norm]");
    const kpiArch = root.querySelector("[data-hb-arch]");
    const kpiCurr = root.querySelector("[data-hb-current]");
    const kpiBms = root.querySelector("[data-hb-bms]");
    const kpiStorage = root.querySelector("[data-hb-storage]");
    const tableBody = root.querySelector("[data-hb-table-body]");
    const noteEl = root.querySelector("[data-hb-note]");
    const warnList = root.querySelector("[data-hb-warnings]");
    const simBtn = root.querySelector("[data-hb-sim]");
    const invSpecBtn = root.querySelector("[data-hb-inv-spec]");
    const batSpecBtn = root.querySelector("[data-hb-bat-spec]");

    const allInverters = Array.isArray(catalog.inverters) ? catalog.inverters : [];
    const hybridInverters = allInverters.filter((i) => i && (i.subtype === "hibrido" || i.subtype === "offgrid"));
    const invertersList = hybridInverters.length ? hybridInverters : allInverters;
    const batteriesList = Array.isArray(catalog.batteries) ? catalog.batteries : [];

    if (invSelect && invertersList.length) {
      invSelect.innerHTML = invertersList.map((i) => {
        const meta = inferInverterBatteryMeta(i);
        return `<option value="${hbEsc(i.id)}">${hbEsc(i.name)} [${meta.vClass} · ${meta.minV}–${meta.maxV}V]</option>`;
      }).join("");
      const defaultInv = invertersList.find((i) => i.id === "inv-hibrido-8kw") || invertersList[0];
      if (defaultInv) invSelect.value = defaultInv.id;
    }

    if (batSelect && batteriesList.length) {
      batSelect.innerHTML = batteriesList.map((b) => {
        const meta = inferBatteryMeta(b);
        return `<option value="${hbEsc(b.id)}">${hbEsc(b.name)} [${meta.vClass} · ${meta.nomV}V · ${meta.capacityKwh} kWh]</option>`;
      }).join("");
      const defaultBat = batteriesList.find((b) => b.id === "bat-deye-seg51-pro") || batteriesList[0];
      if (defaultBat) batSelect.value = defaultBat.id;
    }

    let currentInv = null;
    let currentBat = null;
    let currentRes = null;

    function hbEsc(str) {
      return String(str == null ? "" : str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function hbFmt(val, digits) {
      const n = Number(val);
      if (!Number.isFinite(n)) return "0";
      return n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
    }

    function pillClass(st) {
      if (st === "ok") return "status-pill status-pill-ok";
      if (st === "warn") return "status-pill status-pill-warn";
      return "status-pill status-pill-muted";
    }

    function pillText(st) {
      if (st === "ok") return "OK";
      if (st === "warn") return "Atenção";
      return "Incompatível";
    }

    function update() {
      currentInv = invertersList.find((i) => i.id === (invSelect && invSelect.value)) || invertersList[0] || null;
      currentBat = batteriesList.find((b) => b.id === (batSelect && batSelect.value)) || batteriesList[0] || null;

      const qty = qtyInput ? Number(qtyInput.value) : 2;
      const loadKw = loadInput ? Number(loadInput.value) : 3.0;
      const res = checkHybridBatteryCompatibility({
        inverter: currentInv,
        battery: currentBat,
        batteryQty: qty,
        backupLoadKw: loadKw
      });
      currentRes = res;

      if (badgeEl) {
        badgeEl.textContent = res.statusLabel;
        badgeEl.className = "calc-status-badge " + (
          res.status === "compatible" ? "calc-status-ok" :
          res.status === "warning" ? "calc-status-warn" : "calc-status-error"
        );
      }
      if (normEl) {
        normEl.textContent = `${res.voltage.inverterClass} (${res.voltage.inverterMinV}–${res.voltage.inverterMaxV}V) vs ${res.voltage.batteryClass} (${res.voltage.bankVoltageV}V)`;
      }
      if (kpiArch) {
        kpiArch.textContent = `${res.voltage.inverterClass} ↔ ${res.voltage.batteryClass} · ${hbFmt(res.voltage.bankVoltageV, 1)} V`;
      }
      if (kpiCurr) {
        kpiCurr.textContent = `${hbFmt(res.current.bankMaxDischargeA, 0)} A / ${hbFmt(res.current.inverterMaxDischargeA, 0)} A`;
      }
      if (kpiBms) {
        kpiBms.textContent = res.bms.label;
      }
      if (kpiStorage) {
        kpiStorage.textContent = `${hbFmt(res.storage.usableKwh, 2)} kWh · ${hbFmt(res.storage.autonomyHours, 1)} h`;
      }

      if (tableBody) {
        tableBody.innerHTML = res.checks.map((c) => `
          <tr>
            <th scope="row">${hbEsc(c.label)}</th>
            <td>${hbEsc(c.inverterVal)}</td>
            <td>${hbEsc(c.batteryVal)}</td>
            <td><span class="${pillClass(c.status)}">${pillText(c.status)}</span></td>
          </tr>
        `).join("");
      }

      if (noteEl) {
        noteEl.textContent = res.summary;
      }

      if (warnList) {
        const msgs = [...res.errors, ...res.warnings];
        if (msgs.length) {
          warnList.innerHTML = msgs.map((m) => `<li>${hbEsc(m)}</li>`).join("");
          warnList.classList.remove("hidden");
        } else {
          warnList.innerHTML = "";
          warnList.classList.add("hidden");
        }
      }
    }

    if (form) {
      form.addEventListener("input", update);
      form.addEventListener("change", update);
      form.addEventListener("submit", (e) => { e.preventDefault(); update(); });
    }

    if (invSpecBtn) {
      invSpecBtn.addEventListener("click", () => {
        if (currentInv) openSpecModal(Object.assign({ _group: "inverters" }, currentInv), invSpecBtn);
      });
    }

    if (batSpecBtn) {
      batSpecBtn.addEventListener("click", () => {
        if (currentBat) openSpecModal(Object.assign({ _group: "batteries" }, currentBat), batSpecBtn);
      });
    }

    if (simBtn) {
      simBtn.addEventListener("click", () => {
        if (!currentInv || !currentBat) return;
        const kit = readKit();
        if (!kit.items || typeof kit.items !== "object") kit.items = {};
        const qty = currentRes ? currentRes.inputs.batteryQty : 1;
        kit.inverterId = currentInv.id;
        kit.batteryId = currentBat.id;
        kit.batteryQty = qty;
        kit.items.inverters = { id: currentInv.id, name: currentInv.name, group: "inverters", priceBrl: currentInv.priceBrl || 0 };
        kit.items.batteries = { id: currentBat.id, name: currentBat.name, group: "batteries", priceBrl: currentBat.priceBrl || 0, qty };
        kit.updatedAt = new Date().toISOString();
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(kit));
        } catch {}
        window.location.href = "simulador.html";
      });
    }

    update();
  }


  /* ---------- Calculadora Eólica AEP — Distribuição de Weibull (Rodada 6) ---------- */
  function fmtNumBr(val, dec) {
    const n = Number(val);
    if (!Number.isFinite(n)) return "—";
    const d = typeof dec === "number" ? dec : 1;
    return n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  }


  function gammaFn(z) {
    const x = Number(z);
    if (!Number.isFinite(x) || x <= 0) return NaN;
    // Lanczos approximation (g = 7, n = 9) — IEEE-754 double precision
    const p = [
      0.99999999999980993,
      676.5203681218851,
      -1259.1392167224028,
      771.32342877765313,
      -176.61502916214059,
      12.507343278686905,
      -0.13857109526572012,
      9.9843695780195716e-6,
      1.5056327351493116e-7
    ];
    if (x < 0.5) {
      return Math.PI / (Math.sin(Math.PI * x) * gammaFn(1 - x));
    }
    const xm = x - 1;
    let a = p[0];
    for (let i = 1; i < p.length; i++) {
      a += p[i] / (xm + i);
    }
    const t = xm + 7.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(t, xm + 0.5) * Math.exp(-t) * a;
  }

  function resolveTurbineRecord(input) {
    if (!input || typeof input !== "object") return null;
    if (input.turbine && typeof input.turbine === "object") return input.turbine;
    const id = typeof input.turbine === "string"
      ? input.turbine
      : (typeof input.turbineId === "string" ? input.turbineId : null);
    if (!id) return null;
    const ext = typeof window !== "undefined" && window.RenewHubCatalog && Array.isArray(window.RenewHubCatalog.turbines)
      ? window.RenewHubCatalog.turbines
      : DEFAULT_CATALOG.turbines;
    return ext.find((t) => t && t.id === id) || DEFAULT_CATALOG.turbines.find((t) => t.id === id) || null;
  }

  function calculateWindWeibullAep(input) {
    const o = input && typeof input === "object" ? input : {};
    const turbine = resolveTurbineRecord(o);
    if (!turbine) {
      return { ok: false, error: "Aerogerador não encontrado ou inválido." };
    }

    const cutInMs = toFiniteNum(turbine.cutInMs);
    const ratedMs = toFiniteNum(turbine.ratedMs);
    const cutOutMs = toFiniteNum(turbine.cutOutMs);
    const ratedKw = toFiniteNum(turbine.ratedKw != null ? turbine.ratedKw : turbine.powerKw);
    const priceBrl = toFiniteNum(turbine.priceBrl);
    const rotorDiameterM = toFiniteNum(turbine.rotorDiameterM != null ? turbine.rotorDiameterM : turbine.rotorM);

    if (cutInMs == null || ratedMs == null || cutOutMs == null || ratedKw == null) {
      return { ok: false, error: "Dados da curva de potência ausentes ou inválidos (cut-in, nominal, cut-out ou kW)." };
    }
    if (ratedKw <= 0) {
      return { ok: false, error: "Potência nominal (kW) deve ser maior que zero." };
    }
    if (!(cutInMs > 0 && cutInMs < ratedMs && ratedMs < cutOutMs)) {
      return { ok: false, error: "Curva de potência inválida: exigir 0 < cut-in < nominal < cut-out." };
    }

    const vMeanMs = o.vMeanMs === undefined ? 6.5 : toFiniteNum(o.vMeanMs);
    if (vMeanMs == null || vMeanMs <= 0) {
      return { ok: false, error: "Velocidade média do vento deve ser maior que zero." };
    }

    const k = o.k === undefined ? 2.0 : toFiniteNum(o.k);
    if (k == null || k < 1.2 || k > 3.5) {
      return { ok: false, error: "Fator de forma Weibull (k) deve estar entre 1,2 e 3,5." };
    }

    const altitudeM = o.altitudeM === undefined ? 100 : toFiniteNum(o.altitudeM);
    if (altitudeM == null || altitudeM < 0) {
      return { ok: false, error: "Altitude deve ser maior ou igual a 0 m." };
    }

    const lossesPct = o.lossesPct === undefined ? 12 : toFiniteNum(o.lossesPct);
    if (lossesPct == null || lossesPct < 0 || lossesPct > 50) {
      return { ok: false, error: "Perdas (esteira/elétricas/disponibilidade) devem estar entre 0% e 50%." };
    }

    const tariffBrlKwh = o.tariffBrlKwh === undefined ? 0.85 : toFiniteNum(o.tariffBrlKwh);
    if (tariffBrlKwh == null || tariffBrlKwh <= 0) {
      return { ok: false, error: "Tarifa de energia (R$/kWh) deve ser maior que zero." };
    }

    const omPctCapex = o.omPctCapex === undefined ? 2.0 : toFiniteNum(o.omPctCapex);
    if (omPctCapex == null || omPctCapex < 0) {
      return { ok: false, error: "O&M (% do CAPEX/ano) deve ser maior ou igual a 0." };
    }

    const lifetimeYears = o.lifetimeYears === undefined ? 20 : toFiniteNum(o.lifetimeYears);
    if (lifetimeYears == null || lifetimeYears < 1) {
      return { ok: false, error: "Vida útil deve ser de pelo menos 1 ano." };
    }

    let capexBrl = null;
    let capexEstimated = false;
    const hasOverride = o.capexOverrideBrl !== undefined && o.capexOverrideBrl !== null && o.capexOverrideBrl !== "";
    if (hasOverride) {
      capexBrl = toFiniteNum(o.capexOverrideBrl);
      if (capexBrl == null || capexBrl <= 0) {
        return { ok: false, error: "CAPEX informado deve ser maior que zero." };
      }
    } else if (priceBrl != null && priceBrl > 0) {
      capexBrl = priceBrl * 1.35;
      capexEstimated = true;
    } else {
      capexBrl = ratedKw * 7500;
      capexEstimated = true;
    }

    const gammaValue = gammaFn(1 + 1 / k);
    if (!Number.isFinite(gammaValue) || gammaValue <= 0) {
      return { ok: false, error: "Falha numérica no cálculo da função Gama de Weibull." };
    }
    const cScaleMs = vMeanMs / gammaValue;
    if (!Number.isFinite(cScaleMs) || cScaleMs <= 0) {
      return { ok: false, error: "Fator de escala Weibull (c) inválido." };
    }

    const rhoKgM3 = 1.225 * Math.exp(-altitudeM / 8500);
    const rhoRatio = rhoKgM3 / 1.225;
    const lossFactor = 1 - lossesPct / 100;

    const dv = 0.25;
    const vMax = Math.max(40, cutOutMs + 5);
    const steps = Math.ceil(vMax / dv);
    const cutIn3 = Math.pow(cutInMs, 3);
    const rated3 = Math.pow(ratedMs, 3);
    const rampDenom = rated3 - cutIn3;
    const midRamp = (cutInMs + ratedMs) / 2;

    const regimes = [
      { key: "belowCutIn", label: "Abaixo do cut-in (parado)", rangeLabel: "< " + fmtNumBr(cutInMs, 1) + " m/s", prob: 0, powerGross: 0 },
      { key: "rampLow", label: "Rampa parcial baixa", rangeLabel: fmtNumBr(cutInMs, 1) + " – " + fmtNumBr(midRamp, 1) + " m/s", prob: 0, powerGross: 0 },
      { key: "rampHigh", label: "Rampa parcial alta", rangeLabel: fmtNumBr(midRamp, 1) + " – " + fmtNumBr(ratedMs, 1) + " m/s", prob: 0, powerGross: 0 },
      { key: "ratedZone", label: "Potência nominal", rangeLabel: fmtNumBr(ratedMs, 1) + " – " + fmtNumBr(cutOutMs, 1) + " m/s", prob: 0, powerGross: 0 },
      { key: "aboveCutOut", label: "Acima do cut-out (proteção)", rangeLabel: "> " + fmtNumBr(cutOutMs, 1) + " m/s", prob: 0, powerGross: 0 }
    ];

    let meanPowerKwGross = 0;
    for (let i = 0; i < steps; i++) {
      const v = i * dv + dv * 0.5;
      const ratio = v / cScaleMs;
      const pdf = (k / cScaleMs) * Math.pow(ratio, k - 1) * Math.exp(-Math.pow(ratio, k));
      if (!Number.isFinite(pdf) || pdf <= 0) continue;
      const binProb = pdf * dv;

      let pBin = 0;
      let regIdx = 0;
      if (v < cutInMs) {
        pBin = 0;
        regIdx = 0;
      } else if (v < ratedMs) {
        const frac = (Math.pow(v, 3) - cutIn3) / rampDenom;
        pBin = Math.min(ratedKw, Math.max(0, ratedKw * frac * rhoRatio));
        regIdx = v < midRamp ? 1 : 2;
      } else if (v <= cutOutMs) {
        pBin = ratedKw;
        regIdx = 3;
      } else {
        pBin = 0;
        regIdx = 4;
      }

      const contrib = pBin * binProb;
      meanPowerKwGross += contrib;
      regimes[regIdx].prob += binProb;
      regimes[regIdx].powerGross += contrib;
    }

    // Tail probability above vMax goes to aboveCutOut (turbine stopped for safety)
    const tailProb = Math.exp(-Math.pow(vMax / cScaleMs, k));
    if (Number.isFinite(tailProb) && tailProb > 0) {
      regimes[4].prob += tailProb;
    }

    const meanPowerKw = Math.max(0, meanPowerKwGross * lossFactor);
    const aepKwh = meanPowerKw * 8760;
    const rawFc = (aepKwh / (ratedKw * 8760)) * 100;
    const capacityFactorPct = Math.min(100, Math.max(0, Number.isFinite(rawFc) ? rawFc : 0));

    const annualOmBrl = capexBrl * (omPctCapex / 100);
    const lcoeBrlKwh = aepKwh > 0 ? ((capexBrl / lifetimeYears) + annualOmBrl) / aepKwh : null;
    const annualGrossSavingsBrl = aepKwh * tariffBrlKwh;
    const annualNetSavingsBrl = annualGrossSavingsBrl - annualOmBrl;
    const paybackYears = annualNetSavingsBrl > 0 ? capexBrl / annualNetSavingsBrl : null;

    const warnings = [];
    if (vMeanMs < cutInMs) {
      warnings.push("Velocidade média do vento (" + fmtNumBr(vMeanMs, 1) + " m/s) abaixo do cut-in (" + fmtNumBr(cutInMs, 1) + " m/s): geração dependerá apenas de rajadas acima do corte.");
    }
    if (capacityFactorPct < 15) {
      warnings.push("Fator de capacidade baixo (< 15%): avalie torre mais alta ou solução solar FV para melhor retorno.");
    }
    if (paybackYears == null || paybackYears > lifetimeYears) {
      warnings.push("Economia líquida anual não amortiza o CAPEX dentro da vida útil (" + lifetimeYears + " anos).");
    }

    const bins = regimes.map((r) => {
      const probPct = Math.min(100, Math.max(0, r.prob * 100));
      const hoursYear = Math.min(8760, Math.max(0, r.prob * 8760));
      const binMeanKw = r.prob > 0 ? (r.powerGross / r.prob) * lossFactor : 0;
      const binAepKwh = Math.max(0, r.powerGross * lossFactor * 8760);
      const sharePct = aepKwh > 0 ? Math.min(100, Math.max(0, (binAepKwh / aepKwh) * 100)) : 0;
      return {
        key: r.key,
        label: r.label,
        rangeLabel: r.rangeLabel,
        probabilityPct: safeRound(probPct, 1),
        hoursYear: Math.round(hoursYear),
        meanPowerKw: safeRound(binMeanKw, 2),
        aepKwh: Math.round(binAepKwh),
        sharePct: safeRound(sharePct, 1)
      };
    });

    return {
      ok: true,
      turbine: {
        id: turbine.id,
        name: turbine.name,
        ratedKw,
        cutInMs,
        ratedMs,
        cutOutMs,
        rotorDiameterM,
        priceBrl
      },
      inputs: {
        vMeanMs: safeRound(vMeanMs, 2),
        k: safeRound(k, 2),
        altitudeM: safeRound(altitudeM, 0),
        lossesPct: safeRound(lossesPct, 1),
        tariffBrlKwh: safeRound(tariffBrlKwh, 3),
        omPctCapex: safeRound(omPctCapex, 2),
        lifetimeYears: safeRound(lifetimeYears, 0),
        capexBrl: Math.round(capexBrl),
        capexEstimated
      },
      weibull: {
        k: safeRound(k, 2),
        cScaleMs: safeRound(cScaleMs, 4),
        gammaValue: safeRound(gammaValue, 6),
        vMeanMs: safeRound(vMeanMs, 2),
        rhoKgM3: safeRound(rhoKgM3, 4),
        rhoRatio: safeRound(rhoRatio, 4)
      },
      metrics: {
        meanPowerKw: safeRound(meanPowerKw, 3),
        aepKwh: Math.round(aepKwh),
        aepMwh: safeRound(aepKwh / 1000, 2),
        capacityFactorPct: safeRound(capacityFactorPct, 1),
        lcoeBrlKwh: lcoeBrlKwh != null ? safeRound(lcoeBrlKwh, 3) : null,
        annualGrossSavingsBrl: Math.round(annualGrossSavingsBrl),
        annualOmBrl: Math.round(annualOmBrl),
        annualNetSavingsBrl: Math.round(annualNetSavingsBrl),
        paybackYears: paybackYears != null ? safeRound(paybackYears, 1) : null,
        capexBrl: Math.round(capexBrl)
      },
      bins,
      warnings
    };
  }

  function calculateWindGeneration(input) {
    return calculateWindWeibullAep(input);
  }

  function initWindWeibullCalculator(catalog) {
    const root = document.querySelector("[data-wind-weibull-calc]");
    if (!root) return;

    const turbines = (catalog && Array.isArray(catalog.turbines) && catalog.turbines.length)
      ? catalog.turbines
      : DEFAULT_CATALOG.turbines;

    const selectEl = root.querySelector("#ww-turbine");
    const vMeanEl = root.querySelector("#ww-vmean");
    const kEl = root.querySelector("#ww-k");
    const altEl = root.querySelector("#ww-altitude");
    const lossesEl = root.querySelector("#ww-losses");
    const tariffEl = root.querySelector("#ww-tariff");
    const omEl = root.querySelector("#ww-om");
    const lifeEl = root.querySelector("#ww-lifetime");

    const statusEl = root.querySelector("[data-ww-status]");
    const aepEl = root.querySelector("[data-ww-aep]");
    const fcEl = root.querySelector("[data-ww-fc]");
    const cScaleEl = root.querySelector("[data-ww-cscale]");
    const lcoeEl = root.querySelector("[data-ww-lcoe-payback]");
    const tbodyEl = root.querySelector("[data-ww-table-body]");
    const noteEl = root.querySelector("[data-ww-note]");
    const warningsEl = root.querySelector("[data-ww-warnings]");
    const specBtn = root.querySelector("[data-ww-spec]");
    const simBtn = root.querySelector("[data-ww-sim]");

    if (selectEl) {
      selectEl.innerHTML = turbines.map((t) => {
        const kwLabel = t.ratedKw >= 1000 ? fmtNumBr(t.ratedKw / 1000, 1) + " MW" : fmtNumBr(t.ratedKw, t.ratedKw < 10 ? 1 : 0) + " kW";
        return '<option value="' + esc(t.id) + '">' + esc(t.name) + " (" + kwLabel + " · cut-in " + fmtNumBr(t.cutInMs, 1) + " m/s)</option>";
      }).join("");
      const defaultModel = turbines.find((t) => t.id === "turbine-10kw") || turbines[0];
      if (defaultModel) selectEl.value = defaultModel.id;
    }

    let currentTurbine = turbines[0] || null;

    function update() {
      const selectedId = selectEl ? selectEl.value : (turbines[0] && turbines[0].id);
      currentTurbine = turbines.find((t) => t.id === selectedId) || turbines[0];

      const res = calculateWindWeibullAep({
        turbine: currentTurbine,
        vMeanMs: vMeanEl ? vMeanEl.value : 6.5,
        k: kEl ? kEl.value : 2.0,
        altitudeM: altEl ? altEl.value : 100,
        lossesPct: lossesEl ? lossesEl.value : 12,
        tariffBrlKwh: tariffEl ? tariffEl.value : 0.85,
        omPctCapex: omEl ? omEl.value : 2.0,
        lifetimeYears: lifeEl ? lifeEl.value : 20
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Dados inválidos";
          statusEl.className = "calc-status-badge status-danger";
        }
        if (aepEl) aepEl.textContent = "—";
        if (fcEl) fcEl.textContent = "—";
        if (cScaleEl) cScaleEl.textContent = "—";
        if (lcoeEl) lcoeEl.textContent = "—";
        if (tbodyEl) {
          tbodyEl.innerHTML = '<tr><th scope="row">Erro de validação</th><td colspan="4">' + esc(res.error) + "</td></tr>";
        }
        if (noteEl) noteEl.textContent = res.error;
        if (warningsEl) {
          warningsEl.innerHTML = "";
          warningsEl.classList.add("hidden");
        }
        return;
      }

      const m = res.metrics;
      const w = res.weibull;
      const fcStatus = m.capacityFactorPct >= 28 ? "status-ok" : (m.capacityFactorPct >= 15 ? "status-warn" : "status-danger");
      const fcLabel = m.capacityFactorPct >= 28 ? "Alto potencial eólico" : (m.capacityFactorPct >= 15 ? "Viabilidade moderada" : "Baixo potencial no local");

      if (statusEl) {
        statusEl.textContent = fcLabel;
        statusEl.className = "calc-status-badge " + fcStatus;
      }
      if (aepEl) {
        aepEl.textContent = m.aepKwh >= 100000
          ? fmtNumBr(m.aepMwh, 1) + " MWh/ano"
          : fmtNumBr(m.aepKwh, 0) + " kWh/ano";
      }
      if (fcEl) fcEl.textContent = fmtNumBr(m.capacityFactorPct, 1) + "%";
      if (cScaleEl) cScaleEl.textContent = fmtNumBr(w.cScaleMs, 2) + " m/s (k=" + fmtNumBr(w.k, 1) + ")";
      if (lcoeEl) {
        const lcoeTxt = m.lcoeBrlKwh != null ? "R$ " + fmtNumBr(m.lcoeBrlKwh, 2) + "/kWh" : "—";
        const pbTxt = m.paybackYears != null ? fmtNumBr(m.paybackYears, 1) + " anos" : "Sem retorno";
        lcoeEl.textContent = lcoeTxt + " · " + pbTxt;
      }

      if (tbodyEl) {
        tbodyEl.innerHTML = res.bins.map((b) => (
          "<tr>" +
            '<th scope="row">' + esc(b.label) + ' <span class="muted">(' + esc(b.rangeLabel) + ")</span></th>" +
            '<td class="num">' + fmtNumBr(b.probabilityPct, 1) + "%</td>" +
            '<td class="num">' + fmtNumBr(b.hoursYear, 0) + " h</td>" +
            '<td class="num">' + fmtNumBr(b.meanPowerKw, 2) + " kW</td>" +
            '<td class="num">' + fmtNumBr(b.aepKwh, 0) + " kWh (" + fmtNumBr(b.sharePct, 0) + "%)</td>" +
          "</tr>"
        )).join("");
      }

      if (noteEl) {
        const capexNote = res.inputs.capexEstimated
          ? "CAPEX instalado estimado (1,35× equipamento): " + fmtBrl(m.capexBrl)
          : "CAPEX informado: " + fmtBrl(m.capexBrl);
        noteEl.textContent = "Curva " + res.turbine.name + " (cut-in " + fmtNumBr(res.turbine.cutInMs, 1) +
          " / nominal " + fmtNumBr(res.turbine.ratedMs, 1) + " / cut-out " + fmtNumBr(res.turbine.cutOutMs, 1) +
          " m/s) · Densidade do ar " + fmtNumBr(w.rhoKgM3, 3) + " kg/m³ · " + capexNote +
          " · Economia líquida: " + fmtBrl(m.annualNetSavingsBrl) + "/ano.";
      }

      if (warningsEl) {
        if (res.warnings.length) {
          warningsEl.innerHTML = res.warnings.map((msg) => "<li>" + esc(msg) + "</li>").join("");
          warningsEl.classList.remove("hidden");
        } else {
          warningsEl.innerHTML = "";
          warningsEl.classList.add("hidden");
        }
      }
    }

    [selectEl, vMeanEl, kEl, altEl, lossesEl, tariffEl, omEl, lifeEl].filter(Boolean).forEach((el) => {
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    });

    root.querySelectorAll("[data-ww-k-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (kEl) {
          kEl.value = btn.getAttribute("data-ww-k-preset");
          update();
        }
      });
    });

    root.querySelectorAll("[data-ww-v-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (vMeanEl) {
          vMeanEl.value = btn.getAttribute("data-ww-v-preset");
          update();
        }
      });
    });

    if (specBtn) {
      specBtn.addEventListener("click", () => {
        if (currentTurbine) openSpecModal(Object.assign({ group: "turbines" }, currentTurbine), specBtn);
      });
    }

    if (simBtn) {
      simBtn.addEventListener("click", () => {
        if (currentTurbine) saveItemToKit(Object.assign({ group: "turbines" }, currentTurbine));
      });
    }

    update();
  }

  /* ---------- PWA Offline Banner (#rh-offline-banner) Idempotente (QA Rodada 7) ---------- */
  function initOfflineBanner() {
    if (typeof document === "undefined" || !document.body) return;
    let banner = document.getElementById("rh-offline-banner");
    let dismissBtn = document.getElementById("rh-offline-dismiss");

    if (!banner) {
      banner = document.createElement("div");
      banner.id = "rh-offline-banner";
      banner.className = "rh-offline-banner";
      banner.setAttribute("role", "status");
      banner.setAttribute("aria-live", "polite");
      banner.hidden = true;
      banner.style.cssText = [
        "position:sticky",
        "top:0",
        "z-index:1025",
        "display:none",
        "align-items:center",
        "justify-content:center",
        "gap:0.75rem",
        "padding:0.55rem 1rem",
        "background:#1e293b",
        "border-bottom:1px solid rgba(251,191,36,0.45)",
        "color:#fde68a",
        "font-size:0.875rem",
        "line-height:1.4",
        "box-sizing:border-box",
        "max-width:100%"
      ].join(";");

      const textSpan = document.createElement("span");
      textSpan.className = "rh-offline-banner-text";
      textSpan.textContent = "▲ Modo offline ativo — exibindo biblioteca e calculadoras em cache local.";

      dismissBtn = document.createElement("button");
      dismissBtn.type = "button";
      dismissBtn.id = "rh-offline-dismiss";
      dismissBtn.className = "rh-offline-dismiss";
      dismissBtn.setAttribute("aria-label", "Fechar aviso de modo offline");
      dismissBtn.textContent = "✕";
      dismissBtn.style.cssText = [
        "display:inline-flex",
        "align-items:center",
        "justify-content:center",
        "min-width:32px",
        "min-height:32px",
        "background:transparent",
        "border:1px solid rgba(251,191,36,0.4)",
        "border-radius:6px",
        "color:#fde68a",
        "cursor:pointer",
        "flex-shrink:0"
      ].join(";");

      banner.appendChild(textSpan);
      banner.appendChild(dismissBtn);

      const skipLink = document.body.querySelector(".skip-link");
      if (skipLink && skipLink.nextSibling) {
        document.body.insertBefore(banner, skipLink.nextSibling);
      } else {
        document.body.insertBefore(banner, document.body.firstChild);
      }
    }

    if (banner.dataset.rhOfflineBound === "1") return;
    banner.dataset.rhOfflineBound = "1";

    let dismissed = false;
    function syncOffline() {
      const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
      if (!isOffline) dismissed = false;
      const show = isOffline && !dismissed;
      banner.hidden = !show;
      banner.style.display = show ? "flex" : "none";
      banner.classList.toggle("hidden", !show);
    }

    if (dismissBtn) {
      dismissBtn.addEventListener("click", () => {
        dismissed = true;
        syncOffline();
      });
    }

    if (typeof window !== "undefined") {
      window.addEventListener("offline", syncOffline);
      window.addEventListener("online", syncOffline);
    }
    syncOffline();
  }

  // =========================================================================
  // Calculadora de Bombeamento Solar Off-Grid vs. Diesel (Agronegócio & Rural)
  // =========================================================================
  function calculateSolarWaterPumping(input) {
    const src = input && typeof input === "object" ? input : {};
    function parseStrict(val, fallback) {
      if (val === undefined) return fallback;
      if (val === null || val === "" || typeof val === "boolean") return NaN;
      const n = Number(val);
      return Number.isFinite(n) ? n : NaN;
    }

    const dailyFlowM3 = parseStrict(src.dailyFlowM3, 40);
    const totalHeadM = parseStrict(src.totalHeadM, 50);
    const hspHoursDay = parseStrict(src.hspHoursDay, 5.4);
    const pumpEfficiency = parseStrict(src.pumpEfficiency, 0.55);

    let pvDeratingFactor;
    let pvLossPct;
    if (src.pvDeratingFactor !== undefined) {
      pvDeratingFactor = parseStrict(src.pvDeratingFactor, 0.78);
      pvLossPct = Number.isFinite(pvDeratingFactor) ? (1 - pvDeratingFactor) * 100 : NaN;
    } else if (src.pvLossPct !== undefined) {
      pvLossPct = parseStrict(src.pvLossPct, 22);
      pvDeratingFactor = Number.isFinite(pvLossPct) ? 1 - pvLossPct / 100 : NaN;
    } else {
      pvDeratingFactor = 0.78;
      pvLossPct = 22;
    }

    const autonomyDays = parseStrict(src.autonomyDays, 2.5);
    const operatingDaysYear = parseStrict(src.operatingDaysYear, 365);
    const dieselPriceBrlL = parseStrict(src.dieselPriceBrlL, 6.20);
    const dieselLitersPerKwh = parseStrict(src.dieselLitersPerKwh, 0.38);
    const dieselMaintBrlYear = parseStrict(src.dieselMaintBrlYear, 1800);
    const solarCapexBrlPerKwp = parseStrict(src.solarCapexBrlPerKwp, 6200);
    const solarOmPctYear = parseStrict(src.solarOmPctYear, 1.5);
    const dieselCo2KgPerLiter = parseStrict(src.dieselCo2KgPerLiter, 2.68);

    if (!Number.isFinite(dailyFlowM3) || dailyFlowM3 <= 0) {
      return { ok: false, error: "Vazão diária (Q) deve ser maior que 0 m³/dia." };
    }
    if (!Number.isFinite(totalHeadM) || totalHeadM <= 0) {
      return { ok: false, error: "Altura Manométrica Total (AMT) deve ser maior que 0 m." };
    }
    if (!Number.isFinite(hspHoursDay) || hspHoursDay <= 0) {
      return { ok: false, error: "HSP deve ser maior que 0 h/dia." };
    }
    if (!Number.isFinite(pumpEfficiency) || pumpEfficiency < 0.25 || pumpEfficiency > 0.85) {
      return { ok: false, error: "Eficiência do conjunto motobomba (η) deve estar entre 0,25 e 0,85." };
    }
    if (!Number.isFinite(pvDeratingFactor) || pvDeratingFactor <= 0 || pvDeratingFactor > 1) {
      return { ok: false, error: "Fator de desempenho FV (PR) deve estar em (0, 1] (perdas < 100%)." };
    }
    if (!Number.isFinite(autonomyDays) || autonomyDays <= 0) {
      return { ok: false, error: "Autonomia do reservatório deve ser maior que 0 dias." };
    }
    if (!Number.isFinite(operatingDaysYear) || operatingDaysYear <= 0 || operatingDaysYear > 366) {
      return { ok: false, error: "Dias de operação/ano deve estar entre 1 e 366." };
    }
    if (!Number.isFinite(dieselPriceBrlL) || dieselPriceBrlL <= 0) {
      return { ok: false, error: "Preço do diesel deve ser maior que 0 R$/L." };
    }
    if (!Number.isFinite(dieselLitersPerKwh) || dieselLitersPerKwh <= 0) {
      return { ok: false, error: "Consumo específico do diesel deve ser maior que 0 L/kWh." };
    }
    if (!Number.isFinite(dieselMaintBrlYear) || dieselMaintBrlYear < 0) {
      return { ok: false, error: "Manutenção anual do diesel deve ser >= 0 R$/ano." };
    }
    if (!Number.isFinite(solarCapexBrlPerKwp) || solarCapexBrlPerKwp <= 0) {
      return { ok: false, error: "CAPEX solar deve ser maior que 0 R$/kWp." };
    }
    if (!Number.isFinite(solarOmPctYear) || solarOmPctYear < 0) {
      return { ok: false, error: "O&M solar anual deve ser >= 0%." };
    }
    if (!Number.isFinite(dieselCo2KgPerLiter) || dieselCo2KgPerLiter <= 0) {
      return { ok: false, error: "Fator de emissão CO₂ do diesel deve ser maior que 0 kgCO₂/L." };
    }

    // Física hidráulica e dimensionamento FV
    const hydraulicEnergyKwhDay = (dailyFlowM3 * totalHeadM) / 367;
    const electricalEnergyKwhDay = hydraulicEnergyKwhDay / pumpEfficiency;
    const recommendedPvKwp = electricalEnergyKwhDay / (hspHoursDay * pvDeratingFactor);
    const reservoirVolumeM3 = dailyFlowM3 * autonomyDays;
    const reservoirLiters = reservoirVolumeM3 * 1000;
    const recommendedPumpPowerKw = electricalEnergyKwhDay / hspHoursDay;
    const annualHydraulicKwh = hydraulicEnergyKwhDay * operatingDaysYear;
    const annualElectricalKwh = electricalEnergyKwhDay * operatingDaysYear;

    // Comparativo determinístico vs. Motobomba Diesel
    const dieselLitersYear = annualElectricalKwh * dieselLitersPerKwh;
    const dieselFuelCostBrlYear = dieselLitersYear * dieselPriceBrlL;
    const dieselTotalCostBrlYear = dieselFuelCostBrlYear + dieselMaintBrlYear;
    const solarCapexBrl = recommendedPvKwp * solarCapexBrlPerKwp;
    const solarOmBrlYear = solarCapexBrl * (solarOmPctYear / 100);
    const annualSavingsBrl = dieselTotalCostBrlYear - solarOmBrlYear;
    const paybackYears = annualSavingsBrl > 0 ? solarCapexBrl / annualSavingsBrl : null;
    const co2AvoidedTonsYear = (dieselLitersYear * dieselCo2KgPerLiter) / 1000;
    const savings10YearsBrl = annualSavingsBrl * 10 - solarCapexBrl;
    const dieselTotal10YearsBrl = dieselTotalCostBrlYear * 10;
    const solarTotal10YearsBrl = solarCapexBrl + solarOmBrlYear * 10;

    // Sugestão de módulos do catálogo (preferência 550W–600W)
    const catalogPanels = Array.isArray(src.panels)
      ? src.panels
      : (typeof window !== "undefined" && window.RenewHubCatalog && Array.isArray(window.RenewHubCatalog.panels)
          ? window.RenewHubCatalog.panels
          : []);
    let refPanel = null;
    if (catalogPanels.length > 0) {
      const candidates = catalogPanels.filter((p) => p && Number.isFinite(Number(p.watts)) && Number(p.watts) >= 540 && Number(p.watts) <= 620);
      refPanel = candidates.find((p) => Number(p.watts) === 550) || candidates[0] || catalogPanels[0];
    }
    const panelWatts = refPanel && Number(refPanel.watts) > 0 ? Number(refPanel.watts) : 550;
    const suggestedPanelCount = Math.max(1, Math.ceil((recommendedPvKwp * 1000) / panelWatts));
    const suggestedArrayKwp = (suggestedPanelCount * panelWatts) / 1000;
    const suggestedPanelName = refPanel && refPanel.name ? refPanel.name : ("Módulo FV " + panelWatts + "W");

    return {
      ok: true,
      inputs: {
        dailyFlowM3,
        totalHeadM,
        hspHoursDay,
        pumpEfficiency,
        pvDeratingFactor,
        pvLossPct,
        autonomyDays,
        operatingDaysYear,
        dieselPriceBrlL,
        dieselLitersPerKwh,
        dieselMaintBrlYear,
        solarCapexBrlPerKwp,
        solarOmPctYear,
        dieselCo2KgPerLiter
      },
      hydraulicEnergyKwhDay,
      electricalEnergyKwhDay,
      recommendedPvKwp,
      reservoirVolumeM3,
      reservoirLiters,
      recommendedPumpPowerKw,
      annualHydraulicKwh,
      annualElectricalKwh,
      dieselLitersYear,
      dieselFuelCostBrlYear,
      dieselTotalCostBrlYear,
      solarCapexBrl,
      solarOmBrlYear,
      annualSavingsBrl,
      paybackYears,
      co2AvoidedTonsYear,
      savings10YearsBrl,
      dieselTotal10YearsBrl,
      solarTotal10YearsBrl,
      suggestedPanelWatts: panelWatts,
      suggestedPanelCount,
      suggestedArrayKwp,
      suggestedPanelName
    };
  }

  function initSolarWaterPumpingCalculator(catalog) {
    const root = document.querySelector("[data-solar-pumping-calc]");
    if (!root) return;
    const form = root.querySelector("#solar-pumping-form");
    if (!form) return;

    const statusEl = root.querySelector("[data-swp-status]");
    const alertEl = root.querySelector("[data-swp-alert]");
    const kpiPvEl = root.querySelector("[data-swp-kpi-pv]");
    const kpiPvSubEl = root.querySelector("[data-swp-kpi-pv-sub]");
    const kpiResEl = root.querySelector("[data-swp-kpi-reservoir]");
    const kpiResSubEl = root.querySelector("[data-swp-kpi-reservoir-sub]");
    const kpiSavEl = root.querySelector("[data-swp-kpi-savings]");
    const kpiSavSubEl = root.querySelector("[data-swp-kpi-savings-sub]");
    const kpiCo2El = root.querySelector("[data-swp-kpi-co2]");
    const kpiCo2SubEl = root.querySelector("[data-swp-kpi-co2-sub]");
    const tbodyEl = root.querySelector("[data-swp-tbody]");
    const noteEl = root.querySelector("[data-swp-note]");

    function getVal(id) {
      const el = form.querySelector("#" + id);
      return el ? el.value : "";
    }
    function setVal(id, v) {
      const el = form.querySelector("#" + id);
      if (el) el.value = String(v);
    }

    function fmtMoney(v) {
      if (!Number.isFinite(v)) return "—";
      return "R$ " + Math.round(v).toLocaleString("pt-BR");
    }

    function render() {
      const res = calculateSolarWaterPumping({
        dailyFlowM3: getVal("swp-flow"),
        totalHeadM: getVal("swp-head"),
        hspHoursDay: getVal("swp-hsp"),
        pumpEfficiency: getVal("swp-eff"),
        pvLossPct: getVal("swp-loss"),
        autonomyDays: getVal("swp-autonomy"),
        operatingDaysYear: getVal("swp-days"),
        dieselPriceBrlL: getVal("swp-diesel-price"),
        dieselLitersPerKwh: getVal("swp-diesel-cons"),
        dieselMaintBrlYear: getVal("swp-diesel-maint"),
        solarCapexBrlPerKwp: getVal("swp-solar-capex"),
        solarOmPctYear: getVal("swp-solar-om"),
        panels: catalog && Array.isArray(catalog.panels) ? catalog.panels : undefined
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Verifique os parâmetros";
          statusEl.className = "calc-status-badge calc-status-warn";
        }
        if (alertEl) {
          alertEl.textContent = res.error;
          alertEl.classList.remove("hidden");
        }
        if (kpiPvEl) kpiPvEl.textContent = "—";
        if (kpiPvSubEl) kpiPvSubEl.textContent = "";
        if (kpiResEl) kpiResEl.textContent = "—";
        if (kpiResSubEl) kpiResSubEl.textContent = "";
        if (kpiSavEl) kpiSavEl.textContent = "—";
        if (kpiSavSubEl) kpiSavSubEl.textContent = "";
        if (kpiCo2El) kpiCo2El.textContent = "—";
        if (kpiCo2SubEl) kpiCo2SubEl.textContent = "";
        if (tbodyEl) {
          tbodyEl.innerHTML = '<tr><th scope="row">Entrada inválida</th><td colspan="2">' + esc(res.error) + "</td></tr>";
        }
        return;
      }

      if (alertEl) {
        alertEl.textContent = "";
        alertEl.classList.add("hidden");
      }
      if (statusEl) {
        statusEl.textContent = res.paybackYears !== null
          ? "Viável · Payback " + fmtNumBr(res.paybackYears, 1) + " anos"
          : "Dimensionado (sem payback positivo)";
        statusEl.className = res.paybackYears !== null && res.paybackYears <= 6
          ? "calc-status-badge calc-status-ok"
          : "calc-status-badge calc-status-warn";
      }

      if (kpiPvEl) kpiPvEl.textContent = fmtNumBr(res.recommendedPvKwp, 2) + " kWp";
      if (kpiPvSubEl) {
        kpiPvSubEl.textContent = "E_h " + fmtNumBr(res.hydraulicEnergyKwhDay, 2) + " kWh/dia · "
          + res.suggestedPanelCount + "× " + res.suggestedPanelWatts + "W (" + fmtNumBr(res.suggestedArrayKwp, 2) + " kWp)";
      }

      if (kpiResEl) kpiResEl.textContent = fmtNumBr(res.reservoirVolumeM3, 1) + " m³";
      if (kpiResSubEl) {
        kpiResSubEl.textContent = Math.round(res.reservoirLiters).toLocaleString("pt-BR") + " L ("
          + fmtNumBr(res.inputs.autonomyDays, 1) + " dias · bomba ~" + fmtNumBr(res.recommendedPumpPowerKw, 2) + " kW)";
      }

      if (kpiSavEl) kpiSavEl.textContent = fmtMoney(res.annualSavingsBrl) + "/ano";
      if (kpiSavSubEl) {
        kpiSavSubEl.textContent = res.paybackYears !== null
          ? "Payback simples: " + fmtNumBr(res.paybackYears, 1) + " anos"
          : "Economia anual não positiva";
      }

      if (kpiCo2El) kpiCo2El.textContent = Math.round(res.dieselLitersYear).toLocaleString("pt-BR") + " L/ano";
      if (kpiCo2SubEl) {
        kpiCo2SubEl.textContent = fmtNumBr(res.co2AvoidedTonsYear, 2) + " tCO₂/ano evitados (2,68 kg/L)";
      }

      if (tbodyEl) {
        tbodyEl.innerHTML = [
          '<tr><th scope="row">Energia / Combustível anual</th><td class="num">' + fmtNumBr(res.annualElectricalKwh, 0) + ' kWh/ano (solar)</td><td class="num">' + Math.round(res.dieselLitersYear).toLocaleString("pt-BR") + ' L diesel/ano</td></tr>',
          '<tr><th scope="row">Custo operacional anual</th><td class="num">' + fmtMoney(res.solarOmBrlYear) + '/ano (O&amp;M ' + fmtNumBr(res.inputs.solarOmPctYear, 1) + '%)</td><td class="num">' + fmtMoney(res.dieselTotalCostBrlYear) + '/ano (comb. + manut.)</td></tr>',
          '<tr><th scope="row">Investimento inicial (CAPEX)</th><td class="num">' + fmtMoney(res.solarCapexBrl) + ' (' + res.suggestedPanelCount + '× ' + res.suggestedPanelWatts + 'W)</td><td class="num">Base existente / R$ 0 adicional</td></tr>',
          '<tr><th scope="row">Emissões CO₂/ano (IPCC/MCTI)</th><td class="num">0,00 tCO₂/ano</td><td class="num">' + fmtNumBr(res.co2AvoidedTonsYear, 2) + ' tCO₂/ano</td></tr>',
          '<tr><th scope="row">Custo acumulado em 10 anos</th><td class="num">' + fmtMoney(res.solarTotal10YearsBrl) + ' (saldo ' + (res.savings10YearsBrl >= 0 ? "+" : "") + fmtMoney(res.savings10YearsBrl) + ')</td><td class="num">' + fmtMoney(res.dieselTotal10YearsBrl) + '</td></tr>'
        ].join("");
      }

      if (noteEl) {
        noteEl.textContent = "Fórmula hidráulica: E_h = (Q × AMT) / 367 = " + fmtNumBr(res.hydraulicEnergyKwhDay, 2)
          + " kWh/dia · E_el = E_h / η = " + fmtNumBr(res.electricalEnergyKwhDay, 2)
          + " kWh/dia · Arranjo sugerido: " + res.suggestedPanelCount + "× " + res.suggestedPanelName
          + " · Diesel: R$ " + fmtNumBr(res.inputs.dieselPriceBrlL, 2) + "/L, " + fmtNumBr(res.inputs.dieselLitersPerKwh, 2)
          + " L/kWh, fator IPCC/MCTI 2,68 kgCO₂/L.";
      }
    }

    root.querySelectorAll("[data-swp-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = btn.getAttribute("data-flow");
        const h = btn.getAttribute("data-head");
        const a = btn.getAttribute("data-autonomy");
        if (q) setVal("swp-flow", q);
        if (h) setVal("swp-head", h);
        if (a) setVal("swp-autonomy", a);
        render();
      });
    });

    root.querySelectorAll("[data-swp-autonomy-btn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const a = btn.getAttribute("data-swp-autonomy-btn");
        if (a) setVal("swp-autonomy", a);
        render();
      });
    });

    form.addEventListener("input", render);
    form.addEventListener("change", render);
    render();
  }


  function resolveBrazilCo2Factor(mode) {
    const key = String(mode || "avoided").toLowerCase().trim();
    const isInventory =
      key === "inventory" ||
      key === "average" ||
      key === "scope2" ||
      key === "fator_medio" ||
      key === "medio";
    const FALLBACK = isInventory ? 0.0461 : 0.2870;
    try {
      const bench =
        (typeof window !== "undefined" &&
          (window.RenewHubBenchmarks || (window.RenewHubCatalog && window.RenewHubCatalog.benchmarks))) ||
        (typeof globalThis !== "undefined" &&
          (globalThis.RenewHubBenchmarks || (globalThis.RenewHubCatalog && globalThis.RenewHubCatalog.benchmarks))) ||
        null;
      if (bench && typeof bench.getBrazilCo2Factor === "function") {
        const raw = bench.getBrazilCo2Factor(isInventory ? "inventory" : "avoided");
        if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
        if (raw && typeof raw === "object") {
          const candidate =
            raw.factorKgPerKwh ?? raw.kgCo2PerKwh ?? raw.kgCO2PerKwh ?? raw.value;
          const n = Number(candidate);
          if (Number.isFinite(n) && n > 0) return n;
        }
      }
      if (bench && bench.co2GridBrazil) {
        const obj = isInventory ? bench.co2GridBrazil.averageFactor : bench.co2GridBrazil.operatingMargin;
        const n = Number(obj && (obj.kgCO2PerKwh ?? obj.tCO2PerMwh ?? obj.value));
        if (Number.isFinite(n) && n > 0) return n;
      }
    } catch (_) {
      // fallback deterministic factor
    }
    return FALLBACK;
  }

  function resolveBrazilCo2AvoidedFactor() {
    return resolveBrazilCo2Factor("avoided");
  }

  const WATER_SPECIFIC_HEAT_KJ_KG_K = 4.186;
  const THERMAL_FUEL_DEFAULTS = Object.freeze({
    resistance: Object.freeze({
      label: "Resistência Elétrica",
      efficiency: 0.95,
      efficiencyPct: 95
    }),
    glp: Object.freeze({
      label: "GLP",
      pciKwhPerKg: 12.8,
      efficiency: 0.84,
      heatPumpBaselineEfficiencyPct: 82,
      co2KgPerKg: 2.98,
      solarThermalPriceBrlKg: 8.50,
      heatPumpPriceBrlKg: 9.50
    }),
    gn: Object.freeze({
      label: "Gás Natural (GN)",
      pciKwhPerM3: 9.4,
      efficiency: 0.85,
      heatPumpBaselineEfficiencyPct: 85,
      co2KgPerM3: 2.02,
      solarThermalPriceBrlM3: 5.80,
      heatPumpPriceBrlM3: 5.20
    })
  });

  /**
   * Helper compartilhado de demanda térmica da água:
   * Q = m · c · ΔT / 3600 (kWh), com c = 4,186 kJ/(kg·K) e densidade ≈ 1 kg/L.
   */
  function computeWaterThermalDemandKwh(volumeLiters, deltaTC) {
    return (volumeLiters * WATER_SPECIFIC_HEAT_KJ_KG_K * deltaTC) / 3600;
  }

  /**
   * Calculadora determinística de Aquecimento Solar Térmico (ABNT NBR 15569)
   * Coletor Plano / Tubo a Vácuo vs. Elétrico / GLP / Gás Natural (GN)
   */
  function calculateSolarThermal(input) {
    const src = input && typeof input === "object" ? input : {};
    function parseStrict(val, fallback) {
      if (val === undefined) return fallback;
      if (val === null || val === "" || typeof val === "boolean") return NaN;
      const n = Number(val);
      return Number.isFinite(n) ? n : NaN;
    }

    const rawType = src.collectorType === undefined ? "plano" : String(src.collectorType).toLowerCase().trim();
    if (rawType !== "plano" && rawType !== "vacuo") {
      return { ok: false, error: "Tipo de coletor inválido. Use 'plano' ou 'vacuo'." };
    }
    const collectorType = rawType;
    const defaultEff = collectorType === "vacuo" ? 0.74 : 0.62;
    const defaultCapexM2 = collectorType === "vacuo" ? 2900 : 2400;

    const litersDay = parseStrict(src.litersDay, 200);
    const deltaTC = parseStrict(src.deltaTC, 25);
    const hspHoursDay = parseStrict(src.hspHoursDay, 5.2);
    const collectorEfficiency = parseStrict(src.collectorEfficiency, defaultEff);
    const solarFractionPct = parseStrict(src.solarFractionPct, 75);
    const tariffBrlKwh = parseStrict(src.tariffBrlKwh, 0.95);
    const glpPriceBrlKg = parseStrict(src.glpPriceBrlKg, THERMAL_FUEL_DEFAULTS.glp.solarThermalPriceBrlKg);
    const glpPciKwhKg = parseStrict(src.glpPciKwhKg, THERMAL_FUEL_DEFAULTS.glp.pciKwhPerKg);
    const glpEfficiency = parseStrict(src.glpEfficiency, THERMAL_FUEL_DEFAULTS.glp.efficiency);
    const glpCo2KgPerKg = parseStrict(src.glpCo2KgPerKg, THERMAL_FUEL_DEFAULTS.glp.co2KgPerKg);
    const gnPriceBrlM3 = parseStrict(src.gnPriceBrlM3, THERMAL_FUEL_DEFAULTS.gn.solarThermalPriceBrlM3);
    const gnPciKwhM3 = parseStrict(src.gnPciKwhM3, THERMAL_FUEL_DEFAULTS.gn.pciKwhPerM3);
    const gnEfficiency = parseStrict(src.gnEfficiency, THERMAL_FUEL_DEFAULTS.gn.efficiency);
    const gnCo2KgPerM3 = parseStrict(src.gnCo2KgPerM3, THERMAL_FUEL_DEFAULTS.gn.co2KgPerM3);
    const capexPerM2Brl = parseStrict(src.capexPerM2Brl, defaultCapexM2);

    if (!Number.isFinite(litersDay) || litersDay <= 0) {
      return { ok: false, error: "Demanda diária (L/dia) deve ser um número maior que zero." };
    }
    if (!Number.isFinite(deltaTC) || deltaTC < 5 || deltaTC > 65) {
      return { ok: false, error: "Informe ΔT entre 5 °C e 65 °C (ABNT NBR 15569)." };
    }
    if (!Number.isFinite(hspHoursDay) || hspHoursDay <= 0) {
      return { ok: false, error: "Irradiação solar HSP (h/dia) deve ser maior que zero." };
    }
    if (!Number.isFinite(collectorEfficiency) || collectorEfficiency < 0.50 || collectorEfficiency > 0.80) {
      return { ok: false, error: "Eficiência do coletor deve estar entre 0,50 e 0,80." };
    }
    if (!Number.isFinite(solarFractionPct) || solarFractionPct <= 0 || solarFractionPct > 100) {
      return { ok: false, error: "Fração solar anual (%) deve ser maior que 0 e no máximo 100." };
    }
    if (!Number.isFinite(tariffBrlKwh) || tariffBrlKwh <= 0) {
      return { ok: false, error: "Tarifa elétrica (R$/kWh) deve ser maior que zero." };
    }
    if (!Number.isFinite(glpPriceBrlKg) || glpPriceBrlKg <= 0) {
      return { ok: false, error: "Preço do GLP (R$/kg) deve ser maior que zero." };
    }
    if (!Number.isFinite(glpPciKwhKg) || glpPciKwhKg <= 0) {
      return { ok: false, error: "PCI do GLP (kWh/kg) deve ser maior que zero." };
    }
    if (!Number.isFinite(glpEfficiency) || glpEfficiency <= 0 || glpEfficiency > 1) {
      return { ok: false, error: "Eficiência do aquecedor GLP deve ser maior que 0 e no máximo 1." };
    }
    if (!Number.isFinite(glpCo2KgPerKg) || glpCo2KgPerKg <= 0) {
      return { ok: false, error: "Fator de emissão do GLP (kgCO₂/kg) deve ser maior que zero." };
    }
    if (!Number.isFinite(gnPriceBrlM3) || gnPriceBrlM3 <= 0) {
      return { ok: false, error: "Tarifa de Gás Natural (R$/m³) deve ser maior que zero." };
    }
    if (!Number.isFinite(gnPciKwhM3) || gnPciKwhM3 <= 0) {
      return { ok: false, error: "PCI do Gás Natural (kWh/m³) deve ser maior que zero." };
    }
    if (!Number.isFinite(gnEfficiency) || gnEfficiency <= 0 || gnEfficiency > 1) {
      return { ok: false, error: "Eficiência do aquecedor a Gás Natural deve ser maior que 0 e no máximo 1." };
    }
    if (!Number.isFinite(gnCo2KgPerM3) || gnCo2KgPerM3 <= 0) {
      return { ok: false, error: "Fator de emissão do Gás Natural (kgCO₂/m³) deve ser maior que zero." };
    }
    if (!Number.isFinite(capexPerM2Brl) || capexPerM2Brl <= 0) {
      return { ok: false, error: "CAPEX por m² (R$/m²) deve ser maior que zero." };
    }

    const dailyThermalKwh = computeWaterThermalDemandKwh(litersDay, deltaTC);
    const solarThermalKwhDay = dailyThermalKwh * (solarFractionPct / 100);
    const collectorAreaM2 = solarThermalKwhDay / (hspHoursDay * collectorEfficiency);
    const collectors2m2Count = Math.max(1, Math.ceil(collectorAreaM2 / 2.0));
    const boilerVolumeL = Math.max(100, Math.ceil((litersDay * 1.15) / 50) * 50);
    const capexBrl = Math.max(collectorAreaM2, 2.0) * capexPerM2Brl;

    const co2KgPerKwh = resolveBrazilCo2AvoidedFactor();

    // vs. Elétrico (chuveiro / boiler elétrico η = 0.95)
    const electricKwhYear = (solarThermalKwhDay * 365) / THERMAL_FUEL_DEFAULTS.resistance.efficiency;
    const annualSavingsElectricBrl = electricKwhYear * tariffBrlKwh;
    const paybackElectricYears = annualSavingsElectricBrl > 0 ? capexBrl / annualSavingsElectricBrl : null;
    const co2AvoidedElectricTonsYear = (electricKwhYear * co2KgPerKwh) / 1000;

    // vs. GLP (PCI padrão 12.8 kWh/kg, η padrão 0.84, IPCC 2.98 kgCO2/kg)
    const glpKgYear = (solarThermalKwhDay * 365) / (glpPciKwhKg * glpEfficiency);
    const annualSavingsGlpBrl = glpKgYear * glpPriceBrlKg;
    const paybackGlpYears = annualSavingsGlpBrl > 0 ? capexBrl / annualSavingsGlpBrl : null;
    const co2AvoidedGlpTonsYear = (glpKgYear * glpCo2KgPerKg) / 1000;

    // vs. Gás Natural (PCI padrão 9.4 kWh/m³, η padrão 0.85, IPCC/MCTI 2.02 kgCO2/m³)
    const gnM3Year = (solarThermalKwhDay * 365) / (gnPciKwhM3 * gnEfficiency);
    const annualSavingsGnBrl = gnM3Year * gnPriceBrlM3;
    const paybackGnYears = annualSavingsGnBrl > 0 ? capexBrl / annualSavingsGnBrl : null;
    const co2AvoidedGnTonsYear = (gnM3Year * gnCo2KgPerM3) / 1000;

    return {
      ok: true,
      inputs: {
        litersDay,
        deltaTC,
        hspHoursDay,
        collectorType,
        collectorEfficiency,
        solarFractionPct,
        tariffBrlKwh,
        glpPriceBrlKg,
        glpPciKwhKg,
        glpEfficiency,
        glpCo2KgPerKg,
        gnPriceBrlM3,
        gnPciKwhM3,
        gnEfficiency,
        gnCo2KgPerM3,
        capexPerM2Brl
      },
      dailyThermalKwh,
      solarThermalKwhDay,
      annualSolarThermalKwh: solarThermalKwhDay * 365,
      collectorAreaM2,
      collectors2m2Count,
      boilerVolumeL,
      capexBrl,
      co2KgPerKwh,
      glpCo2KgPerKg,
      gnCo2KgPerM3,
      electricKwhYear,
      annualSavingsElectricBrl,
      paybackElectricYears,
      co2AvoidedElectricTonsYear,
      glpKgYear,
      annualSavingsGlpBrl,
      paybackGlpYears,
      co2AvoidedGlpTonsYear,
      gnM3Year,
      annualSavingsGnBrl,
      paybackGnYears,
      co2AvoidedGnTonsYear
    };
  }

  function initSolarThermalCalculator() {
    const root = document.querySelector("[data-solar-thermal-calc]");
    const form = document.getElementById("solar-thermal-form");
    if (!root || !form) return;

    const statusEl = root.querySelector("[data-st-status]");
    const errorEl = root.querySelector("[data-st-error]");
    const areaEl = root.querySelector("[data-st-area]");
    const platesEl = root.querySelector("[data-st-plates]");
    const boilerEl = root.querySelector("[data-st-boiler]");
    const capexEl = root.querySelector("[data-st-capex]");
    const savElecEl = root.querySelector("[data-st-savings-elec]");
    const payElecEl = root.querySelector("[data-st-payback-elec]");
    const savGlpEl = root.querySelector("[data-st-savings-glp]");
    const co2El = root.querySelector("[data-st-co2]");
    const noteEl = root.querySelector("[data-st-note]");
    const tbody = document.getElementById("solar-thermal-tbody");

    const fmt = (v, d = 2) =>
      Number.isFinite(v)
        ? v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d })
        : "—";
    const fmtBrl = (v) =>
      Number.isFinite(v)
        ? "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 })
        : "—";

    const getVal = (id) => {
      const el = document.getElementById(id);
      return el ? el.value : undefined;
    };
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = String(v);
    };

    const PRESETS = {
      residencia: { litersDay: 200, deltaTC: 25, hspHoursDay: 5.2, solarFractionPct: 75 },
      pousada: { litersDay: 600, deltaTC: 25, hspHoursDay: 5.2, solarFractionPct: 75 },
      vestiario: { litersDay: 1200, deltaTC: 22, hspHoursDay: 5.2, solarFractionPct: 75 }
    };

    function render() {
      const res = calculateSolarThermal({
        litersDay: getVal("st-liters"),
        deltaTC: getVal("st-delta-t"),
        hspHoursDay: getVal("st-hsp"),
        collectorType: getVal("st-collector-type") || "plano",
        collectorEfficiency: getVal("st-eff"),
        solarFractionPct: getVal("st-fraction"),
        tariffBrlKwh: getVal("st-tariff"),
        glpPriceBrlKg: getVal("st-glp-price"),
        glpPciKwhKg: getVal("st-glp-pci"),
        glpEfficiency: getVal("st-glp-eff"),
        gnPriceBrlM3: getVal("st-gn-price"),
        gnPciKwhM3: getVal("st-gn-pci"),
        gnEfficiency: getVal("st-gn-eff"),
        capexPerM2Brl: getVal("st-capex-m2")
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Verifique os parâmetros";
          statusEl.className = "calc-status-badge status-warn";
        }
        if (errorEl) {
          errorEl.textContent = res.error;
          errorEl.style.display = "block";
        }
        [areaEl, boilerEl, savElecEl, savGlpEl].forEach((el) => { if (el) el.textContent = "—"; });
        [platesEl, capexEl, payElecEl, co2El].forEach((el) => { if (el) el.textContent = ""; });
        if (noteEl) noteEl.textContent = "";
        if (tbody) {
          tbody.innerHTML = '<tr><td colspan="5">Corrija os campos inválidos acima para exibir o comparativo térmico.</td></tr>';
        }
        return;
      }

      if (statusEl) {
        statusEl.textContent = "Dimensionamento térmico válido";
        statusEl.className = "calc-status-badge status-ok";
      }
      if (errorEl) {
        errorEl.textContent = "";
        errorEl.style.display = "none";
      }

      const typeLabel = res.inputs.collectorType === "vacuo" ? "Tubo a Vácuo" : "Coletor Plano";
      if (areaEl) areaEl.textContent = fmt(res.collectorAreaM2, 2) + " m²";
      if (platesEl) platesEl.textContent = res.collectors2m2Count + " placa(s) de 2,0 m² (" + typeLabel + ")";
      if (boilerEl) boilerEl.textContent = res.boilerVolumeL.toLocaleString("pt-BR") + " L";
      if (capexEl) capexEl.textContent = "CAPEX est.: " + fmtBrl(res.capexBrl);
      if (savElecEl) savElecEl.textContent = fmtBrl(res.annualSavingsElectricBrl) + "/ano";
      if (payElecEl) {
        payElecEl.textContent =
          "Payback: " + fmt(res.paybackElectricYears, 1) + " anos · " +
          fmt(res.co2AvoidedElectricTonsYear, 2) + " tCO₂/ano";
      }
      if (savGlpEl) {
        savGlpEl.textContent = "GLP " + fmtBrl(res.annualSavingsGlpBrl) + " · GN " + fmtBrl(res.annualSavingsGnBrl) + "/ano";
      }
      if (co2El) {
        co2El.textContent =
          "Payback GLP " + fmt(res.paybackGlpYears, 1) + "a / GN " + fmt(res.paybackGnYears, 1) + "a · " +
          "CO₂: " + fmt(res.co2AvoidedGlpTonsYear, 2) + " / " + fmt(res.co2AvoidedGnTonsYear, 2) + " t/ano";
      }
      if (noteEl) {
        noteEl.textContent =
          "Demanda térmica diária: " + fmt(res.dailyThermalKwh, 2) + " kWh/dia (" +
          fmt(res.solarThermalKwhDay, 2) + " kWh/dia solares à fração de " +
          fmt(res.inputs.solarFractionPct, 0) + "%). Fatores de emissão: SIN " +
          fmt(res.co2KgPerKwh, 4) + " kgCO₂/kWh · GLP " +
          fmt(res.glpCo2KgPerKg, 2) + " kgCO₂/kg · GN " +
          fmt(res.gnCo2KgPerM3, 2) + " kgCO₂/m³ (IPCC/MCTI).";
      }

      if (tbody) {
        tbody.innerHTML =
          "<tr>" +
            '<th scope="row">Solar Térmico (' + typeLabel + ")</th>" +
            '<td class="num">' + fmt(res.annualSolarThermalKwh, 0) + " kWh térm./ano</td>" +
            '<td class="num">CAPEX ' + fmtBrl(res.capexBrl) + "</td>" +
            '<td class="num">Base (' + res.collectors2m2Count + "×2 m² · " + res.boilerVolumeL + " L)</td>" +
            '<td class="num">0,00 tCO₂/ano (solar)</td>' +
          "</tr>" +
          "<tr>" +
            '<th scope="row">Aquecimento Elétrico (η = 95%)</th>' +
            '<td class="num">' + fmt(res.electricKwhYear, 0) + " kWh/ano</td>" +
            '<td class="num">Economia ' + fmtBrl(res.annualSavingsElectricBrl) + "/ano</td>" +
            '<td class="num">' + fmt(res.paybackElectricYears, 1) + " anos</td>" +
            '<td class="num">' + fmt(res.co2AvoidedElectricTonsYear, 2) + " tCO₂/ano</td>" +
          "</tr>" +
          "<tr>" +
            '<th scope="row">Aquecedor a Gás GLP (PCI ' + fmt(res.inputs.glpPciKwhKg, 1) + " kWh/kg · η = " + fmt(res.inputs.glpEfficiency * 100, 0) + "%)</th>" +
            '<td class="num">' + fmt(res.glpKgYear, 1) + " kg GLP/ano</td>" +
            '<td class="num">Economia ' + fmtBrl(res.annualSavingsGlpBrl) + "/ano</td>" +
            '<td class="num">' + fmt(res.paybackGlpYears, 1) + " anos</td>" +
            '<td class="num">' + fmt(res.co2AvoidedGlpTonsYear, 2) + " tCO₂/ano</td>" +
          "</tr>" +
          "<tr>" +
            '<th scope="row">Aquecedor a Gás Natural (GN · PCI ' + fmt(res.inputs.gnPciKwhM3, 1) + " kWh/m³ · η = " + fmt(res.inputs.gnEfficiency * 100, 0) + "%)</th>" +
            '<td class="num">' + fmt(res.gnM3Year, 1) + " m³ GN/ano</td>" +
            '<td class="num">Economia ' + fmtBrl(res.annualSavingsGnBrl) + "/ano</td>" +
            '<td class="num">' + fmt(res.paybackGnYears, 1) + " anos</td>" +
            '<td class="num">' + fmt(res.co2AvoidedGnTonsYear, 2) + " tCO₂/ano</td>" +
          "</tr>";
      }
    }

    root.querySelectorAll("[data-st-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-st-preset");
        const p = PRESETS[key];
        if (!p) return;
        root.querySelectorAll("[data-st-preset]").forEach((b) => b.classList.toggle("active", b === btn));
        setVal("st-liters", p.litersDay);
        setVal("st-delta-t", p.deltaTC);
        setVal("st-hsp", p.hspHoursDay);
        setVal("st-fraction", p.solarFractionPct);
        render();
      });
    });

    root.querySelectorAll("[data-st-collector]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const type = btn.getAttribute("data-st-collector");
        if (type !== "plano" && type !== "vacuo") return;
        root.querySelectorAll("[data-st-collector]").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-pressed", active ? "true" : "false");
        });
        setVal("st-collector-type", type);
        setVal("st-eff", type === "vacuo" ? "0.74" : "0.62");
        setVal("st-capex-m2", type === "vacuo" ? "2900" : "2400");
        render();
      });
    });

    form.addEventListener("input", render);
    form.addEventListener("change", render);
    render();
  }


  /* =========================================================
     CALCULADORA DE ELETRODUTO (NBR 5410) + ATERRAMENTO PE (TABELA 58 / NBR 16690)
     ========================================================= */
  const CONDUIT_CABLE_OD_MM = {
    solar_cc: {
      1.5: 4.5, 2.5: 5.0, 4: 5.6, 6: 6.2, 10: 7.4, 16: 8.8,
      25: 10.6, 35: 12.1, 50: 14.2, 70: 16.5, 95: 18.8, 120: 20.9
    },
    ca_hepr: {
      1.5: 4.7, 2.5: 5.2, 4: 5.7, 6: 6.3, 10: 7.6, 16: 8.9,
      25: 10.8, 35: 12.2, 50: 14.1, 70: 16.2, 95: 18.6, 120: 20.6
    },
    ca_pvc: {
      1.5: 2.9, 2.5: 3.5, 4: 4.1, 6: 4.7, 10: 6.1, 16: 7.1,
      25: 8.9, 35: 10.0, 50: 11.9, 70: 14.0, 95: 16.5, 120: 18.4
    }
  };

  const STANDARD_CONDUITS = [
    { nominalMm: 20, inchLabel: '1/2"', internalDiameterMm: 15.8 },
    { nominalMm: 25, inchLabel: '3/4"', internalDiameterMm: 21.0 },
    { nominalMm: 32, inchLabel: '1"', internalDiameterMm: 27.0 },
    { nominalMm: 40, inchLabel: '1 1/4"', internalDiameterMm: 35.0 },
    { nominalMm: 50, inchLabel: '1 1/2"', internalDiameterMm: 43.0 },
    { nominalMm: 60, inchLabel: '2"', internalDiameterMm: 53.0 },
    { nominalMm: 75, inchLabel: '2 1/2"', internalDiameterMm: 68.0 },
    { nominalMm: 85, inchLabel: '3"', internalDiameterMm: 78.0 },
    { nominalMm: 110, inchLabel: '4"', internalDiameterMm: 101.0 }
  ];

  const STANDARD_PE_SECTIONS = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];

  function interpolateCableOdMm(cableType, sectionMm2) {
    const table = CONDUIT_CABLE_OD_MM[cableType] || CONDUIT_CABLE_OD_MM.solar_cc;
    if (Object.prototype.hasOwnProperty.call(table, sectionMm2)) {
      return table[sectionMm2];
    }
    const keys = Object.keys(table).map(Number).sort((a, b) => a - b);
    if (sectionMm2 <= keys[0]) {
      return round2(table[keys[0]] * Math.sqrt(sectionMm2 / keys[0]));
    }
    const lastKey = keys[keys.length - 1];
    if (sectionMm2 >= lastKey) {
      return round2(table[lastKey] * Math.sqrt(sectionMm2 / lastKey));
    }
    for (let i = 0; i < keys.length - 1; i++) {
      const k0 = keys[i];
      const k1 = keys[i + 1];
      if (sectionMm2 >= k0 && sectionMm2 <= k1) {
        const t = (sectionMm2 - k0) / (k1 - k0);
        return round2(table[k0] + t * (table[k1] - table[k0]));
      }
    }
    return table[6];
  }

  function nextStandardPeSection(valMm2) {
    for (let i = 0; i < STANDARD_PE_SECTIONS.length; i++) {
      if (STANDARD_PE_SECTIONS[i] >= valMm2 - 1e-9) {
        return STANDARD_PE_SECTIONS[i];
      }
    }
    return Math.ceil(valMm2);
  }

  function getNbr5410GroupingFactor(circuitsGrouped) {
    const n = Math.floor(circuitsGrouped);
    if (n <= 1) return 1.00;
    if (n === 2) return 0.80;
    if (n === 3) return 0.70;
    if (n === 4) return 0.65;
    if (n === 5) return 0.60;
    if (n === 6) return 0.57;
    if (n === 7) return 0.54;
    if (n === 8) return 0.52;
    if (n <= 11) return 0.50;
    if (n <= 15) return 0.45;
    if (n <= 19) return 0.41;
    return 0.38;
  }

  function calculateConduitAndGrounding(input) {
    const opts = input || {};
    const rawCount = opts.cableCount === undefined ? 4 : opts.cableCount;
    const rawSection = opts.sectionMm2 === undefined ? 6 : opts.sectionMm2;
    const rawCircuits = opts.circuitsGrouped === undefined ? 2 : opts.circuitsGrouped;
    const cableType = ["solar_cc", "ca_hepr", "ca_pvc"].includes(opts.cableType)
      ? opts.cableType
      : "solar_cc";
    const mechanicalProtection = opts.mechanicalProtection === undefined
      ? true
      : Boolean(opts.mechanicalProtection);

    const cableCount = rawCount === null || rawCount === "" ? NaN : Number(rawCount);
    const sectionMm2 = rawSection === null || rawSection === "" ? NaN : Number(rawSection);
    const circuitsGrouped = rawCircuits === null || rawCircuits === "" ? NaN : Number(rawCircuits);

    if (!Number.isFinite(cableCount) || cableCount < 1 || !Number.isInteger(cableCount)) {
      return { ok: false, error: "Informe um número inteiro de cabos maior ou igual a 1." };
    }
    if (!Number.isFinite(sectionMm2) || sectionMm2 <= 0) {
      return { ok: false, error: "Informe uma seção nominal de condutor (mm²) maior que zero." };
    }
    if (!Number.isFinite(circuitsGrouped) || circuitsGrouped < 1 || !Number.isInteger(circuitsGrouped)) {
      return { ok: false, error: "Informe um número inteiro de circuitos agrupados maior ou igual a 1." };
    }

    const outerDiameterMm = interpolateCableOdMm(cableType, sectionMm2);
    const singleCableAreaMm2 = (Math.PI / 4) * outerDiameterMm * outerDiameterMm;
    const totalCableAreaMm2 = cableCount * singleCableAreaMm2;

    // NBR 5410 item 6.2.11.1.6: 53% (1 condutor), 31% (2 condutores), 40% (3 ou mais)
    const maxFillPct = cableCount === 1 ? 53 : (cableCount === 2 ? 31 : 40);
    const minConduitAreaMm2 = totalCableAreaMm2 / (maxFillPct / 100);

    const evaluated = STANDARD_CONDUITS.map((c) => {
      const areaMm2 = (Math.PI / 4) * c.internalDiameterMm * c.internalDiameterMm;
      const actualFillPct = (totalCableAreaMm2 / areaMm2) * 100;
      return {
        nominalMm: c.nominalMm,
        inchLabel: c.inchLabel,
        internalDiameterMm: c.internalDiameterMm,
        areaMm2: round2(areaMm2),
        actualFillPct: round2(actualFillPct),
        maxFillPct,
        compliant: actualFillPct <= maxFillPct + 1e-9
      };
    });

    const recIndex = evaluated.findIndex((c) => c.compliant);
    let recommended = null;
    let parallelConduitsNeeded = 1;
    let comparisonRows = [];

    if (recIndex !== -1) {
      recommended = Object.assign({}, evaluated[recIndex], {
        parallelConduits: 1,
        label: evaluated[recIndex].nominalMm + " mm (" + evaluated[recIndex].inchLabel + ")"
      });
      const startIdx = Math.max(0, recIndex - 1);
      const endIdx = Math.min(evaluated.length - 1, recIndex + 1);
      for (let i = startIdx; i <= endIdx; i++) {
        comparisonRows.push(Object.assign({}, evaluated[i], { isRecommended: i === recIndex }));
      }
    } else {
      const largest = evaluated[evaluated.length - 1];
      const maxUsableArea = largest.areaMm2 * (maxFillPct / 100);
      parallelConduitsNeeded = Math.max(2, Math.ceil(totalCableAreaMm2 / maxUsableArea));
      const effectiveFillPct = round2((totalCableAreaMm2 / (parallelConduitsNeeded * largest.areaMm2)) * 100);
      recommended = Object.assign({}, largest, {
        parallelConduits: parallelConduitsNeeded,
        actualFillPct: effectiveFillPct,
        compliant: effectiveFillPct <= maxFillPct + 1e-9,
        label: parallelConduitsNeeded + "× " + largest.nominalMm + " mm (" + largest.inchLabel + ")"
      });
      comparisonRows = evaluated.slice(-3).map((row, idx, arr) =>
        Object.assign({}, row, { isRecommended: idx === arr.length - 1 })
      );
    }

    // Tabela 58 NBR 5410 + piso NBR 16690 (6 mm² cobre para equipotencialização FV)
    let peTable58Raw;
    if (sectionMm2 <= 16) {
      peTable58Raw = sectionMm2;
    } else if (sectionMm2 <= 35) {
      peTable58Raw = 16;
    } else {
      peTable58Raw = sectionMm2 / 2;
    }
    const peTable58Mm2 = nextStandardPeSection(peTable58Raw);
    const peFloorMm2 = cableType === "solar_cc" ? 6 : (mechanicalProtection ? 2.5 : 4);
    const minPeSectionMm2 = Math.max(peTable58Mm2, peFloorMm2);
    const peRuleNote = cableType === "solar_cc"
      ? "ABNT NBR 16690 (equipotencialização FV mín. 6 mm² Cu) + Tabela 58 NBR 5410"
      : ("Tabela 58 NBR 5410 (mín. " + peFloorMm2.toFixed(1).replace(".", ",") + " mm² " + (mechanicalProtection ? "com" : "sem") + " proteção mecânica)");

    const groupingFactor = getNbr5410GroupingFactor(circuitsGrouped);

    return {
      ok: true,
      inputs: {
        cableCount,
        sectionMm2,
        cableType,
        circuitsGrouped,
        mechanicalProtection
      },
      outerDiameterMm: round2(outerDiameterMm),
      singleCableAreaMm2: round2(singleCableAreaMm2),
      totalCableAreaMm2: round2(totalCableAreaMm2),
      maxFillPct,
      minConduitAreaMm2: round2(minConduitAreaMm2),
      recommendedConduit: recommended,
      parallelConduitsNeeded,
      minPeSectionMm2,
      peTable58Mm2,
      peRuleNote,
      groupingFactor,
      comparisonRows
    };
  }

  function initConduitAndGroundingCalculator() {
    const root = document.querySelector("[data-conduit-calc]");
    if (!root) return;
    const form = root.querySelector("#conduit-calc-form");
    if (!form) return;

    const statusEl = root.querySelector("[data-cg-status]");
    const errorEl = root.querySelector("[data-cg-error]");
    const conduitEl = root.querySelector("[data-cg-conduit]");
    const conduitSubEl = root.querySelector("[data-cg-conduit-sub]");
    const fillEl = root.querySelector("[data-cg-fill]");
    const fillSubEl = root.querySelector("[data-cg-fill-sub]");
    const peEl = root.querySelector("[data-cg-pe]");
    const peSubEl = root.querySelector("[data-cg-pe-sub]");
    const groupEl = root.querySelector("[data-cg-group]");
    const groupSubEl = root.querySelector("[data-cg-group-sub]");
    const noteEl = root.querySelector("[data-cg-note]");
    const tbody = root.querySelector("[data-cg-table-body]");

    const fmt = (v, d = 2) =>
      Number.isFinite(v)
        ? v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d })
        : "—";

    const getVal = (id) => {
      const el = form.querySelector("#" + id);
      return el ? el.value : "";
    };

    const render = () => {
      const mechEl = form.querySelector("#cg-mech");
      const res = calculateConduitAndGrounding({
        cableType: getVal("cg-type"),
        cableCount: getVal("cg-count"),
        sectionMm2: getVal("cg-section"),
        circuitsGrouped: getVal("cg-circuits"),
        mechanicalProtection: mechEl ? mechEl.value === "yes" : true
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Verifique os parâmetros";
          statusEl.className = "calc-status-badge status-warn";
        }
        if (errorEl) {
          errorEl.textContent = res.error;
          errorEl.style.display = "block";
        }
        [conduitEl, fillEl, peEl, groupEl].forEach((el) => { if (el) el.textContent = "—"; });
        [conduitSubEl, fillSubEl, peSubEl, groupSubEl].forEach((el) => { if (el) el.textContent = ""; });
        if (noteEl) noteEl.textContent = "";
        if (tbody) {
          tbody.innerHTML = '<tr><td colspan="5">Corrija os campos inválidos acima para calcular o eletroduto e o aterramento PE.</td></tr>';
        }
        return;
      }

      if (errorEl) {
        errorEl.textContent = "";
        errorEl.style.display = "none";
      }

      const rec = res.recommendedConduit;
      if (statusEl) {
        if (res.parallelConduitsNeeded > 1) {
          statusEl.textContent = "Requer " + res.parallelConduitsNeeded + " eletrodutos paralelos";
          statusEl.className = "calc-status-badge status-warn";
        } else {
          statusEl.textContent = "Conforme NBR 5410 (≤ " + res.maxFillPct + "%)";
          statusEl.className = "calc-status-badge status-ok";
        }
      }

      if (conduitEl) conduitEl.textContent = rec.label;
      if (conduitSubEl) {
        conduitSubEl.textContent = "DI " + fmt(rec.internalDiameterMm, 1) + " mm · Área útil " + fmt(rec.areaMm2, 0) + " mm²";
      }
      if (fillEl) fillEl.textContent = fmt(rec.actualFillPct, 1) + "%";
      if (fillSubEl) {
        fillSubEl.textContent = "Limite NBR 5410: ≤ " + res.maxFillPct + "% (" + res.inputs.cableCount + (res.inputs.cableCount === 1 ? " cabo)" : " cabos)");
      }
      if (peEl) peEl.textContent = fmt(res.minPeSectionMm2, res.minPeSectionMm2 % 1 === 0 ? 0 : 1) + " mm² Cu";
      if (peSubEl) {
        peSubEl.textContent = res.inputs.cableType === "solar_cc"
          ? "NBR 16690 (mín. 6 mm² FV)"
          : "Tabela 58 NBR 5410";
      }
      if (groupEl) groupEl.textContent = "× " + fmt(res.groupingFactor, 2);
      if (groupSubEl) {
        groupSubEl.textContent = "Tabela 42 (" + res.inputs.circuitsGrouped + (res.inputs.circuitsGrouped === 1 ? " circuito)" : " circuitos)");
      }
      if (noteEl) {
        noteEl.textContent =
          "Ø ext. estimado: " + fmt(res.outerDiameterMm, 1) + " mm/cabo · Área total dos cabos: " +
          fmt(res.totalCableAreaMm2, 1) + " mm² · Área interna mín. exigida: " +
          fmt(res.minConduitAreaMm2, 1) + " mm². " + res.peRuleNote + ".";
      }
      if (tbody) {
        tbody.innerHTML = res.comparisonRows.map((row) => {
          const badgeClass = row.compliant ? "tag-ok" : "tag-warn";
          const statusLabel = row.isRecommended && res.parallelConduitsNeeded === 1
            ? "Recomendado (OK)"
            : (row.compliant ? "Conforme (folga)" : "Excede limite");
          return (
            "<tr>" +
            '<th scope="row">Ø ' + row.nominalMm + " mm (" + row.inchLabel + ")</th>" +
            '<td class="num">' + fmt(row.internalDiameterMm, 1) + " mm</td>" +
            '<td class="num">' + fmt(row.areaMm2, 0) + " mm²</td>" +
            '<td class="num ' + badgeClass + '">' + fmt(row.actualFillPct, 1) + "% / " + row.maxFillPct + "%</td>" +
            '<td class="' + badgeClass + '">' + statusLabel + "</td>" +
            "</tr>"
          );
        }).join("");
      }
    };

    form.querySelectorAll("[data-cg-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = (btn.getAttribute("data-cg-preset") || "").split(",");
        if (parts.length < 5) return;
        const [type, count, section, circuits, mech] = parts;
        const set = (id, v) => { const el = form.querySelector("#" + id); if (el) el.value = v; };
        set("cg-type", type);
        set("cg-count", count);
        set("cg-section", section);
        set("cg-circuits", circuits);
        set("cg-mech", mech);
        render();
      });
    });

    form.addEventListener("input", render);
    form.addEventListener("change", render);
    render();
  }


  /**
   * Pure deterministic 10-year Off-Grid / Backup Battery TCO Comparator:
   * LFP (LiFePO4) vs. Lead-Acid (Estacionária/OPzS).
   */
  function calculateOffGridBatteryTco(input) {
    if (input === null || (input !== undefined && typeof input !== "object")) {
      return { ok: false, error: "Parâmetros inválidos para o comparador TCO." };
    }
    const opts = input || {};
    const parseVal = (raw, fallback) => {
      if (raw === undefined) return fallback;
      if (raw === null || raw === "" || typeof raw === "boolean") return NaN;
      return Number(raw);
    };

    const dailyConsumptionKwh = parseVal(opts.dailyConsumptionKwh, 10);
    const autonomyDays = parseVal(opts.autonomyDays, 2);
    const systemVoltageV = parseVal(opts.systemVoltageV, 48);
    const inverterEfficiency = parseVal(opts.inverterEfficiency, 0.93);
    const dodLfpPct = parseVal(opts.dodLfpPct, 85);
    const dodLeadPct = parseVal(opts.dodLeadPct, 50);
    const lfpPricePerKwhBrl = parseVal(opts.lfpPricePerKwhBrl, 2200);
    const leadPricePerKwhBrl = parseVal(opts.leadPricePerKwhBrl, 1250);
    const lfpLifeYears = parseVal(opts.lfpLifeYears, 10);
    const leadLifeYears = parseVal(opts.leadLifeYears, 3);
    const horizonYears = parseVal(opts.horizonYears, 10);

    const nums = [
      dailyConsumptionKwh, autonomyDays, systemVoltageV, inverterEfficiency,
      dodLfpPct, dodLeadPct, lfpPricePerKwhBrl, leadPricePerKwhBrl,
      lfpLifeYears, leadLifeYears, horizonYears
    ];
    if (nums.some((n) => !Number.isFinite(n) || n <= 0)) {
      return { ok: false, error: "Todos os parâmetros devem ser números positivos válidos (> 0)." };
    }
    if (autonomyDays < 1 || autonomyDays > 7) {
      return { ok: false, error: "Os dias de autonomia devem estar entre 1 e 7 dias." };
    }
    if (inverterEfficiency < 0.88 || inverterEfficiency > 0.96) {
      return { ok: false, error: "A eficiência do inversor deve estar entre 0,88 e 0,96." };
    }
    if (dodLfpPct < 10 || dodLfpPct > 95) {
      return { ok: false, error: "O DoD LFP deve estar entre 10% e 95%." };
    }
    if (dodLeadPct < 10 || dodLeadPct > 80) {
      return { ok: false, error: "O DoD Chumbo-Ácido deve estar entre 10% e 80%." };
    }

    const r2 = (v) => Number(v.toFixed(2));
    const usableRaw = (dailyConsumptionKwh * autonomyDays) / inverterEfficiency;
    const totalKwhDelivered10y = dailyConsumptionKwh * 365 * horizonYears;

    // LFP (LiFePO4)
    const lfpNominalRaw = usableRaw / (dodLfpPct / 100);
    const lfpCapacityAhRaw = (lfpNominalRaw * 1000) / systemVoltageV;
    const lfpPurchases = Math.ceil(horizonYears / lfpLifeYears);
    const lfpReplacements = Math.max(0, lfpPurchases - 1);
    const lfpInitialCapexRaw = lfpNominalRaw * lfpPricePerKwhBrl;
    const lfpTco10yRaw = lfpInitialCapexRaw * lfpPurchases;
    const lfpLcosRaw = lfpTco10yRaw / totalKwhDelivered10y;

    // Lead-Acid (Chumbo-Ácido Estacionária/OPzS)
    const leadNominalRaw = usableRaw / (dodLeadPct / 100);
    const leadCapacityAhRaw = (leadNominalRaw * 1000) / systemVoltageV;
    const leadPurchases = Math.ceil(horizonYears / leadLifeYears);
    const leadReplacements = Math.max(0, leadPurchases - 1);
    const leadInitialCapexRaw = leadNominalRaw * leadPricePerKwhBrl;
    const leadTco10yRaw = leadInitialCapexRaw * leadPurchases;
    const leadLcosRaw = leadTco10yRaw / totalKwhDelivered10y;

    // Comparison
    const lfpSavings10yRaw = leadTco10yRaw - lfpTco10yRaw;
    const lfpSavingsPctRaw = leadTco10yRaw > 0 ? (lfpSavings10yRaw / leadTco10yRaw) * 100 : 0;

    // Catalog LFP suggestions aligned with voltage class (HV >= 150V, LV < 150V)
    const isHv = systemVoltageV >= 150;
    const catalogBatteries = Array.isArray(opts.batteries)
      ? opts.batteries
      : (typeof window !== "undefined" && window.RenewHubCatalog && Array.isArray(window.RenewHubCatalog.batteries)
        ? window.RenewHubCatalog.batteries
        : []);

    const suggestedCatalogModels = catalogBatteries
      .filter((b) => {
        if (!b || !Number.isFinite(Number(b.capacityKwh)) || Number(b.capacityKwh) <= 0) return false;
        const subtype = String(b.subtype || "").toLowerCase();
        const name = String(b.name || "").toLowerCase();
        const isLead = subtype === "chumbo" || /chumbo|vrla|opzv|estacion[aá]ria/.test(name);
        const isBess = subtype === "bess" || Number(b.capacityKwh) > 100;
        const isLfp = !isLead && !isBess && (subtype === "lifepo4" || /lifepo4|lfp|luna|byd|pylontech|dyness|deye|powerwall|enphase/.test(name));
        if (!isLfp) return false;
        const v = Number(b.voltageV);
        if (!Number.isFinite(v) || v <= 0) return false;
        return isHv ? v >= 150 : v < 150;
      })
      .map((b) => {
        const cap = Number(b.capacityKwh);
        const unitsNeeded = Math.max(1, Math.ceil(lfpNominalRaw / cap));
        const totalKwh = r2(unitsNeeded * cap);
        const unitPrice = Number(b.priceBrl);
        const estimatedPriceBrl = Number.isFinite(unitPrice) && unitPrice > 0 ? r2(unitsNeeded * unitPrice) : null;
        return {
          id: b.id,
          name: b.name,
          brand: b.brand || "LFP",
          voltageV: Number(b.voltageV),
          voltageClass: isHv ? "HV" : "LV",
          capacityKwh: cap,
          dodPct: Number.isFinite(Number(b.dodPct)) ? Number(b.dodPct) : 90,
          cycles: Number.isFinite(Number(b.cycles)) ? Number(b.cycles) : 6000,
          unitsNeeded,
          totalKwh,
          estimatedPriceBrl
        };
      })
      .sort((a, b) => {
        const overA = a.totalKwh - lfpNominalRaw;
        const overB = b.totalKwh - lfpNominalRaw;
        if (Math.abs(overA - overB) > 0.5) return overA - overB;
        return a.unitsNeeded - b.unitsNeeded;
      })
      .slice(0, 3);

    return {
      ok: true,
      dailyConsumptionKwh,
      autonomyDays,
      systemVoltageV,
      voltageClass: isHv ? "HV" : "LV",
      inverterEfficiency,
      dodLfpPct,
      dodLeadPct,
      lfpPricePerKwhBrl,
      leadPricePerKwhBrl,
      lfpLifeYears,
      leadLifeYears,
      horizonYears,
      usableEnergyKwh: r2(usableRaw),
      totalKwhDelivered10y: r2(totalKwhDelivered10y),
      lfpNominalKwh: r2(lfpNominalRaw),
      lfpCapacityAh: r2(lfpCapacityAhRaw),
      lfpPurchases,
      lfpReplacements,
      lfpInitialCapexBrl: r2(lfpInitialCapexRaw),
      lfpTco10yBrl: r2(lfpTco10yRaw),
      lfpLcosBrlKwh: r2(lfpLcosRaw),
      leadNominalKwh: r2(leadNominalRaw),
      leadCapacityAh: r2(leadCapacityAhRaw),
      leadPurchases,
      leadReplacements,
      leadInitialCapexBrl: r2(leadInitialCapexRaw),
      leadTco10yBrl: r2(leadTco10yRaw),
      leadLcosBrlKwh: r2(leadLcosRaw),
      lfpSavings10yBrl: r2(lfpSavings10yRaw),
      lfpSavingsPct: r2(lfpSavingsPctRaw),
      suggestedCatalogModels
    };
  }

  function initOffGridBatteryTco(catalog) {
    const root = document.querySelector("[data-battery-tco-calc]");
    if (!root) return;

    const dailyEl = document.getElementById("btco-daily");
    const autonomyEl = document.getElementById("btco-autonomy");
    const voltageEl = document.getElementById("btco-voltage");
    const effEl = document.getElementById("btco-eff");
    const dodLfpEl = document.getElementById("btco-dod-lfp");
    const dodLeadEl = document.getElementById("btco-dod-lead");
    const priceLfpEl = document.getElementById("btco-price-lfp");
    const priceLeadEl = document.getElementById("btco-price-lead");

    const statusEl = root.querySelector("[data-btco-status]");
    const errorEl = root.querySelector("[data-btco-error]");
    const lfpSizeEl = root.querySelector("[data-btco-lfp-size]");
    const leadSizeEl = root.querySelector("[data-btco-lead-size]");
    const tcoPairEl = root.querySelector("[data-btco-tco-pair]");
    const savingsEl = root.querySelector("[data-btco-savings]");
    const noteEl = root.querySelector("[data-btco-note]");
    const tbodyEl = root.querySelector("[data-btco-tbody]");
    const matchesEl = root.querySelector("[data-btco-matches]");

    if (!dailyEl || !autonomyEl || !voltageEl || !effEl || !dodLfpEl || !dodLeadEl || !priceLfpEl || !priceLeadEl || !tbodyEl) return;

    const fmtNum = (n, dec = 2) => Number(n).toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });

    function update() {
      const res = calculateOffGridBatteryTco({
        dailyConsumptionKwh: dailyEl.value,
        autonomyDays: autonomyEl.value,
        systemVoltageV: voltageEl.value,
        inverterEfficiency: effEl.value,
        dodLfpPct: dodLfpEl.value,
        dodLeadPct: dodLeadEl.value,
        lfpPricePerKwhBrl: priceLfpEl.value,
        leadPricePerKwhBrl: priceLeadEl.value,
        batteries: (catalog && catalog.batteries) || []
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Verifique os parâmetros";
          statusEl.className = "calc-status-badge status-error";
        }
        if (errorEl) {
          errorEl.textContent = res.error;
          errorEl.style.display = "block";
        }
        if (lfpSizeEl) lfpSizeEl.textContent = "—";
        if (leadSizeEl) leadSizeEl.textContent = "—";
        if (tcoPairEl) tcoPairEl.textContent = "—";
        if (savingsEl) savingsEl.textContent = "—";
        if (noteEl) noteEl.textContent = "";
        tbodyEl.innerHTML = "";
        if (matchesEl) matchesEl.innerHTML = "";
        return;
      }

      if (errorEl) {
        errorEl.textContent = "";
        errorEl.style.display = "none";
      }
      if (statusEl) {
        const winText = res.lfpSavings10yBrl >= 0
          ? "LFP economiza " + fmtNum(res.lfpSavingsPct, 1) + "% em 10 anos (" + res.voltageClass + " · " + res.systemVoltageV + "V)"
          : "Chumbo-Ácido menor TCO nesta premissa (" + res.voltageClass + " · " + res.systemVoltageV + "V)";
        statusEl.textContent = winText;
        statusEl.className = "calc-status-badge " + (res.lfpSavings10yBrl >= 0 ? "status-ok" : "status-warn");
      }
      if (lfpSizeEl) lfpSizeEl.textContent = fmtNum(res.lfpNominalKwh, 2) + " kWh · " + fmtNum(res.lfpCapacityAh, 0) + " Ah";
      if (leadSizeEl) leadSizeEl.textContent = fmtNum(res.leadNominalKwh, 2) + " kWh · " + fmtNum(res.leadCapacityAh, 0) + " Ah";
      if (tcoPairEl) tcoPairEl.textContent = fmtBrl(res.lfpTco10yBrl, "") + " vs. " + fmtBrl(res.leadTco10yBrl, "");
      if (savingsEl) {
        const sign = res.lfpSavings10yBrl >= 0 ? "" : "−";
        savingsEl.textContent = sign + fmtBrl(Math.abs(res.lfpSavings10yBrl), "") + " (" + fmtNum(res.lfpSavingsPct, 1) + "%)";
      }
      if (noteEl) {
        noteEl.textContent = "Energia útil necessária: " + fmtNum(res.usableEnergyKwh, 2) + " kWh · Entrega em 10 anos: " +
          fmtNum(res.totalKwhDelivered10y, 0) + " kWh · LFP exige " + res.lfpReplacements + " troca(s) vs. " +
          res.leadReplacements + " troca(s) no Chumbo-Ácido.";
      }

      tbodyEl.innerHTML = [
        ["Energia nominal necessária", fmtNum(res.lfpNominalKwh, 2) + " kWh", fmtNum(res.leadNominalKwh, 2) + " kWh"],
        ["Capacidade do banco (" + res.systemVoltageV + " V)", fmtNum(res.lfpCapacityAh, 1) + " Ah", fmtNum(res.leadCapacityAh, 1) + " Ah"],
        ["Profundidade de descarga (DoD)", fmtNum(res.dodLfpPct, 0) + "%", fmtNum(res.dodLeadPct, 0) + "%"],
        ["Vida útil estimada", res.lfpLifeYears + " anos (~5.000 ciclos)", res.leadLifeYears + " anos (~600 ciclos)"],
        ["Trocas em 10 anos (compras)", res.lfpReplacements + " (" + res.lfpPurchases + " banco)", res.leadReplacements + " (" + res.leadPurchases + " bancos)"],
        ["CAPEX inicial estimado", fmtBrl(res.lfpInitialCapexBrl, ""), fmtBrl(res.leadInitialCapexBrl, "")],
        ["TCO total em 10 anos", fmtBrl(res.lfpTco10yBrl, ""), fmtBrl(res.leadTco10yBrl, "")],
        ["LCOS (R$/kWh entregue)", "R$ " + fmtNum(res.lfpLcosBrlKwh, 2) + "/kWh", "R$ " + fmtNum(res.leadLcosBrlKwh, 2) + "/kWh"]
      ].map((row) =>
        '<tr><th scope="row">' + esc(row[0]) + '</th><td class="num">' + esc(row[1]) + '</td><td class="num">' + esc(row[2]) + '</td></tr>'
      ).join("");

      if (matchesEl) {
        if (!res.suggestedCatalogModels.length) {
          matchesEl.innerHTML = '<div class="empty-state">Nenhum modelo LFP compatível com classe ' + esc(res.voltageClass) + ' encontrado no catálogo.</div>';
        } else {
          matchesEl.innerHTML = res.suggestedCatalogModels.map((m) => {
            const costTxt = m.estimatedPriceBrl != null ? fmtBrl(m.estimatedPriceBrl, "") : "Sob consulta";
            return '<article class="calc-match-card">' +
              '<div class="calc-match-head">' +
              '<div><span class="item-badge">' + esc(m.brand) + '</span>' +
              '<h4>' + esc(m.name) + '</h4></div>' +
              '<span class="status-pill status-pill-ok">' + esc(m.voltageClass) + ' · ' + m.voltageV + 'V</span>' +
              '</div>' +
              '<dl class="calc-match-specs">' +
              '<div><dt>Unidades sugeridas</dt><dd>' + m.unitsNeeded + '× (' + fmtNum(m.totalKwh, 2) + ' kWh)</dd></div>' +
              '<div><dt>CAPEX catálogo est.</dt><dd>' + esc(costTxt) + '</dd></div>' +
              '<div><dt>Ciclos / DoD</dt><dd>' + m.cycles.toLocaleString("pt-BR") + ' ciclos · ' + m.dodPct + '%</dd></div>' +
              '</dl>' +
              '<div class="calc-match-actions">' +
              '<button type="button" class="btn btn-secondary btn-sm" data-view-spec="' + esc(m.id) + '">Ficha técnica</button>' +
              '<button type="button" class="btn btn-primary btn-sm" data-use-kit="' + esc(m.id) + '">Usar no Simulador</button>' +
              '</div>' +
              '</article>';
          }).join("");
        }
      }
    }

    [dailyEl, autonomyEl, voltageEl, effEl, dodLfpEl, dodLeadEl, priceLfpEl, priceLeadEl].forEach((el) => {
      el.addEventListener("input", update);
      el.addEventListener("change", update);
    });

    root.querySelectorAll("[data-btco-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = String(btn.getAttribute("data-btco-preset") || "").split(",");
        if (p.length < 8) return;
        dailyEl.value = p[0];
        autonomyEl.value = p[1];
        voltageEl.value = p[2];
        effEl.value = p[3];
        dodLfpEl.value = p[4];
        dodLeadEl.value = p[5];
        priceLfpEl.value = p[6];
        priceLeadEl.value = p[7];
        update();
      });
    });

    update();
  }


  /* =========================================================
     MONTADOR RÁPIDO DE LISTA DE MATERIAIS (BOM) + EXPORTAÇÃO
     ========================================================= */
  const BOM_SLOTS = [
    { slot: "panel", catalogKey: "panels", label: "Módulo FV", unit: "un", fallbackWeightKg: 27 },
    { slot: "inverter", catalogKey: "inverters", label: "Inversor", unit: "un", fallbackWeightKg: 22 },
    { slot: "battery", catalogKey: "batteries", label: "Bateria", unit: "un", fallbackWeightKg: 50 },
    { slot: "cable", catalogKey: "cables", label: "Cabo CC", unit: "m", fallbackWeightKg: 0.12 },
    { slot: "structure", catalogKey: "structures", label: "Estrutura", unit: "kit", fallbackWeightKg: 18 },
    { slot: "protection", catalogKey: "protections", label: "Proteção / BoS", unit: "un", fallbackWeightKg: 3.5 }
  ];

  function sanitizeMdCell(v) {
    return String(v == null ? "" : v)
      .replace(/[\r\n]+/g, " ")
      .replace(/\|/g, "\\|")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .trim();
  }

  function buildKitBomExport(input, catalog) {
    if (!input || typeof input !== "object") {
      return { ok: false, error: "Dados de entrada inválidos para a BOM." };
    }
    const cat = catalog || (typeof window !== "undefined" ? window.RenewHubCatalog : null);
    if (!cat || typeof cat !== "object") {
      return { ok: false, error: "Catálogo RenewHub indisponível." };
    }

    const rawName = typeof input.projectName === "string" ? input.projectName.trim() : "";
    const projectName = rawName || "Kit Fotovoltaico RenewHub";
    const source = input.items && typeof input.items === "object" && !Array.isArray(input.items) ? input.items : input;

    const rows = [];
    let totalKwpRaw = 0;
    let totalInverterKwRaw = 0;
    let totalBatteryKwhRaw = 0;
    let estimatedWeightRaw = 0;
    let totalPriceRaw = 0;
    let atsMs = null;
    let backupKw = null;

    for (const meta of BOM_SLOTS) {
      const entry = source[meta.slot];
      if (!entry || typeof entry !== "object") continue;

      const rawId = entry.id == null ? "" : String(entry.id).trim();
      const rawQty = entry.qty;

      if (rawId === "" && (rawQty === undefined || rawQty === null || rawQty === "" || Number(rawQty) === 0)) {
        continue;
      }

      const qty = Number(rawQty);
      if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty < 0) {
        return { ok: false, error: "Quantidade inválida em " + meta.label + ": informe um número inteiro >= 0." };
      }
      if (qty === 0 || rawId === "") continue;

      const list = Array.isArray(cat[meta.catalogKey]) ? cat[meta.catalogKey] : [];
      const item = list.find((x) => x && x.id === rawId);
      if (!item) {
        return { ok: false, error: "Item não encontrado no catálogo (" + meta.label + ": " + rawId + ")." };
      }

      const unitPriceRaw = meta.slot === "cable"
        ? (item.pricePerMBrl != null ? Number(item.pricePerMBrl) : Number(item.priceBrl))
        : Number(item.priceBrl);
      const unitPriceBrl = Number.isFinite(unitPriceRaw) && unitPriceRaw >= 0 ? unitPriceRaw : 0;

      const weightRaw = Number(item.weightKg);
      const unitWeightKg = Number.isFinite(weightRaw) && weightRaw > 0 ? weightRaw : meta.fallbackWeightKg;

      const subtotalWeightKg = Math.round(qty * unitWeightKg * 100) / 100;
      const subtotalPriceBrl = Math.round(qty * unitPriceBrl * 100) / 100;

      if (meta.slot === "panel") {
        const powerW = Number(item.watts != null ? item.watts : item.powerW);
        if (Number.isFinite(powerW) && powerW > 0) totalKwpRaw += (qty * powerW) / 1000;
      } else if (meta.slot === "inverter") {
        const powerKw = Number(item.ratedKw != null ? item.ratedKw : item.powerKw);
        if (Number.isFinite(powerKw) && powerKw > 0) totalInverterKwRaw += qty * powerKw;
        if (Number.isFinite(Number(item.atsMs))) atsMs = Number(item.atsMs);
        if (Number.isFinite(Number(item.backupKw))) backupKw = Math.round(qty * Number(item.backupKw) * 100) / 100;
      } else if (meta.slot === "battery") {
        const capKwh = Number(item.capacityKwh);
        if (Number.isFinite(capKwh) && capKwh > 0) totalBatteryKwhRaw += qty * capKwh;
      }

      estimatedWeightRaw += qty * unitWeightKg;
      totalPriceRaw += qty * unitPriceBrl;

      rows.push({
        slot: meta.slot,
        category: meta.label,
        id: item.id,
        brand: item.brand || "",
        name: item.name || item.id,
        qty,
        unit: meta.unit,
        unitWeightKg: Math.round(unitWeightKg * 100) / 100,
        subtotalWeightKg,
        unitPriceBrl: Math.round(unitPriceBrl * 100) / 100,
        subtotalPriceBrl
      });
    }

    if (rows.length === 0) {
      return { ok: false, error: "Selecione pelo menos um equipamento com quantidade maior que zero." };
    }

    const totalKwp = Math.round(totalKwpRaw * 1000) / 1000;
    const totalInverterKw = Math.round(totalInverterKwRaw * 1000) / 1000;
    const dcAcRatio = totalInverterKw > 0 ? Math.round((totalKwp / totalInverterKw) * 100) / 100 : null;
    const totalBatteryKwh = Math.round(totalBatteryKwhRaw * 100) / 100;
    const estimatedWeightKg = Math.round(estimatedWeightRaw * 100) / 100;
    const totalPriceBrl = Math.round(totalPriceRaw * 100) / 100;
    const pricePerWpBrl = totalKwp > 0 ? Math.round((totalPriceBrl / (totalKwp * 1000)) * 100) / 100 : null;

    const summary = {
      totalKwp,
      totalInverterKw,
      dcAcRatio,
      totalBatteryKwh,
      atsMs,
      backupKw,
      estimatedWeightKg,
      totalPriceBrl,
      pricePerWpBrl,
      itemCount: rows.length
    };

    const csvRows = [
      ["Projeto", projectName, "Potência FV (kWp)", totalKwp.toFixed(2), "Orçamento Ref. (R$)", totalPriceBrl.toFixed(2)],
      ["Categoria", "Marca", "Modelo", "ID", "Qtd", "Unidade", "Massa Unit. (kg)", "Massa Total (kg)", "Unitário (R$)", "Subtotal (R$)"]
    ];
    for (const r of rows) {
      csvRows.push([
        r.category,
        r.brand,
        r.name,
        r.id,
        String(r.qty),
        r.unit,
        r.unitWeightKg.toFixed(2),
        r.subtotalWeightKg.toFixed(2),
        r.unitPriceBrl.toFixed(2),
        r.subtotalPriceBrl.toFixed(2)
      ]);
    }
    csvRows.push([
      "TOTAL",
      "",
      rows.length + " itens",
      "",
      "",
      "",
      "",
      estimatedWeightKg.toFixed(2),
      pricePerWpBrl != null ? ("R$/Wp " + pricePerWpBrl.toFixed(2)) : "",
      totalPriceBrl.toFixed(2)
    ]);
    const csv = "\uFEFF" + csvRows.map((row) => row.map(sanitizeCsvCell).join(";")).join("\r\n");

    const mdLines = [
      "# Lista de Materiais (BOM) — " + sanitizeMdCell(projectName),
      "",
      "## Resumo Técnico e Orçamentário",
      "- **Potência FV:** " + fmtNumBr(totalKwp, 2) + " kWp" + (dcAcRatio != null ? " (Razão CC/CA: " + fmtNumBr(dcAcRatio, 2) + ")" : ""),
      "- **Inversor(es):** " + fmtNumBr(totalInverterKw, 2) + " kW" + (atsMs != null ? " · ATS " + atsMs + " ms · Backup " + fmtNumBr(backupKw || 0, 1) + " kW" : ""),
      "- **Armazenamento LFP:** " + (totalBatteryKwh > 0 ? fmtNumBr(totalBatteryKwh, 2) + " kWh" : "Sem bateria (On-Grid)"),
      "- **Massa Estimada:** " + fmtNumBr(estimatedWeightKg, 1) + " kg",
      "- **Orçamento de Referência:** " + fmtBrl(totalPriceBrl) + (pricePerWpBrl != null ? " (" + fmtBrl(pricePerWpBrl) + "/Wp)" : ""),
      "",
      "| Categoria | Modelo / Marca | Qtd. | Massa (kg) | Unitário (R$) | Subtotal (R$) |",
      "| :--- | :--- | ---: | ---: | ---: | ---: |"
    ];
    for (const r of rows) {
      mdLines.push(
        "| " + sanitizeMdCell(r.category) +
        " | " + sanitizeMdCell(r.name + (r.brand ? " (" + r.brand + ")" : "")) +
        " | " + r.qty + " " + sanitizeMdCell(r.unit) +
        " | " + fmtNumBr(r.subtotalWeightKg, 1) +
        " | " + fmtBrl(r.unitPriceBrl) +
        " | " + fmtBrl(r.subtotalPriceBrl) + " |"
      );
    }
    mdLines.push(
      "| **TOTAL** | **" + rows.length + " itens ativos** | — | **" + fmtNumBr(estimatedWeightKg, 1) + "** | — | **" + fmtBrl(totalPriceBrl) + "** |",
      "",
      "> Nota: Valores e massas de referência para triagem técnica, sujeitos a cotação comercial, frete e impostos."
    );
    const markdown = mdLines.join("\n");

    return { ok: true, projectName, rows, summary, csv, markdown };
  }

  function triggerBomDownload(content, filename, mimeType) {
    if (typeof Blob === "undefined" || typeof URL === "undefined" || typeof document === "undefined") return;
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => {
      try { URL.revokeObjectURL(url); } catch {}
    }, 1000);
  }

  function initKitBomBuilder(catalog) {
    const root = document.querySelector("[data-bom-builder]");
    if (!root || !catalog) return;

    const nameEl = root.querySelector("#bom-project-name");
    const selEls = {
      panel: root.querySelector("#bom-panel-id"),
      inverter: root.querySelector("#bom-inverter-id"),
      battery: root.querySelector("#bom-battery-id"),
      cable: root.querySelector("#bom-cable-id"),
      structure: root.querySelector("#bom-structure-id"),
      protection: root.querySelector("#bom-protection-id")
    };
    const qtyEls = {
      panel: root.querySelector("#bom-panel-qty"),
      inverter: root.querySelector("#bom-inverter-qty"),
      battery: root.querySelector("#bom-battery-qty"),
      cable: root.querySelector("#bom-cable-qty"),
      structure: root.querySelector("#bom-structure-qty"),
      protection: root.querySelector("#bom-protection-qty")
    };

    const statusEl = root.querySelector("[data-bom-status]");
    const alertEl = root.querySelector("[data-bom-alert]");
    const kpiPv = root.querySelector("[data-bom-kpi-pv]");
    const kpiPvSub = root.querySelector("[data-bom-kpi-pv-sub]");
    const kpiBat = root.querySelector("[data-bom-kpi-bat]");
    const kpiBatSub = root.querySelector("[data-bom-kpi-bat-sub]");
    const kpiWeight = root.querySelector("[data-bom-kpi-weight]");
    const kpiWeightSub = root.querySelector("[data-bom-kpi-weight-sub]");
    const kpiPrice = root.querySelector("[data-bom-kpi-price]");
    const kpiPriceSub = root.querySelector("[data-bom-kpi-price-sub]");
    const tbody = root.querySelector("[data-bom-tbody]");
    const btnCsv = root.querySelector("[data-bom-export-csv]");
    const btnMd = root.querySelector("[data-bom-export-md]");
    const btnSim = root.querySelector("[data-bom-use-sim]");

    if (!selEls.panel || !tbody) return;

    function fillSelect(sel, list, allowEmpty, emptyLabel) {
      if (!sel) return;
      sel.textContent = "";
      if (allowEmpty) {
        const opt0 = document.createElement("option");
        opt0.value = "";
        opt0.textContent = emptyLabel;
        sel.appendChild(opt0);
      }
      for (const item of (Array.isArray(list) ? list : [])) {
        const opt = document.createElement("option");
        opt.value = item.id;
        opt.textContent = (item.name || item.id) + (item.brand ? " — " + item.brand : "");
        sel.appendChild(opt);
      }
    }

    fillSelect(selEls.panel, catalog.panels, false, "");
    fillSelect(selEls.inverter, catalog.inverters, false, "");
    fillSelect(selEls.battery, catalog.batteries, true, "Nenhuma (On-Grid sem bateria)");
    fillSelect(selEls.cable, catalog.cables, false, "");
    fillSelect(selEls.structure, catalog.structures, false, "");
    fillSelect(selEls.protection, catalog.protections, false, "");

    function pickId(list, preferredId) {
      if (Array.isArray(list) && list.some((x) => x.id === preferredId)) return preferredId;
      return Array.isArray(list) && list[0] ? list[0].id : "";
    }

    const BOM_PRESETS = {
      residencial: {
        projectName: "Residencial 5,5 kWp On-Grid",
        panel: { id: pickId(catalog.panels, "panel-550-perc"), qty: 10 },
        inverter: { id: pickId(catalog.inverters, "inv-string-5kw"), qty: 1 },
        battery: { id: "", qty: 0 },
        cable: { id: pickId(catalog.cables, "cable-solar-6mm"), qty: 50 },
        structure: { id: pickId(catalog.structures, "mat-estrutura-aluminio"), qty: 3 },
        protection: { id: pickId(catalog.protections, "mat-stringbox-dps"), qty: 1 }
      },
      hibrido: {
        projectName: "Híbrido Backup 8 kWp + LFP",
        panel: { id: pickId(catalog.panels, "panel-580-topcon"), qty: 14 },
        inverter: { id: pickId(catalog.inverters, "inv-hibrido-8kw"), qty: 1 },
        battery: { id: pickId(catalog.batteries, "mat-bateria-lifepo4"), qty: 2 },
        cable: { id: pickId(catalog.cables, "cable-solar-6mm"), qty: 80 },
        structure: { id: pickId(catalog.structures, "mat-estrutura-aluminio"), qty: 4 },
        protection: { id: pickId(catalog.protections, "mat-stringbox-dps"), qty: 1 }
      },
      comercial: {
        projectName: "Comercial 15 kWp Trifásico HV",
        panel: { id: pickId(catalog.panels, "panel-580-topcon"), qty: 26 },
        inverter: { id: pickId(catalog.inverters, "inv-hibrido-15kw-sungrow-sh15t"), qty: 1 },
        battery: { id: pickId(catalog.batteries, "bat-byd-hvs-10"), qty: 1 },
        cable: { id: pickId(catalog.cables, "cable-solar-6mm"), qty: 140 },
        structure: { id: pickId(catalog.structures, "est-solargroup-minitrilho"), qty: 7 },
        protection: { id: pickId(catalog.protections, "mat-stringbox-dps"), qty: 2 }
      }
    };

    let lastResult = null;

    function applyPreset(key) {
      const p = BOM_PRESETS[key];
      if (!p) return;
      if (nameEl) nameEl.value = p.projectName;
      for (const meta of BOM_SLOTS) {
        const s = p[meta.slot];
        if (selEls[meta.slot]) selEls[meta.slot].value = s.id;
        if (qtyEls[meta.slot]) qtyEls[meta.slot].value = String(s.qty);
      }
      update();
    }

    function readInput() {
      const items = {};
      for (const meta of BOM_SLOTS) {
        items[meta.slot] = {
          id: selEls[meta.slot] ? selEls[meta.slot].value : "",
          qty: qtyEls[meta.slot] ? qtyEls[meta.slot].value : 0
        };
      }
      return {
        projectName: nameEl ? nameEl.value : "",
        items
      };
    }

    function update() {
      const res = buildKitBomExport(readInput(), catalog);
      lastResult = res;

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Verifique os dados";
          statusEl.className = "calc-status-badge calc-status-warn";
        }
        if (alertEl) {
          alertEl.textContent = res.error;
          alertEl.classList.remove("hidden");
        }
        tbody.textContent = "";
        const tr = document.createElement("tr");
        const th = document.createElement("th");
        th.scope = "row";
        th.textContent = "Aguardando entradas válidas";
        const td = document.createElement("td");
        td.colSpan = 5;
        td.textContent = res.error;
        tr.appendChild(th);
        tr.appendChild(td);
        tbody.appendChild(tr);
        if (btnCsv) btnCsv.disabled = true;
        if (btnMd) btnMd.disabled = true;
        return;
      }

      if (alertEl) {
        alertEl.textContent = "";
        alertEl.classList.add("hidden");
      }
      if (statusEl) {
        statusEl.textContent = res.summary.itemCount + " itens na BOM · Pronto para exportar";
        statusEl.className = "calc-status-badge calc-status-ok";
      }
      if (btnCsv) btnCsv.disabled = false;
      if (btnMd) btnMd.disabled = false;

      if (kpiPv) kpiPv.textContent = fmtNumBr(res.summary.totalKwp, 2) + " kWp";
      if (kpiPvSub) {
        kpiPvSub.textContent = res.summary.dcAcRatio != null
          ? "CC/CA: " + fmtNumBr(res.summary.dcAcRatio, 2) + " · Inv: " + fmtNumBr(res.summary.totalInverterKw, 1) + " kW"
          : "Inversor: " + fmtNumBr(res.summary.totalInverterKw, 1) + " kW";
      }
      if (kpiBat) {
        kpiBat.textContent = res.summary.totalBatteryKwh > 0
          ? fmtNumBr(res.summary.totalBatteryKwh, 2) + " kWh"
          : "Sem bateria";
      }
      if (kpiBatSub) {
        kpiBatSub.textContent = res.summary.atsMs != null
          ? "ATS " + res.summary.atsMs + " ms · Backup " + fmtNumBr(res.summary.backupKw || 0, 1) + " kW"
          : "Operação On-Grid sem ATS";
      }
      if (kpiWeight) kpiWeight.textContent = fmtNumBr(res.summary.estimatedWeightKg, 1) + " kg";
      if (kpiWeightSub) kpiWeightSub.textContent = res.summary.itemCount + " categorias ativas";
      if (kpiPrice) kpiPrice.textContent = fmtBrl(res.summary.totalPriceBrl);
      if (kpiPriceSub) {
        kpiPriceSub.textContent = res.summary.pricePerWpBrl != null
          ? fmtBrl(res.summary.pricePerWpBrl) + "/Wp de referência"
          : "Orçamento de referência";
      }

      tbody.textContent = "";
      for (const r of res.rows) {
        const tr = document.createElement("tr");

        const thCat = document.createElement("th");
        thCat.scope = "row";
        thCat.textContent = r.category;
        tr.appendChild(thCat);

        const tdModel = document.createElement("td");
        tdModel.textContent = r.name + (r.brand ? " (" + r.brand + ")" : "");
        tr.appendChild(tdModel);

        const tdQty = document.createElement("td");
        tdQty.className = "num";
        tdQty.textContent = r.qty + " " + r.unit;
        tr.appendChild(tdQty);

        const tdMass = document.createElement("td");
        tdMass.className = "num";
        tdMass.textContent = fmtNumBr(r.subtotalWeightKg, 1);
        tr.appendChild(tdMass);

        const tdUnit = document.createElement("td");
        tdUnit.className = "num";
        tdUnit.textContent = fmtBrl(r.unitPriceBrl);
        tr.appendChild(tdUnit);

        const tdSub = document.createElement("td");
        tdSub.className = "num";
        tdSub.textContent = fmtBrl(r.subtotalPriceBrl);
        tr.appendChild(tdSub);

        tbody.appendChild(tr);
      }

      const trTot = document.createElement("tr");
      const thTot = document.createElement("th");
      thTot.scope = "row";
      thTot.textContent = "TOTAL";
      trTot.appendChild(thTot);

      const tdTotName = document.createElement("td");
      tdTotName.textContent = res.projectName;
      trTot.appendChild(tdTotName);

      const tdTotQty = document.createElement("td");
      tdTotQty.className = "num";
      tdTotQty.textContent = res.summary.itemCount + " itens";
      trTot.appendChild(tdTotQty);

      const tdTotMass = document.createElement("td");
      tdTotMass.className = "num";
      tdTotMass.textContent = fmtNumBr(res.summary.estimatedWeightKg, 1);
      trTot.appendChild(tdTotMass);

      const tdTotWp = document.createElement("td");
      tdTotWp.className = "num";
      tdTotWp.textContent = res.summary.pricePerWpBrl != null ? fmtBrl(res.summary.pricePerWpBrl) + "/Wp" : "—";
      trTot.appendChild(tdTotWp);

      const tdTotPrice = document.createElement("td");
      tdTotPrice.className = "num";
      tdTotPrice.textContent = fmtBrl(res.summary.totalPriceBrl);
      trTot.appendChild(tdTotPrice);

      tbody.appendChild(trTot);
    }

    function safeSlug(name) {
      return String(name || "kit-renewhub")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48) || "kit-renewhub";
    }

    if (nameEl) nameEl.addEventListener("input", update);
    for (const meta of BOM_SLOTS) {
      if (selEls[meta.slot]) {
        selEls[meta.slot].addEventListener("change", () => {
          if (meta.slot === "battery" && qtyEls.battery) {
            if (!selEls.battery.value) qtyEls.battery.value = "0";
            else if (Number(qtyEls.battery.value) <= 0) qtyEls.battery.value = "1";
          }
          update();
        });
      }
      if (qtyEls[meta.slot]) qtyEls[meta.slot].addEventListener("input", update);
    }

    root.querySelectorAll("[data-bom-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyPreset(btn.getAttribute("data-bom-preset"));
      });
    });

    if (btnCsv) {
      btnCsv.addEventListener("click", () => {
        if (!lastResult || !lastResult.ok) return;
        triggerBomDownload(lastResult.csv, "bom-" + safeSlug(lastResult.projectName) + ".csv", "text/csv;charset=utf-8");
      });
    }
    if (btnMd) {
      btnMd.addEventListener("click", () => {
        if (!lastResult || !lastResult.ok) return;
        triggerBomDownload(lastResult.markdown, "bom-" + safeSlug(lastResult.projectName) + ".md", "text/markdown;charset=utf-8");
      });
    }
    if (btnSim) {
      btnSim.addEventListener("click", () => {
        const kit = readKit();
        if (selEls.panel && selEls.panel.value) kit.panelId = selEls.panel.value;
        if (selEls.inverter && selEls.inverter.value) kit.inverterId = selEls.inverter.value;
        if (selEls.battery && selEls.battery.value && Number(qtyEls.battery ? qtyEls.battery.value : 0) > 0) {
          kit.batteryId = selEls.battery.value;
          kit.batteryQty = Number(qtyEls.battery.value);
        } else {
          delete kit.batteryId;
          delete kit.batteryQty;
        }
        if (selEls.cable && selEls.cable.value) kit.cableId = selEls.cable.value;
        if (selEls.structure && selEls.structure.value) kit.structureId = selEls.structure.value;
        kit.updatedAt = new Date().toISOString();
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(kit)); } catch {}
        window.location.href = "simulador.html";
      });
    }

    applyPreset("residencial");
  }


  /* ---------- Calculadora de Clipping / Overload CC-CA (FDI) + Lei 14.300 ---------- */
  const CLIPPING_SKY_PROFILES = {
    claro: { key: "claro", label: "Céu Claro (NE / Cerrado)", threshold: 1.05, coeff: 22.0 },
    misto: { key: "misto", label: "Céu Misto (SE / CO)", threshold: 1.10, coeff: 16.5 },
    nublado: { key: "nublado", label: "Céu Nublado (Sul / Litoral)", threshold: 1.15, coeff: 11.0 }
  };

  function computeClippingLossPct(fdi, profile) {
    if (!Number.isFinite(fdi) || fdi <= profile.threshold) return 0;
    return Math.min(35, profile.coeff * Math.pow(fdi - profile.threshold, 2.15));
  }

  function parseStrictPosNum(raw, fallback) {
    if (raw === undefined) return fallback;
    if (raw === null || raw === "" || typeof raw === "boolean") return NaN;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : NaN;
  }

  function calculateInverterClippingFdi(input, catalog) {
    const inp = input && typeof input === "object" ? input : {};
    const cat = catalog || (typeof window !== "undefined" ? (window.RenewHubCatalog || window.RENEWHUB_CATALOG) : null);
    const invList = cat && Array.isArray(cat.inverters) ? cat.inverters : [];
    const inverterId = typeof inp.inverterId === "string" && inp.inverterId.trim() ? inp.inverterId.trim() : null;
    const selectedInv = inverterId ? invList.find((x) => x && x.id === inverterId) || null : null;

    const catAcKw = selectedInv ? Number(selectedInv.ratedKw ?? selectedInv.powerKw) : NaN;
    const catMaxRatioRaw = selectedInv ? Number(selectedInv.maxDcRatio ?? selectedInv.dcAcRatioMax ?? selectedInv.overloadMax) : NaN;
    const defaultAcKw = Number.isFinite(catAcKw) && catAcKw > 0 ? catAcKw : 8.0;
    const defaultMaxRatio = Number.isFinite(catMaxRatioRaw) && catMaxRatioRaw > 0 ? catMaxRatioRaw : 1.50;

    const dcKwp = parseStrictPosNum(inp.dcKwp, 10.0);
    const inverterAcKw = parseStrictPosNum(inp.inverterAcKw, defaultAcKw);
    const hspHoursDay = parseStrictPosNum(inp.hspHoursDay, 5.4);
    const prBase = parseStrictPosNum(inp.prBase, 0.82);
    const modelMaxDcRatio = parseStrictPosNum(inp.modelMaxDcRatio, defaultMaxRatio);
    const skyKey = inp.skyProfile === undefined ? "misto" : String(inp.skyProfile);
    const profile = Object.prototype.hasOwnProperty.call(CLIPPING_SKY_PROFILES, skyKey)
      ? CLIPPING_SKY_PROFILES[skyKey]
      : null;

    if (!Number.isFinite(dcKwp) || dcKwp <= 0) {
      return { ok: false, error: "Informe uma potência CC (kWp) válida e maior que zero." };
    }
    if (!Number.isFinite(inverterAcKw) || inverterAcKw <= 0) {
      return { ok: false, error: "Informe uma potência nominal CA do inversor (kW) válida e maior que zero." };
    }
    if (!Number.isFinite(hspHoursDay) || hspHoursDay <= 0 || hspHoursDay > 12) {
      return { ok: false, error: "Informe um HSP local válido entre 0,1 e 12 h/dia." };
    }
    if (!Number.isFinite(prBase) || prBase <= 0 || prBase > 1) {
      return { ok: false, error: "Informe um PR base válido entre 0,01 e 1,00." };
    }
    if (!Number.isFinite(modelMaxDcRatio) || modelMaxDcRatio <= 0) {
      return { ok: false, error: "Informe um limite máximo de overload (FDI máx.) maior que zero." };
    }
    if (!profile) {
      return { ok: false, error: "Perfil de céu inválido. Use 'claro', 'misto' ou 'nublado'." };
    }

    const fdi = dcKwp / inverterAcKw;
    const clippingLossPct = computeClippingLossPct(fdi, profile);
    const grossAnnualKwh = dcKwp * hspHoursDay * 365 * prBase;
    const clippingLossKwhYear = grossAnnualKwh * (clippingLossPct / 100);
    const netAnnualKwh = grossAnnualKwh - clippingLossKwhYear;
    const netSpecificYieldKwhKwp = netAnnualKwh / dcKwp;

    let lei14300;
    if (inverterAcKw <= 75) {
      lei14300 = {
        tier: "microgeracao",
        label: "Microgeração Distribuída (≤ 75 kW CA)",
        shortLabel: "Microgeração (≤ 75 kW CA)",
        note: "Acesso simplificado em BT (Lei 14.300 / REN 1000), sem demanda contratada obrigatória."
      };
    } else if (inverterAcKw <= 3000) {
      lei14300 = {
        tier: "minigeracao",
        label: "Minigeração Distribuída (> 75 kW até 3 MW CA)",
        shortLabel: "Minigeração (> 75 kW–3 MW CA)",
        note: "Enquadramento em Grupo A / MT com estudo de acesso e demanda contratada (teto FV não despachável: 3 MW)."
      };
    } else {
      lei14300 = {
        tier: "centralizada",
        label: "Acima do Teto de Minigeração FV (> 3 MW CA)",
        shortLabel: "Centralizada (> 3 MW CA)",
        note: "Excede o limite de 3 MW da Lei 14.300 para FV não despachável; requer enquadramento em Geração Centralizada / ACL."
      };
    }

    const alerts = [];
    if (fdi > modelMaxDcRatio) {
      alerts.push({
        level: "danger",
        message: "FDI acima do limite máximo de overload do modelo (" + modelMaxDcRatio.toFixed(2) + "): risco de perda de garantia e desligamento por sobrecorrente/temperatura."
      });
    }
    if (fdi > 1.50) {
      alerts.push({
        level: "warning",
        message: "Overload CC/CA elevado (FDI > 1,50): avalie subir a potência CA do inversor para reduzir clipping e estresse térmico."
      });
    }
    if (fdi < 1.00) {
      alerts.push({
        level: "info",
        message: "Inversor subutilizado (FDI < 1,00): há margem para expandir o arranjo CC sem trocar o inversor."
      });
    }
    if (inverterAcKw <= 75 && dcKwp > 75) {
      alerts.push({
        level: "info",
        message: "Atenção: potência CC acima de 75 kWp, mas enquadramento na Lei 14.300 considera a potência nominal CA do inversor (≤ 75 kW = Microgeração)."
      });
    }

    const refFdis = [1.10, 1.25, 1.40, 1.55];
    let matchedCurrent = false;
    const scenarioPoints = refFdis.map((rf) => {
      const isCur = Math.abs(rf - fdi) < 0.005;
      if (isCur) matchedCurrent = true;
      return { fdi: isCur ? fdi : rf, isCurrent: isCur };
    });
    if (!matchedCurrent) {
      scenarioPoints.push({ fdi, isCurrent: true });
      scenarioPoints.sort((a, b) => a.fdi - b.fdi);
    }

    const scenarios = scenarioPoints.map((pt) => {
      const sDcKwp = inverterAcKw * pt.fdi;
      const sClipPct = computeClippingLossPct(pt.fdi, profile);
      const sGross = sDcKwp * hspHoursDay * 365 * prBase;
      const sClipKwh = sGross * (sClipPct / 100);
      const sNet = sGross - sClipKwh;
      return {
        fdi: pt.fdi,
        dcKwp: sDcKwp,
        clippingLossPct: sClipPct,
        grossAnnualKwh: sGross,
        clippingLossKwhYear: sClipKwh,
        netAnnualKwh: sNet,
        netSpecificYieldKwhKwp: sNet / sDcKwp,
        exceedsModelLimit: pt.fdi > modelMaxDcRatio,
        isCurrent: pt.isCurrent
      };
    });

    return {
      ok: true,
      inverterId: selectedInv ? selectedInv.id : null,
      inverterName: selectedInv ? selectedInv.name : null,
      dcKwp,
      inverterAcKw,
      modelMaxDcRatio,
      hspHoursDay,
      prBase,
      skyProfile: profile.key,
      skyProfileLabel: profile.label,
      fdi,
      clippingLossPct,
      grossAnnualKwh,
      clippingLossKwhYear,
      netAnnualKwh,
      netSpecificYieldKwhKwp,
      lei14300,
      alerts,
      scenarios
    };
  }

  function initInverterClippingFdiCalculator(catalog) {
    const root = document.querySelector("[data-fdi-calc]");
    const form = document.getElementById("fdi-calc-form");
    if (!root || !form) return;

    const invSelect = form.querySelector("#fdi-inverter");
    const dcInput = form.querySelector("#fdi-dc-kwp");
    const acInput = form.querySelector("#fdi-ac-kw");
    const maxRatioInput = form.querySelector("#fdi-max-ratio");
    const hspInput = form.querySelector("#fdi-hsp");
    const skySelect = form.querySelector("#fdi-sky");

    const statusEl = root.querySelector("[data-fdi-status]");
    const alertsEl = root.querySelector("[data-fdi-alerts]");
    const ratioEl = root.querySelector("[data-fdi-ratio]");
    const clippingEl = root.querySelector("[data-fdi-clipping]");
    const netEl = root.querySelector("[data-fdi-net]");
    const tierEl = root.querySelector("[data-fdi-tier]");
    const noteEl = root.querySelector("[data-fdi-note]");
    const tbodyEl = root.querySelector("[data-fdi-scenarios]");

    const inverters = catalog && Array.isArray(catalog.inverters) ? catalog.inverters : [];
    if (invSelect) {
      while (invSelect.firstChild) invSelect.removeChild(invSelect.firstChild);
      const manualOpt = document.createElement("option");
      manualOpt.value = "";
      manualOpt.textContent = "Manual (personalizado)";
      invSelect.appendChild(manualOpt);

      inverters.forEach((inv) => {
        const kw = Number(inv.ratedKw ?? inv.powerKw);
        if (!Number.isFinite(kw) || kw <= 0) return;
        const opt = document.createElement("option");
        opt.value = String(inv.id || "");
        opt.textContent = (inv.name || inv.id) + " (" + fmtNumBr(kw, kw < 10 ? 1 : 0) + " kW CA)";
        invSelect.appendChild(opt);
      });
    }

    function clearEl(el) {
      if (!el) return;
      while (el.firstChild) el.removeChild(el.firstChild);
    }

    function render() {
      const res = calculateInverterClippingFdi({
        inverterId: invSelect ? invSelect.value : "",
        dcKwp: dcInput ? dcInput.value : 10,
        inverterAcKw: acInput ? acInput.value : 8,
        modelMaxDcRatio: maxRatioInput ? maxRatioInput.value : 1.5,
        hspHoursDay: hspInput ? hspInput.value : 5.4,
        skyProfile: skySelect ? skySelect.value : "misto"
      }, catalog);

      clearEl(alertsEl);
      clearEl(tbodyEl);

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Verifique os dados";
          statusEl.className = "calc-status-badge calc-status-error";
        }
        if (alertsEl) {
          alertsEl.setAttribute("role", "alert");
          const p = document.createElement("p");
          p.className = "calc-note";
          p.textContent = res.error;
          alertsEl.appendChild(p);
        }
        if (ratioEl) ratioEl.textContent = "—";
        if (clippingEl) clippingEl.textContent = "—";
        if (netEl) netEl.textContent = "—";
        if (tierEl) tierEl.textContent = "—";
        if (noteEl) noteEl.textContent = "";
        return;
      }

      const hasDanger = res.alerts.some((a) => a.level === "danger");
      const hasWarn = res.alerts.some((a) => a.level === "warning");
      if (statusEl) {
        if (hasDanger) {
          statusEl.textContent = "Overload acima do limite do modelo";
          statusEl.className = "calc-status-badge calc-status-error";
        } else if (hasWarn) {
          statusEl.textContent = "Overload elevado (FDI > 1,50)";
          statusEl.className = "calc-status-badge calc-status-warn";
        } else {
          statusEl.textContent = "Dimensionamento dentro da faixa";
          statusEl.className = "calc-status-badge calc-status-ok";
        }
      }

      if (alertsEl) {
        if (res.alerts.length > 0) {
          alertsEl.setAttribute("role", "alert");
          res.alerts.forEach((a) => {
            const item = document.createElement("p");
            item.className = "calc-note";
            const pill = document.createElement("span");
            pill.className = "status-pill " + (a.level === "danger" ? "status-pill-muted" : a.level === "warning" ? "status-pill-warn" : "status-pill-ok");
            pill.textContent = a.level === "danger" ? "CRÍTICO" : a.level === "warning" ? "ALERTA" : "INFO";
            item.appendChild(pill);
            item.appendChild(document.createTextNode(" " + a.message));
            alertsEl.appendChild(item);
          });
        } else {
          alertsEl.removeAttribute("role");
        }
      }

      if (ratioEl) {
        ratioEl.textContent = fmtNumBr(res.fdi, 2) + " (" + fmtNumBr(res.fdi * 100, 0) + "%)";
      }
      if (clippingEl) {
        clippingEl.textContent = fmtNumBr(res.clippingLossPct, 2) + "% (" + fmtNumBr(res.clippingLossKwhYear, 0) + " kWh/ano)";
      }
      if (netEl) {
        netEl.textContent = fmtNumBr(res.netAnnualKwh, 0) + " kWh/ano (" + fmtNumBr(res.netSpecificYieldKwhKwp, 0) + " kWh/kWp)";
      }
      if (tierEl) {
        tierEl.textContent = res.lei14300.shortLabel;
      }
      if (noteEl) {
        const modelTxt = res.inverterName ? "Modelo: " + res.inverterName + " · " : "";
        noteEl.textContent = modelTxt + res.skyProfileLabel + " · Limite FDI do modelo: " + fmtNumBr(res.modelMaxDcRatio, 2) + " · " + res.lei14300.note;
      }

      if (tbodyEl) {
        res.scenarios.forEach((sc) => {
          const tr = document.createElement("tr");
          if (sc.isCurrent) tr.setAttribute("data-current-fdi", "true");

          const th = document.createElement("th");
          th.setAttribute("scope", "row");
          th.textContent = fmtNumBr(sc.fdi, 2) + (sc.isCurrent ? " (Atual)" : "");
          tr.appendChild(th);

          const tdDc = document.createElement("td");
          tdDc.textContent = fmtNumBr(sc.dcKwp, 1) + " kWp";
          tr.appendChild(tdDc);

          const tdPct = document.createElement("td");
          tdPct.textContent = fmtNumBr(sc.clippingLossPct, 2) + "%";
          tr.appendChild(tdPct);

          const tdLoss = document.createElement("td");
          tdLoss.textContent = fmtNumBr(sc.clippingLossKwhYear, 0) + " kWh/ano";
          tr.appendChild(tdLoss);

          const tdNet = document.createElement("td");
          tdNet.textContent = fmtNumBr(sc.netAnnualKwh, 0) + " kWh/ano";
          tr.appendChild(tdNet);

          tbodyEl.appendChild(tr);
        });
      }
    }

    if (invSelect) {
      invSelect.addEventListener("change", () => {
        const selId = invSelect.value;
        if (selId) {
          const found = inverters.find((x) => x && x.id === selId);
          if (found) {
            const kw = Number(found.ratedKw ?? found.powerKw);
            if (acInput && Number.isFinite(kw) && kw > 0) acInput.value = String(kw);
            const mr = Number(found.maxDcRatio ?? found.dcAcRatioMax ?? found.overloadMax);
            if (maxRatioInput) maxRatioInput.value = String(Number.isFinite(mr) && mr > 0 ? mr : 1.50);
          }
        }
        render();
      });
    }

    if (acInput && invSelect) {
      acInput.addEventListener("input", () => {
        invSelect.value = "";
      });
    }

    form.addEventListener("input", render);
    form.addEventListener("change", render);

    root.querySelectorAll("[data-fdi-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-fdi-preset") || "").split(",");
        if (parts.length >= 5) {
          if (invSelect) invSelect.value = "";
          if (dcInput) dcInput.value = parts[0];
          if (acInput) acInput.value = parts[1];
          if (maxRatioInput) maxRatioInput.value = parts[2];
          if (hspInput) hspInput.value = parts[3];
          if (skySelect) skySelect.value = parts[4];
          render();
        }
      });
    });

    render();
  }


  // =========================================================================
  // Calculadora de Hidrogênio Verde (H2V — Lei 14.948/2024) — Eletrólise & LCOH
  // =========================================================================
  const H2V_ELECTROLYZER_DEFAULTS = {
    alcalino: { label: "Alcalino (AEL)", specificEnergyKwhPerKg: 52, capexUsdPerKw: 900 },
    pem: { label: "PEM (Membrana de Troca Protônica)", specificEnergyKwhPerKg: 55, capexUsdPerKw: 1200 }
  };

  function parseH2vNum(obj, key, fallback) {
    if (!obj || !Object.prototype.hasOwnProperty.call(obj, key) || obj[key] === undefined) {
      return fallback;
    }
    const raw = obj[key];
    if (raw === null || raw === "" || typeof raw === "boolean") return NaN;
    const n = Number(raw);
    return Number.isFinite(n) ? n : NaN;
  }

  function calculateGreenHydrogenLcoh(input) {
    const inp = input && typeof input === "object" ? input : {};
    const rawType = String(inp.electrolyzerType || "alcalino").trim().toLowerCase();
    const electrolyzerType = rawType === "pem" ? "pem" : "alcalino";
    const tech = H2V_ELECTROLYZER_DEFAULTS[electrolyzerType];

    const powerKw = parseH2vNum(inp, "powerKw", 10000);
    const capacityFactorPct = parseH2vNum(inp, "capacityFactorPct", 45);
    const specificEnergyKwhPerKg = parseH2vNum(inp, "specificEnergyKwhPerKg", tech.specificEnergyKwhPerKg);
    const waterLitersPerKg = parseH2vNum(inp, "waterLitersPerKg", 11);
    const capexUsdPerKw = parseH2vNum(inp, "capexUsdPerKw", tech.capexUsdPerKw);
    const energyLcoeUsdPerMwh = parseH2vNum(inp, "energyLcoeUsdPerMwh", 35);
    const fxBrlPerUsd = parseH2vNum(inp, "fxBrlPerUsd", 5.5);
    const waccPct = parseH2vNum(inp, "waccPct", 8.5);
    const lifetimeYears = parseH2vNum(inp, "lifetimeYears", 20);
    const opexPctCapex = parseH2vNum(inp, "opexPctCapex", 3.0);
    const waterCostUsdPerM3 = parseH2vNum(inp, "waterCostUsdPerM3", 2.5);
    const smrCo2KgPerKgH2 = parseH2vNum(inp, "smrCo2KgPerKgH2", 10.0);

    if (!Number.isFinite(powerKw) || powerKw <= 0) {
      return { ok: false, error: "Informe uma potência renovável/eletrolisador válida (> 0 kW)." };
    }
    if (!Number.isFinite(capacityFactorPct) || capacityFactorPct < 1 || capacityFactorPct > 100) {
      return { ok: false, error: "O Fator de Capacidade deve estar entre 1% e 100%." };
    }
    if (!Number.isFinite(specificEnergyKwhPerKg) || specificEnergyKwhPerKg < 45 || specificEnergyKwhPerKg > 70) {
      return { ok: false, error: "O consumo específico do eletrolisador deve estar entre 45 e 70 kWh/kg H₂." };
    }
    if (!Number.isFinite(waterLitersPerKg) || waterLitersPerKg < 9 || waterLitersPerKg > 25) {
      return { ok: false, error: "A demanda hídrica deve estar entre 9 e 25 L/kg H₂." };
    }
    if (!Number.isFinite(capexUsdPerKw) || capexUsdPerKw <= 0) {
      return { ok: false, error: "O CAPEX do eletrolisador deve ser maior que zero (US$/kW)." };
    }
    if (!Number.isFinite(energyLcoeUsdPerMwh) || energyLcoeUsdPerMwh <= 0) {
      return { ok: false, error: "O custo de energia renovável (LCOE) deve ser maior que zero (US$/MWh)." };
    }
    if (!Number.isFinite(fxBrlPerUsd) || fxBrlPerUsd <= 0) {
      return { ok: false, error: "A taxa de câmbio (R$/US$) deve ser maior que zero." };
    }
    if (!Number.isFinite(waccPct) || waccPct < 0 || waccPct > 30) {
      return { ok: false, error: "O WACC deve estar entre 0% e 30% ao ano." };
    }
    if (!Number.isFinite(lifetimeYears) || !Number.isInteger(lifetimeYears) || lifetimeYears < 1 || lifetimeYears > 40) {
      return { ok: false, error: "A vida útil deve ser um número inteiro entre 1 e 40 anos." };
    }
    if (!Number.isFinite(opexPctCapex) || opexPctCapex < 0 || opexPctCapex > 25) {
      return { ok: false, error: "O OPEX anual deve estar entre 0% e 25% do CAPEX." };
    }
    if (!Number.isFinite(waterCostUsdPerM3) || waterCostUsdPerM3 < 0) {
      return { ok: false, error: "O custo da água desmineralizada deve ser >= 0 US$/m³." };
    }
    if (!Number.isFinite(smrCo2KgPerKgH2) || smrCo2KgPerKgH2 <= 0) {
      return { ok: false, error: "O fator de emissão SMR deve ser > 0 kgCO₂/kg H₂." };
    }

    const annualElectricityKwh = powerKw * 8760 * (capacityFactorPct / 100);
    const annualElectricityMwh = annualElectricityKwh / 1000;
    const annualH2Kg = annualElectricityKwh / specificEnergyKwhPerKg;
    const annualH2Tons = annualH2Kg / 1000;
    const annualWaterM3 = (annualH2Kg * waterLitersPerKg) / 1000;
    const totalCapexUsd = powerKw * capexUsdPerKw;
    const totalCapexBrl = totalCapexUsd * fxBrlPerUsd;

    const w = waccPct / 100;
    const crf = w > 0
      ? (w * Math.pow(1 + w, lifetimeYears)) / (Math.pow(1 + w, lifetimeYears) - 1)
      : (1 / lifetimeYears);

    const annualCapexUsd = totalCapexUsd * crf;
    const annualEnergyCostUsd = annualElectricityMwh * energyLcoeUsdPerMwh;
    const annualOpexUsd = totalCapexUsd * (opexPctCapex / 100);
    const annualWaterCostUsd = annualWaterM3 * waterCostUsdPerM3;
    const totalAnnualCostUsd = annualCapexUsd + annualEnergyCostUsd + annualOpexUsd + annualWaterCostUsd;

    const lcohCapexUsdKg = annualCapexUsd / annualH2Kg;
    const lcohEnergyUsdKg = annualEnergyCostUsd / annualH2Kg;
    const lcohOpexWaterUsdKg = (annualOpexUsd + annualWaterCostUsd) / annualH2Kg;
    const lcohUsdPerKg = totalAnnualCostUsd / annualH2Kg;
    const lcohBrlPerKg = lcohUsdPerKg * fxBrlPerUsd;

    const lcohCapexBrlKg = lcohCapexUsdKg * fxBrlPerUsd;
    const lcohEnergyBrlKg = lcohEnergyUsdKg * fxBrlPerUsd;
    const lcohOpexWaterBrlKg = lcohOpexWaterUsdKg * fxBrlPerUsd;

    const co2AvoidedTonsYear = (annualH2Kg * smrCo2KgPerKgH2) / 1000;

    const capexSharePct = totalAnnualCostUsd > 0 ? (annualCapexUsd / totalAnnualCostUsd) * 100 : 0;
    const energySharePct = totalAnnualCostUsd > 0 ? (annualEnergyCostUsd / totalAnnualCostUsd) * 100 : 0;
    const opexWaterSharePct = totalAnnualCostUsd > 0 ? ((annualOpexUsd + annualWaterCostUsd) / totalAnnualCostUsd) * 100 : 0;

    const numericOutputs = [
      annualElectricityKwh, annualElectricityMwh, annualH2Kg, annualH2Tons, annualWaterM3,
      totalCapexUsd, totalCapexBrl, crf, annualCapexUsd, annualEnergyCostUsd, annualOpexUsd,
      annualWaterCostUsd, totalAnnualCostUsd, lcohCapexUsdKg, lcohEnergyUsdKg,
      lcohOpexWaterUsdKg, lcohUsdPerKg, lcohBrlPerKg, co2AvoidedTonsYear,
      capexSharePct, energySharePct, opexWaterSharePct
    ];
    if (numericOutputs.some((v) => !Number.isFinite(v))) {
      return { ok: false, error: "Erro numérico nos parâmetros informados." };
    }

    const alerts = [];
    if (specificEnergyKwhPerKg < 50 || specificEnergyKwhPerKg > 58) {
      alerts.push("Consumo específico fora da faixa típica comercial (50–58 kWh/kg H₂).");
    }
    if (waterLitersPerKg < 9 || waterLitersPerKg > 15) {
      alerts.push("Demanda hídrica fora da faixa usual com purificação/osmose reversa (9–15 L/kg H₂).");
    }
    if (capacityFactorPct < 25) {
      alerts.push("Fator de Capacidade abaixo de 25% eleva fortemente o peso do CAPEX no LCOH.");
    }

    return {
      ok: true,
      electrolyzerType,
      electrolyzerLabel: tech.label,
      inputs: {
        powerKw,
        capacityFactorPct,
        specificEnergyKwhPerKg,
        waterLitersPerKg,
        capexUsdPerKw,
        energyLcoeUsdPerMwh,
        fxBrlPerUsd,
        waccPct,
        lifetimeYears,
        opexPctCapex,
        waterCostUsdPerM3,
        smrCo2KgPerKgH2
      },
      annualElectricityKwh,
      annualElectricityMwh,
      annualH2Kg,
      annualH2Tons,
      annualWaterM3,
      totalCapexUsd,
      totalCapexBrl,
      crf,
      annualCapexUsd,
      annualEnergyCostUsd,
      annualOpexUsd,
      annualWaterCostUsd,
      totalAnnualCostUsd,
      lcohCapexUsdKg,
      lcohEnergyUsdKg,
      lcohOpexWaterUsdKg,
      lcohUsdPerKg,
      lcohBrlPerKg,
      lcohCapexBrlKg,
      lcohEnergyBrlKg,
      lcohOpexWaterBrlKg,
      co2AvoidedTonsYear,
      capexSharePct,
      energySharePct,
      opexWaterSharePct,
      alerts
    };
  }

  function initGreenHydrogenCalculator() {
    const root = document.querySelector("[data-h2v-calc]");
    if (!root) return;

    const form = root.querySelector("#h2v-form");
    const techSelect = root.querySelector("#h2v-tech");
    const powerInput = root.querySelector("#h2v-power-kw");
    const fcInput = root.querySelector("#h2v-fc");
    const specEnergyInput = root.querySelector("#h2v-spec-energy");
    const waterInput = root.querySelector("#h2v-water");
    const capexInput = root.querySelector("#h2v-capex");
    const lcoeInput = root.querySelector("#h2v-lcoe");
    const fxInput = root.querySelector("#h2v-fx");
    const waccInput = root.querySelector("#h2v-wacc");
    const lifeInput = root.querySelector("#h2v-lifetime");
    const opexInput = root.querySelector("#h2v-opex");

    const statusEl = root.querySelector("[data-h2v-status]");
    const alertEl = root.querySelector("[data-h2v-alert]");
    const kpiH2 = root.querySelector("[data-h2v-kpi-h2]");
    const kpiH2Sub = root.querySelector("[data-h2v-kpi-h2-sub]");
    const kpiLcoh = root.querySelector("[data-h2v-kpi-lcoh]");
    const kpiLcohSub = root.querySelector("[data-h2v-kpi-lcoh-sub]");
    const kpiWater = root.querySelector("[data-h2v-kpi-water]");
    const kpiWaterSub = root.querySelector("[data-h2v-kpi-water-sub]");
    const kpiCo2 = root.querySelector("[data-h2v-kpi-co2]");
    const kpiCo2Sub = root.querySelector("[data-h2v-kpi-co2-sub]");
    const tbodyEl = root.querySelector("[data-h2v-tbody]");
    const noteEl = root.querySelector("[data-h2v-note]");

    if (!form) return;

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
      const res = calculateGreenHydrogenLcoh({
        electrolyzerType: techSelect ? techSelect.value : "alcalino",
        powerKw: powerInput ? powerInput.value : 10000,
        capacityFactorPct: fcInput ? fcInput.value : 45,
        specificEnergyKwhPerKg: specEnergyInput ? specEnergyInput.value : 52,
        waterLitersPerKg: waterInput ? waterInput.value : 11,
        capexUsdPerKw: capexInput ? capexInput.value : 900,
        energyLcoeUsdPerMwh: lcoeInput ? lcoeInput.value : 35,
        fxBrlPerUsd: fxInput ? fxInput.value : 5.5,
        waccPct: waccInput ? waccInput.value : 8.5,
        lifetimeYears: lifeInput ? lifeInput.value : 20,
        opexPctCapex: opexInput ? opexInput.value : 3.0
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-err";
        }
        setAlert(res.error, true);
        if (kpiH2) kpiH2.textContent = "—";
        if (kpiH2Sub) kpiH2Sub.textContent = "";
        if (kpiLcoh) kpiLcoh.textContent = "—";
        if (kpiLcohSub) kpiLcohSub.textContent = "";
        if (kpiWater) kpiWater.textContent = "—";
        if (kpiWaterSub) kpiWaterSub.textContent = "";
        if (kpiCo2) kpiCo2.textContent = "—";
        if (kpiCo2Sub) kpiCo2Sub.textContent = "";
        if (tbodyEl) {
          tbodyEl.textContent = "";
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.setAttribute("scope", "row");
          th.textContent = "Corrija os campos";
          const td = document.createElement("td");
          td.setAttribute("colspan", "3");
          td.textContent = res.error;
          tr.appendChild(th);
          tr.appendChild(td);
          tbodyEl.appendChild(tr);
        }
        return;
      }

      if (statusEl) {
        const competitive = res.lcohUsdPerKg <= 3.0;
        statusEl.textContent = competitive
          ? "LCOH Competitivo (<= US$ 3,00/kg)"
          : (res.lcohUsdPerKg <= 4.5 ? "LCOH Intermediário (US$ 3–4,5/kg)" : "LCOH Elevado (> US$ 4,50/kg)");
        statusEl.className = "calc-status-badge " + (competitive ? "calc-status-ok" : "calc-status-warn");
      }

      setAlert(res.alerts.length ? res.alerts.join(" ") : "", false);

      if (kpiH2) kpiH2.textContent = fmtNumBr(res.annualH2Tons, 1) + " t H₂/ano";
      if (kpiH2Sub) {
        kpiH2Sub.textContent = fmtNumBr(res.annualH2Kg, 0) + " kg/ano · " + fmtNumBr(res.annualElectricityMwh, 0) + " MWh/ano";
      }

      if (kpiLcoh) {
        kpiLcoh.textContent = "US$ " + fmtNumBr(res.lcohUsdPerKg, 2) + "/kg";
      }
      if (kpiLcohSub) {
        kpiLcohSub.textContent = "R$ " + fmtNumBr(res.lcohBrlPerKg, 2) + "/kg · CRF " + fmtNumBr(res.crf * 100, 2) + "%";
      }

      if (kpiWater) kpiWater.textContent = fmtNumBr(res.annualWaterM3, 0) + " m³/ano";
      if (kpiWaterSub) {
        kpiWaterSub.textContent = fmtNumBr(res.inputs.waterLitersPerKg, 1) + " L/kg H₂ · água desmineralizada";
      }

      if (kpiCo2) kpiCo2.textContent = fmtNumBr(res.co2AvoidedTonsYear, 0) + " tCO₂/ano";
      if (kpiCo2Sub) {
        kpiCo2Sub.textContent = "vs. H₂ cinza SMR (" + fmtNumBr(res.inputs.smrCo2KgPerKgH2, 1) + " kgCO₂/kg H₂)";
      }

      if (tbodyEl) {
        tbodyEl.textContent = "";
        const rows = [
          {
            label: "CAPEX Anualizado (WACC " + fmtNumBr(res.inputs.waccPct, 1) + "% · " + res.inputs.lifetimeYears + " anos)",
            usd: res.lcohCapexUsdKg,
            brl: res.lcohCapexBrlKg,
            pct: res.capexSharePct
          },
          {
            label: "Energia Renovável (LCOE US$ " + fmtNumBr(res.inputs.energyLcoeUsdPerMwh, 1) + "/MWh)",
            usd: res.lcohEnergyUsdKg,
            brl: res.lcohEnergyBrlKg,
            pct: res.energySharePct
          },
          {
            label: "OPEX (" + fmtNumBr(res.inputs.opexPctCapex, 1) + "% CAPEX/ano) + Água Desmineralizada",
            usd: res.lcohOpexWaterUsdKg,
            brl: res.lcohOpexWaterBrlKg,
            pct: res.opexWaterSharePct
          },
          {
            label: "Total LCOH (" + res.electrolyzerLabel + ")",
            usd: res.lcohUsdPerKg,
            brl: res.lcohBrlPerKg,
            pct: 100
          }
        ];

        rows.forEach((row) => {
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.setAttribute("scope", "row");
          th.textContent = row.label;
          tr.appendChild(th);

          const tdUsd = document.createElement("td");
          tdUsd.className = "num";
          tdUsd.textContent = "US$ " + fmtNumBr(row.usd, 2);
          tr.appendChild(tdUsd);

          const tdBrl = document.createElement("td");
          tdBrl.className = "num";
          tdBrl.textContent = "R$ " + fmtNumBr(row.brl, 2);
          tr.appendChild(tdBrl);

          const tdPct = document.createElement("td");
          tdPct.className = "num";
          tdPct.textContent = fmtNumBr(row.pct, 1) + "%";
          tr.appendChild(tdPct);

          tbodyEl.appendChild(tr);
        });
      }

      if (noteEl) {
        noteEl.textContent =
          "CAPEX total: US$ " + fmtNumBr(res.totalCapexUsd, 0) +
          " (R$ " + fmtNumBr(res.totalCapexBrl, 0) + ") · " +
          "Custo anualizado total: US$ " + fmtNumBr(res.totalAnnualCostUsd, 0) + "/ano · " +
          "Referência Marco Legal do H₂ de Baixa Emissão (Lei 14.948/2024).";
      }
    }

    if (techSelect) {
      techSelect.addEventListener("change", () => {
        const key = techSelect.value === "pem" ? "pem" : "alcalino";
        const defaults = H2V_ELECTROLYZER_DEFAULTS[key];
        if (specEnergyInput) specEnergyInput.value = String(defaults.specificEnergyKwhPerKg);
        if (capexInput) capexInput.value = String(defaults.capexUsdPerKw);
        render();
      });
    }

    root.querySelectorAll("[data-h2v-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-h2v-preset") || "").split(",");
        if (parts.length >= 2) {
          if (powerInput) powerInput.value = parts[0];
          if (fcInput) fcInput.value = parts[1];
          render();
        }
      });
    });

    form.addEventListener("input", render);
    form.addEventListener("change", render);

    render();
  }


  const BIOGAS_SUBSTRATES = {
    suinos: {
      label: "Suínos (terminação)",
      unit: "cabeças",
      defaultQty: 1000,
      coeffNm3PerUnitDay: 0.24,
      ch4Pct: 60
    },
    bovinos_leite: {
      label: "Bovinos de Leite",
      unit: "cabeças",
      defaultQty: 200,
      coeffNm3PerUnitDay: 1.50,
      ch4Pct: 60
    },
    bovinos_corte: {
      label: "Bovinos de Corte (confinamento)",
      unit: "cabeças",
      defaultQty: 300,
      coeffNm3PerUnitDay: 0.90,
      ch4Pct: 60
    },
    aves: {
      label: "Aves (postura/corte)",
      unit: "cabeças",
      defaultQty: 20000,
      coeffNm3PerUnitDay: 0.014,
      ch4Pct: 60
    },
    organicos: {
      label: "Resíduos Orgânicos Agroindustriais",
      unit: "t/dia",
      defaultQty: 10,
      coeffNm3PerUnitDay: 50,
      ch4Pct: 60
    },
    vinhaca: {
      label: "Vinhaça (sucroenergético)",
      unit: "m³/dia",
      defaultQty: 100,
      coeffNm3PerUnitDay: 12,
      ch4Pct: 60
    }
  };

  /**
   * Calculadora determinística de Biogás & Cogeração Agroindustrial (CIBiogás / Embrapa / IPCC).
   * Separa estritamente emissões evitadas da rede elétrica (SIN) do abatimento de metano (CH4 GWP100 = 28).
   */
  function calculateBiogasCogeneration(input) {
    const src = input && typeof input === "object" ? input : {};
    const parseNum = (raw, fallback) => {
      if (raw === undefined) return fallback;
      if (raw === null || raw === "") return NaN;
      return Number(raw);
    };

    const substrateKey =
      src.substrate === undefined || src.substrate === "" ? "suinos" : String(src.substrate);
    const sub = BIOGAS_SUBSTRATES[substrateKey];
    if (!sub) {
      return { ok: false, error: "Substrato inválido. Selecione uma das 6 opções agroindustriais." };
    }

    const quantity = parseNum(src.quantity, sub.defaultQty);
    const coeffNm3PerUnitDay = parseNum(src.coeffNm3PerUnitDay, sub.coeffNm3PerUnitDay);
    const ch4Pct = parseNum(src.ch4Pct, sub.ch4Pct);
    const elecEffPct = parseNum(src.elecEffPct, 33);
    const thermalEffPct = parseNum(src.thermalEffPct, 45);
    const opHoursDay = parseNum(src.opHoursDay, 20);
    const tariffBrlKwh = parseNum(src.tariffBrlKwh, 0.75);
    const thermalValueBrlKwh = parseNum(src.thermalValueBrlKwh, 0.18);
    const capexBrlPerKw = parseNum(src.capexBrlPerKw, 18000);
    const opexPctYear = parseNum(src.opexPctYear, 4);

    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { ok: false, error: "Quantidade do rebanho/resíduo deve ser um número finito maior que 0." };
    }
    if (!Number.isFinite(coeffNm3PerUnitDay) || coeffNm3PerUnitDay <= 0) {
      return { ok: false, error: "Coeficiente de produção de biogás (Nm³/unid·dia) deve ser maior que 0." };
    }
    if (!Number.isFinite(ch4Pct) || ch4Pct < 35 || ch4Pct > 80) {
      return { ok: false, error: "Teor de metano (CH₄) deve estar entre 35% e 80%." };
    }
    if (!Number.isFinite(elecEffPct) || elecEffPct < 20 || elecEffPct > 45) {
      return { ok: false, error: "Eficiência elétrica do motogerador deve estar entre 20% e 45%." };
    }
    if (!Number.isFinite(thermalEffPct) || thermalEffPct < 0 || thermalEffPct > 55) {
      return { ok: false, error: "Eficiência de recuperação térmica deve estar entre 0% e 55%." };
    }
    if (elecEffPct + thermalEffPct > 90) {
      return { ok: false, error: "Eficiência global de cogeração (elétrica + térmica) não pode exceder 90%." };
    }
    if (!Number.isFinite(opHoursDay) || opHoursDay < 1 || opHoursDay > 24) {
      return { ok: false, error: "Horas de operação diária do motogerador devem estar entre 1 e 24 h/dia." };
    }
    if (!Number.isFinite(tariffBrlKwh) || tariffBrlKwh <= 0) {
      return { ok: false, error: "Tarifa elétrica evitada (R$/kWh) deve ser maior que 0." };
    }
    if (!Number.isFinite(thermalValueBrlKwh) || thermalValueBrlKwh < 0) {
      return { ok: false, error: "Valor do calor recuperado (R$/kWh_t) deve ser maior ou igual a 0." };
    }
    if (!Number.isFinite(capexBrlPerKw) || capexBrlPerKw <= 0) {
      return { ok: false, error: "CAPEX específico (R$/kW) deve ser maior que 0." };
    }
    if (!Number.isFinite(opexPctYear) || opexPctYear < 0 || opexPctYear > 25) {
      return { ok: false, error: "OPEX anual (% do CAPEX) deve estar entre 0% e 25%." };
    }

    const pciKwhNm3 = (ch4Pct / 100) * 10.0;
    const biogasNm3Day = quantity * coeffNm3PerUnitDay;
    const biogasNm3Year = biogasNm3Day * 365;
    const primaryEnergyKwhDay = biogasNm3Day * pciKwhNm3;

    const elecKwhDay = primaryEnergyKwhDay * (elecEffPct / 100);
    const elecKwhMonth = elecKwhDay * 30;
    const elecKwhYear = elecKwhDay * 365;
    const powerKw = elecKwhDay / opHoursDay;

    const heatKwhDay = primaryEnergyKwhDay * (thermalEffPct / 100);
    const heatKwhMonth = heatKwhDay * 30;
    const heatKwhYear = heatKwhDay * 365;

    const elecSavingsYearBrl = elecKwhYear * tariffBrlKwh;
    const heatSavingsYearBrl = heatKwhYear * thermalValueBrlKwh;
    const grossSavingsYearBrl = elecSavingsYearBrl + heatSavingsYearBrl;

    const capexBrl = powerKw * capexBrlPerKw;
    const opexYearBrl = capexBrl * (opexPctYear / 100);
    const netSavingsYearBrl = grossSavingsYearBrl - opexYearBrl;
    const paybackYears = netSavingsYearBrl > 0 ? capexBrl / netSavingsYearBrl : null;

    // Emissões estritamente separadas (SIN vs. abatimento CH4 GWP100 = 28)
    const gridFactorTco2Mwh = resolveBrazilCo2AvoidedFactor();
    const gridAvoidedTco2Year = (elecKwhYear / 1000) * gridFactorTco2Mwh;

    const CH4_DENSITY_KG_NM3 = 0.717;
    const CH4_GWP100 = 28;
    const ch4CapturedKgYear = biogasNm3Year * (ch4Pct / 100) * CH4_DENSITY_KG_NM3;
    const methaneAbatementTco2eYear = (ch4CapturedKgYear * CH4_GWP100) / 1000;

    const baselineNote =
      "Abatimento de CH₄ (GWP100 = 28) é contabilizado separadamente das emissões evitadas da rede elétrica (SIN) e aplica-se apenas quando substitui linha de base anaeróbia aberta sem queima (ex.: lagoa aberta); não somar sem verificação de linha de base.";

    const numericCheck = [
      pciKwhNm3,
      biogasNm3Day,
      biogasNm3Year,
      primaryEnergyKwhDay,
      elecKwhDay,
      elecKwhMonth,
      elecKwhYear,
      powerKw,
      heatKwhDay,
      heatKwhMonth,
      heatKwhYear,
      elecSavingsYearBrl,
      heatSavingsYearBrl,
      grossSavingsYearBrl,
      capexBrl,
      opexYearBrl,
      netSavingsYearBrl,
      gridFactorTco2Mwh,
      gridAvoidedTco2Year,
      ch4CapturedKgYear,
      methaneAbatementTco2eYear
    ];
    if (numericCheck.some((v) => !Number.isFinite(v)) || (paybackYears !== null && !Number.isFinite(paybackYears))) {
      return { ok: false, error: "Erro numérico nos parâmetros informados." };
    }

    const alerts = [];
    if (paybackYears === null) {
      alerts.push("OPEX anual igual ou superior à economia bruta: sem retorno financeiro nestas premissas.");
    } else if (paybackYears > 10) {
      alerts.push("Payback acima de 10 anos: avalie aproveitamento térmico (CHP) ou financiamento agro (ABC+/FNO/FCO).");
    }
    if (powerKw < 15) {
      alerts.push("Potência elétrica abaixo de 15 kW: considere biodigestor com uso térmico direto ou microgerador dedicado.");
    }

    return {
      ok: true,
      substrate: substrateKey,
      substrateLabel: sub.label,
      unit: sub.unit,
      inputs: {
        quantity,
        coeffNm3PerUnitDay,
        ch4Pct,
        elecEffPct,
        thermalEffPct,
        totalChpEffPct: elecEffPct + thermalEffPct,
        opHoursDay,
        tariffBrlKwh,
        thermalValueBrlKwh,
        capexBrlPerKw,
        opexPctYear
      },
      pciKwhNm3,
      biogasNm3Day,
      biogasNm3Year,
      primaryEnergyKwhDay,
      elecKwhDay,
      elecKwhMonth,
      elecKwhYear,
      powerKw,
      heatKwhDay,
      heatKwhMonth,
      heatKwhYear,
      elecSavingsYearBrl,
      heatSavingsYearBrl,
      grossSavingsYearBrl,
      capexBrl,
      opexYearBrl,
      netSavingsYearBrl,
      paybackYears,
      gridFactorTco2Mwh,
      gridAvoidedTco2Year,
      ch4DensityKgNm3: CH4_DENSITY_KG_NM3,
      ch4Gwp100: CH4_GWP100,
      ch4CapturedKgYear,
      methaneAbatementTco2eYear,
      baselineNote,
      alerts
    };
  }

  function initBiogasCogenerationCalculator() {
    const root = document.querySelector("[data-biogas-calc]");
    if (!root) return;

    const form = root.querySelector("#biogas-form");
    const subSelect = root.querySelector("#biogas-substrate");
    const qtyInput = root.querySelector("#biogas-qty");
    const unitLabelEl = root.querySelector("[data-biogas-unit]");
    const coeffInput = root.querySelector("#biogas-coeff");
    const ch4Input = root.querySelector("#biogas-ch4");
    const elecEffInput = root.querySelector("#biogas-elec-eff");
    const thermEffInput = root.querySelector("#biogas-therm-eff");
    const opHoursInput = root.querySelector("#biogas-op-hours");
    const tariffInput = root.querySelector("#biogas-tariff");
    const thermValInput = root.querySelector("#biogas-therm-val");
    const capexInput = root.querySelector("#biogas-capex");
    const opexInput = root.querySelector("#biogas-opex");

    const statusEl = root.querySelector("[data-biogas-status]");
    const alertEl = root.querySelector("[data-biogas-alert]");
    const kpiBiogas = root.querySelector("[data-biogas-kpi-nm3]");
    const kpiBiogasSub = root.querySelector("[data-biogas-kpi-nm3-sub]");
    const kpiElec = root.querySelector("[data-biogas-kpi-elec]");
    const kpiElecSub = root.querySelector("[data-biogas-kpi-elec-sub]");
    const kpiEcon = root.querySelector("[data-biogas-kpi-econ]");
    const kpiEconSub = root.querySelector("[data-biogas-kpi-econ-sub]");
    const kpiCo2 = root.querySelector("[data-biogas-kpi-co2]");
    const kpiCo2Sub = root.querySelector("[data-biogas-kpi-co2-sub]");
    const tbodyEl = root.querySelector("[data-biogas-tbody]");
    const noteEl = root.querySelector("[data-biogas-note]");

    if (!form) return;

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

    function applySubstrateDefaults(key, overrideQty) {
      const sub = BIOGAS_SUBSTRATES[key];
      if (!sub) return;
      if (subSelect) subSelect.value = key;
      if (qtyInput) qtyInput.value = String(overrideQty !== undefined ? overrideQty : sub.defaultQty);
      if (coeffInput) coeffInput.value = String(sub.coeffNm3PerUnitDay);
      if (ch4Input) ch4Input.value = String(sub.ch4Pct);
      if (unitLabelEl) unitLabelEl.textContent = sub.unit;
    }

    function render() {
      const subKey = subSelect ? subSelect.value : "suinos";
      const subMeta = BIOGAS_SUBSTRATES[subKey];
      if (unitLabelEl && subMeta) unitLabelEl.textContent = subMeta.unit;

      const res = calculateBiogasCogeneration({
        substrate: subKey,
        quantity: qtyInput ? qtyInput.value : 1000,
        coeffNm3PerUnitDay: coeffInput ? coeffInput.value : 0.24,
        ch4Pct: ch4Input ? ch4Input.value : 60,
        elecEffPct: elecEffInput ? elecEffInput.value : 33,
        thermalEffPct: thermEffInput ? thermEffInput.value : 45,
        opHoursDay: opHoursInput ? opHoursInput.value : 20,
        tariffBrlKwh: tariffInput ? tariffInput.value : 0.75,
        thermalValueBrlKwh: thermValInput ? thermValInput.value : 0.18,
        capexBrlPerKw: capexInput ? capexInput.value : 18000,
        opexPctYear: opexInput ? opexInput.value : 4
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-err";
        }
        setAlert(res.error, true);
        if (kpiBiogas) kpiBiogas.textContent = "—";
        if (kpiBiogasSub) kpiBiogasSub.textContent = "";
        if (kpiElec) kpiElec.textContent = "—";
        if (kpiElecSub) kpiElecSub.textContent = "";
        if (kpiEcon) kpiEcon.textContent = "—";
        if (kpiEconSub) kpiEconSub.textContent = "";
        if (kpiCo2) kpiCo2.textContent = "—";
        if (kpiCo2Sub) kpiCo2Sub.textContent = "";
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
        if (noteEl) noteEl.textContent = "";
        return;
      }

      if (statusEl) {
        const viable = res.paybackYears !== null && res.paybackYears <= 6;
        statusEl.textContent =
          res.paybackYears === null
            ? "Sem retorno financeiro"
            : viable
              ? "Cogeração Atrativa (Payback <= 6 anos)"
              : "Cogeração Viável (Payback " + fmtNumBr(res.paybackYears, 1) + " anos)";
        statusEl.className =
          "calc-status-badge " +
          (res.paybackYears === null ? "calc-status-err" : viable ? "calc-status-ok" : "calc-status-warn");
      }

      setAlert(res.alerts.length ? res.alerts.join(" ") : "", res.paybackYears === null);

      if (kpiBiogas) kpiBiogas.textContent = fmtNumBr(res.biogasNm3Day, 1) + " Nm³/dia";
      if (kpiBiogasSub) {
        kpiBiogasSub.textContent =
          fmtNumBr(res.biogasNm3Year, 0) + " Nm³/ano · PCI " + fmtNumBr(res.pciKwhNm3, 2) + " kWh/Nm³";
      }

      if (kpiElec) kpiElec.textContent = fmtNumBr(res.elecKwhMonth, 0) + " kWh/mês";
      if (kpiElecSub) {
        kpiElecSub.textContent =
          "Potência " + fmtNumBr(res.powerKw, 1) + " kW · " + fmtNumBr(res.elecKwhYear / 1000, 1) + " MWh/ano";
      }

      const paybackText =
        res.paybackYears === null
          ? "Sem retorno (OPEX ≥ economia)"
          : "Payback " + fmtNumBr(res.paybackYears, 1) + " anos";

      if (kpiEcon) kpiEcon.textContent = fmtBrl(res.netSavingsYearBrl) + "/ano";
      if (kpiEconSub) kpiEconSub.textContent = paybackText;

      if (kpiCo2) kpiCo2.textContent = "SIN: " + fmtNumBr(res.gridAvoidedTco2Year, 1) + " tCO₂/ano";
      if (kpiCo2Sub) {
        kpiCo2Sub.textContent =
          "Abatimento CH₄ (GWP100=28): " + fmtNumBr(res.methaneAbatementTco2eYear, 1) + " tCO₂e/ano (separado)";
      }

      if (tbodyEl) {
        tbodyEl.textContent = "";
        const rows = [
          {
            label: "Substrato & Produção de Biogás",
            value: fmtNumBr(res.biogasNm3Day, 1) + " Nm³/dia (" + fmtNumBr(res.biogasNm3Year, 0) + " Nm³/ano)",
            ref: res.substrateLabel + " · " + fmtNumBr(res.inputs.quantity, 0) + " " + res.unit
          },
          {
            label: "PCI do Biogás & Energia Primária",
            value: fmtNumBr(res.pciKwhNm3, 2) + " kWh/Nm³ · " + fmtNumBr(res.primaryEnergyKwhDay, 1) + " kWh/dia",
            ref: fmtNumBr(res.inputs.ch4Pct, 1) + "% CH₄ (10,0 kWh/Nm³ puro)"
          },
          {
            label: "Geração Elétrica & Motogerador",
            value: fmtNumBr(res.elecKwhMonth, 0) + " kWh/mês · " + fmtNumBr(res.powerKw, 1) + " kW",
            ref: "η_e " + fmtNumBr(res.inputs.elecEffPct, 1) + "% · " + fmtNumBr(res.inputs.opHoursDay, 1) + " h/dia"
          },
          {
            label: "Calor Recuperável (Cogeração CHP)",
            value: fmtNumBr(res.heatKwhMonth, 0) + " kWh_t/mês (" + fmtNumBr(res.heatKwhYear / 1000, 1) + " MWh_t/ano)",
            ref: "η_t " + fmtNumBr(res.inputs.thermalEffPct, 1) + "% · η_total " + fmtNumBr(res.inputs.totalChpEffPct, 1) + "%"
          },
          {
            label: "Economia Bruta Anual (Elétrica + Térmica)",
            value: fmtBrl(res.grossSavingsYearBrl) + "/ano",
            ref: "Elétrica " + fmtBrl(res.elecSavingsYearBrl) + " + Térmica " + fmtBrl(res.heatSavingsYearBrl)
          },
          {
            label: "CAPEX Estimado & OPEX Anual",
            value: fmtBrl(res.capexBrl) + " · OPEX " + fmtBrl(res.opexYearBrl) + "/ano",
            ref: fmtBrl(res.inputs.capexBrlPerKw) + "/kW · OPEX " + fmtNumBr(res.inputs.opexPctYear, 1) + "%/ano"
          },
          {
            label: "Economia Líquida & Payback Simples",
            value: fmtBrl(res.netSavingsYearBrl) + "/ano · " + paybackText,
            ref: "Receita/economia evitada menos OPEX"
          },
          {
            label: "Emissões Evitadas — Rede Elétrica (SIN)",
            value: fmtNumBr(res.gridAvoidedTco2Year, 2) + " tCO₂/ano",
            ref: "Fator SIN " + fmtNumBr(res.gridFactorTco2Mwh, 4) + " tCO₂/MWh (MCTI/benchmarks.js)"
          },
          {
            label: "Abatimento de Metano — CH₄ (Separado)",
            value: fmtNumBr(res.methaneAbatementTco2eYear, 1) + " tCO₂e/ano",
            ref: fmtNumBr(res.ch4CapturedKgYear, 0) + " kg CH₄/ano × GWP100 = 28 (linha de base aberta)"
          }
        ];

        rows.forEach((row) => {
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.setAttribute("scope", "row");
          th.textContent = row.label;
          const tdVal = document.createElement("td");
          tdVal.className = "num";
          tdVal.textContent = row.value;
          const tdRef = document.createElement("td");
          tdRef.textContent = row.ref;
          tr.appendChild(th);
          tr.appendChild(tdVal);
          tr.appendChild(tdRef);
          tbodyEl.appendChild(tr);
        });
      }

      if (noteEl) {
        noteEl.textContent = res.baselineNote;
      }
    }

    if (subSelect) {
      subSelect.addEventListener("change", () => {
        applySubstrateDefaults(subSelect.value);
        render();
      });
    }

    root.querySelectorAll("[data-biogas-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-biogas-preset") || "").split(",");
        if (parts.length >= 2) {
          applySubstrateDefaults(parts[0], parts[1]);
          render();
        }
      });
    });

    form.addEventListener("input", render);
    form.addEventListener("change", render);

    render();
  }


  const NBR6123_ROUGHNESS_CATEGORIES = {
    I: { code: "I", label: "Cat. I — Superfícies lisas (mar, lagos, planícies)", s2: 1.06 },
    II: { code: "II", label: "Cat. II — Terrenos abertos rurais / fazendas", s2: 1.00 },
    III: { code: "III", label: "Cat. III — Terrenos planos com obstáculos (subúrbios)", s2: 0.94 },
    IV: { code: "IV", label: "Cat. IV — Áreas urbanas com edificações baixas", s2: 0.86 },
    V: { code: "V", label: "Cat. V — Grandes centros urbanos / edifícios altos", s2: 0.74 }
  };

  function calculateWindLoadNbr6123(input) {
    const cfg = input && typeof input === "object" ? input : {};
    const GRAVITY_MS2 = 9.80665;

    function parseNum(raw, defaultVal) {
      if (raw === undefined) return defaultVal;
      if (raw === null || raw === "" || typeof raw === "boolean") return NaN;
      return Number(raw);
    }

    const v0 = parseNum(cfg.v0, 40);
    if (!Number.isFinite(v0) || v0 < 30 || v0 > 50) {
      return { ok: false, error: "Velocidade básica V0 deve estar entre 30 e 50 m/s (isopletas ABNT NBR 6123)." };
    }

    const s1 = parseNum(cfg.s1, 1.0);
    if (!Number.isFinite(s1) || s1 < 0.9 || s1 > 1.2) {
      return { ok: false, error: "Fator topográfico S1 deve estar entre 0,90 e 1,20." };
    }

    const rawCat = cfg.roughnessCategory === undefined ? "III" : String(cfg.roughnessCategory).trim().toUpperCase();
    const catMeta = NBR6123_ROUGHNESS_CATEGORIES[rawCat];
    if (!catMeta) {
      return { ok: false, error: "Categoria de rugosidade S2 inválida. Utilize I, II, III, IV ou V." };
    }

    let s2 = catMeta.s2;
    if (cfg.s2 !== undefined && cfg.s2 !== null && cfg.s2 !== "") {
      const customS2 = typeof cfg.s2 === "boolean" ? NaN : Number(cfg.s2);
      if (!Number.isFinite(customS2) || customS2 < 0.5 || customS2 > 1.35) {
        return { ok: false, error: "Fator de rugosidade S2 customizado deve estar entre 0,50 e 1,35." };
      }
      s2 = customS2;
    }

    const s3 = parseNum(cfg.s3, 1.0);
    if (!Number.isFinite(s3) || s3 < 0.88 || s3 > 1.10) {
      return { ok: false, error: "Fator estatístico S3 deve estar entre 0,88 e 1,10." };
    }

    const tiltDeg = parseNum(cfg.tiltDeg, 15);
    if (!Number.isFinite(tiltDeg) || tiltDeg < 5 || tiltDeg > 45) {
      return { ok: false, error: "Inclinação dos módulos deve estar entre 5° e 45°." };
    }

    const moduleAreaM2 = parseNum(cfg.moduleAreaM2, 2.58);
    if (!Number.isFinite(moduleAreaM2) || moduleAreaM2 < 0.5 || moduleAreaM2 > 5.0) {
      return { ok: false, error: "Área unitária do módulo deve estar entre 0,50 e 5,00 m²." };
    }

    const moduleCount = parseNum(cfg.moduleCount, 12);
    if (!Number.isFinite(moduleCount) || !Number.isInteger(moduleCount) || moduleCount < 1 || moduleCount > 100000) {
      return { ok: false, error: "Número de módulos deve ser um inteiro entre 1 e 100.000." };
    }

    const vkMs = v0 * s1 * s2 * s3;
    const vkKmh = vkMs * 3.6;
    const qNm2 = 0.613 * vkMs * vkMs;
    const qKgfm2 = qNm2 / GRAVITY_MS2;

    const cpCompression = 0.55 + 0.015 * tiltDeg;
    const cpSuction = 0.70 + 0.016 * tiltDeg;

    const compressionPressureNm2 = qNm2 * cpCompression;
    const compressionPressureKgfm2 = compressionPressureNm2 / GRAVITY_MS2;
    const suctionPressureNm2 = qNm2 * cpSuction;
    const suctionPressureKgfm2 = suctionPressureNm2 / GRAVITY_MS2;

    const compressionForceModuleN = compressionPressureNm2 * moduleAreaM2;
    const compressionForceModuleKgf = compressionForceModuleN / GRAVITY_MS2;
    const suctionForceModuleN = suctionPressureNm2 * moduleAreaM2;
    const suctionForceModuleKgf = suctionForceModuleN / GRAVITY_MS2;

    const totalAreaM2 = moduleAreaM2 * moduleCount;
    const totalSuctionForceKn = (suctionForceModuleN * moduleCount) / 1000;
    const totalCompressionForceKn = (compressionForceModuleN * moduleCount) / 1000;

    const minClampsPerModule = suctionForceModuleN > 2800 ? 6 : 4;
    let recommendedSpanM = 0.9;
    if (suctionPressureNm2 <= 750) {
      recommendedSpanM = 1.8;
    } else if (suctionPressureNm2 <= 1150) {
      recommendedSpanM = 1.4;
    } else if (suctionPressureNm2 <= 1600) {
      recommendedSpanM = 1.1;
    }

    let severity = "severa";
    if (qNm2 < 650) {
      severity = "moderada";
    } else if (qNm2 < 1050) {
      severity = "alta";
    }

    const railSpec =
      severity === "severa"
        ? "trilho reforçado em alumínio 6005-T6 (seção pesada ≥ 48×48 mm) ou aço galvanizado a fogo (ABNT NBR 6323)"
        : severity === "alta"
          ? "trilho estrutural em alumínio 6005-T6 com perfil intermediário/pesado ou aço galvanizado a fogo"
          : "trilho padrão em alumínio 6005-T6 anodizado";

    const fastenerSpec =
      severity === "severa"
        ? "parafusos/ganchos em aço inox A4 (AISI 316) em zonas litorâneas ou A2 (304) com contraporca autotravante e verificação obrigatória de arrancamento na terça/lastro"
        : "fixadores em aço inox A2 (AISI 304) ou A4 em ambiente salino, com conferência de lastro anti-arrancamento em lajes";

    const recommendation =
      "Utilizar " +
      railSpec +
      ", mínimo de " +
      minClampsPerModule +
      " grampos por módulo (" +
      (minClampsPerModule === 6 ? "3 trilhos ou reforço intermediário contra alta sucção" : "2 trilhos padrão") +
      "), vão máximo entre apoios de " +
      fmtNumBr(recommendedSpanM, 1) +
      " m e " +
      fastenerSpec +
      ".";

    const catalogStructures = Array.isArray(cfg.structures)
      ? cfg.structures
      : (typeof window !== "undefined" &&
          window.RenewHubCatalog &&
          Array.isArray(window.RenewHubCatalog.structures)
        ? window.RenewHubCatalog.structures
        : []);

    const rated = catalogStructures.filter(
      (item) => item && typeof item.windLoadMs === "number" && Number.isFinite(item.windLoadMs)
    );
    const matching = rated
      .filter((item) => item.windLoadMs >= vkMs)
      .sort((a, b) => a.windLoadMs - b.windLoadMs)
      .slice(0, 3);
    const refStructures = (matching.length ? matching : catalogStructures.slice(0, 3)).map((item) => ({
      id: item.id || "",
      name: item.name || "",
      brand: item.brand || "",
      subtype: item.subtype || "",
      windLoadMs: typeof item.windLoadMs === "number" ? item.windLoadMs : null,
      fitsVk: typeof item.windLoadMs === "number" ? item.windLoadMs >= vkMs : false
    }));

    return {
      ok: true,
      v0,
      s1,
      roughnessCategory: catMeta.code,
      roughnessLabel: catMeta.label,
      s2,
      s3,
      tiltDeg,
      moduleAreaM2,
      moduleCount,
      vkMs,
      vkKmh,
      qNm2,
      qKgfm2,
      cpCompression,
      cpSuction,
      compressionPressureNm2,
      compressionPressureKgfm2,
      suctionPressureNm2,
      suctionPressureKgfm2,
      compressionForceModuleN,
      compressionForceModuleKgf,
      suctionForceModuleN,
      suctionForceModuleKgf,
      totalAreaM2,
      totalSuctionForceKn,
      totalCompressionForceKn,
      minClampsPerModule,
      recommendedSpanM,
      severity,
      recommendation,
      compatibleStructures: refStructures
    };
  }

  function initWindLoadNbr6123Calculator(catalog) {
    const root = document.querySelector("[data-wind-nbr6123-calc]");
    if (!root) return;

    const form = root.querySelector("#wind-nbr-form");
    const v0Input = root.querySelector("#wind-nbr-v0");
    const s1Input = root.querySelector("#wind-nbr-s1");
    const catSelect = root.querySelector("#wind-nbr-cat");
    const s3Input = root.querySelector("#wind-nbr-s3");
    const tiltInput = root.querySelector("#wind-nbr-tilt");
    const areaInput = root.querySelector("#wind-nbr-area");
    const countInput = root.querySelector("#wind-nbr-count");

    const statusEl = root.querySelector("[data-wind-nbr-status]");
    const alertEl = root.querySelector("[data-wind-nbr-alert]");
    const kpiVk = root.querySelector("[data-wind-nbr-kpi-vk]");
    const kpiVkSub = root.querySelector("[data-wind-nbr-kpi-vk-sub]");
    const kpiQ = root.querySelector("[data-wind-nbr-kpi-q]");
    const kpiQSub = root.querySelector("[data-wind-nbr-kpi-q-sub]");
    const kpiSuction = root.querySelector("[data-wind-nbr-kpi-suction]");
    const kpiSuctionSub = root.querySelector("[data-wind-nbr-kpi-suction-sub]");
    const kpiFix = root.querySelector("[data-wind-nbr-kpi-fix]");
    const kpiFixSub = root.querySelector("[data-wind-nbr-kpi-fix-sub]");
    const tbodyEl = root.querySelector("[data-wind-nbr-tbody]");
    const noteEl = root.querySelector("[data-wind-nbr-note]");

    if (!form) return;

    const structuresList =
      catalog && Array.isArray(catalog.structures)
        ? catalog.structures
        : (typeof window !== "undefined" &&
            window.RenewHubCatalog &&
            Array.isArray(window.RenewHubCatalog.structures)
          ? window.RenewHubCatalog.structures
          : []);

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
      const res = calculateWindLoadNbr6123({
        v0: v0Input ? v0Input.value : 40,
        s1: s1Input ? s1Input.value : 1.0,
        roughnessCategory: catSelect ? catSelect.value : "III",
        s3: s3Input ? s3Input.value : 1.0,
        tiltDeg: tiltInput ? tiltInput.value : 15,
        moduleAreaM2: areaInput ? areaInput.value : 2.58,
        moduleCount: countInput ? countInput.value : 12,
        structures: structuresList
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-err";
        }
        setAlert(res.error, true);
        if (kpiVk) kpiVk.textContent = "—";
        if (kpiVkSub) kpiVkSub.textContent = "";
        if (kpiQ) kpiQ.textContent = "—";
        if (kpiQSub) kpiQSub.textContent = "";
        if (kpiSuction) kpiSuction.textContent = "—";
        if (kpiSuctionSub) kpiSuctionSub.textContent = "";
        if (kpiFix) kpiFix.textContent = "—";
        if (kpiFixSub) kpiFixSub.textContent = "";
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
        if (noteEl) noteEl.textContent = "";
        return;
      }

      if (statusEl) {
        const sevLabel =
          res.severity === "moderada"
            ? "Carga Moderada (NBR 6123)"
            : res.severity === "alta"
              ? "Carga Alta — Atenção à Sucção"
              : "Carga Severa — Reforço Estrutural";
        statusEl.textContent = sevLabel;
        statusEl.className =
          "calc-status-badge " +
          (res.severity === "moderada"
            ? "calc-status-ok"
            : res.severity === "alta"
              ? "calc-status-warn"
              : "calc-status-err");
      }

      setAlert(
        res.severity === "severa"
          ? "Pressão dinâmica elevada (q ≥ 1.050 N/m²): exige verificação estrutural com ART, 6 grampos/módulo quando sucção > 2.800 N e redução de vão entre apoios."
          : "",
        res.severity === "severa"
      );

      if (kpiVk) kpiVk.textContent = fmtNumBr(res.vkMs, 1) + " m/s";
      if (kpiVkSub) {
        kpiVkSub.textContent =
          fmtNumBr(res.vkKmh, 1) +
          " km/h · S2=" +
          fmtNumBr(res.s2, 2) +
          " (Cat. " +
          res.roughnessCategory +
          ")";
      }

      if (kpiQ) kpiQ.textContent = fmtNumBr(res.qNm2, 1) + " N/m²";
      if (kpiQSub) kpiQSub.textContent = fmtNumBr(res.qKgfm2, 1) + " kgf/m² (q = 0,613·Vk²)";

      if (kpiSuction) kpiSuction.textContent = fmtNumBr(res.suctionForceModuleN, 0) + " N";
      if (kpiSuctionSub) {
        kpiSuctionSub.textContent =
          fmtNumBr(res.suctionForceModuleKgf, 1) +
          " kgf/mód · " +
          fmtNumBr(res.suctionPressureNm2, 0) +
          " N/m²";
      }

      if (kpiFix) kpiFix.textContent = res.minClampsPerModule + " grampos · vão ≤ " + fmtNumBr(res.recommendedSpanM, 1) + " m";
      if (kpiFixSub) {
        kpiFixSub.textContent =
          "Arranjo total: " +
          fmtNumBr(res.totalSuctionForceKn, 2) +
          " kN sucção (" +
          res.moduleCount +
          " mód.)";
      }

      if (tbodyEl) {
        tbodyEl.textContent = "";
        appendRow(
          "Velocidade Característica (Vk)",
          fmtNumBr(res.vkMs, 2) + " m/s (" + fmtNumBr(res.vkKmh, 1) + " km/h)",
          "V0=" +
            fmtNumBr(res.v0, 0) +
            " m/s · S1=" +
            fmtNumBr(res.s1, 2) +
            " · S2=" +
            fmtNumBr(res.s2, 2) +
            " (Cat. " +
            res.roughnessCategory +
            ") · S3=" +
            fmtNumBr(res.s3, 2)
        );
        appendRow(
          "Pressão Dinâmica de Obstrução (q)",
          fmtNumBr(res.qNm2, 2) + " N/m² (" + fmtNumBr(res.qKgfm2, 2) + " kgf/m²)",
          "ABNT NBR 6123: q = 0,613 · Vk² (ar padrão a 15 °C, 1 atm)"
        );
        appendRow(
          "Sucção / Arrancamento por Módulo (crítico)",
          fmtNumBr(res.suctionForceModuleN, 0) + " N (" + fmtNumBr(res.suctionForceModuleKgf, 1) + " kgf)",
          "Cp_sucção = " +
            fmtNumBr(res.cpSuction, 3) +
            " a " +
            fmtNumBr(res.tiltDeg, 0) +
            "° · " +
            fmtNumBr(res.suctionPressureNm2, 1) +
            " N/m² (" +
            fmtNumBr(res.suctionPressureKgfm2, 1) +
            " kgf/m²)"
        );
        appendRow(
          "Compressão (Pressão Descendente) por Módulo",
          fmtNumBr(res.compressionForceModuleN, 0) + " N (" + fmtNumBr(res.compressionForceModuleKgf, 1) + " kgf)",
          "Cp_comp = " +
            fmtNumBr(res.cpCompression, 3) +
            " a " +
            fmtNumBr(res.tiltDeg, 0) +
            "° · " +
            fmtNumBr(res.compressionPressureNm2, 1) +
            " N/m² (" +
            fmtNumBr(res.compressionPressureKgfm2, 1) +
            " kgf/m²)"
        );
        appendRow(
          "Esforço Total do Arranjo (" + res.moduleCount + " módulos · " + fmtNumBr(res.totalAreaM2, 1) + " m²)",
          fmtNumBr(res.totalSuctionForceKn, 2) + " kN sucção / " + fmtNumBr(res.totalCompressionForceKn, 2) + " kN comp.",
          "Área unitária " + fmtNumBr(res.moduleAreaM2, 2) + " m² · verificar terças, ganchos e lastro"
        );
        appendRow(
          "Recomendação de Fixação, Trilho & Vão",
          res.minClampsPerModule + " grampos/mód · vão ≤ " + fmtNumBr(res.recommendedSpanM, 1) + " m",
          res.recommendation
        );
        if (res.compatibleStructures.length > 0) {
          const names = res.compatibleStructures
            .map((s) => s.name + (s.windLoadMs ? " (" + s.windLoadMs + " m/s)" : ""))
            .join(" · ");
          appendRow(
            "Referências no Catálogo RenewHub",
            res.compatibleStructures.filter((s) => s.fitsVk).length + "/" + res.compatibleStructures.length + " ≥ Vk",
            names
          );
        }
      }

      if (noteEl) {
        noteEl.textContent =
          "Estimativa preliminar determinística segundo ABNT NBR 6123 (Classe A, z = 10 m, envoltória conservadora de coeficientes Cp para placas inclinadas FV). Projetos definitivos em telhados/solo/lajes exigem memorial estrutural assinado por engenheiro habilitado (ART) considerando zonas de borda/canto e altura real da edificação.";
      }
    }

    form.addEventListener("input", render);
    form.addEventListener("change", render);
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      render();
    });

    root.querySelectorAll("[data-wind-nbr-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-wind-nbr-preset") || "").split(",");
        if (parts.length >= 5) {
          if (v0Input) v0Input.value = parts[0];
          if (s1Input) s1Input.value = parts[1];
          if (catSelect) catSelect.value = parts[2];
          if (s3Input) s3Input.value = parts[3];
          if (tiltInput) tiltInput.value = parts[4];
          render();
        }
      });
    });

    render();
  }


  /**
   * Calculadora de Micro-Hidro / CGH a Fio d'Água (ANEEL REN 875/2020).
   * Determinística, zero API externa, validação estrita de unidades e limites.
   */
  const MICRO_HYDRO_LICENSING_NOTE =
    "Nota obrigatória (ANEEL REN 875/2020): mesmo para CGH (≤ 5 MW) com registro simplificado na ANEEL, é obrigatória a obtenção prévia de outorga de direito de uso de recursos hídricos (ANA ou órgão estadual competente) e de licenciamento ambiental (ou dispensa formal) antes da implantação.";

  function calculateMicroHydroCgh(input) {
    const src = input && typeof input === "object" ? input : {};
    const parseNum = (raw, fallback) => {
      if (raw === undefined) return fallback;
      if (raw === null || raw === "") return NaN;
      return Number(raw);
    };

    const flowUnit = src.flowUnit === undefined ? "l_s" : String(src.flowUnit);
    if (flowUnit !== "l_s" && flowUnit !== "m3_s") {
      return { ok: false, error: "Unidade de vazão inválida. Utilize 'l_s' (L/s) ou 'm3_s' (m³/s)." };
    }

    const flowValue = parseNum(src.flowValue, flowUnit === "l_s" ? 120 : 0.12);
    const grossHeadM = parseNum(src.grossHeadM, 35);
    const headLossPct = parseNum(src.headLossPct, 8);
    const efficiencyPct = parseNum(src.efficiencyPct, 75);
    const capacityFactorPct = parseNum(src.capacityFactorPct, 65);
    const capexBrlPerKw = parseNum(src.capexBrlPerKw, 9500);
    const opexPctYear = parseNum(src.opexPctYear, 2.5);
    const tariffBrlKwh = parseNum(src.tariffBrlKwh, 0.65);
    const waccPct = parseNum(src.waccPct, 9);
    const lifetimeYears = parseNum(src.lifetimeYears, 30);

    if (!Number.isFinite(flowValue) || flowValue <= 0) {
      return { ok: false, error: "Vazão firme deve ser um número finito maior que 0." };
    }
    if (!Number.isFinite(grossHeadM) || grossHeadM <= 0 || grossHeadM > 1500) {
      return { ok: false, error: "Queda bruta deve ser um número finito maior que 0 e até 1.500 m." };
    }
    if (!Number.isFinite(headLossPct) || headLossPct < 0 || headLossPct > 40) {
      return { ok: false, error: "Perda de carga hidráulica deve estar entre 0% e 40%." };
    }
    if (!Number.isFinite(efficiencyPct) || efficiencyPct < 40 || efficiencyPct > 90) {
      return { ok: false, error: "Eficiência combinada (turbina + gerador) deve estar entre 40% e 90%." };
    }
    if (!Number.isFinite(capacityFactorPct) || capacityFactorPct < 20 || capacityFactorPct > 95) {
      return { ok: false, error: "Fator de capacidade deve estar entre 20% e 95%." };
    }
    if (!Number.isFinite(capexBrlPerKw) || capexBrlPerKw <= 0) {
      return { ok: false, error: "CAPEX específico (R$/kW) deve ser um número finito maior que 0." };
    }
    if (!Number.isFinite(opexPctYear) || opexPctYear < 0 || opexPctYear > 20) {
      return { ok: false, error: "OPEX anual (% do CAPEX/ano) deve estar entre 0% e 20%." };
    }
    if (!Number.isFinite(tariffBrlKwh) || tariffBrlKwh <= 0) {
      return { ok: false, error: "Tarifa de energia (R$/kWh) deve ser um número finito maior que 0." };
    }
    if (!Number.isFinite(waccPct) || waccPct < 0 || waccPct > 30) {
      return { ok: false, error: "WACC (% a.a.) deve estar entre 0% e 30%." };
    }
    if (!Number.isInteger(lifetimeYears) || lifetimeYears < 5 || lifetimeYears > 50) {
      return { ok: false, error: "Vida útil deve ser um número inteiro entre 5 e 50 anos." };
    }

    const flowM3s = flowUnit === "l_s" ? flowValue / 1000 : flowValue;
    const flowLs = flowM3s * 1000;
    const netHeadM = grossHeadM * (1 - headLossPct / 100);
    const powerKw = 9.81 * flowM3s * netHeadM * (efficiencyPct / 100);
    const powerMw = powerKw / 1000;
    const annualMwh = (powerKw * 8760 * (capacityFactorPct / 100)) / 1000;
    const annualKwh = annualMwh * 1000;

    let turbineType = "";
    let turbineRationale = "";
    if (netHeadM >= 80 && flowM3s <= 2.0) {
      turbineType = "Pelton";
      turbineRationale =
        "Alta queda (≥ 80 m) e baixa vazão (≤ 2,0 m³/s): turbina de impulso Pelton com alto rendimento em cargas parciais.";
    } else if (netHeadM >= 40 && netHeadM < 150 && flowM3s <= 5.0) {
      turbineType = "Turgo";
      turbineRationale =
        "Média-alta queda (40–150 m) e vazão até 5,0 m³/s: turbina de impulso Turgo com boa resposta a variações de vazão.";
    } else if (netHeadM >= 15 && netHeadM < 80) {
      turbineType = "Francis / Crossflow (Michell-Banki)";
      turbineRationale =
        "Média queda (15–80 m): Francis para maior rendimento de pico ou Crossflow (Michell-Banki) para vazões variáveis.";
    } else if (netHeadM < 15) {
      turbineType = "Kaplan / Crossflow (Michell-Banki)";
      turbineRationale =
        "Baixa queda (< 15 m) e maior vazão: turbina de reação Kaplan (ou Crossflow em micro-hidro) mantém eficiência em pequenas quedas.";
    } else {
      turbineType = "Francis (alta queda) / Pelton multijato";
      turbineRationale =
        "Queda elevada (≥ 80 m) com vazão expressiva (> 2,0 m³/s): Francis de alta queda ou Pelton multijato conforme variação hidrológica.";
    }

    let regulatoryTier = "CGH";
    let regulatoryClassification =
      "CGH — Central Geradora Hidrelétrica (≤ 5 MW, registro simplificado na ANEEL; microgeração distribuída se ≤ 75 kW / minigeração se ≤ 3 MW conforme Lei 14.300)";
    if (powerKw > 5000 && powerKw <= 30000) {
      regulatoryTier = "PCH";
      regulatoryClassification =
        "PCH — Pequena Central Hidrelétrica (> 5 MW e ≤ 30 MW, outorga de autorização ANEEL)";
    } else if (powerKw > 30000) {
      regulatoryTier = "UHE";
      regulatoryClassification = "UHE — Usina Hidrelétrica (> 30 MW, concessão ANEEL)";
    }

    const capexBrl = powerKw * capexBrlPerKw;
    const opexYearBrl = capexBrl * (opexPctYear / 100);
    const wacc = waccPct / 100;
    const crf =
      wacc === 0
        ? 1 / lifetimeYears
        : (wacc * Math.pow(1 + wacc, lifetimeYears)) / (Math.pow(1 + wacc, lifetimeYears) - 1);
    const annualizedCostBrl = capexBrl * crf + opexYearBrl;
    const lcoeBrlMwh = annualizedCostBrl / annualMwh;
    const lcoeBrlKwh = lcoeBrlMwh / 1000;
    const grossSavingsYearBrl = annualKwh * tariffBrlKwh;
    const netSavingsYearBrl = grossSavingsYearBrl - opexYearBrl;
    const paybackYears = netSavingsYearBrl > 0 ? capexBrl / netSavingsYearBrl : null;

    const gridFactorTco2Mwh =
      typeof window !== "undefined" &&
      window.RenewHubBenchmarks &&
      typeof window.RenewHubBenchmarks.getBrazilCo2Factor === "function"
        ? window.RenewHubBenchmarks.getBrazilCo2Factor("avoided")
        : 0.287;
    const avoidedTco2Year = annualMwh * gridFactorTco2Mwh;

    const alerts = [];
    if (paybackYears === null) {
      alerts.push("OPEX anual iguala ou supera a economia bruta de energia; projeto sem retorno financeiro nesta tarifa.");
    }
    if (headLossPct > 20) {
      alerts.push("Perda de carga acima de 20%: avalie ampliar o diâmetro da tubulação forçada (penstock).");
    }

    return {
      ok: true,
      flowValue,
      flowUnit,
      flowM3s,
      flowLs,
      grossHeadM,
      headLossPct,
      netHeadM,
      efficiencyPct,
      capacityFactorPct,
      powerKw,
      powerMw,
      annualMwh,
      annualKwh,
      turbineType,
      turbineRationale,
      regulatoryTier,
      regulatoryClassification,
      capexBrlPerKw,
      capexBrl,
      opexPctYear,
      opexYearBrl,
      tariffBrlKwh,
      waccPct,
      lifetimeYears,
      crf,
      annualizedCostBrl,
      lcoeBrlMwh,
      lcoeBrlKwh,
      grossSavingsYearBrl,
      netSavingsYearBrl,
      paybackYears,
      gridFactorTco2Mwh,
      avoidedTco2Year,
      licensingNote: MICRO_HYDRO_LICENSING_NOTE,
      alerts
    };
  }

  function initMicroHydroCghCalculator() {
    const root = document.querySelector("[data-micro-hidro-calc]");
    if (!root) return;

    const form = root.querySelector("#micro-hidro-form");
    const flowInput = root.querySelector("#micro-hidro-flow");
    const unitSelect = root.querySelector("#micro-hidro-unit");
    const headInput = root.querySelector("#micro-hidro-head");
    const lossInput = root.querySelector("#micro-hidro-loss");
    const effInput = root.querySelector("#micro-hidro-eff");
    const fcInput = root.querySelector("#micro-hidro-fc");
    const capexInput = root.querySelector("#micro-hidro-capex");
    const opexInput = root.querySelector("#micro-hidro-opex");
    const tariffInput = root.querySelector("#micro-hidro-tariff");
    const waccInput = root.querySelector("#micro-hidro-wacc");
    const lifeInput = root.querySelector("#micro-hidro-life");

    const statusEl = root.querySelector("[data-micro-hidro-status]");
    const alertEl = root.querySelector("[data-micro-hidro-alert]");
    const kpiPower = root.querySelector("[data-micro-hidro-kpi-power]");
    const kpiPowerSub = root.querySelector("[data-micro-hidro-kpi-power-sub]");
    const kpiGen = root.querySelector("[data-micro-hidro-kpi-gen]");
    const kpiGenSub = root.querySelector("[data-micro-hidro-kpi-gen-sub]");
    const kpiLcoe = root.querySelector("[data-micro-hidro-kpi-lcoe]");
    const kpiLcoeSub = root.querySelector("[data-micro-hidro-kpi-lcoe-sub]");
    const kpiCo2 = root.querySelector("[data-micro-hidro-kpi-co2]");
    const kpiCo2Sub = root.querySelector("[data-micro-hidro-kpi-co2-sub]");
    const tbodyEl = root.querySelector("[data-micro-hidro-tbody]");
    const licensingEl = root.querySelector("[data-micro-hidro-licensing]");

    if (!form) return;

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
      const res = calculateMicroHydroCgh({
        flowValue: flowInput ? flowInput.value : 120,
        flowUnit: unitSelect ? unitSelect.value : "l_s",
        grossHeadM: headInput ? headInput.value : 35,
        headLossPct: lossInput ? lossInput.value : 8,
        efficiencyPct: effInput ? effInput.value : 75,
        capacityFactorPct: fcInput ? fcInput.value : 65,
        capexBrlPerKw: capexInput ? capexInput.value : 9500,
        opexPctYear: opexInput ? opexInput.value : 2.5,
        tariffBrlKwh: tariffInput ? tariffInput.value : 0.65,
        waccPct: waccInput ? waccInput.value : 9,
        lifetimeYears: lifeInput ? lifeInput.value : 30
      });

      if (licensingEl) licensingEl.textContent = MICRO_HYDRO_LICENSING_NOTE;

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-err";
        }
        setAlert(res.error, true);
        if (kpiPower) kpiPower.textContent = "—";
        if (kpiPowerSub) kpiPowerSub.textContent = "";
        if (kpiGen) kpiGen.textContent = "—";
        if (kpiGenSub) kpiGenSub.textContent = "";
        if (kpiLcoe) kpiLcoe.textContent = "—";
        if (kpiLcoeSub) kpiLcoeSub.textContent = "";
        if (kpiCo2) kpiCo2.textContent = "—";
        if (kpiCo2Sub) kpiCo2Sub.textContent = "";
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

      if (statusEl) {
        const viable = res.paybackYears !== null && res.paybackYears <= 8;
        statusEl.textContent =
          res.paybackYears === null
            ? res.regulatoryTier + " · Sem retorno financeiro"
            : res.regulatoryTier + " · " + (viable ? "Atrativa" : "Viável") + " (Payback " + fmtNumBr(res.paybackYears, 1) + " anos)";
        statusEl.className =
          "calc-status-badge " +
          (res.paybackYears === null ? "calc-status-err" : viable ? "calc-status-ok" : "calc-status-warn");
      }

      setAlert(res.alerts.length ? res.alerts.join(" ") : "", res.paybackYears === null);

      if (kpiPower) {
        kpiPower.textContent =
          res.powerKw >= 1000
            ? fmtNumBr(res.powerMw, 2) + " MW"
            : fmtNumBr(res.powerKw, 2) + " kW";
      }
      if (kpiPowerSub) {
        kpiPowerSub.textContent =
          fmtNumBr(res.powerKw, 2) + " kW · Turbina " + res.turbineType;
      }

      if (kpiGen) kpiGen.textContent = fmtNumBr(res.annualMwh, 1) + " MWh/ano";
      if (kpiGenSub) {
        kpiGenSub.textContent =
          fmtNumBr(res.annualKwh / 12, 0) + " kWh/mês · FC " + fmtNumBr(res.capacityFactorPct, 0) + "%";
      }

      const paybackText =
        res.paybackYears === null
          ? "Sem retorno (OPEX ≥ economia)"
          : "Payback " + fmtNumBr(res.paybackYears, 1) + " anos";
      if (kpiLcoe) kpiLcoe.textContent = "R$ " + fmtNumBr(res.lcoeBrlKwh, 2) + "/kWh";
      if (kpiLcoeSub) {
        kpiLcoeSub.textContent = "R$ " + fmtNumBr(res.lcoeBrlMwh, 0) + "/MWh · " + paybackText;
      }

      if (kpiCo2) kpiCo2.textContent = fmtNumBr(res.avoidedTco2Year, 1) + " tCO₂/ano";
      if (kpiCo2Sub) {
        kpiCo2Sub.textContent =
          "Fator SIN: " + fmtNumBr(res.gridFactorTco2Mwh, 4) + " tCO₂/MWh (benchmarks.js)";
      }

      if (tbodyEl) {
        tbodyEl.textContent = "";
        const rows = [
          [
            "Vazão firme (conversão validada)",
            fmtNumBr(res.flowLs, 1) + " L/s (" + fmtNumBr(res.flowM3s, 4) + " m³/s)",
            "1 m³/s = 1.000 L/s"
          ],
          [
            "Queda líquida (H_líq)",
            fmtNumBr(res.netHeadM, 2) + " m",
            "Queda bruta " + fmtNumBr(res.grossHeadM, 1) + " m · perda " + fmtNumBr(res.headLossPct, 1) + "%"
          ],
          [
            "Potência hidráulica instalada",
            fmtNumBr(res.powerKw, 2) + " kW (" + fmtNumBr(res.powerMw, 3) + " MW)",
            "P = 9,81 · Q · H_líq · η (η = " + fmtNumBr(res.efficiencyPct, 0) + "%)"
          ],
          [
            "Turbina sugerida (H × Q)",
            res.turbineType,
            res.turbineRationale
          ],
          [
            "Enquadramento ANEEL REN 875/2020",
            res.regulatoryTier,
            res.regulatoryClassification
          ],
          [
            "CAPEX & OPEX anual",
            fmtBrl(res.capexBrl) + " · OPEX " + fmtBrl(res.opexYearBrl) + "/ano",
            fmtBrl(res.capexBrlPerKw) + "/kW · OPEX " + fmtNumBr(res.opexPctYear, 1) + "%/ano"
          ],
          [
            "Economia líquida & Payback simples",
            fmtBrl(res.netSavingsYearBrl) + "/ano · " + paybackText,
            "Tarifa " + fmtBrl(res.tariffBrlKwh) + "/kWh · WACC " + fmtNumBr(res.waccPct, 1) + "% · " + res.lifetimeYears + " anos"
          ],
          [
            "LCOE nivelado & CO₂ evitado (SIN)",
            "R$ " + fmtNumBr(res.lcoeBrlMwh, 2) + "/MWh · " + fmtNumBr(res.avoidedTco2Year, 1) + " tCO₂/ano",
            "CRF " + fmtNumBr(res.crf * 100, 2) + "%/ano · SIN " + fmtNumBr(res.gridFactorTco2Mwh, 4) + " tCO₂/MWh"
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

    let lastUnit = unitSelect ? unitSelect.value : "l_s";
    if (unitSelect) {
      unitSelect.addEventListener("change", () => {
        const nextUnit = unitSelect.value;
        if (flowInput && nextUnit !== lastUnit) {
          const cur = Number(flowInput.value);
          if (Number.isFinite(cur) && cur > 0) {
            const converted = nextUnit === "m3_s" ? cur / 1000 : cur * 1000;
            flowInput.value = String(Number(converted.toPrecision(6)));
          }
        }
        lastUnit = nextUnit;
        render();
      });
    }

    form.addEventListener("input", render);
    form.addEventListener("change", (ev) => {
      if (ev && ev.target === unitSelect) return;
      render();
    });

    root.querySelectorAll("[data-micro-hidro-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-micro-hidro-preset") || "").split(",");
        const [pFlow, pUnit, pHead] = parts;
        if (unitSelect && (pUnit === "l_s" || pUnit === "m3_s")) {
          unitSelect.value = pUnit;
          lastUnit = pUnit;
        }
        if (flowInput && pFlow) flowInput.value = pFlow;
        if (headInput && pHead) headInput.value = pHead;
        render();
      });
    });

    render();
  }

  /* ---------- Calculadora de Correção de Fator de Potência & Multa ERE (ANEEL PRODIST Módulo 8) ---------- */
  function parsePfNum(obj, key, fallback) {
    if (!obj || !Object.prototype.hasOwnProperty.call(obj, key) || obj[key] === undefined) {
      return fallback;
    }
    const raw = obj[key];
    if (raw === null || raw === "" || typeof raw === "boolean") return NaN;
    const n = Number(raw);
    return Number.isFinite(n) ? n : NaN;
  }

  function calculatePowerFactorCorrection(input) {
    const cfg = input && typeof input === "object" ? input : {};
    const activePowerKw = parsePfNum(cfg, "activePowerKw", 150);
    const fpCurrent = parsePfNum(cfg, "fpCurrent", 0.78);
    const fpTarget = parsePfNum(cfg, "fpTarget", 0.95);
    const hoursPerMonth = parsePfNum(cfg, "hoursPerMonth", 300);
    const ereTariffBrlKvarh = parsePfNum(cfg, "ereTariffBrlKvarh", 0.42);
    const capexBrlPerKvar = parsePfNum(cfg, "capexBrlPerKvar", 380);
    const hasPvInverter = Object.prototype.hasOwnProperty.call(cfg, "hasPvInverter")
      ? Boolean(cfg.hasPvInverter)
      : true;

    if (!Number.isFinite(activePowerKw) || activePowerKw <= 0) {
      return { ok: false, error: "Potência ativa P (kW) deve ser um número finito maior que 0." };
    }
    if (!Number.isFinite(fpCurrent) || fpCurrent < 0.50 || fpCurrent > 0.98) {
      return { ok: false, error: "FP atual deve estar entre 0,50 e 0,98." };
    }
    if (!Number.isFinite(fpTarget) || fpTarget < 0.92 || fpTarget > 0.99) {
      return { ok: false, error: "FP alvo deve estar entre 0,92 (limite ANEEL PRODIST Módulo 8) e 0,99." };
    }
    if (!Number.isFinite(hoursPerMonth) || hoursPerMonth < 1 || hoursPerMonth > 744) {
      return { ok: false, error: "Horas de operação/mês devem estar entre 1 e 744 h." };
    }
    if (!Number.isFinite(ereTariffBrlKvarh) || ereTariffBrlKvarh < 0) {
      return { ok: false, error: "Tarifa de energia reativa excedente (R$/kVArh) deve ser maior ou igual a 0." };
    }
    if (!Number.isFinite(capexBrlPerKvar) || capexBrlPerKvar <= 0) {
      return { ok: false, error: "CAPEX do banco de capacitores (R$/kVAr) deve ser maior que 0." };
    }

    const FP_REF_PRODIST = 0.92;
    const phi1 = Math.acos(fpCurrent);
    const phi2 = Math.acos(fpTarget);
    const tan1 = Math.tan(phi1);
    const tan2 = Math.tan(phi2);

    const alreadyCompliant = fpCurrent >= fpTarget;
    const requiredKvar = alreadyCompliant ? 0 : activePowerKw * (tan1 - tan2);
    const suggestedBankKvar = requiredKvar === 0 ? 0 : Math.ceil(requiredKvar / 5) * 5;

    const sBeforeKva = activePowerKw / fpCurrent;
    const sAfterKva = alreadyCompliant ? sBeforeKva : activePowerKw / fpTarget;
    const freedCapacityKva = Math.max(0, sBeforeKva - sAfterKva);
    const currentReductionPct = sBeforeKva > 0 ? ((sBeforeKva - sAfterKva) / sBeforeKva) * 100 : 0;

    const qBeforeKvar = activePowerKw * tan1;
    const qAfterKvar = alreadyCompliant ? qBeforeKvar : activePowerKw * tan2;

    const activeEnergyMonthKwh = activePowerKw * hoursPerMonth;
    const ereMonthKvarh =
      fpCurrent < FP_REF_PRODIST
        ? activeEnergyMonthKwh * ((FP_REF_PRODIST / fpCurrent) - 1)
        : 0;
    const monthlyFineBrl = ereMonthKvarh * ereTariffBrlKvarh;
    const annualFineBrl = monthlyFineBrl * 12;
    const capexBrl = suggestedBankKvar * capexBrlPerKvar;
    const paybackMonths =
      annualFineBrl > 0 && capexBrl > 0 ? capexBrl / monthlyFineBrl : null;
    const paybackYears = paybackMonths !== null ? paybackMonths / 12 : null;

    const recommendedStages =
      suggestedBankKvar === 0
        ? "Não necessário"
        : suggestedBankKvar <= 30
          ? "4–6 estágios automáticos"
          : suggestedBankKvar <= 120
            ? "6–8 estágios automáticos"
            : "8–12 estágios automáticos";

    const harmonicAlert = hasPvInverter
      ? "Alerta de Ressonância e Harmônicas com Inversor FV: bancos de capacitores puros em paralelo com inversores fotovoltaicos (que injetam harmônicas de chaveamento e reduzem a potência ativa drenada da rede no pico solar, derrubando o FP aparente na medição da distribuidora) podem causar ressonância paralela, sobretensão e queima prematura de células capacitivas. Especifique reator dessintonizado (7% / 189 Hz ou 14% / 134 Hz), controlador automático (" +
        (suggestedBankKvar === 0 ? "4–12 estágios" : recommendedStages) +
        ") com medição em 4 quadrantes (GD bidirecional) e realize medição prévia de THD de tensão/corrente conforme ANEEL PRODIST Módulo 8."
      : "Recomendação de Harmônicas (PRODIST Módulo 8): mesmo sem inversor FV, cargas não lineares (inversores de frequência, retificadores, LEDs industriais) podem excitar ressonância paralela em bancos puros. Avalie medição prévia de THD e uso de reator dessintonizado (7% / 189 Hz ou 14% / 134 Hz) com controlador automático de 4–12 estágios (4 quadrantes caso haja futura GD).";

    return {
      ok: true,
      activePowerKw,
      fpCurrent,
      fpTarget,
      fpRefProdist: FP_REF_PRODIST,
      hoursPerMonth,
      ereTariffBrlKvarh,
      capexBrlPerKvar,
      hasPvInverter,
      phi1,
      phi2,
      tan1,
      tan2,
      alreadyCompliant,
      belowProdistLimit: fpCurrent < FP_REF_PRODIST,
      requiredKvar,
      suggestedBankKvar,
      recommendedStages,
      sBeforeKva,
      sAfterKva,
      freedCapacityKva,
      currentReductionPct,
      qBeforeKvar,
      qAfterKvar,
      activeEnergyMonthKwh,
      ereMonthKvarh,
      monthlyFineBrl,
      annualFineBrl,
      capexBrl,
      paybackMonths,
      paybackYears,
      harmonicAlert
    };
  }

  function initPowerFactorCorrectionCalculator() {
    const root = document.querySelector("[data-pf-prodist-calc]");
    if (!root) return;

    const form = root.querySelector("#pf-prodist-form");
    const powerInput = root.querySelector("#pf-prodist-power");
    const fp1Input = root.querySelector("#pf-prodist-fp1");
    const fp2Input = root.querySelector("#pf-prodist-fp2");
    const hoursInput = root.querySelector("#pf-prodist-hours");
    const tariffInput = root.querySelector("#pf-prodist-tariff");
    const capexInput = root.querySelector("#pf-prodist-capex");
    const pvCheckbox = root.querySelector("#pf-prodist-has-pv");

    const statusEl = root.querySelector("[data-pf-status]");
    const errorEl = root.querySelector("[data-pf-error]");
    const kpiKvar = root.querySelector("[data-pf-kpi-kvar]");
    const kpiKvarSub = root.querySelector("[data-pf-kpi-kvar-sub]");
    const kpiFreed = root.querySelector("[data-pf-kpi-freed]");
    const kpiFreedSub = root.querySelector("[data-pf-kpi-freed-sub]");
    const kpiFine = root.querySelector("[data-pf-kpi-fine]");
    const kpiFineSub = root.querySelector("[data-pf-kpi-fine-sub]");
    const kpiPayback = root.querySelector("[data-pf-kpi-payback]");
    const kpiPaybackSub = root.querySelector("[data-pf-kpi-payback-sub]");
    const tbodyEl = root.querySelector("[data-pf-tbody]");
    const harmonicEl = root.querySelector("[data-pf-harmonic-alert]");
    const noteEl = root.querySelector("[data-pf-note]");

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
      const res = calculatePowerFactorCorrection({
        activePowerKw: powerInput ? powerInput.value : 150,
        fpCurrent: fp1Input ? fp1Input.value : 0.78,
        fpTarget: fp2Input ? fp2Input.value : 0.95,
        hoursPerMonth: hoursInput ? hoursInput.value : 300,
        ereTariffBrlKvarh: tariffInput ? tariffInput.value : 0.42,
        capexBrlPerKvar: capexInput ? capexInput.value : 380,
        hasPvInverter: pvCheckbox ? pvCheckbox.checked : true
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-err";
        }
        setError(res.error);
        if (kpiKvar) kpiKvar.textContent = "—";
        if (kpiKvarSub) kpiKvarSub.textContent = "";
        if (kpiFreed) kpiFreed.textContent = "—";
        if (kpiFreedSub) kpiFreedSub.textContent = "";
        if (kpiFine) kpiFine.textContent = "—";
        if (kpiFineSub) kpiFineSub.textContent = "";
        if (kpiPayback) kpiPayback.textContent = "—";
        if (kpiPaybackSub) kpiPaybackSub.textContent = "";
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
        if (harmonicEl) {
          harmonicEl.textContent = "";
          harmonicEl.classList.add("hidden");
        }
        if (noteEl) noteEl.textContent = "";
        return;
      }

      setError("");

      if (statusEl) {
        if (res.alreadyCompliant) {
          statusEl.textContent = "FP já conforme (0 kVAr necessário)";
          statusEl.className = "calc-status-badge calc-status-ok";
        } else if (res.belowProdistLimit) {
          statusEl.textContent = "Sujeito a Multa ERE (FP < 0,92)";
          statusEl.className = "calc-status-badge calc-status-err";
        } else {
          statusEl.textContent = "Sem multa ERE — Melhoria de margem";
          statusEl.className = "calc-status-badge calc-status-warn";
        }
      }

      if (kpiKvar) kpiKvar.textContent = fmtNumBr(res.requiredKvar, 2) + " kVAr";
      if (kpiKvarSub) {
        kpiKvarSub.textContent =
          res.suggestedBankKvar === 0
            ? "FP atual já atende ou supera o FP alvo"
            : "Banco comercial: " + fmtNumBr(res.suggestedBankKvar, 0) + " kVAr (" + res.recommendedStages + ")";
      }

      if (kpiFreed) kpiFreed.textContent = fmtNumBr(res.freedCapacityKva, 2) + " kVA";
      if (kpiFreedSub) {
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


  function calculateSolarColdStorage(input) {
    const src = input && typeof input === "object" ? input : {};
    const parseNum = (raw, fallback) => {
      if (raw === undefined) return fallback;
      if (raw === null || raw === "" || typeof raw === "boolean") return NaN;
      return Number(raw);
    };

    const volumeM3 = parseNum(src.volumeM3, 30);
    const tIntC = parseNum(src.tIntC, 4);
    const tExtC = parseNum(src.tExtC, 32);
    const dailyProductKg = parseNum(src.dailyProductKg, 500);
    const cop = parseNum(src.cop, 2.6);
    const hsp = parseNum(src.hsp, 5.2);
    const pr = parseNum(src.pr, 0.78);
    const autonomyHours = parseNum(src.autonomyHours, 36);
    const uValueWm2K = parseNum(src.uValueWm2K, 0.25);
    const productCpKjKgK = parseNum(src.productCpKjKgK, 3.7);
    const tariffBrlKwh = parseNum(src.tariffBrlKwh, 0.85);
    const dieselPriceBrlL = parseNum(src.dieselPriceBrlL, 6.20);
    const dieselLitersPerKwh = parseNum(src.dieselLitersPerKwh, 0.35);

    if (!Number.isFinite(volumeM3) || volumeM3 <= 0 || volumeM3 > 10000) {
      return { ok: false, error: "Volume da câmara fria deve ser um número finito maior que 0 e até 10.000 m³." };
    }
    if (!Number.isFinite(tIntC) || tIntC < -18 || tIntC > 10) {
      return { ok: false, error: "Temperatura interna (T_int) deve estar entre -18 °C e +10 °C." };
    }
    if (!Number.isFinite(tExtC) || tExtC < -10 || tExtC > 55) {
      return { ok: false, error: "Temperatura externa ambiente (T_ext) deve estar entre -10 °C e +55 °C." };
    }
    if (tExtC <= tIntC) {
      return { ok: false, error: "Temperatura externa (T_ext) deve ser estritamente maior que a temperatura interna (T_int)." };
    }
    if (!Number.isFinite(dailyProductKg) || dailyProductKg <= 0 || dailyProductKg > 500000) {
      return { ok: false, error: "Carga diária de produto deve ser um número finito maior que 0 e até 500.000 kg/dia." };
    }
    if (!Number.isFinite(cop) || cop < 1.2 || cop > 4.5) {
      return { ok: false, error: "COP do sistema de refrigeração deve estar entre 1,2 e 4,5." };
    }
    if (!Number.isFinite(hsp) || hsp < 2.0 || hsp > 8.0) {
      return { ok: false, error: "Irradiação solar (HSP) deve estar entre 2,0 e 8,0 kWh/m²·dia." };
    }
    if (!Number.isFinite(pr) || pr < 0.60 || pr > 0.90) {
      return { ok: false, error: "Performance Ratio (PR) do sistema FV deve estar entre 0,60 e 0,90." };
    }
    if (!Number.isFinite(autonomyHours) || autonomyHours < 24 || autonomyHours > 48) {
      return { ok: false, error: "Autonomia térmica deve estar entre 24 h e 48 h." };
    }
    if (!Number.isFinite(uValueWm2K) || uValueWm2K < 0.10 || uValueWm2K > 1.20) {
      return { ok: false, error: "Coeficiente global de transferência térmica (U) deve estar entre 0,10 e 1,20 W/m²·K." };
    }
    if (!Number.isFinite(productCpKjKgK) || productCpKjKgK < 1.0 || productCpKjKgK > 4.2) {
      return { ok: false, error: "Calor específico do produto (Cp) deve estar entre 1,0 e 4,2 kJ/kg·K." };
    }
    if (!Number.isFinite(tariffBrlKwh) || tariffBrlKwh <= 0) {
      return { ok: false, error: "Tarifa de energia elétrica da rede (R$/kWh) deve ser um número finito maior que 0." };
    }
    if (!Number.isFinite(dieselPriceBrlL) || dieselPriceBrlL <= 0) {
      return { ok: false, error: "Preço do diesel (R$/L) deve ser um número finito maior que 0." };
    }
    if (!Number.isFinite(dieselLitersPerKwh) || dieselLitersPerKwh < 0.20 || dieselLitersPerKwh > 0.60) {
      return { ok: false, error: "Consumo específico do gerador diesel deve estar entre 0,20 e 0,60 L/kWh." };
    }

    const deltaTC = tExtC - tIntC;
    const surfaceAreaM2 = 6 * Math.pow(volumeM3, 2 / 3);
    const transmissionKwhDay = (uValueWm2K * surfaceAreaM2 * deltaTC * 24) / 1000;

    const sensibleProductKj = dailyProductKg * productCpKjKgK * deltaTC;
    const freezingProductKj = tIntC < 0 ? dailyProductKg * 250 : 0;
    const productKwhDay = (sensibleProductKj + freezingProductKj) / 3600;

    const serviceKwhDay = (transmissionKwhDay + productKwhDay) * 0.20;
    const totalThermalKwhDay = transmissionKwhDay + productKwhDay + serviceKwhDay;

    const elecKwhDay = totalThermalKwhDay / cop;
    const elecKwhYear = elecKwhDay * 365;
    const pvKwp = elecKwhDay / (hsp * pr);

    const autonomyThermalKwh = totalThermalKwhDay * (autonomyHours / 24);
    const ICE_LATENT_KJ_KG = 334;
    let iceBankApplicable = false;
    let iceMassKg = null;
    let thermalStorageNote = "";

    if (tIntC >= 0) {
      iceBankApplicable = true;
      iceMassKg = (autonomyThermalKwh * 3600) / ICE_LATENT_KJ_KG;
      thermalStorageNote =
        "Banco de gelo d'água (calor latente 334 kJ/kg a 0 °C) aplicável para T_int ≥ 0 °C, permitindo deslocar carga elétrica do compressor para as horas de pico solar e reduzir/eliminar baterias.";
    } else {
      iceBankApplicable = false;
      iceMassKg = null;
      thermalStorageNote =
        "Aviso técnico (T_int < 0 °C): gelo d'água puro (fusão a 0 °C, 334 kJ/kg) NÃO se aplica para congelados. Utilize PCM eutético (placas eutéticas / salmoura com ponto de fusão abaixo de T_int) ou banco de baterias BESS (LFP) para garantir autonomia de " +
        autonomyHours +
        " h.";
    }

    const annualSavingsVsGridBrl = elecKwhYear * tariffBrlKwh;
    const dieselLitersYear = elecKwhYear * dieselLitersPerKwh;
    const annualSavingsVsDieselBrl = dieselLitersYear * dieselPriceBrlL;

    const gridFactorTco2Mwh =
      typeof window !== "undefined" &&
      window.RenewHubBenchmarks &&
      typeof window.RenewHubBenchmarks.getBrazilCo2Factor === "function"
        ? window.RenewHubBenchmarks.getBrazilCo2Factor("avoided")
        : 0.2870;

    const avoidedTco2YearVsGrid = (elecKwhYear / 1000) * gridFactorTco2Mwh;
    const avoidedTco2YearVsDiesel = (dieselLitersYear * 2.68) / 1000;

    return {
      ok: true,
      inputs: {
        volumeM3,
        tIntC,
        tExtC,
        dailyProductKg,
        cop,
        hsp,
        pr,
        autonomyHours,
        uValueWm2K,
        productCpKjKgK,
        tariffBrlKwh,
        dieselPriceBrlL,
        dieselLitersPerKwh
      },
      deltaTC,
      surfaceAreaM2,
      transmissionKwhDay,
      sensibleProductKj,
      freezingProductKj,
      productKwhDay,
      serviceKwhDay,
      totalThermalKwhDay,
      elecKwhDay,
      elecKwhYear,
      pvKwp,
      autonomyThermalKwh,
      iceBankApplicable,
      iceMassKg,
      thermalStorageNote,
      annualSavingsVsGridBrl,
      dieselLitersYear,
      annualSavingsVsDieselBrl,
      gridFactorTco2Mwh,
      avoidedTco2YearVsGrid,
      avoidedTco2YearVsDiesel
    };
  }

  function initSolarColdStorageCalculator() {
    const root = document.querySelector("[data-cold-calc]");
    if (!root) return;

    const form = root.querySelector("#cold-form");
    const volumeInput = root.querySelector("#cold-volume");
    const tIntInput = root.querySelector("#cold-tint");
    const tExtInput = root.querySelector("#cold-text");
    const productInput = root.querySelector("#cold-product");
    const copInput = root.querySelector("#cold-cop");
    const hspInput = root.querySelector("#cold-hsp");
    const autonomyInput = root.querySelector("#cold-autonomy");
    const tariffInput = root.querySelector("#cold-tariff");
    const dieselInput = root.querySelector("#cold-diesel");

    const statusEl = root.querySelector("[data-cold-status]");
    const alertEl = root.querySelector("[data-cold-alert]");
    const kpiLoad = root.querySelector("[data-cold-kpi-load]");
    const kpiLoadSub = root.querySelector("[data-cold-kpi-load-sub]");
    const kpiPv = root.querySelector("[data-cold-kpi-pv]");
    const kpiPvSub = root.querySelector("[data-cold-kpi-pv-sub]");
    const kpiStorage = root.querySelector("[data-cold-kpi-storage]");
    const kpiStorageSub = root.querySelector("[data-cold-kpi-storage-sub]");
    const kpiSavings = root.querySelector("[data-cold-kpi-savings]");
    const kpiSavingsSub = root.querySelector("[data-cold-kpi-savings-sub]");
    const tbodyEl = root.querySelector("[data-cold-tbody]");
    const noteEl = root.querySelector("[data-cold-note]");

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

    function render() {
      const res = calculateSolarColdStorage({
        volumeM3: volumeInput ? volumeInput.value : 30,
        tIntC: tIntInput ? tIntInput.value : 4,
        tExtC: tExtInput ? tExtInput.value : 32,
        dailyProductKg: productInput ? productInput.value : 500,
        cop: copInput ? copInput.value : 2.6,
        hsp: hspInput ? hspInput.value : 5.2,
        autonomyHours: autonomyInput ? autonomyInput.value : 36,
        tariffBrlKwh: tariffInput ? tariffInput.value : 0.85,
        dieselPriceBrlL: dieselInput ? dieselInput.value : 6.20
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-err";
        }
        setAlert(res.error, true);
        if (kpiLoad) kpiLoad.textContent = "—";
        if (kpiLoadSub) kpiLoadSub.textContent = "";
        if (kpiPv) kpiPv.textContent = "—";
        if (kpiPvSub) kpiPvSub.textContent = "";
        if (kpiStorage) kpiStorage.textContent = "—";
        if (kpiStorageSub) kpiStorageSub.textContent = "";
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

      if (statusEl) {
        statusEl.textContent = res.iceBankApplicable
          ? "Banco de gelo aplicável (T_int ≥ 0 °C)"
          : "Subzero (T_int < 0 °C): usar PCM eutético / BESS";
        statusEl.className =
          "calc-status-badge " + (res.iceBankApplicable ? "calc-status-ok" : "calc-status-warn");
      }

      setAlert(res.iceBankApplicable ? "" : res.thermalStorageNote, false);

      if (kpiLoad) kpiLoad.textContent = fmtNumBr(res.totalThermalKwhDay, 1) + " kWh_t/dia";
      if (kpiLoadSub) {
        kpiLoadSub.textContent =
          "Elétrica: " + fmtNumBr(res.elecKwhDay, 1) + " kWh_e/dia (" + fmtNumBr(res.elecKwhYear, 0) + " kWh/ano)";
      }

      if (kpiPv) kpiPv.textContent = fmtNumBr(res.pvKwp, 2) + " kWp";
      if (kpiPvSub) {
        kpiPvSub.textContent =
          "HSP " + fmtNumBr(res.inputs.hsp, 1) + " · PR " + fmtNumBr(res.inputs.pr * 100, 0) + "% · COP " + fmtNumBr(res.inputs.cop, 1);
      }

      if (res.iceBankApplicable) {
        if (kpiStorage) kpiStorage.textContent = fmtNumBr(res.iceMassKg, 0) + " kg gelo";
        if (kpiStorageSub) {
          kpiStorageSub.textContent =
            "Autonomia " + fmtNumBr(res.inputs.autonomyHours, 0) + " h (" + fmtNumBr(res.autonomyThermalKwh, 1) + " kWh_t · 334 kJ/kg)";
        }
      } else {
        if (kpiStorage) kpiStorage.textContent = "PCM Eutético / BESS";
        if (kpiStorageSub) {
          kpiStorageSub.textContent =
            "Gelo d'água N/A (< 0 °C) · Autonomia " + fmtNumBr(res.inputs.autonomyHours, 0) + " h (" + fmtNumBr(res.autonomyThermalKwh, 1) + " kWh_t)";
        }
      }

      if (kpiSavings) kpiSavings.textContent = "R$ " + fmtNumBr(res.annualSavingsVsGridBrl, 0) + "/ano";
      if (kpiSavingsSub) {
        kpiSavingsSub.textContent =
          "vs. Diesel: R$ " + fmtNumBr(res.annualSavingsVsDieselBrl, 0) + "/ano (" + fmtNumBr(res.dieselLitersYear, 0) + " L/ano)";
      }

      if (noteEl) noteEl.textContent = res.thermalStorageNote;

      if (tbodyEl) {
        tbodyEl.textContent = "";
        const rows = [
          [
            "Transmissão térmica pelas paredes/teto/piso",
            fmtNumBr(res.transmissionKwhDay, 2) + " kWh_t/dia",
            "Área est. " + fmtNumBr(res.surfaceAreaM2, 1) + " m² · U = " + fmtNumBr(res.inputs.uValueWm2K, 2) + " W/m²·K · ΔT = " + fmtNumBr(res.deltaTC, 1) + " °C"
          ],
          [
            "Resfriamento do produto (+ congelamento se < 0 °C)",
            fmtNumBr(res.productKwhDay, 2) + " kWh_t/dia",
            fmtNumBr(res.inputs.dailyProductKg, 0) + " kg/dia · Cp = " + fmtNumBr(res.inputs.productCpKjKgK, 1) + " kJ/kg·K" + (res.freezingProductKj > 0 ? " + latente 250 kJ/kg" : "")
          ],
          [
            "Infiltração, portas, ventiladores e iluminação (20%)",
            fmtNumBr(res.serviceKwhDay, 2) + " kWh_t/dia",
            "Fator de serviço ASHRAE (20% sobre transmissão + produto)"
          ],
          [
            "Carga térmica total / Demanda elétrica",
            fmtNumBr(res.totalThermalKwhDay, 2) + " kWh_t/dia · " + fmtNumBr(res.elecKwhDay, 2) + " kWh_e/dia",
            "COP = " + fmtNumBr(res.inputs.cop, 2) + " · " + fmtNumBr(res.elecKwhYear, 0) + " kWh_e/ano"
          ],
          [
            "Sistema fotovoltaico dedicado",
            fmtNumBr(res.pvKwp, 2) + " kWp",
            "HSP = " + fmtNumBr(res.inputs.hsp, 1) + " kWh/m²·dia · PR = " + fmtNumBr(res.inputs.pr, 2)
          ],
          [
            "Armazenamento térmico (" + fmtNumBr(res.inputs.autonomyHours, 0) + " h)",
            res.iceBankApplicable
              ? fmtNumBr(res.iceMassKg, 0) + " kg de gelo d'água"
              : "Não aplicável (usar PCM eutético ou BESS)",
            res.iceBankApplicable
              ? "334 kJ/kg a 0 °C · " + fmtNumBr(res.autonomyThermalKwh, 1) + " kWh_t"
              : "T_int = " + fmtNumBr(res.inputs.tIntC, 1) + " °C (< 0 °C) · " + fmtNumBr(res.autonomyThermalKwh, 1) + " kWh_t"
          ],
          [
            "Economia anual vs. Rede elétrica",
            "R$ " + fmtNumBr(res.annualSavingsVsGridBrl, 0) + "/ano",
            "Tarifa R$ " + fmtNumBr(res.inputs.tariffBrlKwh, 2) + "/kWh"
          ],
          [
            "Economia anual vs. Gerador Diesel",
            "R$ " + fmtNumBr(res.annualSavingsVsDieselBrl, 0) + "/ano",
            fmtNumBr(res.dieselLitersYear, 0) + " L/ano · " + fmtNumBr(res.inputs.dieselLitersPerKwh, 2) + " L/kWh · R$ " + fmtNumBr(res.inputs.dieselPriceBrlL, 2) + "/L"
          ],
          [
            "Emissões evitadas (Rede SIN vs. Diesel)",
            fmtNumBr(res.avoidedTco2YearVsGrid, 2) + " tCO₂/ano (SIN) · " + fmtNumBr(res.avoidedTco2YearVsDiesel, 2) + " tCO₂/ano (Diesel)",
            "SIN = " + fmtNumBr(res.gridFactorTco2Mwh, 4) + " tCO₂/MWh · Diesel = 2,68 kgCO₂/L (IPCC/MCTI)"
          ]
        ];

        rows.forEach((r) => {
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.setAttribute("scope", "row");
          th.textContent = r[0];
          const tdVal = document.createElement("td");
          tdVal.className = "num";
          tdVal.textContent = r[1];
          const tdNote = document.createElement("td");
          tdNote.textContent = r[2];
          tr.appendChild(th);
          tr.appendChild(tdVal);
          tr.appendChild(tdNote);
          tbodyEl.appendChild(tr);
        });
      }
    }

    form.addEventListener("input", render);
    form.addEventListener("change", render);

    root.querySelectorAll("[data-cold-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-cold-preset") || "").split(",");
        if (parts.length >= 6) {
          if (volumeInput) volumeInput.value = parts[0];
          if (tIntInput) tIntInput.value = parts[1];
          if (tExtInput) tExtInput.value = parts[2];
          if (productInput) productInput.value = parts[3];
          if (copInput) copInput.value = parts[4];
          if (autonomyInput) autonomyInput.value = parts[5];
        }
        render();
      });
    });

    render();
  }


  function calculateStringBoxProtection(input) {
    const src = input && typeof input === "object" ? input : {};
    const parseStrict = (raw, def) => {
      if (raw === undefined) return def;
      if (raw === null || (typeof raw === "string" && raw.trim() === "")) return NaN;
      return Number(raw);
    };

    const vocStc = parseStrict(src.vocStc, 49.8);
    const betaVocPctC = parseStrict(src.betaVocPctC, -0.25);
    const tMinC = parseStrict(src.tMinC, 5);
    const modulesPerString = parseStrict(src.modulesPerString, 14);
    const iscStc = parseStrict(src.iscStc, 13.9);
    const parallelStrings = parseStrict(src.parallelStrings, 3);
    const hasSpda =
      src.hasSpda === true ||
      src.hasSpda === "true" ||
      src.hasSpda === "1" ||
      src.hasSpda === 1;

    if (!Number.isFinite(vocStc) || vocStc <= 0 || vocStc > 150) {
      return { ok: false, error: "Informe Voc STC válido (> 0 e ≤ 150 V)." };
    }
    if (!Number.isFinite(betaVocPctC) || betaVocPctC < -0.6 || betaVocPctC > -0.1) {
      return { ok: false, error: "Coeficiente β_Voc deve estar entre -0,60 e -0,10 %/°C." };
    }
    if (!Number.isFinite(tMinC) || tMinC < -20 || tMinC > 40) {
      return { ok: false, error: "Temperatura mínima local (T_min) deve estar entre -20 e 40 °C." };
    }
    if (!Number.isFinite(modulesPerString) || !Number.isInteger(modulesPerString) || modulesPerString < 1 || modulesPerString > 50) {
      return { ok: false, error: "Nº de módulos por string deve ser inteiro entre 1 e 50." };
    }
    if (!Number.isFinite(iscStc) || iscStc <= 0 || iscStc > 30) {
      return { ok: false, error: "Informe Isc STC válido (> 0 e ≤ 30 A)." };
    }
    if (!Number.isFinite(parallelStrings) || !Number.isInteger(parallelStrings) || parallelStrings < 1 || parallelStrings > 32) {
      return { ok: false, error: "Nº de strings em paralelo/MPPT deve ser inteiro entre 1 e 32." };
    }

    const vocColdModuleV = vocStc * (1 + (betaVocPctC / 100) * (tMinC - 25));
    const vocMaxStringV = vocColdModuleV * modulesPerString;
    const vocStcStringV = vocStc * modulesPerString;
    const coldDeltaPct = ((vocColdModuleV / vocStc) - 1) * 100;

    let voltageClassVdc = null;
    let exceeds1500V = false;
    if (vocMaxStringV <= 600) {
      voltageClassVdc = 600;
    } else if (vocMaxStringV <= 1000) {
      voltageClassVdc = 1000;
    } else if (vocMaxStringV <= 1500) {
      voltageClassVdc = 1500;
    } else {
      voltageClassVdc = null;
      exceeds1500V = true;
    }

    const fuseRequired = parallelStrings >= 3;
    const fuseMinA = 1.5 * iscStc;
    const fuseMaxA = 2.4 * iscStc;
    const STANDARD_GPV = [10, 12, 15, 16, 20, 25, 30, 32, 40, 50, 63];
    const suggestedFuseA = fuseRequired
      ? (STANDARD_GPV.find((r) => r >= fuseMinA && r <= fuseMaxA) ||
         STANDARD_GPV.find((r) => r >= fuseMinA) ||
         Math.ceil(fuseMinA))
      : null;

    const fuseNote = !fuseRequired
      ? "Dispensável pela NBR 16690 para ≤ 2 strings em paralelo (corrente reversa ≤ 1× Isc, suportada pelos módulos). Verifique ainda a ficha técnica do inversor."
      : "Obrigatório fusível gPV nos polos positivo e negativo de cada string (" +
        suggestedFuseA + " A / " + (voltageClassVdc || 1500) +
        " Vcc, faixa 1,5× a 2,4× Isc = " + fuseMinA.toFixed(1) + "–" + fuseMaxA.toFixed(1) +
        " A). Verificar I_mod_max_fuse na folha de dados do módulo.";

    const dpsMinUcpvV = 1.1 * vocMaxStringV;
    const STANDARD_DPS = [600, 1000, 1040, 1200, 1500];
    const suggestedDpsUcpvV = STANDARD_DPS.find((v) => v >= dpsMinUcpvV) || null;
    const dpsClass = hasSpda
      ? "Classe I + II (com SPDA externo / proteção direta)"
      : "Classe II (sem SPDA externo / surtos induzidos)";
    const dpsClassShort = hasSpda ? "Classe I + II" : "Classe II";

    const iscTotalA = iscStc * parallelStrings;
    const isolatorMinCurrentA = 1.25 * iscTotalA;
    const STANDARD_ISO = [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 630];
    const suggestedIsolatorA =
      STANDARD_ISO.find((a) => a >= isolatorMinCurrentA) || Math.ceil(isolatorMinCurrentA);

    const voltageAlert = exceeds1500V
      ? "ALERTA CRÍTICO: Voc_max a frio (" + vocMaxStringV.toFixed(1) + " Vcc) excede o limite máximo de 1.500 Vcc da ABNT NBR 16690 / IEC 62548. Reduza o nº de módulos por string imediatamente."
      : suggestedDpsUcpvV === null
        ? "Atenção: Ucpv mínima do DPS CC (" + dpsMinUcpvV.toFixed(1) + " Vcc) excede 1.500 Vcc padrão. Reduza 1–2 módulos na string para manter margem de DPS ≤ 1.500 Vcc."
        : "Tensão máxima a frio (" + vocMaxStringV.toFixed(1) + " Vcc) enquadrada na classe " + voltageClassVdc + " Vcc (ABNT NBR 16690 / IEC 62548).";

    return {
      ok: true,
      vocStc,
      betaVocPctC,
      tMinC,
      modulesPerString,
      iscStc,
      parallelStrings,
      hasSpda,
      vocColdModuleV,
      vocStcStringV,
      vocMaxStringV,
      coldDeltaPct,
      voltageClassVdc,
      exceeds1500V,
      voltageAlert,
      fuseRequired,
      fuseMinA,
      fuseMaxA,
      suggestedFuseA,
      fuseNote,
      dpsMinUcpvV,
      suggestedDpsUcpvV,
      dpsClass,
      dpsClassShort,
      iscTotalA,
      isolatorMinCurrentA,
      suggestedIsolatorA
    };
  }

  function initStringBoxProtectionCalculator() {
    const root = document.querySelector("[data-stringbox-calc]");
    if (!root) return;

    const form = root.querySelector("#sb-form");
    const vocInput = root.querySelector("#sb-voc");
    const betaInput = root.querySelector("#sb-beta");
    const tminInput = root.querySelector("#sb-tmin");
    const modInput = root.querySelector("#sb-modules");
    const iscInput = root.querySelector("#sb-isc");
    const strInput = root.querySelector("#sb-strings");
    const spdaSelect = root.querySelector("#sb-spda");

    const statusEl = root.querySelector("[data-sb-status]");
    const errorEl = root.querySelector("[data-sb-error]");
    const kpiVoc = root.querySelector("[data-sb-kpi-voc]");
    const kpiVocSub = root.querySelector("[data-sb-kpi-voc-sub]");
    const kpiFuse = root.querySelector("[data-sb-kpi-fuse]");
    const kpiFuseSub = root.querySelector("[data-sb-kpi-fuse-sub]");
    const kpiDps = root.querySelector("[data-sb-kpi-dps]");
    const kpiDpsSub = root.querySelector("[data-sb-kpi-dps-sub]");
    const kpiIso = root.querySelector("[data-sb-kpi-iso]");
    const kpiIsoSub = root.querySelector("[data-sb-kpi-iso-sub]");
    const tbodyEl = root.querySelector("[data-sb-tbody]");
    const fuseAlertEl = root.querySelector("[data-sb-fuse-alert]");
    const noteEl = root.querySelector("[data-sb-note]");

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
      const res = calculateStringBoxProtection({
        vocStc: vocInput ? vocInput.value : 49.8,
        betaVocPctC: betaInput ? betaInput.value : -0.25,
        tMinC: tminInput ? tminInput.value : 5,
        modulesPerString: modInput ? modInput.value : 14,
        iscStc: iscInput ? iscInput.value : 13.9,
        parallelStrings: strInput ? strInput.value : 3,
        hasSpda: spdaSelect ? spdaSelect.value === "true" : false
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-err";
        }
        setError(res.error);
        if (kpiVoc) kpiVoc.textContent = "—";
        if (kpiVocSub) kpiVocSub.textContent = "";
        if (kpiFuse) kpiFuse.textContent = "—";
        if (kpiFuseSub) kpiFuseSub.textContent = "";
        if (kpiDps) kpiDps.textContent = "—";
        if (kpiDpsSub) kpiDpsSub.textContent = "";
        if (kpiIso) kpiIso.textContent = "—";
        if (kpiIsoSub) kpiIsoSub.textContent = "";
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
        if (fuseAlertEl) {
          fuseAlertEl.textContent = "";
          fuseAlertEl.classList.add("hidden");
        }
        if (noteEl) noteEl.textContent = "";
        return;
      }

      setError("");

      if (statusEl) {
        if (res.exceeds1500V) {
          statusEl.textContent = "Excede 1.500 Vcc — Reduza módulos/string";
          statusEl.className = "calc-status-badge calc-status-err";
        } else if (res.suggestedDpsUcpvV === null) {
          statusEl.textContent = "Ucpv DPS > 1.500 Vcc — Ajuste string";
          statusEl.className = "calc-status-badge calc-status-warn";
        } else {
          statusEl.textContent =
            "String-Box " + res.voltageClassVdc + " Vcc — Conforme NBR 16690";
          statusEl.className = "calc-status-badge calc-status-ok";
        }
      }

      if (kpiVoc) {
        kpiVoc.textContent =
          fmtNumBr(res.vocMaxStringV, 1) + " V · " +
          (res.voltageClassVdc ? res.voltageClassVdc + " Vcc" : "> 1500 Vcc");
      }
      if (kpiVocSub) {
        kpiVocSub.textContent =
          "Módulo a " + fmtNumBr(res.tMinC, 0) + " °C: " + fmtNumBr(res.vocColdModuleV, 2) +
          " V (" + (res.coldDeltaPct >= 0 ? "+" : "") + fmtNumBr(res.coldDeltaPct, 2) + "% vs STC)";
      }

      if (kpiFuse) {
        kpiFuse.textContent = res.fuseRequired
          ? res.suggestedFuseA + " A gPV"
          : "Dispensável (≤ 2 str.)";
      }
      if (kpiFuseSub) {
        kpiFuseSub.textContent =
          "Faixa 1,5–2,4× Isc: " + fmtNumBr(res.fuseMinA, 2) + "–" + fmtNumBr(res.fuseMaxA, 2) +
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


  // =====================================================================
  // CALCULADORA DE SECAGEM SOLAR AGROINDUSTRIAL (FAO / EMBRAPA / EPE)
  // =====================================================================
  const SOLAR_AGRO_DRYING_CROPS = {
    cafe: {
      label: "Café Cereja / Pergaminho (editável)",
      uiPct: 60,
      ufPct: 12,
      batchWetKg: 2000,
      dryingDays: 5,
      batchesPerYear: 20
    },
    milho: {
      label: "Milho / Grãos (editável)",
      uiPct: 24,
      ufPct: 13,
      batchWetKg: 5000,
      dryingDays: 3,
      batchesPerYear: 30
    },
    frutas: {
      label: "Frutas — Banana / Manga / Tomate (editável)",
      uiPct: 80,
      ufPct: 18,
      batchWetKg: 400,
      dryingDays: 3,
      batchesPerYear: 45
    },
    cacau: {
      label: "Amêndoas de Cacau (editável)",
      uiPct: 55,
      ufPct: 7,
      batchWetKg: 1500,
      dryingDays: 5,
      batchesPerYear: 24
    }
  };

  const SOLAR_AGRO_DRYING_FUELS = {
    glp: {
      label: "GLP (Gás Liquefeito de Petróleo)",
      unit: "kg",
      pciKwhPerUnit: 12.8,
      burnerEff: 0.84,
      co2KgPerUnit: 2.98,
      defaultPriceBrl: 9.50
    },
    diesel: {
      label: "Óleo Diesel (secador a ar quente)",
      unit: "L",
      pciKwhPerUnit: 10.0,
      burnerEff: 0.82,
      co2KgPerUnit: 2.68,
      defaultPriceBrl: 6.20
    }
  };

  function calculateSolarAgroDrying(input) {
    const raw = input && typeof input === "object" ? input : {};
    const cropKey = raw.crop !== undefined && raw.crop !== null && raw.crop !== "" ? String(raw.crop).toLowerCase() : "cafe";
    const cropProfile = SOLAR_AGRO_DRYING_CROPS[cropKey];
    if (!cropProfile) {
      return { ok: false, error: "Cultura inválida. Selecione cafe, milho, frutas ou cacau." };
    }

    const fuelKey = raw.fuelType !== undefined && raw.fuelType !== null && raw.fuelType !== "" ? String(raw.fuelType).toLowerCase() : "glp";
    const fuelProfile = SOLAR_AGRO_DRYING_FUELS[fuelKey];
    if (!fuelProfile) {
      return { ok: false, error: "Combustível inválido. Selecione glp ou diesel." };
    }

    const parseField = (val, fallback) => {
      if (val === undefined || val === null) return fallback;
      if (typeof val === "string" && val.trim() === "") return NaN;
      return Number(val);
    };

    const uiPct = parseField(raw.uiPct, cropProfile.uiPct);
    const ufPct = parseField(raw.ufPct, cropProfile.ufPct);
    const batchWetKg = parseField(raw.batchWetKg, cropProfile.batchWetKg);
    const dryingDays = parseField(raw.dryingDays, cropProfile.dryingDays);
    const batchesPerYear = parseField(raw.batchesPerYear, cropProfile.batchesPerYear);
    const dryerEffPct = parseField(raw.dryerEffPct, 45);
    const hsp = parseField(raw.hsp, 5.2);
    const fuelPriceBrl = parseField(raw.fuelPriceBrl, fuelProfile.defaultPriceBrl);

    if (!Number.isFinite(uiPct) || uiPct <= 0 || uiPct > 98) {
      return { ok: false, error: "Umidade inicial (U_i) deve estar entre > 0% e 98% (base úmida)." };
    }
    if (!Number.isFinite(ufPct) || ufPct < 0 || ufPct >= 95) {
      return { ok: false, error: "Umidade final (U_f) deve estar entre 0% e < 95% (base úmida)." };
    }
    if (uiPct <= ufPct) {
      return { ok: false, error: "Umidade inicial (U_i) deve ser estritamente maior que a umidade final (U_f)." };
    }
    if (!Number.isFinite(batchWetKg) || batchWetKg <= 0 || batchWetKg > 500000) {
      return { ok: false, error: "Massa úmida por lote (m_0) deve ser > 0 e <= 500.000 kg." };
    }
    if (!Number.isFinite(dryingDays) || dryingDays < 1 || dryingDays > 30) {
      return { ok: false, error: "Dias de secagem por lote deve estar entre 1 e 30 dias." };
    }
    if (!Number.isFinite(batchesPerYear) || !Number.isInteger(batchesPerYear) || batchesPerYear < 1 || batchesPerYear > 365) {
      return { ok: false, error: "Lotes por ano deve ser um inteiro entre 1 e 365." };
    }
    if (!Number.isFinite(dryerEffPct) || dryerEffPct < 20 || dryerEffPct > 70) {
      return { ok: false, error: "Eficiência térmica do secador solar deve estar entre 20% e 70%." };
    }
    if (!Number.isFinite(hsp) || hsp < 2.0 || hsp > 8.0) {
      return { ok: false, error: "Irradiação solar (HSP) deve estar entre 2,0 e 8,0 kWh/m²·dia." };
    }
    if (!Number.isFinite(fuelPriceBrl) || fuelPriceBrl <= 0) {
      return { ok: false, error: "Preço do combustível substituído (R$) deve ser maior que zero." };
    }

    const H_FG_KJ_KG = 2260;
    const H_FG_KWH_KG = H_FG_KJ_KG / 3600;

    const waterEvapKgBatch = batchWetKg * ((uiPct - ufPct) / (100 - ufPct));
    const finalDryMassKgBatch = batchWetKg - waterEvapKgBatch;
    const waterEvapKgDay = waterEvapKgBatch / dryingDays;
    const waterEvapKgYear = waterEvapKgBatch * batchesPerYear;
    const finalDryMassKgYear = finalDryMassKgBatch * batchesPerYear;

    const thermalKwhBatch = waterEvapKgBatch * H_FG_KWH_KG;
    const thermalKwhDay = thermalKwhBatch / dryingDays;
    const thermalKwhYear = thermalKwhBatch * batchesPerYear;

    const dryerEff = dryerEffPct / 100;
    const collectorAreaM2 = thermalKwhDay / (hsp * dryerEff);

    const usefulKwhPerFuelUnit = fuelProfile.pciKwhPerUnit * fuelProfile.burnerEff;
    const fuelSavedPerBatch = thermalKwhBatch / usefulKwhPerFuelUnit;
    const fuelSavedPerYear = fuelSavedPerBatch * batchesPerYear;
    const annualSavingsBrl = fuelSavedPerYear * fuelPriceBrl;
    const avoidedTco2Year = (fuelSavedPerYear * fuelProfile.co2KgPerUnit) / 1000;

    const allNumbers = [
      waterEvapKgBatch, finalDryMassKgBatch, waterEvapKgDay, waterEvapKgYear, finalDryMassKgYear,
      thermalKwhBatch, thermalKwhDay, thermalKwhYear, collectorAreaM2,
      fuelSavedPerBatch, fuelSavedPerYear, annualSavingsBrl, avoidedTco2Year
    ];
    if (allNumbers.some((v) => !Number.isFinite(v))) {
      return { ok: false, error: "Erro numérico no cálculo de secagem solar. Revise os parâmetros." };
    }

    return {
      ok: true,
      crop: cropKey,
      cropLabel: cropProfile.label,
      fuelType: fuelKey,
      fuelLabel: fuelProfile.label,
      fuelUnit: fuelProfile.unit,
      fuelCo2KgPerUnit: fuelProfile.co2KgPerUnit,
      fuelPciKwhPerUnit: fuelProfile.pciKwhPerUnit,
      fuelBurnerEff: fuelProfile.burnerEff,
      hFgKjKg: H_FG_KJ_KG,
      hFgKwhKg: H_FG_KWH_KG,
      inputs: {
        crop: cropKey,
        uiPct,
        ufPct,
        batchWetKg,
        dryingDays,
        batchesPerYear,
        dryerEffPct,
        hsp,
        fuelType: fuelKey,
        fuelPriceBrl
      },
      waterEvapKgBatch,
      finalDryMassKgBatch,
      waterEvapKgDay,
      waterEvapKgYear,
      finalDryMassKgYear,
      thermalKwhBatch,
      thermalKwhDay,
      thermalKwhYear,
      collectorAreaM2,
      fuelSavedPerBatch,
      fuelSavedPerYear,
      annualSavingsBrl,
      avoidedTco2Year,
      technicalNote:
        "Nota técnica (FAO / Embrapa / EPE): calor latente de vaporização h_fg = 2.260 kJ/kg (≈ 0,628 kWh/kg). " +
        "A área do coletor solar de ar considera a carga térmica diária (E_lote / dias de secagem) dividida por HSP × η_secador; " +
        "para café e grãos de alta qualidade, recomenda-se controle de temperatura do ar (40–60 °C) e ventilação forçada ou híbrida."
    };
  }

  function initSolarAgroDryingCalculator() {
    const root = document.querySelector("[data-drying-calc]");
    if (!root) return;

    const form = root.querySelector("#drying-form");
    const cropSelect = root.querySelector("#drying-crop");
    const uiInput = root.querySelector("#drying-ui");
    const ufInput = root.querySelector("#drying-uf");
    const wetKgInput = root.querySelector("#drying-wet-kg");
    const daysInput = root.querySelector("#drying-days");
    const batchesInput = root.querySelector("#drying-batches");
    const effInput = root.querySelector("#drying-eff");
    const hspInput = root.querySelector("#drying-hsp");
    const fuelSelect = root.querySelector("#drying-fuel");
    const fuelPriceInput = root.querySelector("#drying-fuel-price");
    const fuelPriceLabel = root.querySelector("[data-drying-fuel-price-label]");

    const statusEl = root.querySelector("[data-drying-status]");
    const alertEl = root.querySelector("[data-drying-alert]");
    const kpiWater = root.querySelector("[data-drying-kpi-water]");
    const kpiWaterSub = root.querySelector("[data-drying-kpi-water-sub]");
    const kpiThermal = root.querySelector("[data-drying-kpi-thermal]");
    const kpiThermalSub = root.querySelector("[data-drying-kpi-thermal-sub]");
    const kpiArea = root.querySelector("[data-drying-kpi-area]");
    const kpiAreaSub = root.querySelector("[data-drying-kpi-area-sub]");
    const kpiSavings = root.querySelector("[data-drying-kpi-savings]");
    const kpiSavingsSub = root.querySelector("[data-drying-kpi-savings-sub]");
    const tbodyEl = root.querySelector("[data-drying-tbody]");
    const noteEl = root.querySelector("[data-drying-note]");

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

    function applyCropDefaults(cropKey) {
      const prof = SOLAR_AGRO_DRYING_CROPS[cropKey];
      if (!prof) return;
      if (uiInput) uiInput.value = String(prof.uiPct);
      if (ufInput) ufInput.value = String(prof.ufPct);
      if (wetKgInput) wetKgInput.value = String(prof.batchWetKg);
      if (daysInput) daysInput.value = String(prof.dryingDays);
      if (batchesInput) batchesInput.value = String(prof.batchesPerYear);
    }

    function applyFuelDefaults(fuelKey) {
      const fuel = SOLAR_AGRO_DRYING_FUELS[fuelKey];
      if (!fuel) return;
      if (fuelPriceInput) fuelPriceInput.value = String(fuel.defaultPriceBrl.toFixed(2));
      if (fuelPriceLabel) {
        fuelPriceLabel.textContent = "Preço do Combustível (R$/" + fuel.unit + ")";
      }
    }

    function render() {
      const res = calculateSolarAgroDrying({
        crop: cropSelect ? cropSelect.value : "cafe",
        uiPct: uiInput ? uiInput.value : 60,
        ufPct: ufInput ? ufInput.value : 12,
        batchWetKg: wetKgInput ? wetKgInput.value : 2000,
        dryingDays: daysInput ? daysInput.value : 5,
        batchesPerYear: batchesInput ? batchesInput.value : 20,
        dryerEffPct: effInput ? effInput.value : 45,
        hsp: hspInput ? hspInput.value : 5.2,
        fuelType: fuelSelect ? fuelSelect.value : "glp",
        fuelPriceBrl: fuelPriceInput ? fuelPriceInput.value : 9.50
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-err";
        }
        setAlert(res.error, true);
        if (kpiWater) kpiWater.textContent = "—";
        if (kpiWaterSub) kpiWaterSub.textContent = "";
        if (kpiThermal) kpiThermal.textContent = "—";
        if (kpiThermalSub) kpiThermalSub.textContent = "";
        if (kpiArea) kpiArea.textContent = "—";
        if (kpiAreaSub) kpiAreaSub.textContent = "";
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

      if (statusEl) {
        statusEl.textContent =
          "Secador solar dimensionado · " + fmtNumBr(res.collectorAreaM2, 1) + " m² (" + res.inputs.dryingDays + " dias/lote)";
        statusEl.className = "calc-status-badge calc-status-ok";
      }
      setAlert("", false);

      if (kpiWater) {
        kpiWater.textContent = fmtNumBr(res.waterEvapKgBatch, 1) + " kg/lote";
      }
      if (kpiWaterSub) {
        kpiWaterSub.textContent =
          "Produto seco: " + fmtNumBr(res.finalDryMassKgBatch, 1) + " kg/lote · " + fmtNumBr(res.waterEvapKgDay, 1) + " kg água/dia";
      }

      if (kpiThermal) {
        kpiThermal.textContent = fmtNumBr(res.thermalKwhBatch, 1) + " kWh/lote";
      }
      if (kpiThermalSub) {
        kpiThermalSub.textContent =
          fmtNumBr(res.thermalKwhDay, 1) + " kWh/dia · " + fmtNumBr(res.thermalKwhYear, 0) + " kWh/ano (" + res.inputs.batchesPerYear + " lotes)";
      }

      if (kpiArea) {
        kpiArea.textContent = fmtNumBr(res.collectorAreaM2, 1) + " m²";
      }
      if (kpiAreaSub) {
        kpiAreaSub.textContent =
          "HSP " + fmtNumBr(res.inputs.hsp, 1) + " kWh/m²·dia · η " + fmtNumBr(res.inputs.dryerEffPct, 0) + "% · " + fmtNumBr(res.inputs.dryingDays, 1) + " dias/lote";
      }

      if (kpiSavings) {
        kpiSavings.textContent = "R$ " + fmtNumBr(res.annualSavingsBrl, 0) + "/ano";
      }
      if (kpiSavingsSub) {
        kpiSavingsSub.textContent =
          fmtNumBr(res.avoidedTco2Year, 2) + " tCO₂/ano · " + fmtNumBr(res.fuelSavedPerYear, 0) + " " + res.fuelUnit + "/ano (" + (res.fuelType === "glp" ? "GLP" : "Diesel") + ")";
      }

      if (noteEl) {
        noteEl.textContent = res.technicalNote;
      }

      if (tbodyEl) {
        tbodyEl.textContent = "";
        const rows = [
          [
            "Cultura & curva de umidade (base úmida)",
            fmtNumBr(res.inputs.uiPct, 1) + "% → " + fmtNumBr(res.inputs.ufPct, 1) + "%",
            res.cropLabel
          ],
          [
            "Massa úmida de entrada & produto seco final (lote)",
            fmtNumBr(res.inputs.batchWetKg, 0) + " kg → " + fmtNumBr(res.finalDryMassKgBatch, 1) + " kg secos",
            "Produção seca anual: " + fmtNumBr(res.finalDryMassKgYear, 0) + " kg/ano (" + res.inputs.batchesPerYear + " lotes/ano)"
          ],
          [
            "Água evaporada por lote e por dia",
            fmtNumBr(res.waterEvapKgBatch, 1) + " kg/lote (" + fmtNumBr(res.waterEvapKgDay, 1) + " kg/dia)",
            "m_w = m_0 · (U_i - U_f)/(100 - U_f) · " + fmtNumBr(res.waterEvapKgYear, 0) + " kg água/ano"
          ],
          [
            "Energia térmica útil requerida (lote / dia / ano)",
            fmtNumBr(res.thermalKwhBatch, 1) + " kWh/lote · " + fmtNumBr(res.thermalKwhDay, 1) + " kWh/dia",
            "h_fg = 2.260 kJ/kg (0,628 kWh/kg) · Total anual: " + fmtNumBr(res.thermalKwhYear, 0) + " kWh_t/ano"
          ],
          [
            "Área de coletor solar de ar dimensionada",
            fmtNumBr(res.collectorAreaM2, 2) + " m²",
            "A = E_dia / (HSP · η_secador) com " + fmtNumBr(res.inputs.dryingDays, 1) + " dias/lote, HSP " + fmtNumBr(res.inputs.hsp, 1) + " e η " + fmtNumBr(res.inputs.dryerEffPct, 0) + "%"
          ],
          [
            "Combustível substituído (lote e ano)",
            fmtNumBr(res.fuelSavedPerBatch, 1) + " " + res.fuelUnit + "/lote · " + fmtNumBr(res.fuelSavedPerYear, 0) + " " + res.fuelUnit + "/ano",
            res.fuelLabel + " (PCI " + fmtNumBr(res.fuelPciKwhPerUnit, 1) + " kWh/" + res.fuelUnit + ", η queimador " + fmtNumBr(res.fuelBurnerEff * 100, 0) + "%)"
          ],
          [
            "Economia anual estimada de combustível",
            "R$ " + fmtNumBr(res.annualSavingsBrl, 0) + "/ano",
            "Tarifa editável: R$ " + fmtNumBr(res.inputs.fuelPriceBrl, 2) + "/" + res.fuelUnit
          ],
          [
            "Emissões evitadas de GEE",
            fmtNumBr(res.avoidedTco2Year, 2) + " tCO₂/ano",
            "Fator de emissão: " + fmtNumBr(res.fuelCo2KgPerUnit, 2) + " kgCO₂/" + res.fuelUnit + " (EPE / IPCC)"
          ]
        ];
        rows.forEach((r) => {
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.setAttribute("scope", "row");
          th.textContent = r[0];
          const td1 = document.createElement("td");
          td1.className = "num";
          td1.textContent = r[1];
          const td2 = document.createElement("td");
          td2.textContent = r[2];
          tr.appendChild(th);
          tr.appendChild(td1);
          tr.appendChild(td2);
          tbodyEl.appendChild(tr);
        });
      }
    }

    if (cropSelect) {
      cropSelect.addEventListener("change", () => {
        applyCropDefaults(cropSelect.value);
        render();
      });
    }

    if (fuelSelect) {
      fuelSelect.addEventListener("change", () => {
        applyFuelDefaults(fuelSelect.value);
        render();
      });
    }

    form.addEventListener("input", render);
    form.addEventListener("change", render);

    root.querySelectorAll("[data-drying-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-drying-preset") || "").split(",");
        if (parts.length < 9) return;
        if (cropSelect) cropSelect.value = parts[0];
        if (uiInput) uiInput.value = parts[1];
        if (ufInput) ufInput.value = parts[2];
        if (wetKgInput) wetKgInput.value = parts[3];
        if (daysInput) daysInput.value = parts[4];
        if (batchesInput) batchesInput.value = parts[5];
        if (effInput) effInput.value = parts[6];
        if (hspInput) hspInput.value = parts[7];
        if (fuelSelect) {
          fuelSelect.value = parts[8];
          applyFuelDefaults(parts[8]);
        }
        render();
      });
    });

    render();
  }


  const SOLID_BIOMASS_PRESETS = {
    bagaco: {
      label: "Bagaço de Cana (50% umidade, editável)",
      pciKwhKg: 2.13,
      defaultMass: 1500,
      defaultUnit: "t_mes",
      defaultCostBrlT: 90
    },
    cavaco: {
      label: "Cavaco de Eucalipto (30% umidade, editável)",
      pciKwhKg: 3.10,
      defaultMass: 600,
      defaultUnit: "t_mes",
      defaultCostBrlT: 220
    },
    casca_arroz: {
      label: "Casca de Arroz (12% umidade, editável)",
      pciKwhKg: 3.70,
      defaultMass: 400,
      defaultUnit: "t_mes",
      defaultCostBrlT: 140
    },
    pellets: {
      label: "Pellets de Madeira Certificados (editável)",
      pciKwhKg: 4.80,
      defaultMass: 250,
      defaultUnit: "t_mes",
      defaultCostBrlT: 680
    }
  };

  const SOLID_BIOMASS_FOSSIL_PROFILES = {
    bpf: {
      label: "Óleo Combustível BPF (caldeira)",
      unit: "kg",
      pciKwhPerUnit: 11.1,
      boilerEff: 0.85,
      co2KgPerUnit: 3.15,
      defaultPriceBrl: 4.80
    },
    gn: {
      label: "Gás Natural Industrial (caldeira)",
      unit: "m³",
      pciKwhPerUnit: 9.4,
      boilerEff: 0.88,
      co2KgPerUnit: 2.02,
      defaultPriceBrl: 3.90
    }
  };

  function calculateSolidBiomassCogen(input) {
    const raw = input && typeof input === "object" ? input : {};
    const parseOptNum = (val, fallback) => {
      if (val === undefined || val === "") return fallback;
      if (val === null || typeof val === "boolean") return NaN;
      return Number(val);
    };

    const biomassType =
      raw.biomassType === undefined || raw.biomassType === ""
        ? "bagaco"
        : String(raw.biomassType).trim();
    const preset = SOLID_BIOMASS_PRESETS[biomassType];
    if (!preset) {
      return {
        ok: false,
        error: "Tipo de biomassa inválido. Utilize bagaco, cavaco, casca_arroz ou pellets."
      };
    }

    const fossilFuel =
      raw.fossilFuel === undefined || raw.fossilFuel === ""
        ? "bpf"
        : String(raw.fossilFuel).trim();
    const fossil = SOLID_BIOMASS_FOSSIL_PROFILES[fossilFuel];
    if (!fossil) {
      return {
        ok: false,
        error: "Combustível fóssil substituído inválido. Utilize bpf ou gn."
      };
    }

    const massUnit =
      raw.massUnit === undefined || raw.massUnit === ""
        ? preset.defaultUnit
        : String(raw.massUnit).trim();
    if (massUnit !== "t_mes" && massUnit !== "t_ano") {
      return {
        ok: false,
        error: "Unidade de massa inválida. Utilize t_mes (t/mês) ou t_ano (t/ano)."
      };
    }

    const pciKwhKg = parseOptNum(raw.pciKwhKg, preset.pciKwhKg);
    if (!Number.isFinite(pciKwhKg) || pciKwhKg < 1.0 || pciKwhKg > 6.5) {
      return {
        ok: false,
        error: "PCI da biomassa deve estar entre 1,0 e 6,5 kWh/kg."
      };
    }

    const massValue = parseOptNum(raw.massValue, preset.defaultMass);
    if (!Number.isFinite(massValue) || massValue <= 0 || massValue > 10000000) {
      return {
        ok: false,
        error: "Massa disponível deve ser maior que 0 e no máximo 10.000.000 t."
      };
    }

    const opHoursYear = parseOptNum(raw.opHoursYear, 6000);
    if (!Number.isFinite(opHoursYear) || opHoursYear < 500 || opHoursYear > 8760) {
      return {
        ok: false,
        error: "Horas de operação/ano devem estar entre 500 e 8.760 h/ano."
      };
    }

    const elecEffPct = parseOptNum(raw.elecEffPct, 24);
    if (!Number.isFinite(elecEffPct) || elecEffPct < 0 || elecEffPct > 40) {
      return {
        ok: false,
        error: "Eficiência elétrica Rankine deve estar entre 0% e 40%."
      };
    }

    const thermalEffPct = parseOptNum(raw.thermalEffPct, 56);
    if (!Number.isFinite(thermalEffPct) || thermalEffPct < 0 || thermalEffPct > 85) {
      return {
        ok: false,
        error: "Eficiência térmica útil deve estar entre 0% e 85%."
      };
    }

    const totalCogenEffPct = elecEffPct + thermalEffPct;
    if (!Number.isFinite(totalCogenEffPct) || totalCogenEffPct <= 0) {
      return {
        ok: false,
        error: "A soma das eficiências (η_elétrica + η_térmica_útil) deve ser maior que 0%."
      };
    }
    if (totalCogenEffPct > 90) {
      return {
        ok: false,
        error:
          "Trava termodinâmica violada: η_elétrica + η_térmica_útil (" +
          totalCogenEffPct.toFixed(1) +
          "%) não pode exceder 90% (limite físico de cogeração)."
      };
    }

    const fossilPriceBrl = parseOptNum(raw.fossilPriceBrl, fossil.defaultPriceBrl);
    if (!Number.isFinite(fossilPriceBrl) || fossilPriceBrl <= 0) {
      return {
        ok: false,
        error: "Preço do combustível fóssil substituído deve ser maior que zero."
      };
    }

    const elecTariffBrlKwh = parseOptNum(raw.elecTariffBrlKwh, 0.62);
    if (!Number.isFinite(elecTariffBrlKwh) || elecTariffBrlKwh <= 0) {
      return {
        ok: false,
        error: "Tarifa de energia elétrica (R$/kWh) deve ser maior que zero."
      };
    }

    const biomassCostBrlT = parseOptNum(raw.biomassCostBrlT, preset.defaultCostBrlT);
    if (!Number.isFinite(biomassCostBrlT) || biomassCostBrlT < 0) {
      return {
        ok: false,
        error: "Custo da biomassa (R$/t) deve ser maior ou igual a zero."
      };
    }

    const massTonYear = massUnit === "t_mes" ? massValue * 12 : massValue;
    const massKgYear = massTonYear * 1000;
    const primaryEnergyMwhYear = (massKgYear * pciKwhKg) / 1000;

    const elecMwhYear = primaryEnergyMwhYear * (elecEffPct / 100);
    const elecKwhYear = elecMwhYear * 1000;
    const powerKw = elecKwhYear / opHoursYear;
    const powerMw = powerKw / 1000;

    const heatMwhYear = primaryEnergyMwhYear * (thermalEffPct / 100);
    const heatKwhYear = heatMwhYear * 1000;

    const fossilSavedUnitsYear = heatKwhYear / (fossil.pciKwhPerUnit * fossil.boilerEff);
    const heatSavingsYearBrl = fossilSavedUnitsYear * fossilPriceBrl;
    const elecSavingsYearBrl = elecKwhYear * elecTariffBrlKwh;
    const grossSavingsYearBrl = elecSavingsYearBrl + heatSavingsYearBrl;
    const biomassAnnualCostBrl = massTonYear * biomassCostBrlT;
    const netSavingsYearBrl = grossSavingsYearBrl - biomassAnnualCostBrl;

    const gridFactorTco2Mwh =
      typeof window !== "undefined" &&
      window.RenewHubBenchmarks &&
      typeof window.RenewHubBenchmarks.getBrazilCo2Factor === "function"
        ? window.RenewHubBenchmarks.getBrazilCo2Factor("avoided")
        : 0.2870;

    const avoidedTco2ElecYear = elecMwhYear * gridFactorTco2Mwh;
    const avoidedTco2HeatYear = (fossilSavedUnitsYear * fossil.co2KgPerUnit) / 1000;
    const avoidedTco2TotalYear = avoidedTco2ElecYear + avoidedTco2HeatYear;

    const sustainabilityNote =
      "Nota de sustentabilidade (EPE BEN / IPCC): a neutralidade de carbono biogênico da biomassa sólida (emissões líquidas evitadas de " +
      avoidedTco2TotalYear.toFixed(1) +
      " tCO₂/ano) aplica-se apenas a resíduos agroindustriais ou madeira de florestas plantadas/manejo sustentável certificado (FSC/CERFLOR), sem conversão de vegetação nativa.";

    return {
      ok: true,
      inputs: {
        biomassType,
        biomassLabel: preset.label,
        pciKwhKg,
        massValue,
        massUnit,
        massTonYear,
        opHoursYear,
        elecEffPct,
        thermalEffPct,
        totalCogenEffPct,
        fossilFuel,
        fossilLabel: fossil.label,
        fossilUnit: fossil.unit,
        fossilPriceBrl,
        elecTariffBrlKwh,
        biomassCostBrlT
      },
      massTonYear,
      massKgYear,
      primaryEnergyMwhYear,
      elecMwhYear,
      elecKwhYear,
      powerKw,
      powerMw,
      heatMwhYear,
      heatKwhYear,
      totalCogenEffPct,
      fossilSavedUnitsYear,
      heatSavingsYearBrl,
      elecSavingsYearBrl,
      grossSavingsYearBrl,
      biomassAnnualCostBrl,
      netSavingsYearBrl,
      gridFactorTco2Mwh,
      avoidedTco2ElecYear,
      avoidedTco2HeatYear,
      avoidedTco2TotalYear,
      sustainabilityNote
    };
  }

  function initSolidBiomassCogenCalculator() {
    const root = document.querySelector("[data-biomass-cogen-calc]");
    if (!root) return;

    const form = root.querySelector("#biomass-cogen-form");
    const biomassSelect = root.querySelector("#biomass-type");
    const pciInput = root.querySelector("#biomass-pci");
    const massInput = root.querySelector("#biomass-mass");
    const unitSelect = root.querySelector("#biomass-unit");
    const hoursInput = root.querySelector("#biomass-hours");
    const elecEffInput = root.querySelector("#biomass-elec-eff");
    const thermalEffInput = root.querySelector("#biomass-thermal-eff");
    const fossilSelect = root.querySelector("#biomass-fossil");
    const fossilPriceLabel = root.querySelector("[data-biomass-fossil-price-label]");
    const fossilPriceInput = root.querySelector("#biomass-fossil-price");
    const elecTariffInput = root.querySelector("#biomass-elec-tariff");
    const biomassCostInput = root.querySelector("#biomass-cost");

    const statusEl = root.querySelector("[data-biomass-status]");
    const alertEl = root.querySelector("[data-biomass-alert]");
    const kpiPower = root.querySelector("[data-biomass-kpi-power]");
    const kpiPowerSub = root.querySelector("[data-biomass-kpi-power-sub]");
    const kpiHeat = root.querySelector("[data-biomass-kpi-heat]");
    const kpiHeatSub = root.querySelector("[data-biomass-kpi-heat-sub]");
    const kpiSavings = root.querySelector("[data-biomass-kpi-savings]");
    const kpiSavingsSub = root.querySelector("[data-biomass-kpi-savings-sub]");
    const kpiCo2 = root.querySelector("[data-biomass-kpi-co2]");
    const kpiCo2Sub = root.querySelector("[data-biomass-kpi-co2-sub]");
    const tbodyEl = root.querySelector("[data-biomass-tbody]");
    const noteEl = root.querySelector("[data-biomass-note]");

    function setAlert(msg, show) {
      if (!alertEl) return;
      alertEl.textContent = msg || "";
      if (show) alertEl.classList.remove("hidden");
      else alertEl.classList.add("hidden");
    }

    function updateFossilDefaults(applyPrice) {
      const key = fossilSelect ? fossilSelect.value : "bpf";
      const profile = SOLID_BIOMASS_FOSSIL_PROFILES[key] || SOLID_BIOMASS_FOSSIL_PROFILES.bpf;
      if (fossilPriceLabel) {
        fossilPriceLabel.textContent = "Preço do Combustível Fóssil (R$/" + profile.unit + ")";
      }
      if (applyPrice && fossilPriceInput) {
        fossilPriceInput.value = String(profile.defaultPriceBrl);
      }
    }

    function applyBiomassDefaults() {
      const key = biomassSelect ? biomassSelect.value : "bagaco";
      const preset = SOLID_BIOMASS_PRESETS[key] || SOLID_BIOMASS_PRESETS.bagaco;
      if (pciInput) pciInput.value = String(preset.pciKwhKg);
      if (massInput) massInput.value = String(preset.defaultMass);
      if (unitSelect) unitSelect.value = preset.defaultUnit;
      if (biomassCostInput) biomassCostInput.value = String(preset.defaultCostBrlT);
    }

    function render() {
      const res = calculateSolidBiomassCogen({
        biomassType: biomassSelect ? biomassSelect.value : "bagaco",
        pciKwhKg: pciInput ? pciInput.value : 2.13,
        massValue: massInput ? massInput.value : 1500,
        massUnit: unitSelect ? unitSelect.value : "t_mes",
        opHoursYear: hoursInput ? hoursInput.value : 6000,
        elecEffPct: elecEffInput ? elecEffInput.value : 24,
        thermalEffPct: thermalEffInput ? thermalEffInput.value : 56,
        fossilFuel: fossilSelect ? fossilSelect.value : "bpf",
        fossilPriceBrl: fossilPriceInput ? fossilPriceInput.value : 4.80,
        elecTariffBrlKwh: elecTariffInput ? elecTariffInput.value : 0.62,
        biomassCostBrlT: biomassCostInput ? biomassCostInput.value : 90
      });

      if (!res.ok) {
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-err";
        }
        setAlert(res.error, true);
        if (kpiPower) kpiPower.textContent = "—";
        if (kpiPowerSub) kpiPowerSub.textContent = "";
        if (kpiHeat) kpiHeat.textContent = "—";
        if (kpiHeatSub) kpiHeatSub.textContent = "";
        if (kpiSavings) kpiSavings.textContent = "—";
        if (kpiSavingsSub) kpiSavingsSub.textContent = "";
        if (kpiCo2) kpiCo2.textContent = "—";
        if (kpiCo2Sub) kpiCo2Sub.textContent = "";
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

      if (statusEl) {
        statusEl.textContent =
          "Cogeração válida · η total " +
          fmtNumBr(res.totalCogenEffPct, 1) +
          "% · " +
          fmtNumBr(res.powerKw, 0) +
          " kW";
        statusEl.className = "calc-status-badge calc-status-ok";
      }
      setAlert("", false);

      if (kpiPower) {
        kpiPower.textContent = fmtNumBr(res.powerKw, 1) + " kW";
      }
      if (kpiPowerSub) {
        kpiPowerSub.textContent =
          fmtNumBr(res.elecMwhYear, 1) +
          " MWh_e/ano (" +
          fmtNumBr(res.powerMw, 2) +
          " MW · " +
          fmtNumBr(res.inputs.opHoursYear, 0) +
          " h/ano)";
      }

      if (kpiHeat) {
        kpiHeat.textContent = fmtNumBr(res.heatMwhYear, 1) + " MWh_t/ano";
      }
      if (kpiHeatSub) {
        kpiHeatSub.textContent =
          "η_t " +
          fmtNumBr(res.inputs.thermalEffPct, 1) +
          "% · η total " +
          fmtNumBr(res.totalCogenEffPct, 1) +
          "% (≤ 90%)";
      }

      if (kpiSavings) {
        kpiSavings.textContent = fmtBrl(res.netSavingsYearBrl) + "/ano";
      }
      if (kpiSavingsSub) {
        kpiSavingsSub.textContent =
          "Bruta " +
          fmtBrl(res.grossSavingsYearBrl) +
          " − Biomassa " +
          fmtBrl(res.biomassAnnualCostBrl);
      }

      if (kpiCo2) {
        kpiCo2.textContent = fmtNumBr(res.avoidedTco2TotalYear, 1) + " tCO₂/ano";
      }
      if (kpiCo2Sub) {
        kpiCo2Sub.textContent =
          "SIN: " +
          fmtNumBr(res.avoidedTco2ElecYear, 1) +
          " + Fóssil: " +
          fmtNumBr(res.avoidedTco2HeatYear, 1) +
          " tCO₂";
      }

      if (noteEl) {
        noteEl.textContent = res.sustainabilityNote;
      }

      if (tbodyEl) {
        tbodyEl.textContent = "";
        const rows = [
          [
            "Biomassa & Energia Primária",
            fmtNumBr(res.primaryEnergyMwhYear, 1) + " MWh/ano",
            fmtNumBr(res.massTonYear, 0) +
              " t/ano × PCI " +
              fmtNumBr(res.inputs.pciKwhKg, 2) +
              " kWh/kg (" +
              res.inputs.biomassLabel +
              ")"
          ],
          [
            "Geração Elétrica (Ciclo Rankine)",
            fmtNumBr(res.elecMwhYear, 1) + " MWh_e/ano (" + fmtNumBr(res.powerKw, 1) + " kW)",
            "η_elétrica " +
              fmtNumBr(res.inputs.elecEffPct, 1) +
              "% em " +
              fmtNumBr(res.inputs.opHoursYear, 0) +
              " h/ano · economia " +
              fmtBrl(res.elecSavingsYearBrl) +
              "/ano"
          ],
          [
            "Calor Útil Industrial (Vapor / Processo)",
            fmtNumBr(res.heatMwhYear, 1) + " MWh_t/ano",
            "η_térmica " +
              fmtNumBr(res.inputs.thermalEffPct, 1) +
              "% · η global " +
              fmtNumBr(res.totalCogenEffPct, 1) +
              "% (trava ≤ 90%)"
          ],
          [
            "Combustível Fóssil Substituído",
            fmtNumBr(res.fossilSavedUnitsYear, 0) + " " + res.inputs.fossilUnit + "/ano",
            res.inputs.fossilLabel +
              " · economia térmica " +
              fmtBrl(res.heatSavingsYearBrl) +
              "/ano"
          ],
          [
            "Balanço Financeiro Anual",
            fmtBrl(res.netSavingsYearBrl) + "/ano",
            "Bruta " +
              fmtBrl(res.grossSavingsYearBrl) +
              "/ano − Custo biomassa " +
              fmtBrl(res.biomassAnnualCostBrl) +
              "/ano (" +
              fmtBrl(res.inputs.biomassCostBrlT) +
              "/t)"
          ],
          [
            "Emissões Evitadas — Eletricidade (SIN)",
            fmtNumBr(res.avoidedTco2ElecYear, 1) + " tCO₂/ano",
            "Fator SIN evitado: " + fmtNumBr(res.gridFactorTco2Mwh, 4) + " tCO₂/MWh (benchmarks.js)"
          ],
          [
            "Emissões Evitadas — Calor Fóssil",
            fmtNumBr(res.avoidedTco2HeatYear, 1) + " tCO₂/ano",
            "Substituição de " + res.inputs.fossilLabel + " · Total: " + fmtNumBr(res.avoidedTco2TotalYear, 1) + " tCO₂/ano"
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

    if (biomassSelect) {
      biomassSelect.addEventListener("change", () => {
        applyBiomassDefaults();
        render();
      });
    }

    if (fossilSelect) {
      fossilSelect.addEventListener("change", () => {
        updateFossilDefaults(true);
        render();
      });
    }

    if (form) {
      form.addEventListener("input", render);
      form.addEventListener("change", render);
    }

    root.querySelectorAll("[data-biomass-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = (btn.getAttribute("data-biomass-preset") || "").split(",");
        if (parts.length < 9) return;
        if (biomassSelect) biomassSelect.value = parts[0];
        if (pciInput) pciInput.value = parts[1];
        if (massInput) massInput.value = parts[2];
        if (unitSelect) unitSelect.value = parts[3];
        if (hoursInput) hoursInput.value = parts[4];
        if (elecEffInput) elecEffInput.value = parts[5];
        if (thermalEffInput) thermalEffInput.value = parts[6];
        if (fossilSelect) fossilSelect.value = parts[7];
        if (biomassCostInput) biomassCostInput.value = parts[8];
        updateFossilDefaults(true);
        render();
      });
    });

    updateFossilDefaults(false);
    render();
  }


  /* ==========================================================================
   * Rodada 17: Calculadora de Iluminação Pública & Condominial Solar Off-Grid
   * (Postes LED + LiFePO4 — ABNT NBR 5101 / IEC 62124)
   * ========================================================================== */
  function calculateSolarStreetLighting(opts) {
    const raw = opts && typeof opts === "object" ? opts : {};
    function readNum(key, fallback) {
      if (!Object.prototype.hasOwnProperty.call(raw, key) || raw[key] === undefined) {
        return fallback;
      }
      if (raw[key] === null || raw[key] === "" || typeof raw[key] === "boolean") {
        return NaN;
      }
      return Number(raw[key]);
    }

    const inputMode = raw.inputMode === undefined ? "road" : raw.inputMode;
    if (inputMode !== "road" && inputMode !== "poles") {
      return { error: "Modo de entrada inválido. Utilize 'road' (extensão da via) ou 'poles' (nº de postes)." };
    }

    const roadLengthM = readNum("roadLengthM", 1000);
    const spacingM = readNum("spacingM", 30);
    const poleCount = readNum("poleCount", 35);
    const ledPowerW = readNum("ledPowerW", 60);
    const nightHours = readNum("nightHours", 12);
    const fullPowerHours = readNum("fullPowerHours", 6);
    const dimmedPowerPct = readNum("dimmedPowerPct", 50);
    const autonomyDays = readNum("autonomyDays", 3);
    const hsp = readNum("hsp", 5.0);
    const batteryVoltageV = readNum("batteryVoltageV", 12.8);
    const dodPct = readNum("dodPct", 85);
    const systemEffPct = readNum("systemEffPct", 88);

    const solarPoleCapexBrl = readNum("solarPoleCapexBrl", 4800);
    const solarOpexAnnualPerPoleBrl = readNum("solarOpexAnnualPerPoleBrl", 120);
    const gridPoleCapexBrl = readNum("gridPoleCapexBrl", 2600);
    const trenchCablePerMeterBrl = readNum("trenchCablePerMeterBrl", 140);
    const tariffBrlKwh = readNum("tariffBrlKwh", 0.72);
    const gridOpexAnnualPerPoleBrl = readNum("gridOpexAnnualPerPoleBrl", 110);

    if (!Number.isFinite(spacingM) || spacingM < 10 || spacingM > 60) {
      return { error: "O espaçamento entre postes deve estar entre 10 m e 60 m (ABNT NBR 5101)." };
    }
    if (inputMode === "road") {
      if (!Number.isFinite(roadLengthM) || roadLengthM <= 0) {
        return { error: "A extensão da via (m) deve ser um número positivo maior que zero." };
      }
    } else {
      if (!Number.isFinite(poleCount) || !Number.isInteger(poleCount) || poleCount < 1) {
        return { error: "O número de postes deve ser um inteiro maior ou igual a 1." };
      }
    }
    if (!Number.isFinite(ledPowerW) || ledPowerW <= 0 || ledPowerW > 1000) {
      return { error: "A potência da luminária LED deve ser maior que 0 W e no máximo 1.000 W." };
    }
    if (!Number.isFinite(nightHours) || nightHours < 10 || nightHours > 13) {
      return { error: "As horas de operação por noite devem estar entre 10 h e 13 h." };
    }
    if (!Number.isFinite(fullPowerHours) || fullPowerHours < 0 || fullPowerHours > nightHours) {
      return { error: "As horas em potência plena (100%) devem estar entre 0 h e o total de horas/noite." };
    }
    if (!Number.isFinite(dimmedPowerPct) || dimmedPowerPct < 10 || dimmedPowerPct > 100) {
      return { error: "O nível de dimerização pós-meia-noite deve estar entre 10% e 100%." };
    }
    if (!Number.isFinite(autonomyDays) || autonomyDays < 1 || autonomyDays > 5) {
      return { error: "A autonomia nublada deve estar entre 1 e 5 dias (IEC 62124)." };
    }
    if (!Number.isFinite(hsp) || hsp < 2.0 || hsp > 7.5) {
      return { error: "A irradiação solar (HSP) deve estar entre 2,0 e 7,5 kWh/m²·dia." };
    }
    if (!Number.isFinite(batteryVoltageV) || batteryVoltageV <= 0 || batteryVoltageV > 96) {
      return { error: "A tensão nominal do banco LiFePO4 deve ser maior que 0 V e até 96 V (ex.: 12,8 V ou 25,6 V)." };
    }
    if (!Number.isFinite(dodPct) || dodPct < 60 || dodPct > 90) {
      return { error: "A profundidade de descarga útil (DoD) LiFePO4 deve estar entre 60% e 90%." };
    }
    if (!Number.isFinite(systemEffPct) || systemEffPct < 70 || systemEffPct > 95) {
      return { error: "A eficiência global do controlador/sistema deve estar entre 70% e 95%." };
    }

    const costFields = [
      ["CAPEX por poste solar", solarPoleCapexBrl],
      ["OPEX anual por poste solar", solarOpexAnnualPerPoleBrl],
      ["CAPEX por poste convencional", gridPoleCapexBrl],
      ["Custo de vala/cabo por metro", trenchCablePerMeterBrl],
      ["Tarifa elétrica", tariffBrlKwh],
      ["OPEX anual por poste convencional", gridOpexAnnualPerPoleBrl]
    ];
    for (let i = 0; i < costFields.length; i += 1) {
      if (!Number.isFinite(costFields[i][1]) || costFields[i][1] < 0) {
        return { error: costFields[i][0] + " deve ser um valor numérico finito maior ou igual a zero." };
      }
    }

    const poles = inputMode === "road" ? Math.ceil(roadLengthM / spacingM) + 1 : poleCount;
    const effectiveRoadLengthM = inputMode === "road" ? roadLengthM : Math.max(0, poles - 1) * spacingM;
    const dimmedHours = nightHours - fullPowerHours;

    const dailyEnergyPerPoleWh =
      ledPowerW * fullPowerHours + ledPowerW * (dimmedPowerPct / 100) * dimmedHours;
    const avgPowerPerPoleW = dailyEnergyPerPoleWh / nightHours;

    const dod = dodPct / 100;
    const sysEff = systemEffPct / 100;

    const batteryUsefulWhPerPole = dailyEnergyPerPoleWh * autonomyDays;
    const batteryNominalWhPerPole = batteryUsefulWhPerPole / (dod * sysEff);
    const batteryNominalAhPerPole = batteryNominalWhPerPole / batteryVoltageV;

    const pvMinWpPerPole = (dailyEnergyPerPoleWh / sysEff) / hsp;
    const pvSuggestedWpPerPole = Math.ceil(pvMinWpPerPole / 10) * 10;

    const totalPvKwp = (pvMinWpPerPole * poles) / 1000;
    const totalPvSuggestedKwp = (pvSuggestedWpPerPole * poles) / 1000;
    const totalBatteryKwh = (batteryNominalWhPerPole * poles) / 1000;
    const annualEnergyKwh = (dailyEnergyPerPoleWh * poles * 365) / 1000;
    const annualEnergyMwh = annualEnergyKwh / 1000;

    const solarCapexTotalBrl = poles * solarPoleCapexBrl;
    const solarOpex10yBrl = poles * solarOpexAnnualPerPoleBrl * 10;
    const solarTco10yBrl = solarCapexTotalBrl + solarOpex10yBrl;

    const gridTrenchTotalBrl = effectiveRoadLengthM * trenchCablePerMeterBrl;
    const gridCapexTotalBrl = poles * gridPoleCapexBrl + gridTrenchTotalBrl;
    const gridEnergyAnnualBrl = annualEnergyKwh * tariffBrlKwh;
    const gridEnergy10yBrl = gridEnergyAnnualBrl * 10;
    const gridOpex10yBrl = poles * gridOpexAnnualPerPoleBrl * 10;
    const gridTco10yBrl = gridCapexTotalBrl + gridEnergy10yBrl + gridOpex10yBrl;

    const savings10yBrl = gridTco10yBrl - solarTco10yBrl;
    const annualOperatingSavingsBrl =
      gridEnergyAnnualBrl + poles * gridOpexAnnualPerPoleBrl - poles * solarOpexAnnualPerPoleBrl;
    const capexDeltaBrl = solarCapexTotalBrl - gridCapexTotalBrl;
    const solarCheaperUpfront = capexDeltaBrl <= 0;

    let paybackYears = null;
    if (solarCheaperUpfront) {
      paybackYears = 0;
    } else if (annualOperatingSavingsBrl > 0) {
      paybackYears = capexDeltaBrl / annualOperatingSavingsBrl;
    }

    let co2FactorAvoided = 0.2870;
    if (
      typeof window !== "undefined" &&
      window.RenewHubBenchmarks &&
      typeof window.RenewHubBenchmarks.getBrazilCo2Factor === "function"
    ) {
      const f = Number(window.RenewHubBenchmarks.getBrazilCo2Factor("avoided"));
      if (Number.isFinite(f) && f > 0) co2FactorAvoided = f;
    } else if (
      typeof window !== "undefined" &&
      window.RenewHubCatalog &&
      window.RenewHubCatalog.benchmarks &&
      typeof window.RenewHubCatalog.benchmarks.getBrazilCo2Factor === "function"
    ) {
      const f = Number(window.RenewHubCatalog.benchmarks.getBrazilCo2Factor("avoided"));
      if (Number.isFinite(f) && f > 0) co2FactorAvoided = f;
    }
    const co2AvoidedTonYr = annualEnergyMwh * co2FactorAvoided;

    const normativeNote =
      "Referências técnicas: ABNT NBR 5101 (requisitos de iluminância média e uniformidade por classe de via; estimativa de arranjo unilateral ao longo da via) e IEC 62124 (verificação de projeto de sistemas FV autônomos — DoD útil LiFePO4 " +
      dodPct.toFixed(0) +
      "% e eficiência de controlador/sistema " +
      systemEffPct.toFixed(0) +
      "% aplicados ao dimensionamento de bateria e módulo). Validar projeto luminotécnico (altura de montagem, fotometria IES e sombreamento) antes da aquisição.";

    return {
      inputMode,
      poles,
      effectiveRoadLengthM,
      spacingM,
      ledPowerW,
      nightHours,
      fullPowerHours,
      dimmedHours,
      dimmedPowerPct,
      autonomyDays,
      hsp,
      batteryVoltageV,
      dodPct,
      systemEffPct,
      dailyEnergyPerPoleWh,
      avgPowerPerPoleW,
      batteryUsefulWhPerPole,
      batteryNominalWhPerPole,
      batteryNominalAhPerPole,
      pvMinWpPerPole,
      pvSuggestedWpPerPole,
      totalPvKwp,
      totalPvSuggestedKwp,
      totalBatteryKwh,
      annualEnergyKwh,
      annualEnergyMwh,
      solarCapexTotalBrl,
      solarOpex10yBrl,
      solarTco10yBrl,
      gridTrenchTotalBrl,
      gridCapexTotalBrl,
      gridEnergyAnnualBrl,
      gridEnergy10yBrl,
      gridOpex10yBrl,
      gridTco10yBrl,
      savings10yBrl,
      annualOperatingSavingsBrl,
      capexDeltaBrl,
      solarCheaperUpfront,
      paybackYears,
      co2FactorAvoided,
      co2AvoidedTonYr,
      normativeNote
    };
  }

  function initSolarStreetLightingCalculator() {
    const root = document.getElementById("rh-street-lighting-calc");
    if (!root) return;
    const form = root.querySelector("#street-lighting-form");
    if (!form) return;

    const modeEl = form.querySelector("#sl-input-mode");
    const roadFieldEl = form.querySelector("[data-sl-road-field]");
    const polesFieldEl = form.querySelector("[data-sl-poles-field]");
    const roadInputEl = form.querySelector("#sl-road-length");
    const polesInputEl = form.querySelector("#sl-pole-count");
    const spacingInputEl = form.querySelector("#sl-spacing");
    const spacingLabelEl = form.querySelector("[data-sl-spacing-label]");
    const dimmingSummaryEl = form.querySelector("[data-sl-dimming-summary]");

    const statusEl = root.querySelector("[data-sl-status]");
    const alertEl = root.querySelector("[data-sl-alert]");
    const kpiPoles = root.querySelector("[data-sl-kpi-poles]");
    const kpiPolesSub = root.querySelector("[data-sl-kpi-poles-sub]");
    const kpiKit = root.querySelector("[data-sl-kpi-kit]");
    const kpiKitSub = root.querySelector("[data-sl-kpi-kit-sub]");
    const kpiTco = root.querySelector("[data-sl-kpi-tco]");
    const kpiTcoSub = root.querySelector("[data-sl-kpi-tco-sub]");
    const kpiCo2 = root.querySelector("[data-sl-kpi-co2]");
    const kpiCo2Sub = root.querySelector("[data-sl-kpi-co2-sub]");
    const tbodyEl = root.querySelector("[data-sl-tbody]");
    const noteEl = root.querySelector("[data-sl-note]");

    function syncModeVisibility() {
      const mode = modeEl ? modeEl.value : "road";
      const isRoad = mode === "road";
      if (roadFieldEl) roadFieldEl.classList.toggle("hidden", !isRoad);
      if (polesFieldEl) polesFieldEl.classList.toggle("hidden", isRoad);
      if (roadInputEl) roadInputEl.disabled = !isRoad;
      if (polesInputEl) polesInputEl.disabled = isRoad;
      if (spacingLabelEl) {
        spacingLabelEl.textContent = isRoad
          ? "Espaçamento entre Postes (10–60 m)"
          : "Espaçamento Médio p/ Ref. de Vala/Cabo (10–60 m)";
      }
    }

    function setAlert(msg) {
      if (!alertEl) return;
      if (msg) {
        alertEl.textContent = msg;
        alertEl.classList.remove("hidden");
      } else {
        alertEl.textContent = "";
        alertEl.classList.add("hidden");
      }
    }

    function update() {
      syncModeVisibility();
      const getVal = (id) => {
        const el = form.querySelector("#" + id);
        return el ? el.value : "";
      };

      const nightH = Number(getVal("sl-night-hours"));
      const fullH = Number(getVal("sl-full-hours"));
      const dimPct = Number(getVal("sl-dim-pct"));
      if (dimmingSummaryEl) {
        if (Number.isFinite(nightH) && Number.isFinite(fullH) && Number.isFinite(dimPct) && fullH >= 0 && fullH <= nightH) {
          const dimH = nightH - fullH;
          dimmingSummaryEl.textContent =
            "Regime noturno: " +
            fmtNumBr(fullH, 1) +
            " h a 100% + " +
            fmtNumBr(dimH, 1) +
            " h a " +
            fmtNumBr(dimPct, 0) +
            "% = " +
            fmtNumBr(nightH, 1) +
            " h/noite.";
        } else {
          dimmingSummaryEl.textContent = "Ajuste as horas em potência plena para não exceder as horas/noite.";
        }
      }

      const res = calculateSolarStreetLighting({
        inputMode: modeEl ? modeEl.value : "road",
        roadLengthM: getVal("sl-road-length"),
        spacingM: getVal("sl-spacing"),
        poleCount: getVal("sl-pole-count"),
        ledPowerW: getVal("sl-led-power"),
        nightHours: getVal("sl-night-hours"),
        fullPowerHours: getVal("sl-full-hours"),
        dimmedPowerPct: getVal("sl-dim-pct"),
        autonomyDays: getVal("sl-autonomy"),
        hsp: getVal("sl-hsp"),
        batteryVoltageV: getVal("sl-batt-v"),
        dodPct: getVal("sl-dod"),
        systemEffPct: getVal("sl-sys-eff"),
        solarPoleCapexBrl: getVal("sl-solar-capex"),
        solarOpexAnnualPerPoleBrl: getVal("sl-solar-opex"),
        gridPoleCapexBrl: getVal("sl-grid-capex"),
        trenchCablePerMeterBrl: getVal("sl-trench-m"),
        tariffBrlKwh: getVal("sl-tariff"),
        gridOpexAnnualPerPoleBrl: getVal("sl-grid-opex")
      });

      if (res.error) {
        setAlert(res.error);
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-warn";
        }
        [kpiPoles, kpiKit, kpiTco, kpiCo2].forEach((el) => { if (el) el.textContent = "—"; });
        [kpiPolesSub, kpiKitSub, kpiTcoSub, kpiCo2Sub, noteEl].forEach((el) => { if (el) el.textContent = ""; });
        if (tbodyEl) {
          tbodyEl.textContent = "";
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.scope = "row";
          th.textContent = "Corrija os parâmetros";
          const td = document.createElement("td");
          td.colSpan = 2;
          td.textContent = res.error;
          tr.appendChild(th);
          tr.appendChild(td);
          tbodyEl.appendChild(tr);
        }
        return;
      }

      setAlert("");
      if (statusEl) {
        const advantageous = res.savings10yBrl >= 0;
        statusEl.textContent = res.solarCheaperUpfront
          ? "Solar Off-Grid mais barato já no CAPEX"
          : advantageous
          ? "Solar Off-Grid vantajoso em 10 anos"
          : "Rede cabeada com menor TCO em 10 anos";
        statusEl.className = advantageous
          ? "calc-status-badge calc-status-ok"
          : "calc-status-badge calc-status-warn";
      }

      if (kpiPoles) kpiPoles.textContent = fmtNumBr(res.poles, 0) + " postes";
      if (kpiPolesSub) {
        kpiPolesSub.textContent =
          "Via ref.: " +
          fmtNumBr(res.effectiveRoadLengthM, 0) +
          " m (unilateral, " +
          fmtNumBr(res.spacingM, 0) +
          " m) · " +
          fmtNumBr(res.dailyEnergyPerPoleWh, 0) +
          " Wh/noite·poste";
      }

      if (kpiKit) {
        kpiKit.textContent =
          fmtNumBr(res.pvSuggestedWpPerPole, 0) +
          " Wp · " +
          fmtNumBr(res.batteryNominalAhPerPole, 1) +
          " Ah";
      }
      if (kpiKitSub) {
        kpiKitSub.textContent =
          "Mín. FV " +
          fmtNumBr(res.pvMinWpPerPole, 0) +
          " Wp · LiFePO4 " +
          fmtNumBr(res.batteryNominalWhPerPole, 0) +
          " Wh (" +
          fmtNumBr(res.batteryVoltageV, 1) +
          " V, " +
          fmtNumBr(res.autonomyDays, 1) +
          " d)";
      }

      if (kpiTco) {
        kpiTco.textContent =
          (res.savings10yBrl >= 0 ? "+" : "−") + fmtBrl(Math.abs(res.savings10yBrl));
      }
      if (kpiTcoSub) {
        const pbText = res.solarCheaperUpfront
          ? "CAPEX solar já menor (payback imediato)"
          : res.paybackYears !== null
          ? "Payback simples: " + fmtNumBr(res.paybackYears, 1) + " anos"
          : "Sem retorno no horizonte (OPEX/tarifa)";
        kpiTcoSub.textContent =
          (res.savings10yBrl >= 0 ? "Economia 10 anos vs. rede · " : "Sobrecusto 10 anos vs. rede · ") +
          pbText;
      }

      if (kpiCo2) kpiCo2.textContent = fmtNumBr(res.co2AvoidedTonYr, 2) + " tCO₂/ano";
      if (kpiCo2Sub) {
        kpiCo2Sub.textContent =
          fmtNumBr(res.annualEnergyMwh, 2) +
          " MWh/ano · Fator SIN " +
          fmtNumBr(res.co2FactorAvoided, 4) +
          " tCO₂/MWh";
      }

      if (noteEl) noteEl.textContent = res.normativeNote;

      if (tbodyEl) {
        tbodyEl.textContent = "";
        const rows = [
          [
            "Regime noturno & energia/poste",
            fmtNumBr(res.dailyEnergyPerPoleWh, 1) + " Wh/noite",
            fmtNumBr(res.fullPowerHours, 1) +
              " h a 100% + " +
              fmtNumBr(res.dimmedHours, 1) +
              " h a " +
              fmtNumBr(res.dimmedPowerPct, 0) +
              "% (média " +
              fmtNumBr(res.avgPowerPerPoleW, 1) +
              " W)"
          ],
          [
            "Módulo FV por poste (mín. / comercial)",
            fmtNumBr(res.pvMinWpPerPole, 1) + " / " + fmtNumBr(res.pvSuggestedWpPerPole, 0) + " Wp",
            "HSP " +
              fmtNumBr(res.hsp, 1) +
              " kWh/m²·d · η sist. " +
              fmtNumBr(res.systemEffPct, 0) +
              "% · Total parque: " +
              fmtNumBr(res.totalPvSuggestedKwp, 2) +
              " kWp"
          ],
          [
            "Bateria LiFePO4 por poste (útil / nominal)",
            fmtNumBr(res.batteryNominalWhPerPole, 0) + " Wh (" + fmtNumBr(res.batteryNominalAhPerPole, 1) + " Ah)",
            "Útil " +
              fmtNumBr(res.batteryUsefulWhPerPole, 0) +
              " Wh p/ " +
              fmtNumBr(res.autonomyDays, 1) +
              " d · DoD " +
              fmtNumBr(res.dodPct, 0) +
              "% · η " +
              fmtNumBr(res.systemEffPct, 0) +
              "% · Banco total: " +
              fmtNumBr(res.totalBatteryKwh, 2) +
              " kWh"
          ],
          [
            "Solar Off-Grid — CAPEX + OPEX 10 anos",
            fmtBrl(res.solarTco10yBrl),
            "CAPEX " +
              fmtBrl(res.solarCapexTotalBrl) +
              " + OPEX 10 anos " +
              fmtBrl(res.solarOpex10yBrl)
          ],
          [
            "Rede Cabeada — CAPEX (postes + vala/cabo)",
            fmtBrl(res.gridCapexTotalBrl),
            "Postes " +
              fmtBrl(res.gridCapexTotalBrl - res.gridTrenchTotalBrl) +
              " + Vala/cabo (" +
              fmtNumBr(res.effectiveRoadLengthM, 0) +
              " m) " +
              fmtBrl(res.gridTrenchTotalBrl)
          ],
          [
            "Rede Cabeada — TCO total 10 anos",
            fmtBrl(res.gridTco10yBrl),
            "CAPEX + Energia 10 anos (" +
              fmtBrl(res.gridEnergy10yBrl) +
              ") + OPEX 10 anos (" +
              fmtBrl(res.gridOpex10yBrl) +
              ")"
          ],
          [
            "Diferença TCO 10 anos & Emissões SIN",
            (res.savings10yBrl >= 0 ? "Economia " : "Sobrecusto ") + fmtBrl(Math.abs(res.savings10yBrl)),
            fmtNumBr(res.annualEnergyKwh, 0) +
              " kWh/ano · " +
              fmtNumBr(res.co2AvoidedTonYr, 2) +
              " tCO₂/ano evitadas (MCTI/SIRENE)"
          ]
        ];
        rows.forEach((row) => {
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.scope = "row";
          th.textContent = row[0];
          const tdVal = document.createElement("td");
          tdVal.className = "num";
          tdVal.textContent = row[1];
          const tdNote = document.createElement("td");
          tdNote.textContent = row[2];
          tr.appendChild(th);
          tr.appendChild(tdVal);
          tr.appendChild(tdNote);
          tbodyEl.appendChild(tr);
        });
      }
    }

    form.querySelectorAll("[data-sl-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = String(btn.getAttribute("data-sl-preset") || "").split(",");
        if (parts.length < 8) return;
        const setVal = (id, v) => {
          const el = form.querySelector("#" + id);
          if (el) el.value = v;
        };
        setVal("sl-input-mode", parts[0]);
        setVal("sl-road-length", parts[1]);
        setVal("sl-spacing", parts[2]);
        setVal("sl-led-power", parts[3]);
        setVal("sl-night-hours", parts[4]);
        setVal("sl-full-hours", parts[5]);
        setVal("sl-dim-pct", parts[6]);
        setVal("sl-autonomy", parts[7]);
        update();
      });
    });

    form.addEventListener("input", update);
    form.addEventListener("change", update);
    update();
  }


  /* ==========================================================================
   * CALCULADORA DE SPDA (DISTÂNCIA DE SEPARAÇÃO s — ABNT NBR 5419-3)
   * & RESISTÊNCIA DE ATERRAMENTO (FÓRMULA DE DWIGHT + ACOPLAMENTO MÚTUO)
   * ========================================================================== */
  function calculateSpdaAndGrounding(opts) {
    const raw = opts && typeof opts === "object" ? opts : {};
    function readNum(key, fallback) {
      if (!Object.prototype.hasOwnProperty.call(raw, key) || raw[key] === undefined) {
        return fallback;
      }
      if (raw[key] === null || raw[key] === "" || typeof raw[key] === "boolean") {
        return NaN;
      }
      return Number(raw[key]);
    }

    // Parte A — ABNT NBR 5419-3:2015, Seção 6.3 (Tabelas 10, 11 e 12)
    const kiTable = { I: 0.08, II: 0.06, III: 0.04, IV: 0.04 };
    const kmTable = { air: 1.0, solid: 0.5 };

    const spdaClassRaw =
      !Object.prototype.hasOwnProperty.call(raw, "spdaClass") || raw.spdaClass === undefined
        ? "III"
        : typeof raw.spdaClass === "string"
        ? raw.spdaClass.trim().toUpperCase()
        : "";
    if (!Object.prototype.hasOwnProperty.call(kiTable, spdaClassRaw)) {
      return { error: "Classe de SPDA inválida. Selecione I, II, III ou IV (ABNT NBR 5419-3, Tabela 10)." };
    }
    const spdaClass = spdaClassRaw;
    const ki = kiTable[spdaClass];

    const downConductors = readNum("downConductors", 4);
    if (!Number.isFinite(downConductors) || !Number.isInteger(downConductors) || downConductors < 1 || downConductors > 64) {
      return { error: "Número de descidas do SPDA deve ser inteiro entre 1 e 64." };
    }
    const kc = downConductors === 1 ? 1.0 : downConductors === 2 ? 0.66 : 0.44;

    const mediumRaw =
      !Object.prototype.hasOwnProperty.call(raw, "insulationMedium") || raw.insulationMedium === undefined
        ? "air"
        : typeof raw.insulationMedium === "string"
        ? raw.insulationMedium.trim().toLowerCase()
        : "";
    if (!Object.prototype.hasOwnProperty.call(kmTable, mediumRaw)) {
      return { error: "Meio de isolação inválido. Selecione 'air' (ar) ou 'solid' (concreto/tijolo/madeira — NBR 5419-3, Tabela 11)." };
    }
    const insulationMedium = mediumRaw;
    const km = kmTable[insulationMedium];

    const conductorLengthM = readNum("conductorLengthM", 12);
    if (!Number.isFinite(conductorLengthM) || conductorLengthM < 0.5 || conductorLengthM > 100) {
      return { error: "Comprimento l ao longo da descida/captor deve estar entre 0,5 e 100 m." };
    }

    const actualDistanceM = readNum("actualDistanceM", 0.6);
    if (!Number.isFinite(actualDistanceM) || actualDistanceM < 0 || actualDistanceM > 50) {
      return { error: "Distância física real d entre o arranjo FV e o SPDA deve estar entre 0 e 50 m." };
    }

    const separationDistanceM = ((ki * kc) / km) * conductorLengthM;
    const separationDistanceCm = separationDistanceM * 100;
    const isIsolated = actualDistanceM >= separationDistanceM;
    const marginM = actualDistanceM - separationDistanceM;
    const marginCm = marginM * 100;
    const spdaRecommendation = isIsolated
      ? "Isolamento elétrico atendido (d ≥ s): manter arranjo FV eletricamente isolado do SPDA e instalar DPS Tipo II (8/20 µs) no lado CC/CA conforme ABNT NBR 16690 / NBR 5419-4."
      : "Abaixo da distância de separação (d < s) — risco de centelhamento: executar equipotencialização direta ao SPDA (condutor Cu ≥ 16 mm²) e instalar DPS Tipo I (Classe I, 10/350 µs) nos condutores ativos CC/CA.";

    // Parte B — Resistência de Aterramento (Dwight 1936 + acoplamento mútuo em paralelo)
    const soilResistivityOhmM = readNum("soilResistivityOhmM", 150);
    if (!Number.isFinite(soilResistivityOhmM) || soilResistivityOhmM < 10 || soilResistivityOhmM > 10000) {
      return { error: "Resistividade do solo (ρ) deve estar entre 10 e 10.000 Ω·m." };
    }

    const rodLengthM = readNum("rodLengthM", 2.4);
    if (!Number.isFinite(rodLengthM) || rodLengthM < 1.5 || rodLengthM > 6.0) {
      return { error: "Comprimento da haste (L) deve estar entre 1,5 e 6,0 m (faixa válida da fórmula de Dwight)." };
    }

    const rodDiameterMm = readNum("rodDiameterMm", 16);
    if (!Number.isFinite(rodDiameterMm) || rodDiameterMm < 10 || rodDiameterMm > 50) {
      return { error: "Diâmetro da haste deve estar entre 10 e 50 mm." };
    }
    const rodRadiusM = (rodDiameterMm / 2) / 1000;

    const rodCount = readNum("rodCount", 3);
    if (!Number.isFinite(rodCount) || !Number.isInteger(rodCount) || rodCount < 1 || rodCount > 20) {
      return { error: "Número de hastes em paralelo deve ser inteiro entre 1 e 20." };
    }

    const defaultSpacingM = Math.min(50, 2 * rodLengthM);
    const rodSpacingM = readNum("rodSpacingM", defaultSpacingM);
    if (!Number.isFinite(rodSpacingM) || rodSpacingM < rodLengthM || rodSpacingM > 50) {
      return { error: "Espaçamento entre hastes (D) deve estar entre L (comprimento da haste) e 50 m." };
    }

    // Trava estrita do logaritmo de Dwight: ln(4L/a) - 1 > 0  <=>  4L/a > e
    const ratio4La = (4 * rodLengthM) / rodRadiusM;
    if (!Number.isFinite(ratio4La) || !(ratio4La > Math.E)) {
      return { error: "Razão geométrica 4L/a inválida para a fórmula de Dwight (requer 4L/a > e)." };
    }

    const singleRodOhm = (soilResistivityOhmM / (2 * Math.PI * rodLengthM)) * (Math.log(ratio4La) - 1);
    if (!Number.isFinite(singleRodOhm) || singleRodOhm <= 0) {
      return { error: "Cálculo da resistência de haste única fora da faixa válida." };
    }

    let parallelResistanceOhm = singleRodOhm;
    let idealParallelOhm = singleRodOhm;
    let mutualTermOhm = 0;
    let couplingFactor = 1;
    let efficiencyPct = 100;

    if (rodCount >= 2) {
      let harmonicSum = 0;
      for (let k = 1; k < rodCount; k++) {
        harmonicSum += (rodCount - k) / k;
      }
      mutualTermOhm = (soilResistivityOhmM / (2 * Math.PI * rodSpacingM)) * (2 / rodCount) * harmonicSum;
      const avgRodOhm = singleRodOhm + mutualTermOhm;
      parallelResistanceOhm = avgRodOhm / rodCount;
      idealParallelOhm = singleRodOhm / rodCount;
      couplingFactor = parallelResistanceOhm / idealParallelOhm;
      efficiencyPct = (idealParallelOhm / parallelResistanceOhm) * 100;
    }

    const recommendedMinSpacingM = 2 * rodLengthM;
    const spacingMeets2L = rodSpacingM >= recommendedMinSpacingM;
    const spacingNote =
      rodCount === 1
        ? "Haste única (n = 1): sem acoplamento mútuo. Ao adicionar hastes em paralelo, manter espaçamento mínimo D ≥ 2·L (" +
          recommendedMinSpacingM.toFixed(1).replace(".", ",") +
          " m) conforme ABNT NBR 5419 / IEEE 142."
        : spacingMeets2L
        ? "Espaçamento D ≥ 2·L atendido (" +
          rodSpacingM.toFixed(2).replace(".", ",") +
          " m ≥ " +
          recommendedMinSpacingM.toFixed(2).replace(".", ",") +
          " m): acoplamento mútuo controlado (fator " +
          couplingFactor.toFixed(2).replace(".", ",") +
          "×; eficiência " +
          efficiencyPct.toFixed(1).replace(".", ",") +
          "%)."
        : "Atenção: espaçamento D < 2·L (" +
          rodSpacingM.toFixed(2).replace(".", ",") +
          " m < " +
          recommendedMinSpacingM.toFixed(2).replace(".", ",") +
          " m) eleva o acoplamento mútuo entre hastes (fator " +
          couplingFactor.toFixed(2).replace(".", ",") +
          "×; eficiência " +
          efficiencyPct.toFixed(1).replace(".", ",") +
          "%). ABNT NBR 5419 e IEEE 142 recomendam D ≥ 2·L.";

    const meets10OhmRef = parallelResistanceOhm <= 10;
    const resistanceRefNote =
      "Referência prática ≤ 10 Ω " +
      (meets10OhmRef ? "atendida" : "não atingida") +
      " (" +
      parallelResistanceOhm.toFixed(2).replace(".", ",") +
      " Ω). Nota: a ABNT NBR 5419-3 prioriza a equipotencialização e a geometria do anel/malha de aterramento sobre um valor ôhmico fixo isolado.";

    const disclaimer =
      "Estimativa preliminar de referência. O projeto executivo de SPDA e aterramento exige ensaio de resistividade do solo pelo método de Wenner (ABNT NBR 7117) e projeto assinado por profissional habilitado com ART (CREA).";

    return {
      spdaClass,
      ki,
      downConductors,
      kc,
      insulationMedium,
      km,
      conductorLengthM,
      actualDistanceM,
      separationDistanceM,
      separationDistanceCm,
      isIsolated,
      marginM,
      marginCm,
      spdaRecommendation,
      soilResistivityOhmM,
      rodLengthM,
      rodDiameterMm,
      rodRadiusM,
      rodCount,
      rodSpacingM,
      ratio4La,
      singleRodOhm,
      idealParallelOhm,
      mutualTermOhm,
      parallelResistanceOhm,
      couplingFactor,
      efficiencyPct,
      recommendedMinSpacingM,
      spacingMeets2L,
      spacingNote,
      meets10OhmRef,
      resistanceRefNote,
      disclaimer
    };
  }

  function initSpdaGroundingCalculator() {
    const root = document.getElementById("rh-spda-grounding-calc");
    if (!root) return;
    const form = root.querySelector("#spda-grounding-form");
    if (!form) return;

    const statusEl = root.querySelector("[data-spda-status]");
    const spacingBadgeEl = root.querySelector("[data-spda-spacing-badge]");
    const alertEl = root.querySelector("[data-spda-alert]");
    const kpiS = root.querySelector("[data-spda-kpi-s]");
    const kpiSSub = root.querySelector("[data-spda-kpi-s-sub]");
    const kpiIso = root.querySelector("[data-spda-kpi-iso]");
    const kpiIsoSub = root.querySelector("[data-spda-kpi-iso-sub]");
    const kpiR1 = root.querySelector("[data-spda-kpi-r1]");
    const kpiR1Sub = root.querySelector("[data-spda-kpi-r1-sub]");
    const kpiRn = root.querySelector("[data-spda-kpi-rn]");
    const kpiRnSub = root.querySelector("[data-spda-kpi-rn-sub]");
    const tbodyEl = root.querySelector("[data-spda-tbody]");
    const recNoteEl = root.querySelector("[data-spda-rec-note]");
    const spacingNoteEl = root.querySelector("[data-spda-spacing-note]");
    const disclaimerEl = root.querySelector("[data-spda-disclaimer]");

    function setAlert(msg) {
      if (!alertEl) return;
      if (msg) {
        alertEl.textContent = msg;
        alertEl.classList.remove("hidden");
      } else {
        alertEl.textContent = "";
        alertEl.classList.add("hidden");
      }
    }

    function update() {
      const getVal = (id) => {
        const el = form.querySelector("#" + id);
        return el ? el.value : "";
      };

      const res = calculateSpdaAndGrounding({
        spdaClass: getVal("spda-class"),
        downConductors: getVal("spda-down-conductors"),
        insulationMedium: getVal("spda-medium"),
        conductorLengthM: getVal("spda-length-l"),
        actualDistanceM: getVal("spda-actual-d"),
        soilResistivityOhmM: getVal("spda-soil-rho"),
        rodLengthM: getVal("spda-rod-length"),
        rodDiameterMm: getVal("spda-rod-diam"),
        rodCount: getVal("spda-rod-count"),
        rodSpacingM: getVal("spda-rod-spacing")
      });

      if (res.error) {
        setAlert(res.error);
        if (statusEl) {
          statusEl.textContent = "Parâmetro inválido";
          statusEl.className = "calc-status-badge calc-status-warn";
        }
        if (spacingBadgeEl) {
          spacingBadgeEl.textContent = "D vs 2L: —";
          spacingBadgeEl.className = "calc-status-badge calc-status-warn";
        }
        [kpiS, kpiIso, kpiR1, kpiRn].forEach((el) => { if (el) el.textContent = "—"; });
        [kpiSSub, kpiIsoSub, kpiR1Sub, kpiRnSub, recNoteEl, spacingNoteEl].forEach((el) => { if (el) el.textContent = ""; });
        if (tbodyEl) {
          tbodyEl.textContent = "";
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.scope = "row";
          th.textContent = "Corrija os parâmetros";
          const td = document.createElement("td");
          td.colSpan = 2;
          td.textContent = res.error;
          tr.appendChild(th);
          tr.appendChild(td);
          tbodyEl.appendChild(tr);
        }
        return;
      }

      setAlert("");
      if (statusEl) {
        statusEl.textContent = res.isIsolated
          ? "d ≥ s · Isolamento OK (DPS Tipo II)"
          : "d < s · Equipotencializar + DPS Tipo I";
        statusEl.className = res.isIsolated
          ? "calc-status-badge calc-status-ok"
          : "calc-status-badge calc-status-warn";
      }

      if (spacingBadgeEl) {
        spacingBadgeEl.textContent =
          res.rodCount === 1
            ? "1 haste (sem acoplamento)"
            : res.spacingMeets2L
            ? "Espaçamento D ≥ 2L OK"
            : "Espaçamento D < 2L (alto acoplamento)";
        spacingBadgeEl.className =
          res.rodCount === 1 || res.spacingMeets2L
            ? "calc-status-badge calc-status-ok"
            : "calc-status-badge calc-status-warn";
      }

      if (kpiS) kpiS.textContent = fmtNumBr(res.separationDistanceM, 2) + " m (" + fmtNumBr(res.separationDistanceCm, 1) + " cm)";
      if (kpiSSub) {
        kpiSSub.textContent =
          "Classe " + res.spdaClass + " · kᵢ=" + fmtNumBr(res.ki, 2) + " · kᶜ=" + fmtNumBr(res.kc, 2) + " · kₘ=" + fmtNumBr(res.km, 1);
      }

      if (kpiIso) kpiIso.textContent = res.isIsolated ? "Isolado (d ≥ s)" : "Equipotencializar (d < s)";
      if (kpiIsoSub) {
        kpiIsoSub.textContent =
          "Real d=" +
          fmtNumBr(res.actualDistanceM, 2) +
          " m · Margem " +
          (res.marginM >= 0 ? "+" : "−") +
          fmtNumBr(Math.abs(res.marginCm), 1) +
          " cm";
      }

      if (kpiR1) kpiR1.textContent = fmtNumBr(res.singleRodOhm, 2) + " Ω";
      if (kpiR1Sub) {
        kpiR1Sub.textContent =
          "ρ=" + fmtNumBr(res.soilResistivityOhmM, 0) + " Ω·m · L=" + fmtNumBr(res.rodLengthM, 1) + " m · Ø " + fmtNumBr(res.rodDiameterMm, 0) + " mm";
      }

      if (kpiRn) kpiRn.textContent = fmtNumBr(res.parallelResistanceOhm, 2) + " Ω";
      if (kpiRnSub) {
        kpiRnSub.textContent =
          res.rodCount +
          (res.rodCount === 1 ? " haste" : " hastes em linha") +
          " · Acopl. " +
          fmtNumBr(res.couplingFactor, 2) +
          "× (η " +
          fmtNumBr(res.efficiencyPct, 1) +
          "%)";
      }

      if (recNoteEl) recNoteEl.textContent = res.spdaRecommendation;
      if (spacingNoteEl) spacingNoteEl.textContent = res.spacingNote;
      if (disclaimerEl) disclaimerEl.textContent = res.disclaimer;

      if (tbodyEl) {
        tbodyEl.textContent = "";
        const rows = [
          [
            "Fatores NBR 5419-3 (kᵢ, kᶜ, kₘ)",
            "kᵢ=" + fmtNumBr(res.ki, 2) + " · kᶜ=" + fmtNumBr(res.kc, 2) + " · kₘ=" + fmtNumBr(res.km, 1),
            "Classe " +
              res.spdaClass +
              " · " +
              res.downConductors +
              (res.downConductors === 1 ? " descida" : " descidas") +
              " · Meio: " +
              (res.insulationMedium === "air" ? "Ar (kₘ=1,0)" : "Sólido — concreto/tijolo/madeira (kₘ=0,5)")
          ],
          [
            "Distância de separação s vs. real d",
            fmtNumBr(res.separationDistanceM, 3) + " m vs. " + fmtNumBr(res.actualDistanceM, 2) + " m",
            "l = " +
              fmtNumBr(res.conductorLengthM, 1) +
              " m · " +
              (res.isIsolated ? "Atende d ≥ s → DPS Tipo II" : "Não atende d < s → Equipotencialização direta + DPS Tipo I")
          ],
          [
            "Haste única — Fórmula de Dwight (1936)",
            fmtNumBr(res.singleRodOhm, 2) + " Ω",
            "a = " +
              fmtNumBr(res.rodRadiusM * 1000, 1) +
              " mm (" +
              fmtNumBr(res.rodRadiusM, 4) +
              " m) · 4L/a = " +
              fmtNumBr(res.ratio4La, 0) +
              " (> e)"
          ],
          [
            "Hastes paralelas em linha (com acoplamento)",
            fmtNumBr(res.parallelResistanceOhm, 2) + " Ω",
            "Ideal R₁/n = " +
              fmtNumBr(res.idealParallelOhm, 2) +
              " Ω · Fator acopl. " +
              fmtNumBr(res.couplingFactor, 2) +
              "× · Eficiência " +
              fmtNumBr(res.efficiencyPct, 1) +
              "%"
          ],
          [
            "Espaçamento entre hastes (D vs. 2·L)",
            fmtNumBr(res.rodSpacingM, 2) + " m (mín. rec. " + fmtNumBr(res.recommendedMinSpacingM, 2) + " m)",
            res.rodCount === 1
              ? "Haste única (sem acoplamento mútuo)"
              : res.spacingMeets2L
              ? "Conforme D ≥ 2·L (ABNT NBR 5419 / IEEE 142)"
              : "Abaixo de 2·L — aumentar espaçamento reduz acoplamento"
          ],
          [
            "Referência prática (≤ 10 Ω)",
            res.meets10OhmRef ? "Atendida (≤ 10 Ω)" : "Acima de 10 Ω",
            res.resistanceRefNote
          ]
        ];

        rows.forEach((r) => {
          const tr = document.createElement("tr");
          const th = document.createElement("th");
          th.scope = "row";
          th.textContent = r[0];
          const tdVal = document.createElement("td");
          tdVal.className = "num";
          tdVal.textContent = r[1];
          const tdDet = document.createElement("td");
          tdDet.textContent = r[2];
          tr.appendChild(th);
          tr.appendChild(tdVal);
          tr.appendChild(tdDet);
          tbodyEl.appendChild(tr);
        });
      }
    }

    form.querySelectorAll("[data-spda-soil-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rhoVal = btn.getAttribute("data-spda-soil-preset");
        const rhoEl = form.querySelector("#spda-soil-rho");
        if (rhoEl && rhoVal) {
          rhoEl.value = rhoVal;
          update();
        }
      });
    });

    form.addEventListener("input", update);
    form.addEventListener("change", update);
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      update();
    });
    update();
  }

  /**
   * Calculadora determinística de Eletrificação Térmica:
   * Bomba de Calor (Heat Pump) + FV vs. Resistência Elétrica / GLP / Gás Natural (40–65 °C, ref. IEA/NREL).
   * Reusa computeWaterThermalDemandKwh, THERMAL_FUEL_DEFAULTS e resolveBrazilCo2AvoidedFactor.
   */
  const HEAT_PUMP_PV_PRESETS = Object.freeze({
    hotel: Object.freeze({
      label: "Hotel / Pousada (4.000 L/dia, ΔT 35 °C)",
      dailyVolumeLiters: 4000,
      deltaTC: 35,
      operatingDaysPerYear: 365,
      seasonalCop: 3.8,
      baselineSource: "glp",
      baselineEfficiencyPct: 82,
      heatPumpCapexBrl: 42000
    }),
    pool: Object.freeze({
      label: "Piscina Aquecida (15.000 L/dia eq., ΔT 10 °C)",
      dailyVolumeLiters: 15000,
      deltaTC: 10,
      operatingDaysPerYear: 300,
      seasonalCop: 4.8,
      baselineSource: "glp",
      baselineEfficiencyPct: 82,
      heatPumpCapexBrl: 36000
    }),
    industrial: Object.freeze({
      label: "Processo Industrial (6.000 L/dia, ΔT 40 °C)",
      dailyVolumeLiters: 6000,
      deltaTC: 40,
      operatingDaysPerYear: 312,
      seasonalCop: 3.4,
      baselineSource: "gn",
      baselineEfficiencyPct: 85,
      heatPumpCapexBrl: 65000
    })
  });

  function calculateHeatPumpPvElectrification(opts) {
    const src = opts && typeof opts === "object" ? opts : {};

    function parseStrictNum(val, fallback) {
      if (val === undefined) return fallback;
      if (val === null || val === "" || typeof val === "boolean") return NaN;
      const n = Number(val);
      return Number.isFinite(n) ? n : NaN;
    }

    const rawSource = src.baselineSource === undefined ? "glp" : src.baselineSource;
    if (typeof rawSource !== "string") {
      return { error: "Fonte base inválida. Use 'resistance', 'glp' ou 'gn'." };
    }
    const baselineSource = rawSource.toLowerCase().trim();
    if (baselineSource !== "resistance" && baselineSource !== "glp" && baselineSource !== "gn") {
      return { error: "Fonte base inválida. Use 'resistance', 'glp' ou 'gn'." };
    }

    const defaultEffBySource = {
      resistance: THERMAL_FUEL_DEFAULTS.resistance.efficiencyPct,
      glp: THERMAL_FUEL_DEFAULTS.glp.heatPumpBaselineEfficiencyPct,
      gn: THERMAL_FUEL_DEFAULTS.gn.heatPumpBaselineEfficiencyPct
    };

    const includePv = src.includePv === undefined ? true : Boolean(src.includePv);

    const dailyVolumeLiters = parseStrictNum(src.dailyVolumeLiters, 4000);
    const deltaTC = parseStrictNum(src.deltaTC, 35);
    const operatingDaysPerYear = parseStrictNum(src.operatingDaysPerYear, 365);
    const seasonalCop = parseStrictNum(src.seasonalCop, 3.8);
    const baselineEfficiencyPct = parseStrictNum(src.baselineEfficiencyPct, defaultEffBySource[baselineSource]);
    const electricityTariffBrlKwh = parseStrictNum(src.electricityTariffBrlKwh, 0.85);
    const glpPriceBrlKg = parseStrictNum(src.glpPriceBrlKg, THERMAL_FUEL_DEFAULTS.glp.heatPumpPriceBrlKg);
    const gnPriceBrlM3 = parseStrictNum(src.gnPriceBrlM3, THERMAL_FUEL_DEFAULTS.gn.heatPumpPriceBrlM3);
    const hsp = parseStrictNum(src.hsp, 5.0);
    const pvPr = parseStrictNum(src.pvPr, 0.78);
    const pvCoveragePct = parseStrictNum(src.pvCoveragePct, includePv ? 100 : 0);
    const heatPumpCapexBrl = parseStrictNum(src.heatPumpCapexBrl, 42000);
    const pvCapexPerKwpBrl = parseStrictNum(src.pvCapexPerKwpBrl, 3400);
    const annualOpexDeltaBrl = parseStrictNum(src.annualOpexDeltaBrl, 900);

    if (!Number.isFinite(dailyVolumeLiters) || dailyVolumeLiters <= 0 || dailyVolumeLiters > 1e6) {
      return { error: "Volume diário de água deve estar entre > 0 e 1.000.000 L/dia." };
    }
    if (!Number.isFinite(deltaTC) || deltaTC < 5 || deltaTC > 55) {
      return { error: "Diferença de temperatura (ΔT) deve estar entre 5 °C e 55 °C." };
    }
    if (!Number.isFinite(operatingDaysPerYear) || operatingDaysPerYear < 1 || operatingDaysPerYear > 365) {
      return { error: "Dias de operação por ano devem estar entre 1 e 365." };
    }
    if (!Number.isFinite(seasonalCop) || seasonalCop < 2.0 || seasonalCop > 6.0) {
      return { error: "COP sazonal da bomba de calor deve estar entre 2,0 e 6,0." };
    }
    if (!Number.isFinite(baselineEfficiencyPct) || baselineEfficiencyPct < 50 || baselineEfficiencyPct > 100) {
      return { error: "Eficiência do sistema atual (baseline) deve estar entre 50% e 100%." };
    }
    if (!Number.isFinite(electricityTariffBrlKwh) || electricityTariffBrlKwh <= 0) {
      return { error: "Tarifa de energia elétrica (R$/kWh) deve ser maior que zero." };
    }
    if (!Number.isFinite(glpPriceBrlKg) || glpPriceBrlKg <= 0) {
      return { error: "Preço do GLP (R$/kg) deve ser maior que zero." };
    }
    if (!Number.isFinite(gnPriceBrlM3) || gnPriceBrlM3 <= 0) {
      return { error: "Preço do Gás Natural (R$/m³) deve ser maior que zero." };
    }
    if (!Number.isFinite(hsp) || hsp < 2.0 || hsp > 7.5) {
      return { error: "Irradiação solar média (HSP) deve estar entre 2,0 e 7,5 kWh/m²·dia." };
    }
    if (!Number.isFinite(pvPr) || pvPr < 0.60 || pvPr > 0.90) {
      return { error: "Performance Ratio (PR) do sistema FV deve estar entre 0,60 e 0,90." };
    }
    if (!Number.isFinite(pvCoveragePct) || pvCoveragePct < 0 || pvCoveragePct > 100) {
      return { error: "Cobertura FV do consumo da bomba de calor deve estar entre 0% e 100%." };
    }
    if (!Number.isFinite(heatPumpCapexBrl) || heatPumpCapexBrl < 0) {
      return { error: "CAPEX da bomba de calor (R$) não pode ser negativo." };
    }
    if (!Number.isFinite(pvCapexPerKwpBrl) || pvCapexPerKwpBrl < 0) {
      return { error: "CAPEX fotovoltaico (R$/kWp) não pode ser negativo." };
    }
    if (!Number.isFinite(annualOpexDeltaBrl) || annualOpexDeltaBrl < 0) {
      return { error: "OPEX anual adicional (R$/ano) não pode ser negativo." };
    }

    // Demanda térmica via helper compartilhado (Q = m · 4,186 · ΔT / 3600)
    const dailyThermalKwh = computeWaterThermalDemandKwh(dailyVolumeLiters, deltaTC);
    const annualThermalKwh = dailyThermalKwh * operatingDaysPerYear;
    const annualThermalMwh = annualThermalKwh / 1000;

    // Consumo elétrico da bomba de calor (Q / COP)
    const dailyElectricHpKwh = dailyThermalKwh / seasonalCop;
    const annualElectricHpKwh = annualThermalKwh / seasonalCop;
    const annualElectricHpMwh = annualElectricHpKwh / 1000;

    // Acoplamento FV (quando habilitado e cobertura > 0%)
    const effectivePvCoveragePct = includePv ? pvCoveragePct : 0;
    let pvAnnualGenTargetKwh = 0;
    let pvDailyGenTargetKwh = 0;
    let pvSizeKwp = 0;
    let gridRemainingElectricKwh = annualElectricHpKwh;
    let pvCapexBrl = 0;

    if (includePv && effectivePvCoveragePct > 0) {
      pvAnnualGenTargetKwh = annualElectricHpKwh * (effectivePvCoveragePct / 100);
      pvDailyGenTargetKwh = pvAnnualGenTargetKwh / 365;
      pvSizeKwp = pvDailyGenTargetKwh / (hsp * pvPr);
      gridRemainingElectricKwh = annualElectricHpKwh - pvAnnualGenTargetKwh;
      pvCapexBrl = pvSizeKwp * pvCapexPerKwpBrl;
    }

    const totalCapexBrl = heatPumpCapexBrl + pvCapexBrl;
    const hpAnnualGridCostBrl = gridRemainingElectricKwh * electricityTariffBrlKwh;
    const hpAnnualTotalOpCostBrl = hpAnnualGridCostBrl + annualOpexDeltaBrl;

    // Fator de emissão SIN (kgCO2/kWh === tCO2/MWh) via helper compartilhado
    const sinCo2FactorTonPerMwh = resolveBrazilCo2AvoidedFactor();
    const hpGridCo2TonYr = (gridRemainingElectricKwh / 1000) * sinCo2FactorTonPerMwh;

    function evaluateBaseline(key) {
      const effPct = key === baselineSource ? baselineEfficiencyPct : defaultEffBySource[key];
      const eff = effPct / 100;
      let annualFuelQty = 0;
      let fuelUnit = "";
      let annualCostBrl = 0;
      let co2TonYr = 0;

      if (key === "resistance") {
        annualFuelQty = annualThermalKwh / eff;
        fuelUnit = "kWh/ano";
        annualCostBrl = annualFuelQty * electricityTariffBrlKwh;
        co2TonYr = (annualFuelQty / 1000) * sinCo2FactorTonPerMwh;
      } else if (key === "glp") {
        annualFuelQty = annualThermalKwh / (THERMAL_FUEL_DEFAULTS.glp.pciKwhPerKg * eff);
        fuelUnit = "kg/ano";
        annualCostBrl = annualFuelQty * glpPriceBrlKg;
        co2TonYr = (annualFuelQty * THERMAL_FUEL_DEFAULTS.glp.co2KgPerKg) / 1000;
      } else {
        annualFuelQty = annualThermalKwh / (THERMAL_FUEL_DEFAULTS.gn.pciKwhPerM3 * eff);
        fuelUnit = "m³/ano";
        annualCostBrl = annualFuelQty * gnPriceBrlM3;
        co2TonYr = (annualFuelQty * THERMAL_FUEL_DEFAULTS.gn.co2KgPerM3) / 1000;
      }

      const annualNetSavingsBrl = annualCostBrl - hpAnnualGridCostBrl - annualOpexDeltaBrl;
      const paybackYears =
        totalCapexBrl === 0
          ? 0
          : annualNetSavingsBrl > 0
            ? totalCapexBrl / annualNetSavingsBrl
            : null;
      const co2AvoidedTonYr = co2TonYr - hpGridCo2TonYr;

      return {
        source: key,
        label: THERMAL_FUEL_DEFAULTS[key].label,
        isSelected: key === baselineSource,
        efficiencyPct: effPct,
        annualFuelQty,
        fuelUnit,
        annualCostBrl,
        co2TonYr,
        annualNetSavingsBrl,
        paybackYears,
        co2AvoidedTonYr
      };
    }

    const comparisons = ["resistance", "glp", "gn"].map(evaluateBaseline);
    const selected = comparisons.find((c) => c.source === baselineSource);

    const technicalNote =
      "Ref. IEA Heat Pumps / NREL (eletrificação térmica 40–65 °C): o COP sazonal cai em temperaturas de entrega mais altas e ar ambiente mais frio. Recomenda-se reservatório térmico (boiler isolado) para concentrar a operação da bomba de calor na janela solar FV (autoconsumo direto) e reduzir demanda da rede.";

    return {
      ok: true,
      inputs: {
        dailyVolumeLiters,
        deltaTC,
        operatingDaysPerYear,
        seasonalCop,
        baselineSource,
        baselineEfficiencyPct,
        electricityTariffBrlKwh,
        glpPriceBrlKg,
        gnPriceBrlM3,
        includePv,
        hsp,
        pvPr,
        pvCoveragePct: effectivePvCoveragePct,
        heatPumpCapexBrl,
        pvCapexPerKwpBrl,
        annualOpexDeltaBrl
      },
      dailyThermalKwh,
      annualThermalKwh,
      annualThermalMwh,
      dailyElectricHpKwh,
      annualElectricHpKwh,
      annualElectricHpMwh,
      pvAnnualGenTargetKwh,
      pvDailyGenTargetKwh,
      pvSizeKwp,
      gridRemainingElectricKwh,
      heatPumpCapexBrl,
      pvCapexBrl,
      totalCapexBrl,
      hpAnnualGridCostBrl,
      annualOpexDeltaBrl,
      hpAnnualTotalOpCostBrl,
      sinCo2FactorTonPerMwh,
      hpGridCo2TonYr,
      baselineSource,
      baselineLabel: selected.label,
      baselineEfficiencyPct: selected.efficiencyPct,
      baselineAnnualFuelQty: selected.annualFuelQty,
      baselineFuelUnit: selected.fuelUnit,
      baselineAnnualCostBrl: selected.annualCostBrl,
      baselineCo2TonYr: selected.co2TonYr,
      annualNetSavingsBrl: selected.annualNetSavingsBrl,
      paybackYears: selected.paybackYears,
      co2AvoidedTonYr: selected.co2AvoidedTonYr,
      comparisons,
      technicalNote
    };
  }

  function initHeatPumpPvCalculator() {
    const root = document.getElementById("rh-heat-pump-calc");
    if (!root) return;
    const form = root.querySelector("#heat-pump-pv-form");
    if (!form) return;

    const statusEl = root.querySelector("[data-hp-status]");
    const pvBadgeEl = root.querySelector("[data-hp-pv-badge]");
    const alertEl = root.querySelector("[data-hp-alert]");
    const kpiThermal = root.querySelector("[data-hp-kpi-thermal]");
    const kpiThermalSub = root.querySelector("[data-hp-kpi-thermal-sub]");
    const kpiElec = root.querySelector("[data-hp-kpi-elec]");
    const kpiElecSub = root.querySelector("[data-hp-kpi-elec-sub]");
    const kpiSavings = root.querySelector("[data-hp-kpi-savings]");
    const kpiSavingsSub = root.querySelector("[data-hp-kpi-savings-sub]");
    const kpiCo2 = root.querySelector("[data-hp-kpi-co2]");
    const kpiCo2Sub = root.querySelector("[data-hp-kpi-co2-sub]");
    const tbodyEl = root.querySelector("[data-hp-tbody]");
    const techNoteEl = root.querySelector("[data-hp-tech-note]");

    const includePvInput = form.querySelector("#hp-include-pv");
    const baselineSelect = form.querySelector("#hp-baseline-source");
    const baselineEffInput = form.querySelector("#hp-baseline-eff");
    const pvFieldIds = ["hp-hsp", "hp-pv-pr", "hp-pv-coverage", "hp-pv-capex-kwp"];

    const fmtN = (n, d = 1) =>
      Number.isFinite(n)
        ? n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d })
        : "—";
    const fmtBrl = (n) =>
      Number.isFinite(n)
        ? n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })
        : "—";

    function setAlert(msg) {
      if (!alertEl) return;
      if (msg) {
        alertEl.textContent = msg;
        alertEl.classList.remove("hidden");
      } else {
        alertEl.textContent = "";
        alertEl.classList.add("hidden");
      }
    }

    function syncPvFieldsState() {
      const enabled = includePvInput ? Boolean(includePvInput.checked) : true;
      pvFieldIds.forEach((id) => {
        const el = form.querySelector("#" + id);
        if (el) el.disabled = !enabled;
      });
    }

    function update() {
      syncPvFieldsState();
      const getVal = (id) => {
        const el = form.querySelector("#" + id);
        return el ? el.value : "";
      };

      const includePv = includePvInput ? Boolean(includePvInput.checked) : true;
      const res = calculateHeatPumpPvElectrification({
        dailyVolumeLiters: getVal("hp-volume-l"),
        deltaTC: getVal("hp-delta-t"),
        operatingDaysPerYear: getVal("hp-days-yr"),
        seasonalCop: getVal("hp-cop"),
        baselineSource: getVal("hp-baseline-source"),
        baselineEfficiencyPct: getVal("hp-baseline-eff"),
        electricityTariffBrlKwh: getVal("hp-elec-tariff"),
        glpPriceBrlKg: getVal("hp-glp-price"),
        gnPriceBrlM3: getVal("hp-gn-price"),
        includePv,
        hsp: getVal("hp-hsp"),
        pvPr: getVal("hp-pv-pr"),
        pvCoveragePct: includePv ? getVal("hp-pv-coverage") : 0,
        heatPumpCapexBrl: getVal("hp-capex"),
        pvCapexPerKwpBrl: getVal("hp-pv-capex-kwp"),
        annualOpexDeltaBrl: getVal("hp-opex-delta")
      });

      if (res.error) {
        setAlert(res.error);
        if (statusEl) {
          statusEl.textContent = "Verifique os parâmetros";
          statusEl.className = "calc-status-badge calc-status-warn";
        }
        return;
      }

      setAlert("");
      if (statusEl) {
        const viable = res.annualNetSavingsBrl > 0;
        statusEl.textContent = viable
          ? "Viável vs. " + res.baselineLabel
          : "Economia negativa vs. " + res.baselineLabel;
        statusEl.className =
          "calc-status-badge " + (viable ? "calc-status-ok" : "calc-status-warn");
      }
      if (pvBadgeEl) {
        pvBadgeEl.textContent =
          res.pvSizeKwp > 0
            ? "FV acoplado: " + fmtN(res.pvSizeKwp, 2) + " kWp (" + fmtN(res.inputs.pvCoveragePct, 0) + "%)"
            : "Bomba de Calor via Rede (sem FV)";
        pvBadgeEl.className =
          "calc-status-badge " + (res.pvSizeKwp > 0 ? "calc-status-ok" : "calc-status-info");
      }

      if (kpiThermal) kpiThermal.textContent = fmtN(res.annualThermalMwh, 2) + " MWh_t/ano";
      if (kpiThermalSub) {
        kpiThermalSub.textContent =
          fmtN(res.dailyThermalKwh, 1) + " kWh_t/dia · " + fmtN(res.inputs.operatingDaysPerYear, 0) + " dias/ano";
      }

      if (kpiElec) kpiElec.textContent = fmtN(res.annualElectricHpMwh, 2) + " MWh_e/ano";
      if (kpiElecSub) {
        kpiElecSub.textContent =
          res.pvSizeKwp > 0
            ? "FV " + fmtN(res.pvSizeKwp, 2) + " kWp · CAPEX total " + fmtBrl(res.totalCapexBrl)
            : "Rede " + fmtN(res.gridRemainingElectricKwh, 0) + " kWh/ano · CAPEX " + fmtBrl(res.totalCapexBrl);
      }

      if (kpiSavings) kpiSavings.textContent = fmtBrl(res.annualNetSavingsBrl) + "/ano";
      if (kpiSavingsSub) {
        kpiSavingsSub.textContent =
          res.paybackYears === null
            ? "Sem payback simples (economia ≤ 0)"
            : "Payback simples: " + fmtN(res.paybackYears, 1) + " anos";
      }

      if (kpiCo2) {
        const sign = res.co2AvoidedTonYr > 0 ? "+" : "";
        kpiCo2.textContent = sign + fmtN(res.co2AvoidedTonYr, 2) + " tCO₂/ano";
      }
      if (kpiCo2Sub) {
        kpiCo2Sub.textContent =
          "vs. " + res.baselineLabel + " (SIN " + fmtN(res.sinCo2FactorTonPerMwh, 4) + " tCO₂/MWh)";
      }

      if (tbodyEl) {
        const hpLabel =
          res.pvSizeKwp > 0
            ? "Bomba de Calor (COP " + fmtN(res.inputs.seasonalCop, 1) + ") + FV " + fmtN(res.pvSizeKwp, 2) + " kWp"
            : "Bomba de Calor (COP " + fmtN(res.inputs.seasonalCop, 1) + ", Rede)";

        const rows = [
          "<tr>" +
            '<th scope="row">' + esc(hpLabel) + "</th>" +
            '<td class="num">' + esc(fmtN(res.annualElectricHpKwh, 0) + " kWh_e/ano") + "</td>" +
            '<td class="num">' + esc(fmtBrl(res.hpAnnualTotalOpCostBrl) + "/ano") + "</td>" +
            '<td class="num">' + esc("CAPEX " + fmtBrl(res.totalCapexBrl)) + "</td>" +
            '<td class="num">' + esc(fmtN(res.hpGridCo2TonYr, 2) + " tCO₂/ano") + "</td>" +
          "</tr>"
        ];

        res.comparisons.forEach((c) => {
          const tag = c.isSelected ? " (Base)" : "";
          const pbText = c.paybackYears === null ? "Sem payback" : fmtN(c.paybackYears, 1) + " anos";
          const savSign = c.annualNetSavingsBrl > 0 ? "+" : "";
          const co2Sign = c.co2AvoidedTonYr > 0 ? "+" : "";
          rows.push(
            "<tr>" +
              '<th scope="row">' + esc(c.label + " (η " + fmtN(c.efficiencyPct, 0) + "%)" + tag) + "</th>" +
              '<td class="num">' + esc(fmtN(c.annualFuelQty, 0) + " " + c.fuelUnit) + "</td>" +
              '<td class="num">' + esc(fmtBrl(c.annualCostBrl) + "/ano") + "</td>" +
              '<td class="num">' + esc(savSign + fmtBrl(c.annualNetSavingsBrl) + "/ano · " + pbText) + "</td>" +
              '<td class="num">' + esc(fmtN(c.co2TonYr, 2) + " t (" + co2Sign + fmtN(c.co2AvoidedTonYr, 2) + " evit.)") + "</td>" +
            "</tr>"
          );
        });
        tbodyEl.innerHTML = rows.join("");
      }

      if (techNoteEl) techNoteEl.textContent = res.technicalNote;
    }

    if (baselineSelect && baselineEffInput) {
      baselineSelect.addEventListener("change", () => {
        const srcKey = baselineSelect.value;
        const map = {
          resistance: THERMAL_FUEL_DEFAULTS.resistance.efficiencyPct,
          glp: THERMAL_FUEL_DEFAULTS.glp.heatPumpBaselineEfficiencyPct,
          gn: THERMAL_FUEL_DEFAULTS.gn.heatPumpBaselineEfficiencyPct
        };
        if (map[srcKey] !== undefined) {
          baselineEffInput.value = String(map[srcKey]);
        }
        update();
      });
    }

    root.querySelectorAll("[data-hp-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-hp-preset");
        const p = HEAT_PUMP_PV_PRESETS[key];
        if (!p) return;
        const setVal = (id, v) => {
          const el = form.querySelector("#" + id);
          if (el) el.value = String(v);
        };
        setVal("hp-volume-l", p.dailyVolumeLiters);
        setVal("hp-delta-t", p.deltaTC);
        setVal("hp-days-yr", p.operatingDaysPerYear);
        setVal("hp-cop", p.seasonalCop);
        setVal("hp-baseline-source", p.baselineSource);
        setVal("hp-baseline-eff", p.baselineEfficiencyPct);
        setVal("hp-capex", p.heatPumpCapexBrl);
        update();
      });
    });

    form.addEventListener("input", update);
    form.addEventListener("change", update);
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      update();
    });
    update();
  }


  /* =========================================================================
   * Rodada 20 — Calculadora de Retorno Energético (EPBT / EROI) & Pegada de
   * Carbono LCA (IEA PVPS Task 12 / NREL LCA Harmonization) para relatórios ESG
   * ========================================================================= */
  const PV_LCA_TECHNOLOGIES = Object.freeze({
    mono_si: Object.freeze({
      key: "mono_si",
      label: "Mono-Si PERC / TOPCon",
      embodiedElecKwhPerKwp: 1900,
      embodiedCo2KgPerKwp: 1450,
      defaultDegradationPctYr: 0.50
    }),
    bifacial_gg: Object.freeze({
      key: "bifacial_gg",
      label: "Bifacial Vidro-Vidro (N-Type)",
      embodiedElecKwhPerKwp: 2100,
      embodiedCo2KgPerKwp: 1550,
      defaultDegradationPctYr: 0.40
    }),
    cdte: Object.freeze({
      key: "cdte",
      label: "CdTe Filme Fino",
      embodiedElecKwhPerKwp: 1050,
      embodiedCo2KgPerKwp: 720,
      defaultDegradationPctYr: 0.50
    })
  });

  const PV_LCA_DISPLACED_MATRICES = Object.freeze({
    sin_avoided: Object.freeze({
      key: "sin_avoided",
      label: "SIN Brasil — Margem Evitada (MCTI/SIRENE 2025)",
      source: "MCTI / SIRENE 2025 (benchmarks.js · Margem de Operação)",
      resolveFactorTonPerMwh: () => resolveBrazilCo2AvoidedFactor()
    }),
    sin_inventory: Object.freeze({
      key: "sin_inventory",
      label: "SIN Brasil — Fator Médio Inventário (MCTI/SIRENE 2025)",
      source: "MCTI / SIRENE 2025 (benchmarks.js · Fator Médio Escopo 2)",
      resolveFactorTonPerMwh: () => resolveBrazilCo2Factor("inventory")
    }),
    diesel: Object.freeze({
      key: "diesel",
      label: "Gerador Diesel (Off-Grid)",
      source: "IPCC / EPE (geração estacionária a diesel)",
      resolveFactorTonPerMwh: () => 0.778
    }),
    natural_gas: Object.freeze({
      key: "natural_gas",
      label: "Termelétrica Gás Natural (CC)",
      source: "IPCC AR5/AR6 (ciclo combinado a gás natural)",
      resolveFactorTonPerMwh: () => 0.490
    }),
    coal: Object.freeze({
      key: "coal",
      label: "Termelétrica Carvão Mineral",
      source: "IPCC AR5/AR6 (geração termelétrica a carvão)",
      resolveFactorTonPerMwh: () => 0.820
    })
  });

  const PV_LCA_BENCHMARK_DISCLAIMER =
    "Benchmarks médios da literatura (IEA PVPS Task 12 / NREL LCA Harmonization, berço-ao-túmulo com BOS). Em relatórios ESG/EPD oficiais, valores reais variam conforme origem do silício/wafer, matriz elétrica da fábrica, transporte e logística de reciclagem.";

  function computeSinglePvLcaScenario(tech, powerKwp, annualYieldKwhPerKwp, lifetimeYears, degradationPctYr, displacedFactorTonPerMwh) {
    const d = degradationPctYr / 100;
    const effectiveFullYears = d === 0 ? lifetimeYears : (1 - Math.pow(1 - d, lifetimeYears)) / d;
    const firstYearGenKwh = powerKwp * annualYieldKwhPerKwp;
    const lifetimeGenKwh = firstYearGenKwh * effectiveFullYears;
    const lifetimeGenMwh = lifetimeGenKwh / 1000;
    const avgAnnualGenKwh = lifetimeGenKwh / lifetimeYears;
    const totalEmbodiedEnergyKwh = powerKwp * tech.embodiedElecKwhPerKwp;
    const epbtYears = totalEmbodiedEnergyKwh / avgAnnualGenKwh;
    const epbtMonths = epbtYears * 12;
    const eroi = lifetimeGenKwh / totalEmbodiedEnergyKwh;
    const totalEmbodiedCo2Kg = powerKwp * tech.embodiedCo2KgPerKwp;
    const embodiedCo2Ton = totalEmbodiedCo2Kg / 1000;
    const lcaIntensityGco2PerKwh = (totalEmbodiedCo2Kg * 1000) / lifetimeGenKwh;
    const displacedFactorGco2PerKwh = displacedFactorTonPerMwh * 1000;
    const grossDisplacedCo2Ton = lifetimeGenMwh * displacedFactorTonPerMwh;
    const netAvoidedCo2Ton = grossDisplacedCo2Ton - embodiedCo2Ton;
    const netAvoidedCo2TonPerYear = netAvoidedCo2Ton / lifetimeYears;
    const carbonPaybackYears =
      avgAnnualGenKwh > 0 && displacedFactorTonPerMwh > 0
        ? embodiedCo2Ton / ((avgAnnualGenKwh / 1000) * displacedFactorTonPerMwh)
        : null;

    return {
      technology: tech.key,
      technologyLabel: tech.label,
      embodiedElecKwhPerKwp: tech.embodiedElecKwhPerKwp,
      embodiedCo2KgPerKwp: tech.embodiedCo2KgPerKwp,
      degradationPctYr,
      effectiveFullYears,
      firstYearGenKwh,
      lifetimeGenKwh,
      lifetimeGenMwh,
      avgAnnualGenKwh,
      totalEmbodiedEnergyKwh,
      epbtYears,
      epbtMonths,
      eroi,
      totalEmbodiedCo2Kg,
      embodiedCo2Ton,
      lcaIntensityGco2PerKwh,
      displacedFactorTonPerMwh,
      displacedFactorGco2PerKwh,
      grossDisplacedCo2Ton,
      netAvoidedCo2Ton,
      netAvoidedCo2TonPerYear,
      carbonPaybackYears
    };
  }

  function calculatePvEpbtEroiLca(opts) {
    const src = opts && typeof opts === "object" ? opts : {};

    const techKey = src.technology === undefined ? "mono_si" : String(src.technology).trim();
    const tech = PV_LCA_TECHNOLOGIES[techKey];
    if (!tech) {
      return { error: "Tecnologia FV inválida. Selecione Mono-Si PERC/TOPCon, Bifacial Vidro-Vidro ou CdTe." };
    }

    const matrixKey = src.displacedMatrix === undefined ? "sin_avoided" : String(src.displacedMatrix).trim();
    const matrix = PV_LCA_DISPLACED_MATRICES[matrixKey];
    if (!matrix) {
      return { error: "Matriz elétrica deslocada inválida. Selecione SIN (Evitada/Inventário), Diesel, Gás Natural ou Carvão." };
    }

    const parseRequiredNum = (raw, defaultVal) => {
      if (raw === undefined) return defaultVal;
      if (raw === null || (typeof raw === "string" && raw.trim() === "")) return NaN;
      return Number(raw);
    };

    const powerKwp = parseRequiredNum(src.powerKwp, 100);
    if (!Number.isFinite(powerKwp) || powerKwp < 1 || powerKwp > 50000) {
      return { error: "Potência do sistema deve estar entre 1 e 50.000 kWp." };
    }

    const annualYieldKwhPerKwp = parseRequiredNum(src.annualYieldKwhPerKwp, 1550);
    if (!Number.isFinite(annualYieldKwhPerKwp) || annualYieldKwhPerKwp < 600 || annualYieldKwhPerKwp > 2600) {
      return { error: "Produtividade anual (yield) deve estar entre 600 e 2.600 kWh/kWp·ano." };
    }

    const lifetimeYears = parseRequiredNum(src.lifetimeYears, 25);
    if (!Number.isFinite(lifetimeYears) || lifetimeYears < 15 || lifetimeYears > 40) {
      return { error: "Vida útil do projeto deve estar entre 15 e 40 anos." };
    }

    const rawDeg = src.degradationPctYr;
    const degradationPctYr =
      rawDeg === undefined || (typeof rawDeg === "string" && rawDeg.trim() === "")
        ? tech.defaultDegradationPctYr
        : rawDeg === null
          ? NaN
          : Number(rawDeg);
    if (!Number.isFinite(degradationPctYr) || degradationPctYr < 0 || degradationPctYr > 1.5) {
      return { error: "Degradação anual deve estar entre 0% e 1,5%/ano." };
    }

    const displacedFactorTonPerMwh = Number(matrix.resolveFactorTonPerMwh());
    if (!Number.isFinite(displacedFactorTonPerMwh) || displacedFactorTonPerMwh <= 0) {
      return { error: "Fator de emissão da matriz deslocada inválido." };
    }

    const primary = computeSinglePvLcaScenario(
      tech,
      powerKwp,
      annualYieldKwhPerKwp,
      lifetimeYears,
      degradationPctYr,
      displacedFactorTonPerMwh
    );

    const technologyComparison = ["mono_si", "bifacial_gg", "cdte"].map((k) => {
      const t = PV_LCA_TECHNOLOGIES[k];
      const deg = k === tech.key ? degradationPctYr : t.defaultDegradationPctYr;
      const row = computeSinglePvLcaScenario(
        t,
        powerKwp,
        annualYieldKwhPerKwp,
        lifetimeYears,
        deg,
        displacedFactorTonPerMwh
      );
      return Object.assign(row, { isSelected: k === tech.key });
    });

    return Object.assign({}, primary, {
      powerKwp,
      annualYieldKwhPerKwp,
      lifetimeYears,
      displacedMatrix: matrix.key,
      displacedMatrixLabel: matrix.label,
      displacedMatrixSource: matrix.source,
      technologyComparison,
      benchmarkDisclaimer: PV_LCA_BENCHMARK_DISCLAIMER
    });
  }

  function initPvEpbtEroiLcaCalculator() {
    const root = document.getElementById("rh-pv-lca-calc");
    if (!root) return;
    const form = root.querySelector("#pv-lca-form");
    if (!form) return;

    const statusEl = root.querySelector("[data-lca-status]");
    const carbonBadgeEl = root.querySelector("[data-lca-carbon-badge]");
    const alertEl = root.querySelector("[data-lca-alert]");
    const kpiEpbt = root.querySelector("[data-lca-kpi-epbt]");
    const kpiEpbtSub = root.querySelector("[data-lca-kpi-epbt-sub]");
    const kpiEroi = root.querySelector("[data-lca-kpi-eroi]");
    const kpiEroiSub = root.querySelector("[data-lca-kpi-eroi-sub]");
    const kpiIntensity = root.querySelector("[data-lca-kpi-intensity]");
    const kpiIntensitySub = root.querySelector("[data-lca-kpi-intensity-sub]");
    const kpiNetCo2 = root.querySelector("[data-lca-kpi-net-co2]");
    const kpiNetCo2Sub = root.querySelector("[data-lca-kpi-net-co2-sub]");
    const tbodyEl = root.querySelector("[data-lca-tbody]");
    const disclaimerEl = root.querySelector("[data-lca-disclaimer]");

    const techSelect = form.querySelector("#pv-lca-tech");
    const degInput = form.querySelector("#pv-lca-degradation");

    const fmtN = (n, d = 1) =>
      Number.isFinite(n)
        ? n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d })
        : "—";

    function setAlert(msg) {
      if (!alertEl) return;
      if (msg) {
        alertEl.textContent = msg;
        alertEl.classList.remove("hidden");
      } else {
        alertEl.textContent = "";
        alertEl.classList.add("hidden");
      }
    }

    function update() {
      const getVal = (id) => {
        const el = form.querySelector("#" + id);
        return el ? el.value : "";
      };

      const res = calculatePvEpbtEroiLca({
        technology: getVal("pv-lca-tech"),
        powerKwp: getVal("pv-lca-power"),
        annualYieldKwhPerKwp: getVal("pv-lca-yield"),
        lifetimeYears: getVal("pv-lca-lifetime"),
        displacedMatrix: getVal("pv-lca-matrix"),
        degradationPctYr: getVal("pv-lca-degradation")
      });

      if (res.error) {
        setAlert(res.error);
        if (statusEl) {
          statusEl.textContent = "Verifique os parâmetros de entrada";
          statusEl.className = "calc-status-badge calc-status-warn";
        }
        if (carbonBadgeEl) {
          carbonBadgeEl.textContent = "Aguardando dados válidos";
          carbonBadgeEl.className = "calc-status-badge calc-status-warn";
        }
        if (kpiEpbt) kpiEpbt.textContent = "—";
        if (kpiEpbtSub) kpiEpbtSub.textContent = "";
        if (kpiEroi) kpiEroi.textContent = "—";
        if (kpiEroiSub) kpiEroiSub.textContent = "";
        if (kpiIntensity) kpiIntensity.textContent = "—";
        if (kpiIntensitySub) kpiIntensitySub.textContent = "";
        if (kpiNetCo2) kpiNetCo2.textContent = "—";
        if (kpiNetCo2Sub) kpiNetCo2Sub.textContent = "";
        if (tbodyEl) {
          tbodyEl.innerHTML = '<tr><th scope="row">Entrada inválida</th><td colspan="5">' + esc(res.error) + "</td></tr>";
        }
        if (disclaimerEl) disclaimerEl.textContent = PV_LCA_BENCHMARK_DISCLAIMER;
        return;
      }

      setAlert("");

      if (statusEl) {
        statusEl.textContent =
          res.eroi >= 10
            ? "Retorno energético excelente (" + fmtN(res.eroi, 1) + "×)"
            : "Retorno energético positivo (" + fmtN(res.eroi, 1) + "×)";
        statusEl.className = "calc-status-badge calc-status-ok";
      }

      if (carbonBadgeEl) {
        if (res.netAvoidedCo2Ton >= 0) {
          carbonBadgeEl.textContent =
            "Payback de CO₂: " +
            (res.carbonPaybackYears !== null ? fmtN(res.carbonPaybackYears, 2) + " anos" : "—");
          carbonBadgeEl.className = "calc-status-badge calc-status-ok";
        } else {
          carbonBadgeEl.textContent = "Balanço de CO₂ negativo na matriz selecionada";
          carbonBadgeEl.className = "calc-status-badge calc-status-warn";
        }
      }

      if (kpiEpbt) kpiEpbt.textContent = fmtN(res.epbtYears, 2) + " anos";
      if (kpiEpbtSub) {
        kpiEpbtSub.textContent =
          fmtN(res.epbtMonths, 1) + " meses · Embutida: " + fmtN(res.totalEmbodiedEnergyKwh / 1000, 1) + " MWh";
      }

      if (kpiEroi) kpiEroi.textContent = fmtN(res.eroi, 1) + "×";
      if (kpiEroiSub) {
        kpiEroiSub.textContent =
          "Geração total (" + fmtN(res.lifetimeYears, 0) + " anos): " + fmtN(res.lifetimeGenMwh, 1) + " MWh";
      }

      if (kpiIntensity) kpiIntensity.textContent = fmtN(res.lcaIntensityGco2PerKwh, 1) + " gCO₂eq/kWh";
      if (kpiIntensitySub) {
        kpiIntensitySub.textContent =
          "vs. matriz deslocada: " + fmtN(res.displacedFactorGco2PerKwh, 1) + " gCO₂eq/kWh";
      }

      if (kpiNetCo2) {
        const sign = res.netAvoidedCo2Ton >= 0 ? "+" : "";
        kpiNetCo2.textContent = sign + fmtN(res.netAvoidedCo2Ton, 1) + " tCO₂eq";
      }
      if (kpiNetCo2Sub) {
        kpiNetCo2Sub.textContent =
          fmtN(res.netAvoidedCo2TonPerYear, 2) +
          " tCO₂eq/ano · Embutido: " +
          fmtN(res.embodiedCo2Ton, 1) +
          " tCO₂eq";
      }

      if (tbodyEl) {
        tbodyEl.innerHTML = res.technologyComparison
          .map((row) => {
            const label = row.isSelected ? row.technologyLabel + " ★" : row.technologyLabel;
            const cpb = row.carbonPaybackYears !== null ? fmtN(row.carbonPaybackYears, 2) + " anos" : "—";
            const netSign = row.netAvoidedCo2Ton >= 0 ? "+" : "";
            return (
              "<tr>" +
              '<th scope="row">' + esc(label) + "</th>" +
              '<td class="num">' + esc(fmtN(row.epbtYears, 2) + " anos (" + fmtN(row.epbtMonths, 0) + " m)") + "</td>" +
              '<td class="num">' + esc(fmtN(row.eroi, 1) + "×") + "</td>" +
              '<td class="num">' + esc(fmtN(row.lcaIntensityGco2PerKwh, 1) + " g/kWh") + "</td>" +
              '<td class="num">' + esc(cpb) + "</td>" +
              '<td class="num">' + esc(netSign + fmtN(row.netAvoidedCo2Ton, 1) + " tCO₂eq") + "</td>" +
              "</tr>"
            );
          })
          .join("");
      }

      if (disclaimerEl) {
        disclaimerEl.textContent =
          "Matriz deslocada: " +
          res.displacedMatrixLabel +
          " (" +
          fmtN(res.displacedFactorGco2PerKwh, 1) +
          " gCO₂eq/kWh — " +
          res.displacedMatrixSource +
          "). " +
          res.benchmarkDisclaimer;
      }
    }

    const PRESETS = {
      comercial_sin: {
        tech: "mono_si",
        power: "100",
        yieldVal: "1550",
        lifetime: "25",
        matrix: "sin_avoided",
        degradation: "0.50"
      },
      usina_bifacial: {
        tech: "bifacial_gg",
        power: "5000",
        yieldVal: "1750",
        lifetime: "30",
        matrix: "sin_avoided",
        degradation: "0.40"
      },
      offgrid_diesel: {
        tech: "mono_si",
        power: "50",
        yieldVal: "1650",
        lifetime: "25",
        matrix: "diesel",
        degradation: "0.50"
      }
    };

    root.querySelectorAll("[data-lca-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-lca-preset");
        const p = PRESETS[key];
        if (!p) return;
        const setVal = (id, v) => {
          const el = form.querySelector("#" + id);
          if (el) el.value = v;
        };
        setVal("pv-lca-tech", p.tech);
        setVal("pv-lca-power", p.power);
        setVal("pv-lca-yield", p.yieldVal);
        setVal("pv-lca-lifetime", p.lifetime);
        setVal("pv-lca-matrix", p.matrix);
        setVal("pv-lca-degradation", p.degradation);
        update();
      });
    });

    if (techSelect && degInput) {
      techSelect.addEventListener("change", () => {
        const t = PV_LCA_TECHNOLOGIES[techSelect.value];
        if (t) degInput.value = t.defaultDegradationPctYr.toFixed(2);
      });
    }

    form.addEventListener("input", update);
    form.addEventListener("change", update);
    update();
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
      calculateRowSpacingAndBifacial,
      calculateSolarAgroDrying,
      calculateSolidBiomassCogen,
      calculateSolarStreetLighting,
      calculateSpdaAndGrounding,
      computeWaterThermalDemandKwh,
      calculateHeatPumpPvElectrification,
      calculatePvEpbtEroiLca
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
      calculateRowSpacingAndBifacial,
      calculateSolarAgroDrying,
      calculateSolidBiomassCogen,
      calculateSolarStreetLighting,
      calculateSpdaAndGrounding,
      computeWaterThermalDemandKwh,
      calculateHeatPumpPvElectrification,
      calculatePvEpbtEroiLca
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
      initSolarAgroDryingCalculator();
      initSolidBiomassCogenCalculator();
      initSolarStreetLightingCalculator();
      initSpdaGroundingCalculator();
      initHeatPumpPvCalculator();
      initPvEpbtEroiLcaCalculator();
      initEsgMctiTable();
      initComparator(catalog);
    });
  }
})();

