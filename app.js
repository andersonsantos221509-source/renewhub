// RenewHub - Avaliação de Potencial Renovável com dados NASA POWER
// Inspirado em projetos open source como Helio, Open Site Energy e dashboards de energia

let map;
let marker;
let currentLat = null;
let currentLon = null;
let chart = null;

document.addEventListener('DOMContentLoaded', () => {
  initMap();
  document.getElementById('search-btn').addEventListener('click', searchLocation);
  document.getElementById('location-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') searchLocation();
  });
  document.getElementById('calc-btn').addEventListener('click', calculateEconomy);
});

function initMap() {
  map = L.map('map').setView([-15.78, -47.93], 4); // Brasil center
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    maxZoom: 19
  }).addTo(map);

  map.on('click', (e) => {
    setLocation(e.latlng.lat, e.latlng.lng);
  });
}

function setLocation(lat, lon) {
  currentLat = lat;
  currentLon = lon;
  document.getElementById('current-coords').textContent = `Lat: ${lat.toFixed(4)} | Lon: ${lon.toFixed(4)}`;

  if (marker) map.removeLayer(marker);
  marker = L.marker([lat, lon]).addTo(map)
    .bindPopup('Analisando potencial...').openPopup();

  map.setView([lat, lon], 10);
  fetchPowerData(lat, lon);
}

async function searchLocation() {
  const query = document.getElementById('location-input').value.trim();
  if (!query) return;

  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`);
    const data = await res.json();
    if (data && data.length > 0) {
      const { lat, lon } = data[0];
      setLocation(parseFloat(lat), parseFloat(lon));
    } else {
      alert('Local não encontrado. Tente outro nome ou clique no mapa.');
    }
  } catch (err) {
    alert('Erro ao buscar local. Clique no mapa para selecionar.');
  }
}

async function fetchPowerData(lat, lon) {
  const panel = document.getElementById('results-panel');
  const loading = document.getElementById('loading');
  panel.classList.remove('hidden');
  if (loading) loading.classList.remove('hidden');

  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 30);
  const fmt = (d) => d.toISOString().slice(0,10).replace(/-/g,'');

  const url = `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=ALLSKY_SFC_SW_DWN,WS10M&community=RE&longitude=${lon}&latitude=${lat}&start=${fmt(start)}&end=${fmt(end)}&format=JSON`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('API error');
    const data = await res.json();
    processPowerData(data);
  } catch (err) {
    console.error(err);
    document.getElementById('ghi-value').textContent = 'Erro';
    document.getElementById('wind-value').textContent = '—';
    document.getElementById('solar-potential').textContent = '—';
    document.getElementById('score-value').textContent = '—';
    alert('Não foi possível buscar dados da NASA POWER. Verifique a conexão ou tente outro local.');
  } finally {
    if (loading) loading.classList.add('hidden');
  }
}

function processPowerData(data) {
  const props = data.properties?.parameter || {};
  const ghi = props.ALLSKY_SFC_SW_DWN || {};
  const wind = props.WS10M || {};

  const ghiValues = Object.values(ghi).filter(v => v > 0 && v < 100);
  const windValues = Object.values(wind).filter(v => v > 0 && v < 50);

  const avgGhi = ghiValues.length ? (ghiValues.reduce((a,b)=>a+b,0) / ghiValues.length).toFixed(2) : '—';
  const avgWind = windValues.length ? (windValues.reduce((a,b)=>a+b,0) / windValues.length).toFixed(2) : '—';

  const solarPotential = avgGhi !== '—' ? Math.round(parseFloat(avgGhi) * 365 * 0.85) : '—';

  // Score simples de adequação (0-100)
  let score = 0;
  if (avgGhi !== '—') {
    const ghiNum = parseFloat(avgGhi);
    score += Math.min(70, (ghiNum / 6) * 70); // solar peso maior
  }
  if (avgWind !== '—') {
    const windNum = parseFloat(avgWind);
    score += Math.min(30, (windNum / 7) * 30); // vento complementar
  }
  const finalScore = Math.round(Math.min(100, score));

  document.getElementById('ghi-value').textContent = avgGhi;
  document.getElementById('wind-value').textContent = avgWind;
  document.getElementById('solar-potential').textContent = solarPotential;
  document.getElementById('score-value').textContent = finalScore;

  // Chart dos últimos dias de GHI
  const labels = Object.keys(ghi).slice(-15).map(d => d.slice(6,8)+'/'+d.slice(4,6));
  const chartData = Object.values(ghi).slice(-15);

  if (chart) chart.destroy();
  const ctx = document.getElementById('irradiance-chart').getContext('2d');
  chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'GHI diário (kWh/m²)',
        data: chartData,
        borderColor: '#fbbf24',
        backgroundColor: 'rgba(251, 191, 36, 0.1)',
        fill: true,
        tension: 0.3
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { labels: { color: '#e0e6ed' } } },
      scales: {
        x: { ticks: { color: '#9ca3af' }, grid: { color: '#374151' } },
        y: { ticks: { color: '#9ca3af' }, grid: { color: '#374151' } }
      }
    }
  });
}

function calculateEconomy() {
  const size = parseFloat(document.getElementById('system-size').value) || 5;
  const tariff = parseFloat(document.getElementById('tariff').value) || 0.85;
  const potentialText = document.getElementById('solar-potential').textContent;
  const potential = parseFloat(potentialText) || 1400;

  const annualProduction = size * potential;
  const annualSavings = annualProduction * tariff;
  const estimatedCost = size * 4500; // R$ 4.500 / kWp aproximado
  const payback = (estimatedCost / annualSavings).toFixed(1);

  document.getElementById('calc-results').innerHTML = `
    <strong>Produção anual estimada:</strong> ${Math.round(annualProduction).toLocaleString()} kWh<br>
    <strong>Economia anual:</strong> R$ ${Math.round(annualSavings).toLocaleString()}<br>
    <strong>Custo estimado do sistema:</strong> R$ ${estimatedCost.toLocaleString()}<br>
    <strong>Payback aproximado:</strong> ${payback} anos
  `;
}