// Painel sob demanda: ANEEL, ONS, uPlot e MiniSearch. Nenhuma consulta externa no navegador.
(function () {
  'use strict';
  const panel = document.getElementById('br-resources');
  if (!panel) return;
  const $ = id => document.getElementById(id);
  const normalize = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const fmt = (n, d = 2) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = n => n == null ? 'sem dados' : fmt(n, 1) + '%';
  const date = s => s ? s.split('-').reverse().join('/') : '';
  const today = () => {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const get = t => p.find(x => x.type === t).value;
    return get('year') + '-' + get('month') + '-' + get('day');
  };
  const loaded = new Map();
  let data = null, plot = null, search = null, initialized = false, loading = null;
  let selectedTariff = '', stateCode = 'ALL';

  function loadScript(src) {
    if (!loaded.has(src)) {
      loaded.set(src, new Promise((resolve, reject) => {
        const el = document.createElement('script');
        el.src = src;
        el.onload = resolve;
        el.onerror = () => { el.remove(); loaded.delete(src); reject(new Error('Falha ao carregar ' + src)); };
        document.head.appendChild(el);
      }));
    }
    return loaded.get(src);
  }

  function activeTariffs() {
    const day = today();
    return data ? data.aneel.tariffs.filter(t => t.start <= day && t.end >= day) : [];
  }

  function currentTariff() {
    return activeTariffs().find(t => t.distributor === selectedTariff) || null;
  }

  function tariffText(t) {
    return 'ANEEL: ' + t.distributor + ', residencial B1 convencional, TE + TUSD = R$ ' +
      fmt(t.brlPerKwh, 4) + '/kWh, sem impostos e bandeiras. Vigência: ' + date(t.start) + ' a ' + date(t.end) + '.';
  }

  function onsText() {
    const r = data.ons.regions[stateCode];
    return 'ONS: fator de capacidade de ' + r.name + ', de ' + date(data.ons.start) + ' a ' + date(data.ons.end) +
      ': solar ' + pct(r.solar) + '; eólica ' + pct(r.wind) + '. Somente usinas e conjuntos despachados pelo ONS.';
  }

  function showTariff(message) {
    const t = currentTariff();
    const button = $('br-apply-tariff');
    button.disabled = !t;
    $('br-tariff-result').textContent = t ? tariffText(t) + ' TE: R$ ' + fmt(t.te, 4) +
      '/kWh · TUSD: R$ ' + fmt(t.tusd, 4) + '/kWh. ' + t.resolution + '.' :
      (selectedTariff ? 'A tarifa armazenada para esta distribuidora não está vigente. Atualize a base de dados.' :
        'Selecione uma distribuidora para consultar a tarifa.');
    $('br-tariff-status').textContent = message || '';
  }

  function renderTariffs() {
    const select = $('br-distributor');
    const tariffs = activeTariffs();
    select.textContent = '';
    const empty = document.createElement('option');
    empty.value = '';
    empty.textContent = 'Selecione a distribuidora (' + tariffs.length + ')';
    select.appendChild(empty);
    tariffs.forEach(t => {
      const o = document.createElement('option');
      o.value = t.distributor;
      o.textContent = t.distributor + ' — R$ ' + fmt(t.brlPerKwh, 4) + '/kWh';
      select.appendChild(o);
    });
    select.value = selectedTariff;
  }

  function renderOns() {
    const r = data.ons.regions[stateCode];
    $('br-ons-result').textContent = onsText();
    const host = $('br-ons-chart');
    if (plot) { plot.destroy(); plot = null; }
    if (!window.uPlot) {
      $('br-chart-status').textContent = 'Gráfico indisponível; os valores resumidos continuam disponíveis.';
      return;
    }
    const xs = data.ons.dates.map(d => Date.parse(d + 'T12:00:00Z') / 1000);
    const axis = { stroke: '#a2b3cc', grid: { stroke: '#1d293e', width: 1 }, ticks: { stroke: '#2c3d59', width: 1 } };
    plot = new window.uPlot({
      width: Math.max(220, host.clientWidth),
      height: 240,
      tzDate: ts => window.uPlot.tzDate(new Date(ts * 1000), 'UTC'),
      scales: { x: { time: true }, y: { range: (u, min, max) => [0, Math.max(100, max || 0)] } },
      cursor: { drag: { x: false, y: false } },
      axes: [Object.assign({}, axis, { values: (u, vals) => vals.map(v => {
        const d = new Date(v * 1000);
        return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0');
      }) }), Object.assign({}, axis, { values: (u, vals) => vals.map(v => v + '%') })],
      series: [
        { label: 'Data', value: (u, v) => v == null ? '--' : new Date(v * 1000).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) },
        { label: 'Solar', stroke: '#22d3ee', width: 2, value: (u, v, s, idx) => idx == null ? '--' : pct(v) },
        { label: 'Eólica', stroke: '#34d399', width: 2, value: (u, v, s, idx) => idx == null ? '--' : pct(v) }
      ]
    }, [xs, r.dailySolar, r.dailyWind], host);
    $('br-chart-status').textContent = '';
  }

  const categories = {
    panels: ['Placas solares', 'placas-solares.html'],
    turbines: ['Aerogeradores', 'geradores-eolicos.html'],
    cables: ['Fios e cabos', 'fios-cabos.html'],
    inverters: ['Inversores', 'inversores.html'],
    batteries: ['Baterias', 'baterias.html'],
    structures: ['Estruturas', 'estruturas.html'],
    protections: ['Proteções', 'estruturas-protecoes.html'],
    accessories: ['Acessórios', 'biblioteca.html'],
    materials: ['Materiais', 'materiais.html']
  };
  let documents = [];

  function initSearch() {
    if (!window.MiniSearch || !window.RenewHubCatalog) {
      $('br-search-status').textContent = 'Busca indisponível no momento.';
      return;
    }
    documents = [];
    const seen = new Set();
    Object.keys(categories).forEach(key => {
      const items = window.RenewHubCatalog[key];
      if (!Array.isArray(items)) return;
      items.forEach(item => {
        const name = item.name || item.brand || item.id || categories[key][0];
        if (seen.has(normalize(name))) return;
        seen.add(normalize(name));
        const aliases = [item.brand, item.subtype, item.norm].filter(v => typeof v === 'string').join(' ');
        documents.push({
          id: documents.length + 1,
          name: item.name || item.brand || item.id || categories[key][0],
          category: categories[key][0],
          url: categories[key][1],
          details: [item.specs, item.useCase].filter(v => typeof v === 'string').join(' · '),
          keywords: aliases + (/lifepo4/i.test(aliases + ' ' + name) ? ' LFP' : '')
        });
      });
    });
    search = new window.MiniSearch({
      fields: ['name', 'category', 'details', 'keywords'],
      storeFields: ['name', 'category', 'url', 'details'],
      processTerm: term => normalize(term),
      searchOptions: { boost: { name: 3, category: 2 }, prefix: true, fuzzy: term => term.length > 4 ? 0.2 : false, combineWith: 'AND' }
    });
    search.addAll(documents);
    $('br-search-status').textContent = documents.length + ' equipamentos disponíveis para busca.';
  }

  function runSearch() {
    if (!search) return;
    const q = $('br-search').value.trim();
    const list = $('br-search-results');
    list.textContent = '';
    if (!q) {
      $('br-search-status').textContent = documents.length + ' equipamentos disponíveis para busca.';
      return;
    }
    let results = search.search(q, { fuzzy: false });
    if (!results.length) results = search.search(q);
    const queryTerms = normalize(q).split(/\s+/).filter(Boolean);
    const priority = r => {
      const categoryTerms = normalize(r.category).split(/\s+/);
      return queryTerms.some(t => categoryTerms.some(c => c === t || (t.length >= 4 && (c.startsWith(t) || (c.length >= 5 && c.slice(0, 5) === t.slice(0, 5)))))) ? 1 : 0;
    };
    results = results.slice().sort((a, b) => priority(b) - priority(a) || b.score - a.score);
    results.slice(0, 6).forEach(r => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = r.url;
      a.textContent = r.name;
      const p = document.createElement('p');
      p.textContent = r.category + (r.details ? ' · ' + r.details : '');
      li.append(a, p);
      list.appendChild(li);
    });
    $('br-search-status').textContent = results.length
      ? results.length + ' resultado(s)' + (results.length > 6 ? '; exibindo os 6 mais relevantes.' : '.')
      : 'Nenhum equipamento encontrado. Tente outro termo.';
  }

  async function init() {
    if (initialized) {
      if (plot) plot.setSize({ width: Math.max(220, $('br-ons-chart').clientWidth), height: 240 });
      return;
    }
    if (loading) return loading;
    $('br-status').textContent = 'Carregando dados…';
    loading = (async () => {
      await loadScript('data/brazil-energy.js');
      data = window.RenewHubBrazilData;
      if (!data) throw new Error('Dados indisponíveis');
      const extras = await Promise.allSettled([
        loadScript('vendor/uplot-1.6.32.min.js'),
        loadScript('vendor/minisearch-7.3.0.js')
      ]);
      // Recupera a biblioteca de catálogo somente se ela não existir.
      if (!window.RenewHubCatalog) await loadScript('data/catalog.js').catch(() => {});

      renderTariffs();
      showTariff();
      const select = $('br-state');
      select.textContent = '';
      Object.keys(data.ons.regions).forEach(code => {
        const o = document.createElement('option');
        o.value = code;
        o.textContent = code === 'ALL' ? data.ons.regions[code].name : data.ons.regions[code].name + ' (' + code + ')';
        select.appendChild(o);
      });
      select.value = stateCode;

      $('br-distributor').addEventListener('change', e => { selectedTariff = e.target.value; showTariff(); });
      $('br-state').addEventListener('change', e => { stateCode = e.target.value; renderOns(); });
      $('br-apply-tariff').addEventListener('click', () => {
        const t = currentTariff();
        if (!t) { showTariff(); return; }
        const input = document.getElementById('sim-tariff');
        if (!input) return;
        input.value = t.brlPerKwh.toFixed(2);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        $('br-tariff-status').textContent = 'Tarifa de R$ ' + fmt(Number(input.value), 2) +
          '/kWh aplicada ao simulador (arredondada para centavos). Ajuste conforme a sua conta, se necessário.';
      });
      $('br-search').addEventListener('input', runSearch);
      initSearch();
      $('br-content').hidden = false;
      $('br-status').textContent = 'Base coletada em ' + date(data.collectedAt) + '.';
      renderOns();
      if (window.ResizeObserver) {
        const observer = new ResizeObserver(() => {
          const width = $('br-ons-chart').clientWidth;
          if (plot && width > 0 && Math.abs(plot.width - width) > 1) plot.setSize({ width, height: 240 });
        });
        observer.observe($('br-ons-chart'));
      }
      initialized = true;
      if (extras.some(x => x.status === 'rejected')) {
        $('br-status').textContent += ' Alguns recursos visuais não carregaram; recarregue a página para tentar novamente.';
      }
    })();
    try { await loading; }
    catch (err) {
      $('br-status').textContent = 'Não foi possível carregar os dados. Feche e abra o painel para tentar novamente.';
    } finally { loading = null; }
  }

  window.RenewHubBrazil = {
    // Retorna contexto somente após o usuário abrir o painel e apenas para perguntas relacionadas.
    contextFor(query) {
      if (!data) return [];
      const q = normalize(query);
      const out = [];
      const wantsTariff = /\b(aneel|tarifa\w*|distribuidora\w*|tusd)\b/.test(q);
      if (wantsTariff) {
        const explicit = activeTariffs().filter(t => {
          const name = normalize(t.distributor);
          return name.length >= 3 && q.includes(name);
        });
        const t = explicit[0] || currentTariff();
        if (t) out.push({ id: 'brazil:aneel', title: 'Tarifa residencial ANEEL - ' + t.distributor, content: tariffText(t), source: 'brazil' });
      }
      if (/\b(ons|fator de capacidade)\b/.test(q)) {
        let code = stateCode;
        Object.keys(data.ons.regions).forEach(k => {
          if (k !== 'ALL' && q.includes(normalize(data.ons.regions[k].name))) code = k;
        });
        const r = data.ons.regions[code];
        out.push({
          id: 'brazil:ons', title: 'Fator de capacidade ONS - ' + r.name,
          content: 'ONS: ' + r.name + ', ' + date(data.ons.start) + ' a ' + date(data.ons.end) +
            ': fator de capacidade solar ' + pct(r.solar) + '; eólico ' + pct(r.wind) +
            '. Apenas usinas e conjuntos despachados pelo ONS.',
          source: 'brazil'
        });
      }
      return out.map(c => Object.assign(c, { content: c.content.slice(0, 350) }));
    }
  };

  panel.addEventListener('toggle', () => { if (panel.open) init(); });
  if (panel.open) init();
})();
