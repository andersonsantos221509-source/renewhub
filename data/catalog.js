// RenewHub — Catálogo Técnico de Materiais (referência de mercado Brasil)
// Exposto em window.RenewHubCatalog (browser) e module.exports (Node)

(function (globalScope) {
  const RenewHubCatalog = {
    panels: [
      {
        id: 'panel-450-perc',
        name: 'Placa Solar 450W Mono PERC',
        watts: 450,
        efficiency: 20.7,
        tempCoeff: -0.35,
        areaM2: 2.17,
        warrantyYears: 25,
        priceBrl: 620,
        useCase: 'Telhados residenciais compactos e sistemas de entrada (3 a 6 kWp)'
      },
      {
        id: 'panel-550-perc',
        name: 'Placa Solar 550W Mono PERC Half-Cell',
        watts: 550,
        efficiency: 21.3,
        tempCoeff: -0.34,
        areaM2: 2.58,
        warrantyYears: 25,
        priceBrl: 740,
        useCase: 'Residências de médio/alto consumo e pequenos comércios'
      },
      {
        id: 'panel-580-topcon',
        name: 'Placa Solar 580W N-Type TOPCon',
        watts: 580,
        efficiency: 22.5,
        tempCoeff: -0.29,
        areaM2: 2.58,
        warrantyYears: 30,
        priceBrl: 830,
        useCase: 'Regiões quentes (menor perda térmica) e menor degradação anual'
      },
      {
        id: 'panel-600-bifacial',
        name: 'Placa Solar 600W Bifacial N-Type',
        watts: 600,
        efficiency: 22.8,
        tempCoeff: -0.29,
        areaM2: 2.63,
        warrantyYears: 30,
        priceBrl: 890,
        useCase: 'Usinas em solo, carports e superfícies claras com ganho traseiro'
      }
    ],

    turbines: [
      {
        id: 'turbine-600w',
        name: 'Aerogerador 600W Micro Horizontal',
        ratedKw: 0.6,
        cutInMs: 2.5,
        ratedMs: 11.0,
        cutOutMs: 25.0,
        rotorM: 1.75,
        priceBrl: 3800,
        useCase: 'Sítios off-grid, bombeamento e complemento noturno a sistemas solares'
      },
      {
        id: 'turbine-2kw',
        name: 'Aerogerador 2 kW Residencial/Rural',
        ratedKw: 2.0,
        cutInMs: 3.0,
        ratedMs: 10.5,
        cutOutMs: 25.0,
        rotorM: 3.2,
        priceBrl: 14500,
        useCase: 'Propriedades rurais e litorâneas com vento médio acima de 4,5 m/s'
      },
      {
        id: 'turbine-10kw',
        name: 'Aerogerador 10 kW Comercial',
        ratedKw: 10.0,
        cutInMs: 3.0,
        ratedMs: 11.0,
        cutOutMs: 25.0,
        rotorM: 7.4,
        priceBrl: 68000,
        useCase: 'Fazendas, pousadas costeiras e pequenos empreendimentos'
      },
      {
        id: 'turbine-50kw',
        name: 'Aerogerador 50 kW Industrial/Fazenda',
        ratedKw: 50.0,
        cutInMs: 3.2,
        ratedMs: 11.5,
        cutOutMs: 25.0,
        rotorM: 15.0,
        priceBrl: 310000,
        useCase: 'Agronegócio, cooperativas e microgeração em áreas abertas'
      }
    ],

    cables: [
      {
        id: 'cable-solar-4mm',
        name: 'Cabo Solar 4 mm² 1500V DC',
        gaugeMm2: 4,
        resistanceOhmKm: 4.95,
        maxCurrentA: 55,
        pricePerMBrl: 5.9,
        useCase: 'Strings fotovoltaicos curtos até 25 m (cobre estanhado UV)'
      },
      {
        id: 'cable-solar-6mm',
        name: 'Cabo Solar 6 mm² 1500V DC',
        gaugeMm2: 6,
        resistanceOhmKm: 3.30,
        maxCurrentA: 70,
        pricePerMBrl: 8.6,
        useCase: 'Padrão técnico para trechos de 25 a 60 m com baixa queda de tensão'
      },
      {
        id: 'cable-solar-10mm',
        name: 'Cabo Solar 10 mm² 1500V DC',
        gaugeMm2: 10,
        resistanceOhmKm: 1.91,
        maxCurrentA: 98,
        pricePerMBrl: 14.5,
        useCase: 'Trechos longos (>60 m), barramentos CC e usinas em solo'
      },
      {
        id: 'cable-ca-6mm',
        name: 'Cabo Flexível CA 6 mm² 750V',
        gaugeMm2: 6,
        resistanceOhmKm: 3.39,
        maxCurrentA: 41,
        pricePerMBrl: 7.4,
        useCase: 'Interligação CA do inversor ao quadro geral (QGD)'
      }
    ],

    materials: [
      {
        id: 'inv-string-5kw',
        category: 'inversor',
        name: 'Inversor String 5 kW Monofásico (2 MPPT)',
        specs: 'Eficiência 97,5% · 220V CA · IP65 · Wi-Fi integrado',
        efficiency: 97.5,
        ratedKw: 5.0,
        priceBrl: 3900,
        useCase: 'Sistemas residenciais de 3 a 6,5 kWp sem sombreamento parcial'
      },
      {
        id: 'inv-micro-2kw',
        category: 'inversor',
        name: 'Microinversor 2 kW (4 entradas MLPE)',
        specs: 'Eficiência 96,5% · MPPT individual por módulo · 220V CA · IP67',
        efficiency: 96.5,
        ratedKw: 2.0,
        priceBrl: 2350,
        useCase: 'Telhados com múltiplas águas ou sombreamento parcial'
      },
      {
        id: 'inv-hibrido-8kw',
        category: 'inversor',
        name: 'Inversor Híbrido 8 kW (On-Grid + Backup)',
        specs: 'Eficiência 97,8% · 2 MPPT · Compatível com baterias 48V LiFePO4',
        efficiency: 97.8,
        ratedKw: 8.0,
        priceBrl: 9800,
        useCase: 'Projetos com backup de energia e gestão de armazenamento'
      },
      {
        id: 'mat-bateria-lifepo4',
        category: 'bateria',
        name: 'Bateria LiFePO4 5,12 kWh 48V',
        specs: '6.000 ciclos @ 80% DoD · BMS integrado · 100 Ah',
        priceBrl: 7900,
        useCase: 'Backup noturno ou redução de demanda de ponta com inversor híbrido'
      },
      {
        id: 'mat-estrutura-aluminio',
        category: 'estrutura',
        name: 'Estrutura de Fixação Alumínio Anodizado (kit p/ 4 placas)',
        specs: 'Trilhos, grampos e parafusos inox 304 · Telha cerâmica/metálica',
        priceBrl: 680,
        useCase: 'Fixação mecânica escalonada conforme quantidade de módulos'
      },
      {
        id: 'mat-stringbox-dps',
        category: 'protecao',
        name: 'String Box CC/CA com DPS Classe II e Disjuntor',
        specs: '2 entradas/2 saídas · 1000V CC · Proteção contra surtos NBR 16690',
        priceBrl: 650,
        useCase: 'Seccionamento seguro e proteção contra descargas atmosféricas'
      }
    ]
  };

  if (typeof globalScope !== 'undefined') {
    globalScope.RenewHubCatalog = RenewHubCatalog;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = RenewHubCatalog;
  }
})(typeof window !== 'undefined' ? window : globalThis);
