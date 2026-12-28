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

    function applyFilter() {
      const q = (searchInput ? searchInput.value : "").trim().toLowerCase();
      const cards = Array.from(document.querySelectorAll("[data-filter-item]"));
      const rows = Array.from(document.querySelectorAll("[data-filter-row]"));
      let visible = 0;

      cards.forEach((el) => {
        const tag = (el.getAttribute("data-tag") || "").toLowerCase();
        const grp = (el.getAttribute("data-group") || "").toLowerCase();
        const hay = (el.getAttribute("data-search") || el.textContent || "").toLowerCase();
        const matchTag = activeFilter === "all" || tag === activeFilter || grp === activeFilter;
        const matchQuery = !q || hay.includes(q);
        const show = matchTag && matchQuery;
        el.style.display = show ? "" : "none";
        if (show) visible++;
      });

      rows.forEach((row) => {
        const tag = (row.getAttribute("data-tag") || "").toLowerCase();
        const hay = (row.textContent || "").toLowerCase();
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
          ? "Critério limitante: bitola mínima normativa FV (4 mm²)."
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

  if (typeof window !== "undefined") {
    window.RenewHubLibrary = Object.assign(window.RenewHubLibrary || {}, {
      calculateCableDrop
    });
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { calculateCableDrop };
  }

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", () => {
      initNav();
      renderKitBar();
      const catalog = initCatalogAndFilters();
      initCableCalculator(catalog);
    });
  }
})();
