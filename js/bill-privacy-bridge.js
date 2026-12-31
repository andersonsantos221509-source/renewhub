// Ponte de privacidade entre a página conta-energia.html (PR #5) e js/bill-ocr.js (feature/bill-ocr-v2).
// Não faz OCR próprio: usa window.RenewHubBillOCR.
(function (root) {
  'use strict';

  const SHARE_KEY = 'renewhub.bill.minimized';
  const COST_PER_KWP = 4500;
  const AVAILABILITY = { mono: 30, bi: 50, tri: 100 };

  function ocr() {
    return root.RenewHubBillOCR || null;
  }

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function month(v) {
    return typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : null;
  }

  // Remove qualquer campo fora da lista minimizada, mesmo se o objeto de origem tiver endereço.
  function sanitizeMinimized(input) {
    const src = input && typeof input === 'object' ? input : {};
    const api = ocr();
    const base = api && typeof api.minimizeBill === 'function' ? api.minimizeBill(src) : src;
    const cep = base.cepPrefix ? String(base.cepPrefix).replace(/\D/g, '').slice(0, 5) : null;
    return {
      distributor: base.distributor || null,
      city: base.city || null,
      state: base.state || null,
      cepPrefix: cep && cep.length === 5 ? cep : null,
      consumerClass: base.consumerClass || null,
      subgroup: base.subgroup || null,
      consumptionKwh: base.consumptionKwh ?? null,
      averageMonthlyKwh: base.averageMonthlyKwh ?? null,
      history: Array.isArray(base.history) ? base.history.map((h) => ({ month: h.month, kwh: h.kwh })) : [],
      tariffBrlPerKwh: base.tariffBrlPerKwh ?? null,
      tariffFlag: base.tariffFlag || null
    };
  }

  function reviewedFromForm(minimized) {
    const get = (id) => {
      const el = document.getElementById(id);
      return el ? String(el.value || '').trim() : '';
    };
    const merged = Object.assign({}, minimized || {});
    if (get('bill-distribuidora')) merged.distributor = get('bill-distribuidora').slice(0, 80);
    const consumo = num(get('bill-consumo'));
    if (consumo) {
      merged.consumptionKwh = consumo;
      merged.averageMonthlyKwh = consumo;
    }
    const tarifa = num(get('bill-tarifa')) || num(get('bill-manual'));
    if (tarifa) merged.tariffBrlPerKwh = tarifa;
    const city = get('bill-bridge-city');
    const uf = get('bill-bridge-uf').toUpperCase();
    if (city) merged.city = city.slice(0, 60);
    if (/^[A-Z]{2}$/.test(uf)) merged.state = uf;
    return sanitizeMinimized(merged);
  }

  let memoryParsed = null;
  let memoryEstimate = null;

  async function extract(file, context) {
    const ctx = context || {};
    const api = ocr();
    if (!api || typeof api.recognizeBill !== 'function') throw new Error('Leitor local da conta indisponível.');
    if (ctx.signal && ctx.signal.aborted) throw new DOMException('Cancelado', 'AbortError');
    if (ctx.onProgress) ctx.onProgress('processing', 5);
    const session = await api.recognizeBill(file);
    try {
      if (ctx.signal && ctx.signal.aborted) throw new DOMException('Cancelado', 'AbortError');
      const p = session.parsed || {};
      memoryParsed = sanitizeMinimized(p);
      memoryEstimate = null;
      if (ctx.onProgress) ctx.onProgress('processing', 100);
      root.dispatchEvent(new CustomEvent('renewhub:bill-parsed'));
      return {
        distribuidora: p.distributor || null,
        mesReferencia: month(p.billingMonth),
        consumoKwh: num(p.consumptionKwh),
        valorTotal: typeof p.totalBrl === 'number' && Number.isFinite(p.totalBrl) && p.totalBrl >= 0 ? p.totalBrl : null,
        tarifaKwh: num(p.tariffBrlPerKwh),
        source: 'ocr'
      };
    } finally {
      if (session && typeof session.dispose === 'function') session.dispose();
    }
  }

  function installExtractor() {
    if (!root.document || !document.body || !document.body.classList.contains('bill-page')) return;
    if (typeof root.RenewHubBillExtractor !== 'function') root.RenewHubBillExtractor = extract;
  }

  async function geocodeCity(city, uf) {
    const url = 'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=5&language=pt&format=json';
    const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'strict-origin' });
    if (!res.ok) throw new Error('geo');
    const data = await res.json();
    const list = Array.isArray(data.results) ? data.results : [];
    const pick = list.find((r) => r.country_code === 'BR') || list[0];
    if (!pick) throw new Error('cidade');
    return { lat: Number(pick.latitude), lon: Number(pick.longitude), label: [pick.name, pick.admin1].filter(Boolean).join(', ') };
  }

  async function nasa(lat, lon) {
    const url = 'https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN,WS50M,WS10M&community=RE&longitude=' + encodeURIComponent(lon) + '&latitude=' + encodeURIComponent(lat) + '&format=JSON';
    const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'strict-origin' });
    if (!res.ok) throw new Error('nasa');
    const data = await res.json();
    const p = (data.properties && data.properties.parameter) || {};
    const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v > -900;
    return {
      ghi: ok(p.ALLSKY_SFC_SW_DWN && p.ALLSKY_SFC_SW_DWN.ANN) ? p.ALLSKY_SFC_SW_DWN.ANN : null,
      wind: ok(p.WS50M && p.WS50M.ANN) ? p.WS50M.ANN : (ok(p.WS10M && p.WS10M.ANN) ? p.WS10M.ANN : null),
      windHeight: ok(p.WS50M && p.WS50M.ANN) ? 50 : 10
    };
  }

  function paybackFrom(estimate, tariff, cost) {
    if (!estimate || !(tariff > 0) || !(estimate.installedKwp > 0)) return null;
    const annualGen = Number(estimate.estimatedMonthlyGenerationKwh) * 12;
    const annualUse = Number(estimate.averageMonthlyKwh) * 12;
    if (!(annualGen > 0) || !(annualUse > 0)) return null;
    const availability = AVAILABILITY.bi * 12;
    const offset = Math.min(annualGen, Math.max(0, annualUse - availability));
    const fioB = offset * 0.70 * tariff * 0.28 * 0.60;
    const net = offset * tariff - fioB;
    if (!(net > 0)) return null;
    return (estimate.installedKwp * cost) / net;
  }

  function windNote(speed, height) {
    if (!(speed > 0)) return null;
    const density = 0.5 * 1.225 * Math.pow(speed, 3);
    const level = speed >= 6 ? 'bom' : speed >= 4.5 ? 'moderado' : 'baixo';
    return { windMs: speed, heightM: height, powerDensityWm2: density, level: level };
  }

  function initBillPage() {
    if (!document.body.classList.contains('bill-page') || document.getElementById('bill-bridge-privacy')) return;
    const privacy = document.querySelector('.bill-privacy');
    const note = document.createElement('p');
    note.id = 'bill-bridge-privacy';
    note.className = 'bill-muted';
    note.textContent = 'A leitura é local, no seu navegador, com o OCR já preparado para esta página. A foto não é armazenada nem enviada. Dados pessoais não são coletados. Cidade e UF só saem do navegador se você autorizar a consulta de irradiação. O assistente só recebe um resumo minimizado depois que você revisar os campos e pedir o compartilhamento.';
    if (privacy) privacy.appendChild(note);

    const actions = document.querySelector('.bill-actions');
    if (actions && !document.getElementById('bill-manual-fallback')) {
      const manual = document.createElement('button');
      manual.type = 'button';
      manual.id = 'bill-manual-fallback';
      manual.className = 'bill-secondary';
      manual.textContent = 'Preencher dados manualmente';
      manual.addEventListener('click', () => {
        const result = document.getElementById('bill-result');
        if (result) result.hidden = false;
      });
      actions.appendChild(manual);
    }

    const result = document.getElementById('bill-result');
    if (!result) return;
    const panel = document.createElement('section');
    panel.id = 'bill-bridge';
    panel.className = 'bill-card';
    panel.innerHTML = [
      '<h3>Irradiação do local, payback e vento</h3>',
      '<p class="bill-muted">Confira cidade e UF antes de consultar. A busca usa Open-Meteo para a cidade e NASA POWER para irradiação e vento. Não envia endereço, CEP completo, nome ou número da unidade.</p>',
      '<label>Cidade<input id="bill-bridge-city" maxlength="60" autocomplete="address-level2"></label> ',
      '<label>UF<input id="bill-bridge-uf" maxlength="2" autocomplete="address-level1"></label>',
      '<label class="bill-radio"><input type="checkbox" id="bill-bridge-consent"> <span>Autorizo enviar somente cidade e UF ao Open-Meteo e as coordenadas aproximadas à NASA POWER.</span></label>',
      '<button type="button" id="bill-bridge-estimate">Estimar com dados do local</button>',
      '<p id="bill-bridge-status" class="bill-muted" role="status" aria-live="polite"></p>',
      '<div id="bill-bridge-out"></div>',
      '<button type="button" id="bill-bridge-share">Disponibilizar resumo revisado ao assistente</button>',
      '<button type="button" id="bill-bridge-forget" class="bill-secondary">Apagar resumo compartilhado</button>'
    ].join('');
    result.appendChild(panel);

    root.addEventListener('renewhub:bill-parsed', () => {
      if (!memoryParsed) return;
      if (memoryParsed.city) document.getElementById('bill-bridge-city').value = memoryParsed.city;
      if (memoryParsed.state) document.getElementById('bill-bridge-uf').value = memoryParsed.state;
    });

    document.getElementById('bill-bridge-estimate').addEventListener('click', async () => {
      const status = document.getElementById('bill-bridge-status');
      if (!document.getElementById('bill-bridge-consent').checked) {
        status.textContent = 'Marque a autorização para consultar a localização.';
        return;
      }
      const reviewed = reviewedFromForm(memoryParsed);
      if (!reviewed.city) { status.textContent = 'Informe a cidade.'; return; }
      if (!(Number(reviewed.averageMonthlyKwh) > 0)) { status.textContent = 'Informe o consumo mensal.'; return; }
      status.textContent = 'Consultando cidade e irradiação…';
      try {
        const api = ocr();
        const place = await geocodeCity(reviewed.city, reviewed.state);
        const climate = await nasa(place.lat, place.lon);
        if (!(climate.ghi > 0)) throw new Error('ghi');
        let estimate = null;
        if (api && typeof api.estimateFromBill === 'function') {
          estimate = await api.estimateFromBill(reviewed, {
            consent: true,
            fetch: async (url, init) => {
              if (String(url).includes('nominatim')) {
                return { ok: true, json: async () => [{ lat: String(place.lat), lon: String(place.lon) }] };
              }
              return fetch(url, init);
            }
          });
        }
        const tariff = Number(reviewed.tariffBrlPerKwh) || 0;
        const costEl = document.getElementById('bill-capex');
        const cost = costEl && Number(costEl.value) > 0 ? Number(costEl.value) : COST_PER_KWP;
        const payback = paybackFrom(estimate, tariff, cost);
        const wind = windNote(climate.wind, climate.windHeight);
        memoryEstimate = {
          installedKwp: estimate ? estimate.installedKwp : null,
          panelCount: estimate ? estimate.panelCount : null,
          irradianceKwhM2Day: climate.ghi,
          estimatedMonthlyGenerationKwh: estimate ? estimate.estimatedMonthlyGenerationKwh : null,
          tariffBrlPerKwh: estimate ? estimate.tariffBrlPerKwh : tariff || null,
          tariffSource: estimate ? estimate.tariffSource : null,
          paybackYears: payback,
          wind: wind
        };
        const sun = document.getElementById('bill-sun');
        if (sun) {
          sun.value = String(Math.round(climate.ghi * 100) / 100);
          sun.dispatchEvent(new Event('input', { bubbles: true }));
        }
        const fmt = (n, d) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
        const rows = [
          'Local: ' + place.label,
          'HSP: ' + fmt(climate.ghi, 2) + ' h/dia',
          estimate ? 'Sistema: ' + fmt(estimate.installedKwp, 2) + ' kWp · ' + estimate.panelCount + ' módulos' : '',
          estimate ? 'Geração mensal estimada: ' + fmt(estimate.estimatedMonthlyGenerationKwh, 0) + ' kWh' : '',
          payback !== null ? 'Payback simples conservador (disponibilidade e Fio B): ' + fmt(payback, 1) + ' anos' : 'Payback: informe a tarifa',
          wind ? 'Vento a ' + wind.heightM + ' m: ' + fmt(wind.windMs, 1) + ' m/s · ' + (wind.level === 'baixo' ? 'vento baixo, eólica pouco indicada' : wind.level) : ''
        ].filter(Boolean);
        document.getElementById('bill-bridge-out').innerHTML = rows.map((row) => '<p>' + row.replace(/</g, '&lt;') + '</p>').join('');
        status.textContent = 'Estimativa pronta. Revise os campos antes de compartilhar com o assistente.';
      } catch (_) {
        status.textContent = 'Não foi possível estimar com os dados do local.';
      }
    });

    document.getElementById('bill-bridge-share').addEventListener('click', () => {
      const reviewed = reviewedFromForm(memoryParsed);
      const payload = { bill: reviewed, estimate: memoryEstimate, reviewed: true, updatedAt: Date.now() };
      try { sessionStorage.setItem(SHARE_KEY, JSON.stringify(payload)); } catch (_) {}
      document.getElementById('bill-bridge-status').textContent = 'Resumo minimizado disponível ao assistente nesta aba. A foto e o texto bruto não foram guardados.';
    });
    document.getElementById('bill-bridge-forget').addEventListener('click', () => {
      try { sessionStorage.removeItem(SHARE_KEY); } catch (_) {}
      memoryParsed = null;
      memoryEstimate = null;
      document.getElementById('bill-bridge-status').textContent = 'Resumo compartilhado apagado.';
    });
  }

  function readShared() {
    try {
      const raw = sessionStorage.getItem(SHARE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.reviewed !== true || !data.bill) return null;
      return { bill: sanitizeMinimized(data.bill), estimate: data.estimate || null };
    } catch (_) {
      return null;
    }
  }

  function installAssistantBridge() {
    if (root.__renewHubBillShareBridge || typeof root.fetch !== 'function') return;
    if (document.body && document.body.classList.contains('bill-page')) return;
    root.__renewHubBillShareBridge = true;
    const original = root.fetch.bind(root);
    root.fetch = function (input, init) {
      try {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        if (init && typeof init.body === 'string' && /api\/ai-chat/.test(url)) {
          const body = JSON.parse(init.body);
          const message = typeof body.message === 'string' ? body.message : '';
          const shared = readShared();
          if (shared && body.mode !== 'bill-extract' && /conta|fatura|consumo|tarifa|payback|dimension|kwp/i.test(message)) {
            const compact = { conta: shared.bill };
            if (shared.estimate) {
              compact.estimativa = {
                installedKwp: shared.estimate.installedKwp ?? null,
                panelCount: shared.estimate.panelCount ?? null,
                irradianceKwhM2Day: shared.estimate.irradianceKwhM2Day ?? null,
                estimatedMonthlyGenerationKwh: shared.estimate.estimatedMonthlyGenerationKwh ?? null,
                paybackYears: shared.estimate.paybackYears ?? null,
                windLevel: shared.estimate.wind ? shared.estimate.wind.level : null
              };
            }
            body.context = Object.assign({}, body.context || {}, { contaDeLuz: compact });
            init = Object.assign({}, init, { body: JSON.stringify(body) });
          }
        }
      } catch (_) {}
      return original(input, init);
    };
  }

  const api = { extract: extract, sanitizeMinimized: sanitizeMinimized, reviewedFromForm: reviewedFromForm, readShared: readShared };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RenewHubBillBridge = api;

  if (typeof document !== 'undefined') {
    const start = () => {
      installExtractor();
      initBillPage();
      installAssistantBridge();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  }
})(typeof window !== 'undefined' ? window : globalThis);
