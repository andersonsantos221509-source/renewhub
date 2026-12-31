// RenewHub - Avaliação de Potencial Renovável com dados NASA POWER + Open-Meteo
// Inspirado em projetos open source como Helio, Open Site Energy e dashboards de energia

const CO2_FACTOR_FALLBACK_KG_PER_KWH = 0.2870; // MCTI/SIRENE 2025 (fator evitado SIN, kg CO2/kWh)

function getCo2FactorKgPerKwh() {
  try {
    const v = window.RenewHubBenchmarks?.getBrazilCo2Factor?.('avoided');
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      return v;
    }
  } catch (_) {}
  return CO2_FACTOR_FALLBACK_KG_PER_KWH;
}
const HOURS_PER_YEAR = 8760;

const GLOBAL_VIEW = { center: [15, 0], zoom: 2 };
const BRAZIL_FALLBACK = {
  lat: -15.7939,
  lon: -47.8828,
  label: 'Brasília, DF, Brasil (fallback)',
  zoom: 8
};
const MAP_BASE_LAYER_STORAGE_KEY = 'renewhub_map_baselayer';
const MAP_LAYER_STORAGE_KEY = 'renewhub_map_layer';
const OVERPASS_ENDPOINT = 'https://overpass.kumi.systems/api/interpreter';
const POWER_GRID_MIN_ZOOM = 11;
const POWER_GRID_TIMEOUT_MS = 10000;
const LOCATION_FETCH_TIMEOUT_MS = 15000;
const AIR_QUALITY_TIMEOUT_MS = 12000;
const COORD_CACHE_TTL_MS = 15 * 60 * 1000;
const COORD_CACHE_MAX_ENTRIES = 80;
const COORD_CACHE_STORAGE_KEY = 'renewhub_api_cache_v1';
const COORD_CACHE_STORAGE_MAX_ENTRIES = 25;
let pendingMapClickMarker = null;
let pendingMapClickCoords = null;

function clearPendingMapClickMarker() {
  if (pendingMapClickMarker) {
    try {
      const p = pendingMapClickMarker.getPopup && pendingMapClickMarker.getPopup();
      if (p && typeof p.remove === 'function') p.remove();
      if (typeof map !== 'undefined' && map) {
        map.closePopup();
        map.removeLayer(pendingMapClickMarker);
      }
    } catch (_) {}
  }
  pendingMapClickMarker = null;
  pendingMapClickCoords = null;
}

function ensureRenewHubConfirmStyles() {
  if (typeof document === 'undefined' || document.getElementById('rh-confirm-modal-styles')) return;
  const style = document.createElement('style');
  style.id = 'rh-confirm-modal-styles';
  style.textContent = `
    .rh-confirm-backdrop {
      position: fixed;
      inset: 0;
      z-index: 10050;
      background: rgba(6, 10, 16, 0.72);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .rh-confirm-dialog {
      width: 100%;
      max-width: 420px;
      background: #101722;
      color: #e6f1ff;
      border: 1px solid rgba(56, 189, 248, 0.35);
      border-radius: 12px;
      padding: 18px 20px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
      font-family: inherit;
    }
    .rh-confirm-title {
      margin: 0 0 8px;
      font-size: 1.05rem;
      font-weight: 700;
      color: #f8fafc;
    }
    .rh-confirm-message {
      margin: 0 0 16px;
      font-size: 0.92rem;
      line-height: 1.45;
      color: #cbd5e1;
    }
    .rh-confirm-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
    .rh-confirm-btn {
      border: 1px solid rgba(148, 163, 184, 0.35);
      background: rgba(30, 41, 59, 0.85);
      color: #e2e8f0;
      border-radius: 8px;
      padding: 8px 14px;
      font-size: 0.88rem;
      font-weight: 600;
      cursor: pointer;
    }
    .rh-confirm-btn:hover { background: rgba(51, 65, 85, 0.95); }
    .rh-confirm-btn.is-primary {
      background: linear-gradient(135deg, #0ea5e9, #10b981);
      border-color: transparent;
      color: #061019;
    }
    .rh-confirm-btn.is-primary:hover { filter: brightness(1.08); }
    .rh-confirm-btn.is-danger {
      background: #dc2626;
      border-color: transparent;
      color: #ffffff;
    }
    .rh-confirm-btn.is-danger:hover { background: #ef4444; }
    .map-popup-confirm-actions {
      display: flex;
      gap: 6px;
      margin-top: 8px;
    }
    .map-popup-confirm-btn {
      flex: 1;
      border: 1px solid rgba(148, 163, 184, 0.35);
      border-radius: 6px;
      padding: 6px 8px;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
      background: rgba(30, 41, 59, 0.9);
      color: #e2e8f0;
    }
    .map-popup-confirm-btn.is-confirm {
      background: linear-gradient(135deg, #0ea5e9, #10b981);
      border-color: transparent;
      color: #061019;
    }
    .calc-validation-notice {
      margin-bottom: 8px;
      padding: 8px 10px;
      border-radius: 8px;
      background: rgba(245, 158, 11, 0.14);
      border: 1px solid rgba(245, 158, 11, 0.45);
      color: #fde68a;
      font-size: 0.82rem;
      line-height: 1.35;
    }
  `;
  document.head.appendChild(style);
}

function showRenewHubConfirm(options = {}) {
  const title = options.title || 'Confirmar ação';
  const message = options.message || 'Deseja continuar?';
  const confirmLabel = options.confirmLabel || 'Confirmar';
  const cancelLabel = options.cancelLabel || 'Cancelar';
  const tone = options.tone === 'danger' ? 'is-danger' : 'is-primary';

  if (typeof document === 'undefined' || !document.body) {
    return Promise.resolve(typeof window !== 'undefined' && typeof window.confirm === 'function' ? window.confirm(message) : true);
  }

  ensureRenewHubConfirmStyles();

  return new Promise((resolve) => {
    const previousFocus = document.activeElement;
    const backdrop = document.createElement('div');
    backdrop.className = 'rh-confirm-backdrop';
    backdrop.innerHTML = `
      <div class="rh-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="rh-confirm-title-el">
        <h3 id="rh-confirm-title-el" class="rh-confirm-title"></h3>
        <p class="rh-confirm-message"></p>
        <div class="rh-confirm-actions">
          <button type="button" class="rh-confirm-btn" data-rh-confirm="cancel"></button>
          <button type="button" class="rh-confirm-btn ${tone}" data-rh-confirm="ok"></button>
        </div>
      </div>
    `;
    backdrop.querySelector('.rh-confirm-title').textContent = title;
    backdrop.querySelector('.rh-confirm-message').textContent = message;
    const cancelBtn = backdrop.querySelector('[data-rh-confirm="cancel"]');
    const okBtn = backdrop.querySelector('[data-rh-confirm="ok"]');
    cancelBtn.textContent = cancelLabel;
    okBtn.textContent = confirmLabel;

    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      document.removeEventListener('keydown', onKeyDown, true);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      if (previousFocus && typeof previousFocus.focus === 'function') {
        try { previousFocus.focus(); } catch (_) {}
      }
      resolve(result);
    };

    const onKeyDown = (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        finish(false);
      }
    };

    cancelBtn.addEventListener('click', () => finish(false));
    okBtn.addEventListener('click', () => finish(true));
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) finish(false);
    });
    document.addEventListener('keydown', onKeyDown, true);

    document.body.appendChild(backdrop);
    okBtn.focus();
  });
}
const POWER_GRID_DEBOUNCE_MS = 550;
const POWER_GRID_CACHE_TTL_MS = 15 * 60 * 1000;
const POWER_GRID_CACHE_MAX_ENTRIES = 40;
const POWER_GRID_MAX_ELEMENTS = 250;
const POWER_GRID_LAYER_LABEL = 'Rede Elétrica (Subestações e Linhas)';
const CARDINAL_DIRS_EN = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const ENV_LAYER_MIN_ZOOM = 11;
const ENV_LAYER_TIMEOUT_MS = 10000;
const ENV_LAYER_DEBOUNCE_MS = 650;
const ENV_LAYER_CACHE_TTL_MS = 15 * 60 * 1000;
const ENV_LAYER_CACHE_MAX_ENTRIES = 40;
const ENV_LAYER_MAX_ELEMENTS = 180;
const ENV_LAYER_LABEL = 'Áreas Protegidas/Hídricas (OSM)';
const ENV_SCREENING_DISCLAIMER = 'Triagem preliminar (OSM) — não substitui licenciamento ambiental oficial (CAR/IBAMA/ICMBio).';
const VIABILITY_SCORE_DISCLAIMER = 'Triagem preliminar — não substitui licenciamento ambiental oficial (CAR/IBAMA/ICMBio).';
const SITE_VIABILITY_WEIGHTS = Object.freeze({
  solar: 0.35,
  wind: 0.25,
  slope: 0.15,
  grid: 0.15,
  horizon: 0.10
});
const SITE_RANKING_STORAGE_KEY = 'renewhub_site_ranking';
const SITE_RANKING_MAX_ITEMS = 5;
const SITE_RANKING_DEDUP_DEG = 0.01;
const SITE_RANKING_SOLAR_PR = 0.85;
const NASA_MONTH_KEYS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTHLY_LABELS_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MONTHLY_LABELS_UPPER_PT = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const CLIMATOLOGY_CACHE_NAMESPACE = 'climatology|clim2';
const PV_SOILING_DRY_THRESHOLD_MM_DAY = 1.0;
const PV_SOILING_RAIN_THRESHOLD_MM_DAY = 2.5;
const PV_SOILING_BASELINE_PCT = 0.3;
const PV_SOILING_INTERMEDIATE_MIN_PCT = 0.5;
const PV_SOILING_MAX_PCT = 12.0;
const PV_THERMAL_STRESS_THRESHOLD_C = 35.0;
const SEASONALITY_SHORT_LABELS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const WGS84_RADIUS_M = 6378137;
const EARTH_MEAN_RADIUS_M = 6371008.8;
const OPEN_METEO_ELEVATION_ENDPOINT = 'https://api.open-meteo.com/v1/elevation';
const OPEN_ELEVATION_ENDPOINT = 'https://api.open-elevation.com/api/v1/lookup';
const AREA_ELEVATION_TIMEOUT_MS = 10000;
const AREA_ELEVATION_DEBOUNCE_MS = 450;
const AREA_ELEVATION_MAX_VERTICES = 4;
const AREA_ELEVATION_MAX_TOTAL_POINTS = 5;
const POLYGON_IMPORT_MAX_BYTES = 2 * 1024 * 1024;
const POLYGON_MAX_VERTICES = 500;
const AREA_VERTEX_MARKER_MAX = 40;
const DISTANCE_VERTEX_MARKER_MAX = 40;
const ROUTE_ELEVATION_MAX_POINTS = 8;
const ROUTE_ELEVATION_MAX_SAMPLES = ROUTE_ELEVATION_MAX_POINTS;
const ROUTE_SLOPE_STEEP_ALERT_PCT = 15;
const ROUTE_SLOPE_MODERATE_PCT = 8;
const ROUTE_SLOPE_MIN_SEG_DIST_M = 1;
const ROUTE_ELEVATION_TIMEOUT_MS = 10000;
const ROUTE_ELEVATION_CACHE_TTL_MS = 15 * 60 * 1000;
const ROUTE_ELEVATION_CACHE_MAX_ENTRIES = 60;
const AREA_ELEVATION_CACHE_TTL_MS = 15 * 60 * 1000;
const AREA_ELEVATION_CACHE_MAX_ENTRIES = 60;
const HORIZON_AZIMUTHS_DEG = [0, 45, 90, 135, 180, 225, 270, 315];
const HORIZON_CARDINALS_PT = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
const HORIZON_RADII_M = [500, 2000];
const HORIZON_TIMEOUT_MS = 10000;
const HORIZON_CACHE_TTL_MS = 15 * 60 * 1000;
const HORIZON_CACHE_MAX_ENTRIES = 60;
const HORIZON_MIN_COS_LAT = 0.05;
const HORIZON_MAX_ANGLE_DEG = 89.9;
const AREA_SLOPE_ALERT_PCT = 15;
const AREA_SLOPE_MIN_DIST_M = 1;
const AREA_MODULE_WP = 550;
const AREA_MODULE_AREA_M2 = 2.58;
const AREA_KWP_MIN = 0.5;
const AREA_KWP_MAX = 50000;
const AREA_GCR_PROFILES = {
  roof: { id: 'roof', label: 'Telhado inclinado', gcr: 0.85 },
  ground: { id: 'ground', label: 'Solo fixo', gcr: 0.45 },
  tracker: { id: 'tracker', label: 'Tracker 1-eixo', gcr: 0.35 }
};
// Solar Flutuante (FPV) — referências World Bank ESMAP / NREL / ANA
// Densidade realista FPV: 210 Wp/m² × GCR FPV 0.65 = 0.1365 kWp/m² (~136,5 kWp por 1.000 m² de lâmina coberta)
const FPV_MODULE_DENSITY_WP_M2 = 210;
const FPV_GCR = 0.65;
const FPV_KWP_PER_M2 = (FPV_MODULE_DENSITY_WP_M2 * FPV_GCR) / 1000;
const FPV_COVERAGE_DEFAULT_PCT = 30;
const FPV_COVERAGE_MIN_PCT = 1;
const FPV_COVERAGE_MAX_PCT = 60;
const FPV_EVAP_DEFAULT_MM_YEAR = 1800;
const FPV_EVAP_MIN_MM_YEAR = 200;
const FPV_EVAP_MAX_MM_YEAR = 4000;
const FPV_EVAP_UI_MIN_MM_YEAR = 1200;
const FPV_EVAP_UI_MAX_MM_YEAR = 2400;
const FPV_SUPPRESSION_DEFAULT = 0.75;
const FPV_SUPPRESSION_MIN = 0.70;
const FPV_SUPPRESSION_MAX = 0.85;
const FPV_COOLING_GAIN_DEFAULT_PCT = 5;
const FPV_COOLING_GAIN_MIN_PCT = 0;
const FPV_COOLING_GAIN_MAX_PCT = 12;
const FPV_PERFORMANCE_RATIO = SITE_RANKING_SOLAR_PR;
// Dimensionamento de Parque Eólico em Polígono + Efeito Esteira (IEC 61400-1 / NREL / IEA Wind)
const WIND_FARM_ROTOR_DEFAULT_M = 120;
const WIND_FARM_ROTOR_MIN_M = 5;
const WIND_FARM_ROTOR_MAX_M = 200;
const WIND_FARM_DOWNWIND_DEFAULT_D = 5;
const WIND_FARM_CROSSWIND_DEFAULT_D = 3;
const WIND_FARM_SPACING_MIN_D = 3;
const WIND_FARM_SPACING_MAX_D = 8;
const WIND_FARM_SPEED_FALLBACK_MS = 7.5;
const WIND_FARM_SPEED_MIN_MS = 0.5;
const WIND_FARM_SPEED_MAX_MS = 25;
const WIND_FARM_SPECIFIC_POWER_W_M2 = 330; // ~330 W/m² IEC/NREL referência moderna
const WIND_FARM_WAKE_LOSS_MIN_PCT = 5;
const WIND_FARM_WAKE_LOSS_MAX_PCT = 12;
const WIND_FARM_AVAILABILITY = 0.97;
const WIND_FARM_MAX_GROSS_CF = 0.58;
// Comparador Estrutura Fixa vs. Tracker Solar 1-Eixo (HSAT) — Referência NREL PVWatts / PVLIB
const FVT_GCR_MIN = 0.25;
const FVT_GCR_MAX = 0.65;
const FVT_GCR_FIXED_DEFAULT = 0.45;
const FVT_GCR_TRACKER_DEFAULT = 0.35;
const FVT_OM_DELTA_DEFAULT_PCT = 0.4;
const FVT_OM_DELTA_MIN_PCT = 0;
const FVT_OM_DELTA_MAX_PCT = 3.0;
const FVT_LIFETIME_YEARS = 25;
const FVT_DISCOUNT_RATE = 0.08;
const FVT_CRF = (FVT_DISCOUNT_RATE * Math.pow(1 + FVT_DISCOUNT_RATE, FVT_LIFETIME_YEARS))
  / (Math.pow(1 + FVT_DISCOUNT_RATE, FVT_LIFETIME_YEARS) - 1);
const FVT_BASE_OM_RATE = 0.01;
const FVT_MODULE_DENSITY_KWP_M2 = 0.21;
const FVT_PERFORMANCE_RATIO = 0.80;
const FVT_TRACKER_GAIN_MIN_PCT = 5;
const FVT_TRACKER_GAIN_MAX_PCT = 28;
const FVT_REFERENCE_LABEL = 'Referência: NREL PVWatts / PVLIB';
const AREA_SIMULATOR_PANEL_ID = 'panel-550-perc';
const AREA_SIMULATOR_PQTY_MIN = 1;
const AREA_SIMULATOR_PQTY_MAX = 500;
const SAVED_LOCATIONS_STORAGE_KEY = 'renewhub_saved_locations';
const SAVED_LOCATIONS_MAX = 10;
const SAVED_LOCATIONS_DEDUP_DEG = 0.01;

const RENEWABLE_HUBS = [
  { name: 'Petrolina / Juazeiro (PE-BA)', label: 'Petrolina, PE-BA, Brasil', type: 'Solar FV • Semiárido', kind: 'solar', lat: -9.3891, lon: -40.5030, zoom: 9 },
  { name: 'João Câmara (RN)', label: 'João Câmara, RN, Brasil', type: 'Eólica / Híbrido • Nordeste', kind: 'wind', lat: -5.5375, lon: -35.8199, zoom: 9 },
  { name: 'Brasília (DF)', label: 'Brasília, DF, Brasil', type: 'Solar FV • Cerrado', kind: 'solar', lat: -15.7939, lon: -47.8828, zoom: 9 },
  { name: 'Osório (RS)', label: 'Osório, RS, Brasil', type: 'Eólica • Litoral Sul', kind: 'wind', lat: -29.8878, lon: -50.2697, zoom: 9 },
  { name: 'Deserto do Atacama', label: 'Deserto do Atacama, Chile', type: 'Solar FV • Maior GHI global', kind: 'solar', lat: -23.8634, lon: -69.1328, zoom: 8 },
  { name: 'Ouarzazate', label: 'Ouarzazate, Marrocos', type: 'Solar CSP / FV • Saara', kind: 'solar', lat: 30.9335, lon: -6.9370, zoom: 8 },
  { name: 'Mar do Norte (Dogger Bank)', label: 'Mar do Norte, Europa', type: 'Eólica Offshore', kind: 'wind', lat: 54.7700, lon: 1.9000, zoom: 7 },
  { name: 'Deserto de Mojave', label: 'Deserto de Mojave, EUA', type: 'Solar FV / CSP', kind: 'solar', lat: 35.0110, lon: -115.4734, zoom: 8 },
  { name: 'Pilbara', label: 'Pilbara, Austrália', type: 'Solar / H₂ Verde', kind: 'hybrid', lat: -21.3000, lon: 118.6000, zoom: 7 },
  { name: 'Baviera (Munique)', label: 'Munique, Baviera, Alemanha', type: 'Solar FV • Rede Europeia', kind: 'hybrid', lat: 48.1351, lon: 11.5820, zoom: 8 }
];

let map;
let marker;
let hubsLayer = null;
let powerGridLayer = null;
let powerGridActive = false;
let powerGridNoticeEl = null;
let powerGridDebounceTimer = null;
let powerGridAbortController = null;
let powerGridRequestSeq = 0;
let powerGridLastBboxKey = '';
const powerGridCache = new Map();
let loadedSubstations = [];
let envLayer = null;
let envLayerActive = false;
let envLayerNoticeEl = null;
let envLayerDebounceTimer = null;
let envLayerAbortController = null;
let envLayerLastBboxKey = '';
const envLayerCache = new Map();
let coordsBadgeEl = null;
let baseLayers = {};
let activeLayerName = 'Escuro';
let currentLat = null;
let currentLon = null;
let currentLocationLabel = '';
let chart = null;
let activeRequestId = 0;
let activeLocationAbortController = null;
let feedbackTimer = null;

const compareState = {
  active: false,
  waitingForA: false,
  waitingForB: false,
  locationA: null,
  locationB: null,
  markerA: null,
  controlBtn: null,
  panelEl: null
};

const areaMeasureState = {
  active: false,
  mode: 'standard',
  points: [],
  gcrProfile: 'roof',
  fpvManualArea: '',
  fpvAreaUnit: 'm2',
  fpvCoveragePct: FPV_COVERAGE_DEFAULT_PCT,
  fpvEvaporationMmYear: FPV_EVAP_DEFAULT_MM_YEAR,
  fpvSuppressionPct: Math.round(FPV_SUPPRESSION_DEFAULT * 100),
  fpvCoolingGainPct: FPV_COOLING_GAIN_DEFAULT_PCT,
  fpvLastMetrics: null,
  windManualArea: '',
  windAreaUnit: 'ha',
  windRotorDiameterM: WIND_FARM_ROTOR_DEFAULT_M,
  windDownwindSpacingD: WIND_FARM_DOWNWIND_DEFAULT_D,
  windCrosswindSpacingD: WIND_FARM_CROSSWIND_DEFAULT_D,
  windSpeed80mManual: '',
  windFarmLastMetrics: null,
  fvtGcrFixed: FVT_GCR_FIXED_DEFAULT,
  fvtGcrTracker: FVT_GCR_TRACKER_DEFAULT,
  fvtOmDeltaPct: FVT_OM_DELTA_DEFAULT_PCT,
  fvtLastMetrics: null,
  polygonName: '',
  importNotice: '',
  importNoticeType: 'info',
  layerGroup: null,
  controlBtn: null,
  panelEl: null,
  fileInputEl: null,
  terrainStatus: 'idle',
  terrainData: null,
  terrainDebounceTimer: null,
  terrainAbortController: null,
  terrainRequestSeq: 0
};

const distanceMeasureState = {
  active: false,
  points: [],
  layerGroup: null,
  controlBtn: null,
  panelEl: null,
  elevationStatus: 'idle',
  elevationData: null,
  elevationAbortController: null,
  elevationRequestSeq: 0
};

const savedLocationsState = {
  open: false,
  items: [],
  controlBtn: null,
  saveBtn: null,
  panelEl: null,
  notice: ''
};

const siteRankingState = {
  open: false,
  items: [],
  sortKey: 'viabilityScore',
  sortDir: 'desc',
  controlBtn: null,
  panelEl: null,
  notice: '',
  noticeTone: 'info'
};

const WIND_PROFILE_HUB_HEIGHTS = [18, 50, 80, 100];
const WIND_PROFILE_DEFAULT_HUB_HEIGHT = 80;
const WIND_SHEAR_ALPHA_MIN = 0.05;
const WIND_SHEAR_ALPHA_MAX = 0.45;
const WIND_SHEAR_ALPHA_FALLBACK = 0.143;
const AIR_DENSITY_ISA_SEA_LEVEL = 1.225;
let currentWindHubHeight = WIND_PROFILE_DEFAULT_HUB_HEIGHT;

let currentMetrics = {
  ghi: null,
  ghiMin: null,
  ghiMax: null,
  validGhiDays: 0,
  climatologyGhi: null,
  monthlyGhi: null,
  monthlyWind: null,
  monthlyPrecip: null,
  monthlyT2mMax: null,
  seasonality: null,
  pvMaintenance: null,
  clearnessIndex: null,
  tempAnnual: null,
  windDir50m: null,
  windDir50mCardinal: null,
  wind: null,
  ws10m: null,
  ws50m: null,
  windProfile: null,
  dustAvg24h: null,
  dustMax24h: null,
  aodAvg24h: null,
  aodMax24h: null,
  soilingRisk: null,
  solarPotential: null,
  score: null,
  forecastGhi24h: null,
  forecastGti24h: null,
  forecastTemp24h: null,
  forecastMaxTemp24h: null,
  elevation: null,
  tiltAngle: null,
  azimuthAngle: null,
  windSpeed80mAvg: null,
  windSpeed80mMax: null,
  windDirection80mDominant: null,
  windDirection80mCardinal: null,
  astronomy: null,
  horizon: null,
  nearestSubstation: null,
  viabilityScore: null,
  fixedVsTracker: null,
  roofOrientation: null,
  obstacleShadow: null,
  offGrid: null,
  nasaError: false,
  climatologyError: false,
  openMeteoError: false,
  airQualityError: false
};

let currentCalc = null;

document.addEventListener('DOMContentLoaded', () => {
  scheduleMapInit();
  setupGlobalSearch();
  const geoBtn = document.getElementById('geolocate-btn');
  if (geoBtn) {
    geoBtn.addEventListener('click', requestUserGeolocation);
  }
  document.getElementById('calc-btn').addEventListener('click', calculateEconomy);
  document.getElementById('export-btn').addEventListener('click', exportCsv);

  // Recalcula automaticamente quando o usuário altera os parâmetros da calculadora
  ['system-size', 'tariff', 'cost-per-kwp'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', calculateEconomy);
    }
  });
});

function formatCurrentCoordsText() {
  if (currentLat === null || currentLon === null) {
    return 'Clique no mapa, busque qualquer local no mundo ou use sua localização';
  }
  const coordsText = `Lat: ${currentLat.toFixed(4)} | Lon: ${currentLon.toFixed(4)}`;
  return currentLocationLabel ? `${currentLocationLabel} (${coordsText})` : coordsText;
}

function clearCoordsFeedbackTimer() {
  if (feedbackTimer !== null) {
    clearTimeout(feedbackTimer);
    feedbackTimer = null;
  }
}

function showCoordsFeedback(message, { isError = false, restoreAfterMs = 0 } = {}) {
  const el = document.getElementById('current-coords');
  if (!el) return;
  clearCoordsFeedbackTimer();

  el.setAttribute('aria-live', 'polite');
  el.dataset.status = isError ? 'error' : 'info';
  el.style.color = isError ? '#f87171' : '#fbbf24';
  el.textContent = message;

  if (restoreAfterMs > 0) {
    feedbackTimer = setTimeout(() => {
      feedbackTimer = null;
      el.removeAttribute('data-status');
      el.style.color = '';
      el.textContent = formatCurrentCoordsText();
    }, restoreAfterMs);
  }
}

function normalizeCoords(lat, lon) {
  const clampedLat = Math.max(-85, Math.min(85, Number(lat)));
  let wrappedLon = ((Number(lon) + 180) % 360 + 360) % 360 - 180;
  if (wrappedLon === -180 && Number(lon) > 0) wrappedLon = 180;
  return { lat: clampedLat, lon: wrappedLon };
}

const LEAFLET_CSS_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_JS_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const CHART_JS_URL = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js';

let leafletLoadPromise = null;
let chartJsLoadPromise = null;
let mapInitPromise = null;
let sharedCanvasRenderer = null;
let lastMapPopupFocus = null;

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function loadStylesheetOnce(href) {
  if (document.querySelector(`link[href="${href}"]`)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => reject(new Error('Falha ao carregar CSS'));
    document.head.appendChild(link);
  });
}

function loadScriptOnce(src) {
  const existing = document.querySelector(`script[src="${src}"]`);
  if (existing) {
    if (existing.dataset.loaded === '1') return Promise.resolve();
    return new Promise((resolve, reject) => {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Falha ao carregar script')), { once: true });
    });
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = false;
    script.onload = () => {
      script.dataset.loaded = '1';
      resolve();
    };
    script.onerror = () => reject(new Error('Falha ao carregar script'));
    document.head.appendChild(script);
  });
}

function ensureLeaflet() {
  if (typeof L !== 'undefined') return Promise.resolve();
  if (!leafletLoadPromise) {
    leafletLoadPromise = Promise.all([
      loadStylesheetOnce(LEAFLET_CSS_URL),
      loadScriptOnce(LEAFLET_JS_URL)
    ]).catch((err) => {
      leafletLoadPromise = null;
      throw err;
    });
  }
  return leafletLoadPromise;
}

function ensureChartJs() {
  if (typeof Chart !== 'undefined') return Promise.resolve();
  if (!chartJsLoadPromise) {
    chartJsLoadPromise = loadScriptOnce(CHART_JS_URL).catch((err) => {
      chartJsLoadPromise = null;
      throw err;
    });
  }
  return chartJsLoadPromise;
}

function getSharedCanvasRenderer() {
  if (!sharedCanvasRenderer && typeof L !== 'undefined') {
    sharedCanvasRenderer = L.canvas({ padding: 0.5 });
  }
  return sharedCanvasRenderer;
}

function setMapSkeletonState(state, message) {
  const skeleton = document.getElementById('map-skeleton');
  const retryBtn = document.getElementById('map-retry-btn');
  const textEl = skeleton ? skeleton.querySelector('.map-skeleton-text') : null;
  if (!skeleton) return;
  if (state === 'ready') {
    skeleton.classList.add('is-hidden');
    if (retryBtn) retryBtn.classList.add('hidden');
    return;
  }
  skeleton.classList.remove('is-hidden');
  if (textEl) textEl.textContent = message || 'Carregando mapa…';
  if (retryBtn) retryBtn.classList.toggle('hidden', state !== 'error');
}

function flyMapTo(latlng, zoom, duration) {
  if (!map) return;
  if (prefersReducedMotion()) {
    map.setView(latlng, zoom);
    return;
  }
  map.flyTo(latlng, zoom, { duration: duration || 0.9 });
}

function bindMapPopupA11y() {
  if (!map || map._renewPopupA11yBound) return;
  map._renewPopupA11yBound = true;
  map.on('popupopen', () => {
    lastMapPopupFocus = document.activeElement;
  });
  map.on('popupclose', () => {
    if (lastMapPopupFocus && typeof lastMapPopupFocus.focus === 'function') {
      try { lastMapPopupFocus.focus(); } catch (_) {}
    }
    lastMapPopupFocus = null;
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || !map) return;
    if (map._popup) {
      map.closePopup();
    }
  });
}

function ensureMapReady() {
  if (map) return Promise.resolve(map);
  if (mapInitPromise) return mapInitPromise;
  setMapSkeletonState('loading', 'Carregando mapa…');
  mapInitPromise = ensureLeaflet()
    .then(() => {
      initMap();
      return map;
    })
    .catch((err) => {
      mapInitPromise = null;
      setMapSkeletonState('error', 'Não foi possível carregar o mapa.');
      throw err;
    });
  return mapInitPromise;
}

function scheduleMapInit() {
  const retryBtn = document.getElementById('map-retry-btn');
  if (retryBtn && !retryBtn.dataset.bound) {
    retryBtn.dataset.bound = '1';
    retryBtn.addEventListener('click', () => {
      ensureMapReady().catch(() => {});
    });
  }

  const deepLink = typeof parseMapDeepLink === 'function' ? parseMapDeepLink() : null;
  const hashWantsMap = typeof location !== 'undefined' && location.hash === '#mapa-interativo';
  if (deepLink || hashWantsMap) {
    ensureMapReady().catch(() => {});
    return;
  }

  const mapStage = document.querySelector('.map-stage') || document.getElementById('map');
  if (!mapStage || typeof IntersectionObserver !== 'function') {
    ensureMapReady().catch(() => {});
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      observer.disconnect();
      ensureMapReady().catch(() => {});
    }
  }, { rootMargin: '200px 0px' });
  observer.observe(mapStage);

  const input = document.getElementById('location-input');
  const searchBtn = document.getElementById('search-btn');
  const geoBtn = document.getElementById('geolocate-btn');
  [input, searchBtn, geoBtn].forEach((el) => {
    if (!el) return;
    el.addEventListener('focus', () => ensureMapReady().catch(() => {}), { once: true });
    el.addEventListener('pointerdown', () => ensureMapReady().catch(() => {}), { once: true });
  });
}

function isMobileMapViewport() {
  return Boolean(window.matchMedia && window.matchMedia('(max-width: 760px)').matches);
}

function isCompactMapLayout() {
  return Boolean(window.matchMedia && window.matchMedia('(max-width: 1080px)').matches);
}

function hasWebGlSupport() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
  } catch (_) {
    return false;
  }
}

function createBaseLayers() {
  const tileOpts = {
    updateWhenIdle: isMobileMapViewport(),
    keepBuffer: 2,
    detectRetina: false,
    crossOrigin: true,
    fadeAnimation: !prefersReducedMotion()
  };
  return {
    'Escuro': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
      ...tileOpts,
      attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
      maxZoom: 19,
      maxNativeZoom: 16,
      className: 'rh-dark-tiles'
    }),
    'Satélite': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      ...tileOpts,
      attribution: 'Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community',
      maxZoom: 19,
      maxNativeZoom: 17
    }),
    'Ruas': L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      ...tileOpts,
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
      maxNativeZoom: 19,
      className: 'rh-dark-raster-tiles'
    }),
    'Relevo': L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
      ...tileOpts,
      attribution: 'Map data: &copy; OpenStreetMap, SRTM | Style: &copy; OpenTopoMap (CC-BY-SA)',
      maxZoom: 19,
      maxNativeZoom: 17
    }),
    'Topo': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', {
      ...tileOpts,
      attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, FAO, NOAA, USGS',
      maxZoom: 19,
      maxNativeZoom: 19
    })
  };
}

const MAP_VIEW_MODES = [
  { id: 'Escuro', label: 'Escuro', hint: 'Base escura com nomes', swatch: 'dark' },
  { id: 'Satélite', label: 'Satélite', hint: 'Imagem Esri, fallback', swatch: 'sat' },
  { id: 'Satélite aberto', label: 'Satélite aberto', hint: 'EOX Sentinel-2 2016', swatch: 'sat' },
  { id: 'Híbrido', label: 'Híbrido', hint: 'EOX, relevo NASA e UFs', swatch: 'hybrid' },
  { id: 'Relevo', label: 'Relevo sombreado', hint: 'OpenTopoMap', swatch: 'relief' },
  { id: 'Topo', label: 'Ruas/Topo', hint: 'Topográfico Esri', swatch: 'topo' },
  { id: 'Ruas', label: 'Ruas', hint: 'OpenStreetMap', swatch: 'streets' },
  { id: 'Vetorial escuro', label: 'Vetor', hint: 'OpenFreeMap', swatch: 'vector' }
];
const MAP_ANALYTIC_MODES = [
  { id: 'irradiacao', label: 'Irradiação', hint: 'MERRA-2 mensal, demonstrativo' },
  { id: 'vento', label: 'Vento', hint: 'MERRA-2 mensal, demonstrativo' },
  { id: 'ventoAtual', label: 'Vento atual', hint: 'Setas Open-Meteo, sob demanda' },
  { id: 'ufs', label: 'Limites UF', hint: 'Malha IBGE' },
  { id: 'polos', label: 'Polos', hint: 'Polos renováveis' },
  { id: 'rede', label: 'Rede elétrica', hint: 'Linhas e subestações' },
  { id: 'areas', label: 'Áreas ambientais', hint: 'Protegidas e hídricas' }
];
const KNOWN_MAP_VIEWS = MAP_VIEW_MODES.map((item) => item.id);

let hillshadeLayer = null;
let hybridLabelsLayer = null;
let hybridHillshadeLayer = null;
let darkReferenceLayer = null;
let analyticOverlay = null;
let windOverlay = null;
let analyticMode = '';
let dataLayerState = { irradiacao: false, vento: false, ventoAtual: false, ufs: false, rodovias: false, polos: true, rede: false, areas: false };
let ibgeStatesLayer = null;
let currentWindLayer = null;
let currentWindSeq = 0;
const OPEN_METEO_ATTR = 'Weather data by Open-Meteo.com';
let analyticOpacity = 0.72;
let hillshadeEnabled = false;
let mapViewLastFocus = null;
let mapMonthChart = null;
let mapViewPanelEl = null;
let mapLegendEl = null;

function mapTileBaseOpts() {
  return {
    updateWhenIdle: isMobileMapViewport(),
    keepBuffer: 2,
    detectRetina: false,
    crossOrigin: true,
    fadeAnimation: !prefersReducedMotion()
  };
}

function preconnectMapHost(href) {
  if (!href || document.querySelector(`link[rel="preconnect"][href="${href}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'preconnect';
  link.href = href;
  link.crossOrigin = '';
  document.head.appendChild(link);
}

function ensureEoxSatelliteLayer() {
  if (baseLayers['Satélite aberto']) return baseLayers['Satélite aberto'];
  preconnectMapHost('https://tiles.maps.eox.at');
  baseLayers['Satélite aberto'] = L.tileLayer('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg', {
    ...mapTileBaseOpts(),
    attribution: '<a href="https://cloudless.eox.at/">EOxCloudless</a> https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 &amp; 2017)',
    maxZoom: 19,
    maxNativeZoom: 15
  });
  return baseLayers['Satélite aberto'];
}

let ibgeLoadPromise = null;
let ibgeMeshCache = null;
let hybridIbgeLayer = null;
let hybridPlacesLayer = null;
let roadsLayer = null;
let mapViewFadeTimer = 0;
let mapViewFadeSeq = 0;

function ibgeStyle() {
  return { color: '#67e8f9', weight: 1, opacity: 0.75, fillColor: '#06b6d4', fillOpacity: 0.03 };
}

function loadIbgeMesh() {
  if (ibgeMeshCache) return Promise.resolve(ibgeMeshCache);
  if (ibgeLoadPromise) return ibgeLoadPromise;
  ibgeLoadPromise = fetch('https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo%2Bjson&qualidade=minima&intrarregiao=UF')
    .then((res) => {
      if (!res.ok) throw new Error('IBGE indisponível');
      return res.json();
    })
    .then((mesh) => {
      ibgeMeshCache = mesh;
      return mesh;
    })
    .catch((err) => {
      ibgeLoadPromise = null;
      throw err;
    });
  return ibgeLoadPromise;
}

function loadIbgeStatesLayer() {
  if (ibgeStatesLayer) return Promise.resolve(ibgeStatesLayer);
  return loadIbgeMesh().then((mesh) => {
    if (!ibgeStatesLayer) {
      ibgeStatesLayer = L.geoJSON(mesh, {
        style: ibgeStyle(),
        attribution: 'Fonte: IBGE',
        renderer: getSharedCanvasRenderer()
      });
    }
    return ibgeStatesLayer;
  });
}

function loadHybridIbgeLayer() {
  if (hybridIbgeLayer) return Promise.resolve(hybridIbgeLayer);
  return loadIbgeMesh().then((mesh) => {
    if (!hybridIbgeLayer) {
      hybridIbgeLayer = L.geoJSON(mesh, {
        style: ibgeStyle(),
        attribution: 'Fonte: IBGE',
        renderer: getSharedCanvasRenderer()
      });
    }
    return hybridIbgeLayer;
  });
}

function ensureHybridLayer() {
  if (baseLayers.Híbrido) return baseLayers.Híbrido;
  preconnectMapHost('https://tiles.maps.eox.at');
  ensureReliefPane();
  const imagery = L.tileLayer('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg', {
    ...mapTileBaseOpts(),
    attribution: '<a href="https://cloudless.eox.at/">EOxCloudless</a> https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 &amp; 2017)',
    maxZoom: 19,
    maxNativeZoom: 15
  });
  hybridHillshadeLayer = L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/ASTER_GDEM_Greyscale_Shaded_Relief/default/GoogleMapsCompatible_Level12/{z}/{y}/{x}.jpeg', {
    ...mapTileBaseOpts(),
    attribution: 'NASA GIBS / ESDIS',
    maxZoom: 19,
    maxNativeZoom: 12,
    opacity: 0.28,
    pane: 'rhRelief',
    className: 'rh-relief-tiles'
  });
  hybridLabelsLayer = L.layerGroup();
  hybridPlacesLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
    ...mapTileBaseOpts(),
    attribution: 'Labels &copy; Esri',
    maxZoom: 19,
    maxNativeZoom: 16
  });
  hybridLabelsLayer.addLayer(hybridPlacesLayer);
  baseLayers.Híbrido = L.layerGroup([imagery, hybridHillshadeLayer, hybridLabelsLayer]);
  loadHybridIbgeLayer().then((layer) => {
    if (layer && hybridLabelsLayer && !hybridLabelsLayer.hasLayer(layer)) hybridLabelsLayer.addLayer(layer);
  }).catch(() => {});
  return baseLayers.Híbrido;
}

function ensureDarkReferenceLayer() {
  if (darkReferenceLayer) return darkReferenceLayer;
  darkReferenceLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
    ...mapTileBaseOpts(),
    attribution: 'Labels &copy; Esri',
    minZoom: 14,
    maxZoom: 19,
    maxNativeZoom: 16,
    className: 'rh-dark-reference'
  });
  return darkReferenceLayer;
}

function syncDarkReferenceOverlay() {
  if (!map) return;
  const show = activeLayerName === 'Escuro';
  if (show) {
    const layer = ensureDarkReferenceLayer();
    if (!map.hasLayer(layer)) layer.addTo(map);
  } else if (darkReferenceLayer && map.hasLayer(darkReferenceLayer)) {
    map.removeLayer(darkReferenceLayer);
  }
}

function ensureReliefPane() {
  if (!map || map.getPane('rhRelief')) return;
  map.createPane('rhRelief');
  const pane = map.getPane('rhRelief');
  pane.style.zIndex = 350;
  pane.style.mixBlendMode = 'soft-light';
  pane.style.pointerEvents = 'none';
}

function ensureHillshadeLayer() {
  if (hillshadeLayer) return hillshadeLayer;
  preconnectMapHost('https://gibs.earthdata.nasa.gov');
  ensureReliefPane();
  hillshadeLayer = L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/ASTER_GDEM_Greyscale_Shaded_Relief/default/GoogleMapsCompatible_Level12/{z}/{y}/{x}.jpeg', {
    ...mapTileBaseOpts(),
    attribution: 'NASA GIBS / ESDIS',
    maxZoom: 19,
    maxNativeZoom: 12,
    opacity: 0.28,
    pane: 'rhRelief',
    className: 'rh-relief-tiles'
  });
  return hillshadeLayer;
}

function ensureAnalyticOverlay(mode) {
  preconnectMapHost('https://gibs.earthdata.nasa.gov');
  const isWind = mode === 'vento';
  const existing = isWind ? windOverlay : analyticOverlay;
  if (existing) return existing;
  const layerName = isWind
    ? 'MERRA2_Surface_Wind_Speed_Monthly'
    : 'MERRA2_Incident_Shortwave_Over_Land_Monthly';
  // Usa a constante única GIBS_MONTHLY_PERIOD. Atualizar essa constante quando sair um mês novo.
  const time = GIBS_MONTHLY_PERIOD;
  const layer = L.tileLayer(
    `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${layerName}/default/${time}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
    {
      ...mapTileBaseOpts(),
      attribution: 'NASA GIBS / ESDIS',
      maxZoom: 19,
      maxNativeZoom: 6,
      opacity: analyticOpacity,
      className: 'rh-analytic-tiles'
    }
  );
  if (isWind) windOverlay = layer;
  else analyticOverlay = layer;
  return layer;
}

function currentBaseLayer() {
  if (!map) return null;
  if (activeLayerName === VECTOR_LAYER_NAME) return vectorMapLayer;
  return baseLayers[activeLayerName] || null;
}

function detachBaseLayers() {
  if (!map) return;
  Object.keys(baseLayers).forEach((name) => {
    const layer = baseLayers[name];
    if (layer && map.hasLayer(layer)) map.removeLayer(layer);
  });
  if (vectorMapLayer && map.hasLayer(vectorMapLayer)) map.removeLayer(vectorMapLayer);
  clearVectorAttribution();
}

const VECTOR_ATTRIBUTION = '<a href="https://openfreemap.org/">OpenFreeMap</a> &copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

function clearVectorAttribution() {
  if (!map || !map.attributionControl) return;
  map.attributionControl.removeAttribution(VECTOR_ATTRIBUTION);
  if (typeof map.attributionControl._update === 'function') map.attributionControl._update();
  const root = document.querySelector('.leaflet-control-attribution');
  if (!root) return;
  root.querySelectorAll('a').forEach((link) => {
    const href = link.getAttribute('href') || '';
    if (/openfreemap|openmaptiles/i.test(href) || /OpenFreeMap|OpenMapTiles/i.test(link.textContent || '')) {
      const parent = link.parentNode;
      link.remove();
      if (parent) parent.normalize();
    }
  });
  root.querySelectorAll('a').forEach((link) => {
    const href = link.getAttribute('href') || '';
    if (/openstreetmap\.org\/copyright/i.test(href) && activeLayerName !== 'Ruas' && activeLayerName !== VECTOR_LAYER_NAME) {
      const prev = link.previousSibling;
      link.remove();
      if (prev && /Data from\s*$/i.test(prev.textContent || '')) prev.textContent = prev.textContent.replace(/Data from\s*$/i, '');
    }
  });
  root.innerHTML = root.innerHTML.replace(/,\s*(<span[^>]*>\|<\/span>)?\s*$/g, '').replace(/,\s*,/g, ',');
  if (!clearVectorAttribution.retrying) {
    clearVectorAttribution.retrying = true;
    window.setTimeout(() => {
      clearVectorAttribution.retrying = false;
      if (activeLayerName === VECTOR_LAYER_NAME) return;
      const again = document.querySelector('.leaflet-control-attribution');
      if (again && /OpenFreeMap|OpenMapTiles/i.test(again.innerHTML)) clearVectorAttribution();
    }, 400);
  }
}

function persistMapView(name) {
  activeLayerName = name;
  try {
    localStorage.setItem(MAP_BASE_LAYER_STORAGE_KEY, name);
    localStorage.setItem(MAP_LAYER_STORAGE_KEY, name);
  } catch (_) {}
}

function syncHillshadeOverlay() {
  if (!map) return;
  const allow = hillshadeEnabled && (activeLayerName === 'Escuro' || activeLayerName === 'Relevo' || activeLayerName === 'Ruas' || activeLayerName === 'Satélite' || activeLayerName === 'Satélite aberto' || activeLayerName === 'Topo');
  if (allow) {
    const layer = ensureHillshadeLayer();
    if (!map.hasLayer(layer)) layer.addTo(map);
  } else if (hillshadeLayer && map.hasLayer(hillshadeLayer)) {
    map.removeLayer(hillshadeLayer);
  }
}

function syncAnalyticOverlay() {
  if (!map) return;
  analyticMode = dataLayerState.irradiacao ? 'irradiacao' : (dataLayerState.vento ? 'vento' : '');
  [['irradiacao', analyticOverlay], ['vento', windOverlay]].forEach(([mode, layer]) => {
    if (dataLayerState[mode]) {
      const next = ensureAnalyticOverlay(mode);
      next.setOpacity(analyticOpacity);
      if (!map.hasLayer(next)) next.addTo(map);
    } else if (layer && map.hasLayer(layer)) {
      map.removeLayer(layer);
    }
  });
  updateMapLegend();
}

function setDataLayerEnabled(mode, enabled) {
  if (!Object.prototype.hasOwnProperty.call(dataLayerState, mode)) return;
  dataLayerState[mode] = Boolean(enabled);
  if (mode === 'irradiacao' || mode === 'vento') {
    if (enabled) {
      dataLayerState.ventoAtual = false;
      hideCurrentWindArrows();
      if (mode === 'irradiacao') dataLayerState.vento = false;
      if (mode === 'vento') dataLayerState.irradiacao = false;
    }
    syncAnalyticOverlay();
  } else if (mode === 'polos' && hubsLayer && map) {
    if (enabled && !map.hasLayer(hubsLayer)) hubsLayer.addTo(map);
    if (!enabled && map.hasLayer(hubsLayer)) map.removeLayer(hubsLayer);
    syncHubLabels();
  } else if (mode === 'rede' && powerGridLayer && map) {
    if (enabled && !map.hasLayer(powerGridLayer)) {
      powerGridLayer.addTo(map);
      powerGridActive = true;
      powerGridLastBboxKey = '';
      schedulePowerGridFetch(true);
    }
    if (!enabled && map.hasLayer(powerGridLayer)) {
      map.removeLayer(powerGridLayer);
      powerGridActive = false;
      cancelPowerGridWork();
      powerGridLayer.clearLayers();
    }
  } else if (mode === 'ufs' && map) {
    if (enabled) {
      loadIbgeStatesLayer().then((layer) => {
        if (dataLayerState.ufs && layer && !map.hasLayer(layer)) layer.addTo(map);
      }).catch(() => {});
    } else if (ibgeStatesLayer && map.hasLayer(ibgeStatesLayer)) {
      map.removeLayer(ibgeStatesLayer);
    }
  } else if (mode === 'rodovias' && map) {
    syncRoadsOverlay();
  } else if (mode === 'ventoAtual' && map) {
    if (enabled) {
      dataLayerState.irradiacao = false;
      dataLayerState.vento = false;
      syncAnalyticOverlay();
      showCurrentWindArrows();
    } else hideCurrentWindArrows();
  } else if (mode === 'areas' && envLayer && map) {
    if (enabled && !map.hasLayer(envLayer)) {
      envLayer.addTo(map);
      envLayerActive = true;
      envLayerLastBboxKey = '';
      scheduleEnvLayerFetch(true);
    }
    if (!enabled && map.hasLayer(envLayer)) {
      map.removeLayer(envLayer);
      envLayerActive = false;
      cancelEnvLayerWork();
      envLayer.clearLayers();
    }
  }
  syncMapViewPanel();
}

function updateMapLegend() {
  ensureMapLegendHost();
  if (!mapLegendEl) return;
  const theme = dataLayerState.irradiacao ? 'irradiacao' : (dataLayerState.vento ? 'vento' : (dataLayerState.ventoAtual ? 'ventoAtual' : ''));
  if (!theme) {
    mapLegendEl.classList.add('is-hidden');
    mapLegendEl.innerHTML = '';
    return;
  }
  mapLegendEl.classList.remove('is-hidden');
  if (theme === 'irradiacao') {
    mapLegendEl.innerHTML = `
      <strong>Demonstrativo · Irradiação MERRA-2</strong>
      <img class="map-legend-img" src="https://gibs.earthdata.nasa.gov/legends/MERRA2_Incident_Shortwave_Over_Land_Monthly_H.png" alt="Legenda oficial GIBS de irradiação incidente sobre o continente, em W/m²">
      <p>Período: ${gibsPeriodLabel()}. Unidade W/m². Não é previsão para hoje.</p>`;
    return;
  }
  if (theme === 'ventoAtual') {
    mapLegendEl.innerHTML = `
      <strong>Vento atual · Open-Meteo</strong>
      <p>Setas de velocidade e direção a 10 m, sob demanda. Unidade m/s. Não é a média mensal MERRA-2.</p>`;
    return;
  }
  mapLegendEl.innerHTML = `
    <strong>Demonstrativo · Vento MERRA-2</strong>
    <img class="map-legend-img" src="https://gibs.earthdata.nasa.gov/legends/MERRA2_Surface_Wind_Speed_Monthly_H.png" alt="Legenda oficial GIBS de vento de superfície, em m/s">
    <p>Período: ${gibsPeriodLabel()}. Unidade m/s.</p>`;
}

// Data fixa do período mensal GIBS (MERRA-2). Atualizar quando o GIBS publicar um mês novo.
const GIBS_MONTHLY_PERIOD = '2026-10-01';

function gibsPeriodLabel() {
  return GIBS_MONTHLY_PERIOD || 'período padrão GIBS da camada mensal';
}

function ensureMapLegendHost() {
  if (!map || !map.getContainer()) return;
  if (mapLegendEl && mapLegendEl.parentNode === map.getContainer()) return;
  const legend = document.createElement('div');
  legend.className = 'map-legend is-hidden';
  legend.setAttribute('aria-live', 'polite');
  map.getContainer().appendChild(legend);
  mapLegendEl = legend;
}

function ensureRoadsLayer() {
  if (roadsLayer) return roadsLayer;
  roadsLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', {
    ...mapTileBaseOpts(),
    attribution: 'Roads &copy; Esri',
    minZoom: 11,
    maxZoom: 19,
    maxNativeZoom: 16
  });
  return roadsLayer;
}

function syncRoadsOverlay() {
  if (!map) return;
  const show = Boolean(dataLayerState.rodovias) && map.getZoom() >= 11;
  if (show) {
    const layer = ensureRoadsLayer();
    if (!map.hasLayer(layer)) layer.addTo(map);
  } else if (roadsLayer && map.hasLayer(roadsLayer)) {
    map.removeLayer(roadsLayer);
  }
}

const BRAZIL_UF_CENTERS = {
  AC: [-9.02, -70.81], AL: [-9.57, -36.78], AP: [1.41, -51.77], AM: [-3.42, -65.86],
  BA: [-12.58, -41.70], CE: [-5.50, -39.32], DF: [-15.78, -47.93], ES: [-19.57, -40.64],
  GO: [-15.83, -49.62], MA: [-5.42, -45.44], MT: [-12.68, -56.92], MS: [-20.77, -54.79],
  MG: [-18.51, -44.56], PA: [-3.79, -52.48], PB: [-7.24, -36.78], PR: [-24.89, -51.55],
  PE: [-8.81, -36.95], PI: [-7.72, -42.73], RJ: [-22.91, -43.17], RN: [-5.40, -36.95],
  RS: [-30.03, -51.23], RO: [-10.83, -63.34], RR: [2.74, -62.08], SC: [-27.24, -50.22],
  SP: [-22.19, -48.79], SE: [-10.57, -37.45], TO: [-10.18, -48.33]
};

const BRAZIL_REGION_BOUNDS = {
  norte: [[-11.5, -74.0], [5.3, -46.0]],
  nordeste: [[-18.4, -48.8], [-1.0, -34.7]],
  'centro-oeste': [[-24.1, -61.7], [-7.3, -45.9]],
  sudeste: [[-25.4, -53.2], [-14.2, -39.6]],
  sul: [[-33.8, -57.7], [-22.5, -48.0]]
};

function goToMapRegion(value) {
  if (!map || !value) return;
  const animate = !prefersReducedMotion();
  if (value.indexOf('hub:') === 0) {
    const hub = RENEWABLE_HUBS[Number(value.slice(4))];
    if (!hub) return;
    if (animate) map.flyTo([hub.lat, hub.lon], hub.zoom || 8, { duration: 0.8 });
    else map.setView([hub.lat, hub.lon], hub.zoom || 8);
    return;
  }
  if (value.indexOf('uf:') === 0) {
    const uf = BRAZIL_UF_CENTERS[value.slice(3)];
    if (!uf) return;
    if (animate) map.flyTo([uf[0], uf[1]], 7, { duration: 0.8 });
    else map.setView([uf[0], uf[1]], 7);
    return;
  }
  const bounds = BRAZIL_REGION_BOUNDS[value];
  if (!bounds) return;
  if (animate) map.flyToBounds(bounds, { padding: [24, 24], maxZoom: 6, duration: 0.8 });
  else map.fitBounds(bounds, { padding: [24, 24], maxZoom: 6, animate: false });
}

let windArrowCache = null;

async function showCurrentWindArrows() {
  if (!map) return;
  const seq = ++currentWindSeq;
  try {
    if (!windArrowCache || Date.now() - windArrowCache.saved > 30 * 60 * 1000) {
      const points = [];
      for (let j = 0; j < 5; j++) {
        for (let i = 0; i < 5; i++) points.push([2 - j * 8, -70 + i * 8]);
      }
      const q = new URLSearchParams({
        latitude: points.map((p) => p[0]).join(','),
        longitude: points.map((p) => p[1]).join(','),
        current: 'wind_speed_10m,wind_direction_10m',
        wind_speed_unit: 'ms',
        models: 'gfs_seamless'
      });
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
      if (!res.ok) throw new Error('Open-Meteo indisponível');
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length !== points.length) throw new Error('Grade incompleta');
      windArrowCache = { saved: Date.now(), points, rows };
    }
    if (seq !== currentWindSeq || !dataLayerState.ventoAtual || !map) return;
    hideCurrentWindArrows(false);
    const group = L.layerGroup();
    windArrowCache.points.forEach((point, idx) => {
      const current = windArrowCache.rows[idx] && windArrowCache.rows[idx].current;
      if (!current) return;
      const angle = (Number(current.wind_direction_10m) + 180) % 360;
      const icon = L.divIcon({
        className: 'rh-wind-arrow',
        html: `<span style="display:block;color:var(--rh-cyan-soft);font-size:18px;transform:rotate(${angle}deg)">↑</span>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11]
      });
      L.marker(point, { icon, interactive: false, keyboard: false })
        .bindTooltip(`${Number(current.wind_speed_10m).toLocaleString('pt-BR')} m/s`)
        .addTo(group);
    });
    currentWindLayer = group.addTo(map);
    if (map.attributionControl) map.attributionControl.addAttribution(OPEN_METEO_ATTR);
  } catch (_) {
    dataLayerState.ventoAtual = false;
    hideCurrentWindArrows();
    syncMapViewPanel();
    updateMapLegend();
    showMapNotice('Vento atual indisponível agora. Tente de novo em instantes.');
  }
}

function hideMapNotice() {
  const notice = document.getElementById('map-wind-notice');
  if (notice) notice.hidden = true;
  window.clearTimeout(showMapNotice.timer);
}

function placeMapNotice(notice) {
  const sheet = document.getElementById('map-view-sheet');
  const panelOpen = Boolean(sheet && !sheet.hidden);
  if (panelOpen) {
    const energy = sheet.querySelector('.map-view-energy');
    if (energy) energy.insertAdjacentElement('afterend', notice);
    else sheet.appendChild(notice);
    notice.classList.add('is-in-panel');
    const body = sheet.querySelector('.map-view-body') || sheet;
    const noticeTop = notice.offsetTop;
    body.scrollTop = Math.max(0, noticeTop - 8);
    if (sheet.scrollHeight > sheet.clientHeight) sheet.scrollTop = Math.max(0, notice.offsetTop - 8);
    return;
  }
  const stage = document.querySelector('.map-stage') || map.getContainer();
  stage.appendChild(notice);
  notice.classList.remove('is-in-panel');
}

function showMapNotice(text) {
  if (!map || !map.getContainer()) return;
  let notice = document.getElementById('map-wind-notice');
  if (!notice) {
    notice = document.createElement('p');
    notice.id = 'map-wind-notice';
    notice.className = 'map-wind-notice';
    notice.setAttribute('role', 'status');
    notice.addEventListener('click', hideMapNotice);
  }
  placeMapNotice(notice);
  notice.textContent = text;
  notice.hidden = false;
  window.clearTimeout(showMapNotice.timer);
  showMapNotice.timer = window.setTimeout(hideMapNotice, 8000);
}

if (!window.__rhMapNoticeTapBound) {
  window.__rhMapNoticeTapBound = true;
  document.addEventListener('pointerdown', (ev) => {
    const notice = document.getElementById('map-wind-notice');
    if (!notice || notice.hidden) return;
    if (ev.target === notice || notice.contains(ev.target)) return;
    hideMapNotice();
  }, true);
}

function hideCurrentWindArrows(clearFlag = true) {
  if (currentWindLayer && map && map.hasLayer(currentWindLayer)) map.removeLayer(currentWindLayer);
  currentWindLayer = null;
  if (map && map.attributionControl) map.attributionControl.removeAttribution(OPEN_METEO_ATTR);
  if (clearFlag) currentWindSeq += 1;
}

function syncMapViewPanel() {
  const root = document.getElementById('map-view-sheet') || mapViewPanelEl;
  if (!root) return;
  root.querySelectorAll('[data-map-view]').forEach((btn) => {
    const active = btn.getAttribute('data-map-view') === activeLayerName;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
  });
  root.querySelectorAll('[data-map-analytic]').forEach((btn) => {
    const mode = btn.getAttribute('data-map-analytic');
    const active = Boolean(dataLayerState[mode]);
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
    if (btn.matches('input')) btn.checked = active;
  });
  const relief = root.querySelector('[data-map-relief]');
  if (relief) relief.checked = hillshadeEnabled;
  const theme = dataLayerState.irradiacao ? 'irradiacao' : (dataLayerState.vento ? 'vento' : (dataLayerState.ventoAtual ? 'ventoAtual' : ''));
  root.querySelectorAll('[data-map-energy]').forEach((btn) => {
    const active = (btn.getAttribute('data-map-energy') || '') === theme;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
  });
}

function switchMapView(name) {
  if (!map || !name) return;
  if (mapViewFadeTimer) {
    window.clearTimeout(mapViewFadeTimer);
    mapViewFadeTimer = 0;
  }
  mapViewFadeSeq += 1;
  if (name === VECTOR_LAYER_NAME) {
    persistMapView(VECTOR_LAYER_NAME);
    detachBaseLayers();
    activateOptionalVectorLayer().then(() => {
      syncDarkReferenceOverlay();
      syncHillshadeOverlay();
      syncAnalyticOverlay();
      syncMapViewPanel();
      if (map.attributionControl && typeof map.attributionControl._update === 'function') {
        map.attributionControl._update();
      }
    }).catch(() => fallbackFromVectorLayer());
    return;
  }
  const next = name === 'Híbrido'
    ? ensureHybridLayer()
    : (name === 'Satélite aberto' ? ensureEoxSatelliteLayer() : baseLayers[name]);
  if (!next) return;
  const apply = () => {
    detachBaseLayers();
    next.addTo(map);
    if (map.attributionControl && typeof map.attributionControl._update === 'function') {
      map.attributionControl._update();
    }
    persistMapView(name);
    syncDarkReferenceOverlay();
    syncHillshadeOverlay();
    syncAnalyticOverlay();
    syncMapViewPanel();
    syncHubLabels();
  };
  if (prefersReducedMotion() || !map.getContainer()) {
    apply();
    return;
  }
  const stage = document.getElementById('map');
  if (stage) stage.classList.add('is-layer-fading');
  const seq = mapViewFadeSeq;
  mapViewFadeTimer = window.setTimeout(() => {
    mapViewFadeTimer = 0;
    if (seq !== mapViewFadeSeq) return;
    apply();
    if (stage) stage.classList.remove('is-layer-fading');
  }, 160);
}

function addMapViewPanel() {
  if (!map || mapViewPanelEl) return;
  const Panel = L.Control.extend({
    options: { position: 'topright' },
    onAdd() {
      const container = L.DomUtil.create('div', 'leaflet-control map-view-panel');
      container.setAttribute('role', 'group');
      container.setAttribute('aria-label', 'Tipo de visualização do mapa');
      const views = MAP_VIEW_MODES.map((item) => (
        `<button type="button" class="map-view-btn" role="radio" data-map-view="${item.id}" aria-checked="false"><span class="map-view-thumb is-${item.swatch}" aria-hidden="true"></span><span>${item.label}</span><small>${item.hint}</small></button>`
      )).join('');
      const overlayChecks = MAP_ANALYTIC_MODES.filter((item) => item.id !== 'irradiacao' && item.id !== 'vento').map((item) => (
        `<label class="map-view-check"><input type="checkbox" data-map-analytic="${item.id}"><span>${item.label}</span><small>${item.hint}</small></label>`
      )).join('');
      const hubOptions = RENEWABLE_HUBS.map((hub, idx) => (
        `<option value="hub:${idx}">${hub.name}</option>`
      )).join('');
      container.innerHTML = `
        <button type="button" class="map-view-toggle" aria-expanded="false" aria-controls="map-view-sheet">Camadas</button>
        <div class="map-view-sheet" id="map-view-sheet" hidden>
          <div class="map-tools-sheet-head map-layers-sheet-head">
            <h3 class="map-tools-sheet-title">Camadas</h3>
            <button type="button" class="map-tools-sheet-close" data-map-layers-close aria-label="Fechar camadas">✕</button>
          </div>
          <div class="map-view-handle" aria-hidden="true"></div>
          <div class="map-view-body">
            <p class="map-view-group">Mapa base</p>
            <div class="map-view-grid" role="radiogroup" aria-label="Mapa base">${views}</div>
            <p class="map-view-group">Relevo e rótulos</p>
            <div class="map-view-checks">
              <label class="map-view-check"><input type="checkbox" data-map-relief><span>Relevo NASA</span><small>ASTER sombreado</small></label>
              ${overlayChecks}
              <label class="map-view-check"><input type="checkbox" data-map-analytic="rodovias"><span>Rodovias</span><small>A partir do zoom 11</small></label>
            </div>
            <p class="map-view-group">Tema de energia</p>
            <div class="map-view-energy" role="radiogroup" aria-label="Tema de energia">
              <button type="button" class="map-view-btn" role="radio" data-map-energy="" aria-checked="true">Nenhum</button>
              <button type="button" class="map-view-btn" role="radio" data-map-energy="irradiacao" aria-checked="false">Irradiação</button>
              <button type="button" class="map-view-btn" role="radio" data-map-energy="vento" aria-checked="false">Vento</button>
              <button type="button" class="map-view-btn" role="radio" data-map-energy="ventoAtual" aria-checked="false">Vento atual</button>
            </div>
            <label class="map-view-goto">Ir para região
              <select data-map-goto>
                <option value="">Escolher região ou polo</option>
                <optgroup label="Regiões do Brasil">
                  <option value="norte">Norte</option>
                  <option value="nordeste">Nordeste</option>
                  <option value="centro-oeste">Centro-Oeste</option>
                  <option value="sudeste">Sudeste</option>
                  <option value="sul">Sul</option>
                </optgroup>
                <optgroup label="Estados">
                  <option value="uf:AC">Acre</option><option value="uf:AL">Alagoas</option><option value="uf:AP">Amapá</option><option value="uf:AM">Amazonas</option><option value="uf:BA">Bahia</option><option value="uf:CE">Ceará</option><option value="uf:DF">Distrito Federal</option><option value="uf:ES">Espírito Santo</option><option value="uf:GO">Goiás</option><option value="uf:MA">Maranhão</option><option value="uf:MT">Mato Grosso</option><option value="uf:MS">Mato Grosso do Sul</option><option value="uf:MG">Minas Gerais</option><option value="uf:PA">Pará</option><option value="uf:PB">Paraíba</option><option value="uf:PR">Paraná</option><option value="uf:PE">Pernambuco</option><option value="uf:PI">Piauí</option><option value="uf:RJ">Rio de Janeiro</option><option value="uf:RN">Rio Grande do Norte</option><option value="uf:RS">Rio Grande do Sul</option><option value="uf:RO">Rondônia</option><option value="uf:RR">Roraima</option><option value="uf:SC">Santa Catarina</option><option value="uf:SP">São Paulo</option><option value="uf:SE">Sergipe</option><option value="uf:TO">Tocantins</option>
                </optgroup>
                <optgroup label="Polos">${hubOptions}</optgroup>
              </select>
            </label>
            <label class="map-view-opacity">Opacidade dos dados <output id="map-opacity-value">72%</output>
              <input type="range" min="20" max="100" value="72" data-map-opacity>
            </label>
          </div>
        </div>
      `;
      L.DomEvent.disableClickPropagation(container);
      const toggle = container.querySelector('.map-view-toggle');
      const sheet = container.querySelector('.map-view-sheet');
      const closeSheet = () => {
        sheet.setAttribute('hidden', '');
        if (typeof window.renewhubCloseMapTools === 'function') window.renewhubCloseMapTools();
        sheet.classList.remove('map-tools-sheet', 'map-layers-sheet');
        if (sheet.parentNode !== container) container.appendChild(sheet);
        toggle.setAttribute('aria-expanded', 'false');
        container.classList.remove('is-open');
        if (mapViewLastFocus && typeof mapViewLastFocus.focus === 'function') mapViewLastFocus.focus();
      };
      const openSheet = () => {
        mapViewLastFocus = document.activeElement;
        if (isCompactMapLayout()) {
          const toolsFab = document.getElementById('map-tools-fab');
          const toolsSheet = document.getElementById('map-tools-sheet');
          if (toolsSheet && toolsSheet.hidden && toolsFab) toolsFab.click();
          const host = toolsSheet || document.querySelector('.map-stage') || document.body;
          host.appendChild(sheet);
          sheet.classList.add('map-tools-sheet', 'map-layers-sheet');
          sheet.setAttribute('role', 'dialog');
          sheet.setAttribute('aria-modal', 'true');
          sheet.setAttribute('aria-label', 'Camadas do mapa');
        }
        sheet.removeAttribute('hidden');
        toggle.setAttribute('aria-expanded', 'true');
        container.classList.add('is-open');
        const first = sheet.querySelector('[data-map-view]');
        if (first) first.focus({ preventScroll: true });
        else sheet.focus({ preventScroll: true });
        const toolsSheet = document.getElementById('map-tools-sheet');
        if (toolsSheet) toolsSheet.scrollTop = 0;
      };
      toggle.addEventListener('click', () => {
        if (sheet.hasAttribute('hidden')) openSheet();
        else closeSheet();
      });
      const onSheetKey = (ev) => {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          closeSheet();
          return;
        }
        if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp' && ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
        const energy = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-map-energy]');
        const radios = energy
          ? [...sheet.querySelectorAll('[data-map-energy]')]
          : [...sheet.querySelectorAll('[data-map-view]')];
        const idx = radios.indexOf(energy || document.activeElement);
        if (idx < 0) return;
        ev.preventDefault();
        const next = (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') ? idx + 1 : idx - 1;
        radios[(next + radios.length) % radios.length].focus();
      };
      const onSheetChange = (ev) => {
        const analytic = ev.target.closest('[data-map-analytic]');
        if (analytic) {
          setDataLayerEnabled(analytic.getAttribute('data-map-analytic'), analytic.checked);
          return;
        }
        const relief = ev.target.closest('[data-map-relief]');
        if (relief) {
          hillshadeEnabled = relief.checked;
          syncHillshadeOverlay();
          return;
        }
        const gotoSel = ev.target.closest('[data-map-goto]');
        if (gotoSel) {
          goToMapRegion(gotoSel.value);
          return;
        }
        const opacity = ev.target.closest('[data-map-opacity]');
        if (opacity) {
          analyticOpacity = Number(opacity.value) / 100;
          const out = sheet.querySelector('#map-opacity-value');
          if (out) out.textContent = `${opacity.value}%`;
          syncAnalyticOverlay();
        }
      };
      const onSheetClick = (ev) => {
        const viewBtn = ev.target.closest('[data-map-view]');
        if (viewBtn) {
          switchMapView(viewBtn.getAttribute('data-map-view'));
          return;
        }
        if (ev.target.closest('[data-map-layers-close]')) {
          closeSheet();
          return;
        }
        const energyBtn = ev.target.closest('[data-map-energy]');
        if (energyBtn) {
          const theme = energyBtn.getAttribute('data-map-energy') || '';
          dataLayerState.irradiacao = theme === 'irradiacao';
          dataLayerState.vento = theme === 'vento';
          dataLayerState.ventoAtual = theme === 'ventoAtual';
          if (dataLayerState.ventoAtual) showCurrentWindArrows();
          else hideCurrentWindArrows();
          syncAnalyticOverlay();
          syncMapViewPanel();
        }
      };
      sheet.addEventListener('keydown', onSheetKey);
      sheet.addEventListener('change', onSheetChange);
      sheet.addEventListener('click', onSheetClick);
      mapViewPanelEl = container;
      ensureMapLegendHost();
      syncMapViewPanel();
      updateMapLegend();
      return container;
    }
  });
  new Panel().addTo(map);

}

function syncHubLabels() {
  if (!map || !hubsLayer) return;
  const show = map.getZoom() >= 6;
  hubsLayer.eachLayer((layer) => {
    const tooltip = layer.getTooltip && layer.getTooltip();
    if (!tooltip) return;
    tooltip.options.permanent = show;
    tooltip.options.direction = show ? 'right' : 'top';
    if (show) layer.openTooltip();
    else layer.closeTooltip();
  });
}

const MAPLIBRE_CSS_URL = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.css';
const MAPLIBRE_JS_URL = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.js';
const MAPLIBRE_LEAFLET_JS_URL = 'https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.1.4/dist/leaflet-maplibre-gl.js';
const VECTOR_LAYER_NAME = 'Vetorial escuro';

let mapLayerControl = null;
let vectorMapLayer = null;
let vectorLayerPromise = null;

function fallbackFromVectorLayer() {
  if (!map) return;
  if (vectorMapLayer && map.hasLayer(vectorMapLayer)) {
    map.removeLayer(vectorMapLayer);
  }
  const fallback = baseLayers.Escuro;
  if (fallback && !map.hasLayer(fallback)) fallback.addTo(map);
  activeLayerName = 'Escuro';
  try {
    localStorage.setItem(MAP_BASE_LAYER_STORAGE_KEY, 'Escuro');
    localStorage.setItem(MAP_LAYER_STORAGE_KEY, 'Escuro');
  } catch (_) {}
  syncDarkReferenceOverlay();
  syncHillshadeOverlay();
  syncMapViewPanel();
  if (map.attributionControl && typeof map.attributionControl._update === 'function') {
    map.attributionControl._update();
  }
}

async function activateOptionalVectorLayer() {
  if (!map) return;
  if (vectorMapLayer) {
    if (!map.hasLayer(vectorMapLayer)) vectorMapLayer.addTo(map);
    return;
  }
  if (!hasWebGlSupport()) {
    fallbackFromVectorLayer();
    return;
  }
  if (!vectorLayerPromise) {
    vectorLayerPromise = (async () => {
      await loadStylesheetOnce(MAPLIBRE_CSS_URL);
      await loadScriptOnce(MAPLIBRE_JS_URL);
      await loadScriptOnce(MAPLIBRE_LEAFLET_JS_URL);
      if (typeof L.maplibreGL !== 'function') {
        throw new Error('MapLibre Leaflet indisponível');
      }
      const layer = L.maplibreGL({
        style: 'https://tiles.openfreemap.org/styles/dark',
        attribution: VECTOR_ATTRIBUTION
      });
      layer.on('add', () => {
        const gl = typeof layer.getMaplibreMap === 'function' ? layer.getMaplibreMap() : null;
        if (gl && typeof gl.once === 'function') {
          gl.once('error', () => fallbackFromVectorLayer());
        }
      });
      vectorMapLayer = layer;
      if (mapLayerControl) mapLayerControl.addBaseLayer(layer, VECTOR_LAYER_NAME);
      return layer;
    })().catch((err) => {
      vectorLayerPromise = null;
      throw err;
    });
  }
  try {
    const layer = await vectorLayerPromise;
    if (activeLayerName !== VECTOR_LAYER_NAME) return;
    Object.keys(baseLayers).forEach((name) => {
      if (baseLayers[name] && map.hasLayer(baseLayers[name])) map.removeLayer(baseLayers[name]);
    });
    if (baseLayers[VECTOR_LAYER_NAME] && map.hasLayer(baseLayers[VECTOR_LAYER_NAME])) {
      map.removeLayer(baseLayers[VECTOR_LAYER_NAME]);
    }
    layer.addTo(map);
    activeLayerName = VECTOR_LAYER_NAME;
  } catch (_) {
    fallbackFromVectorLayer();
  }
}

function getSavedMapLayer() {
  try {
    const candidates = [
      localStorage.getItem(MAP_BASE_LAYER_STORAGE_KEY),
      localStorage.getItem(MAP_LAYER_STORAGE_KEY)
    ];
    for (const saved of candidates) {
      if (saved && KNOWN_MAP_VIEWS.indexOf(saved) !== -1) return saved;
      if (saved && Object.prototype.hasOwnProperty.call(baseLayers, saved)) {
        return saved;
      }
    }
  } catch (_) {}
  return 'Escuro';
}

function resetGlobalView() {
  if (!map) return;
  flyMapTo(GLOBAL_VIEW.center, GLOBAL_VIEW.zoom, 0.9);
}

function initMap() {
  const reduceMotion = prefersReducedMotion();
  map = L.map('map', {
    center: GLOBAL_VIEW.center,
    zoom: GLOBAL_VIEW.zoom,
    minZoom: 2,
    maxZoom: 19,
    worldCopyJump: true,
    zoomControl: false,
    maxBounds: [[-85, -Infinity], [85, Infinity]],
    maxBoundsViscosity: 0.85,
    zoomAnimation: !reduceMotion,
    fadeAnimation: !reduceMotion,
    markerZoomAnimation: !reduceMotion,
    preferCanvas: true,
    zoomSnap: 0.5,
    zoomDelta: 0.5
  });
  ensureReliefPane();

  baseLayers = createBaseLayers();
  activeLayerName = getSavedMapLayer();
  const savedWantsVector = activeLayerName === VECTOR_LAYER_NAME;
  const activeLayer = savedWantsVector
    ? baseLayers.Escuro
    : (activeLayerName === 'Híbrido'
      ? ensureHybridLayer()
      : (activeLayerName === 'Satélite aberto' ? ensureEoxSatelliteLayer() : (baseLayers[activeLayerName] || baseLayers.Escuro)));
  activeLayer.addTo(map);
  let mapTilesReady = false;
  activeLayer.on('loading', () => {
    if (!mapTilesReady) setMapSkeletonState('loading', 'Carregando mapa…');
  });
  activeLayer.on('load', () => {
    mapTilesReady = true;
    setMapSkeletonState('ready');
  });
  activeLayer.on('tileerror', () => {
    const loaded = document.querySelectorAll('#map img.leaflet-tile-loaded').length;
    if (!loaded) setMapSkeletonState('error', 'Não foi possível carregar o mapa.');
  });
  bindMapPopupA11y();

  hubsLayer = createRenewableHubsLayer();
  hubsLayer.addTo(map);

  powerGridLayer = L.layerGroup();
  envLayer = L.layerGroup();

  const vectorPlaceholder = L.layerGroup();
  baseLayers[VECTOR_LAYER_NAME] = vectorPlaceholder;
  addMapViewPanel();
  syncDarkReferenceOverlay();
  map.on('zoomend', syncHubLabels);
  map.on('zoomend', syncRoadsOverlay);
  syncHubLabels();
  if (savedWantsVector) {
    activateOptionalVectorLayer().catch(() => fallbackFromVectorLayer());
  }
  syncMapViewPanel();

  injectMapCoreStyles();
  injectCompareStyles();

  const CompareControl = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const container = L.DomUtil.create('div', 'leaflet-control map-compare-control');
      const btn = L.DomUtil.create('button', 'map-compare-btn', container);
      btn.type = 'button';
      btn.id = 'map-compare-btn';
      btn.title = 'Comparar 2 locais lado a lado';
      btn.setAttribute('aria-pressed', 'false');
      btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/></svg><span>Comparar 2 locais</span>';
      L.DomEvent.disableClickPropagation(container);
      L.DomEvent.on(btn, 'click', (ev) => {
        L.DomEvent.stop(ev);
        toggleCompareMode();
      });
      compareState.controlBtn = btn;
      return container;
    }
  });
  new CompareControl().addTo(map);

  areaMeasureState.layerGroup = L.layerGroup().addTo(map);

  const AreaMeasureControl = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const container = L.DomUtil.create('div', 'leaflet-control map-area-control');
      const btn = L.DomUtil.create('button', 'map-area-btn', container);
      btn.type = 'button';
      btn.id = 'map-area-measure-btn';
      btn.title = 'Medir área de telhado ou terreno (polígono geodésico)';
      btn.setAttribute('aria-pressed', 'false');
      btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="5 4 19 6 21 18 4 20 5 4"/><circle cx="5" cy="4" r="1.5" fill="currentColor"/><circle cx="19" cy="6" r="1.5" fill="currentColor"/><circle cx="21" cy="18" r="1.5" fill="currentColor"/><circle cx="4" cy="20" r="1.5" fill="currentColor"/></svg><span>Medir área</span>';
      L.DomEvent.disableClickPropagation(container);
      L.DomEvent.on(btn, 'click', (ev) => {
        L.DomEvent.stop(ev);
        toggleAreaMeasureMode();
      });
      areaMeasureState.controlBtn = btn;
      return container;
    }
  });
  new AreaMeasureControl().addTo(map);

  distanceMeasureState.layerGroup = L.layerGroup().addTo(map);

  const DistanceMeasureControl = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const container = L.DomUtil.create('div', 'leaflet-control map-distance-control');
      const btn = L.DomUtil.create('button', 'map-distance-btn', container);
      btn.type = 'button';
      btn.id = 'map-distance-measure-btn';
      btn.title = 'Medir distância geodésica e triagem de ramal (subestação / linha)';
      btn.setAttribute('aria-pressed', 'false');
      btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.3 8.7 15.3 2.7a1 1 0 0 0-1.4 0L2.7 13.9a1 1 0 0 0 0 1.4l6 6a1 1 0 0 0 1.4 0L21.3 10.1a1 1 0 0 0 0-1.4Z"/><path d="m7.5 10.5 2 2"/><path d="m10.5 7.5 2 2"/><path d="m13.5 4.5 2 2"/><path d="m4.5 13.5 2 2"/></svg><span>Medir distância</span>';
      L.DomEvent.disableClickPropagation(container);
      L.DomEvent.on(btn, 'click', (ev) => {
        L.DomEvent.stop(ev);
        toggleDistanceMeasureMode();
      });
      distanceMeasureState.controlBtn = btn;
      return container;
    }
  });
  new DistanceMeasureControl().addTo(map);

  savedLocationsState.items = loadSavedLocations();

  const SavedLocationsControl = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const container = L.DomUtil.create('div', 'leaflet-control map-favs-control');
      const favBtn = L.DomUtil.create('button', 'map-favs-btn', container);
      favBtn.type = 'button';
      favBtn.id = 'map-favs-btn';
      favBtn.title = 'Abrir locais salvos (até 10 favoritos)';
      favBtn.setAttribute('aria-expanded', 'false');
      favBtn.setAttribute('aria-controls', 'map-favs-panel');
      favBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg><span data-favs-count>Favoritos (0)</span>';

      const saveBtn = L.DomUtil.create('button', 'map-favs-save-btn', container);
      saveBtn.type = 'button';
      saveBtn.id = 'map-favs-save-btn';
      saveBtn.title = 'Salvar local atualmente selecionado nos favoritos';
      saveBtn.setAttribute('aria-label', 'Salvar local selecionado nos favoritos');
      saveBtn.textContent = '+ Salvar';

      L.DomEvent.disableClickPropagation(container);
      L.DomEvent.on(favBtn, 'click', (ev) => {
        L.DomEvent.stop(ev);
        toggleSavedLocationsPanel();
      });
      L.DomEvent.on(saveBtn, 'click', (ev) => {
        L.DomEvent.stop(ev);
        saveCurrentLocationToFavorites();
      });
      savedLocationsState.controlBtn = favBtn;
      savedLocationsState.saveBtn = saveBtn;
      updateSavedLocationsControlState();
      return container;
    }
  });
  new SavedLocationsControl().addTo(map);

  siteRankingState.items = loadSiteRanking();

  const SiteRankingControl = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const container = L.DomUtil.create('div', 'leaflet-control map-ranking-control');
      const btn = L.DomUtil.create('button', 'map-ranking-btn', container);
      btn.type = 'button';
      btn.id = 'map-ranking-btn';
      btn.title = 'Abrir Ranking Comparativo Multi-Sítios (até 5 locais)';
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', 'map-ranking-panel');
      btn.textContent = `Ranking (${siteRankingState.items.length}/${SITE_RANKING_MAX_ITEMS})`;
      L.DomEvent.disableClickPropagation(container);
      L.DomEvent.on(btn, 'click', (ev) => {
        L.DomEvent.stop(ev);
        toggleSiteRankingPanel();
      });
      siteRankingState.controlBtn = btn;
      updateSiteRankingControlState();
      return container;
    }
  });
  new SiteRankingControl().addTo(map);

  const mapContainer = map.getContainer();
  if (mapContainer) {
    const comparePanel = document.createElement('div');
    comparePanel.id = 'map-compare-panel';
    comparePanel.className = 'map-compare-panel is-hidden';
    comparePanel.setAttribute('role', 'region');
    comparePanel.setAttribute('aria-label', 'Comparação de 2 locais');
    comparePanel.setAttribute('aria-live', 'polite');
    comparePanel.setAttribute('tabindex', '-1');
    L.DomEvent.disableClickPropagation(comparePanel);
    L.DomEvent.disableScrollPropagation(comparePanel);
    comparePanel.addEventListener('click', handleComparePanelClick);
    comparePanel.addEventListener('keydown', handleComparePanelKeydown);
    mapContainer.appendChild(comparePanel);
    compareState.panelEl = comparePanel;

    const areaPanel = document.createElement('div');
    areaPanel.id = 'map-area-panel';
    areaPanel.className = 'map-area-panel is-hidden';
    areaPanel.setAttribute('role', 'region');
    areaPanel.setAttribute('aria-label', 'Medidor de área de telhado e terreno');
    areaPanel.setAttribute('aria-live', 'polite');
    areaPanel.setAttribute('tabindex', '-1');
    L.DomEvent.disableClickPropagation(areaPanel);
    L.DomEvent.disableScrollPropagation(areaPanel);
    areaPanel.addEventListener('click', handleAreaPanelClick);
    areaPanel.addEventListener('input', handleAreaPanelInput);
    areaPanel.addEventListener('change', handleAreaPanelInput);
    mapContainer.appendChild(areaPanel);
    areaMeasureState.panelEl = areaPanel;

    const areaFileInput = document.createElement('input');
    areaFileInput.type = 'file';
    areaFileInput.id = 'map-area-file-input';
    areaFileInput.className = 'map-area-file-input';
    areaFileInput.accept = '.kml,.geojson,.json,application/vnd.google-earth.kml+xml,application/geo+json,application/json';
    areaFileInput.setAttribute('aria-label', 'Importar polígono KML ou GeoJSON');
    areaFileInput.tabIndex = -1;
    areaFileInput.addEventListener('change', handleAreaImportFileChange);
    mapContainer.appendChild(areaFileInput);
    areaMeasureState.fileInputEl = areaFileInput;

    const distancePanel = document.createElement('div');
    distancePanel.id = 'map-distance-panel';
    distancePanel.className = 'map-distance-panel is-hidden';
    distancePanel.setAttribute('role', 'region');
    distancePanel.setAttribute('aria-label', 'Régua de distância geodésica e triagem de ramal');
    distancePanel.setAttribute('tabindex', '-1');
    L.DomEvent.disableClickPropagation(distancePanel);
    L.DomEvent.disableScrollPropagation(distancePanel);
    distancePanel.addEventListener('click', handleDistancePanelClick);
    mapContainer.appendChild(distancePanel);
    distanceMeasureState.panelEl = distancePanel;

    const favsPanel = document.createElement('div');
    favsPanel.id = 'map-favs-panel';
    favsPanel.className = 'map-favs-panel is-hidden';
    favsPanel.setAttribute('role', 'region');
    favsPanel.setAttribute('aria-label', 'Favoritos e locais salvos');
    favsPanel.setAttribute('aria-live', 'polite');
    favsPanel.setAttribute('tabindex', '-1');
    L.DomEvent.disableClickPropagation(favsPanel);
    L.DomEvent.disableScrollPropagation(favsPanel);
    favsPanel.addEventListener('click', handleSavedLocationsPanelClick);
    mapContainer.appendChild(favsPanel);
    savedLocationsState.panelEl = favsPanel;

    const rankingPanel = document.createElement('div');
    rankingPanel.id = 'map-ranking-panel';
    rankingPanel.className = 'map-ranking-panel is-hidden';
    rankingPanel.setAttribute('role', 'region');
    rankingPanel.setAttribute('aria-label', 'Ranking comparativo multi-sítios');
    rankingPanel.setAttribute('tabindex', '-1');
    L.DomEvent.disableClickPropagation(rankingPanel);
    L.DomEvent.disableScrollPropagation(rankingPanel);
    rankingPanel.addEventListener('click', handleSiteRankingPanelClick);
    mapContainer.appendChild(rankingPanel);
    siteRankingState.panelEl = rankingPanel;
  }

  document.addEventListener('keydown', handleAreaMeasureGlobalKeydown);

  const PowerGridNoticeControl = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const container = L.DomUtil.create('div', 'leaflet-control map-powergrid-notice');
      container.setAttribute('role', 'status');
      container.setAttribute('aria-live', 'polite');
      L.DomEvent.disableClickPropagation(container);
      powerGridNoticeEl = container;
      return container;
    }
  });
  new PowerGridNoticeControl().addTo(map);

  const EnvLayerNoticeControl = L.Control.extend({
    options: { position: 'topleft' },
    onAdd() {
      const container = L.DomUtil.create('div', 'leaflet-control map-powergrid-notice map-env-notice');
      container.setAttribute('role', 'status');
      container.setAttribute('aria-live', 'polite');
      L.DomEvent.disableClickPropagation(container);
      envLayerNoticeEl = container;
      return container;
    }
  });
  new EnvLayerNoticeControl().addTo(map);

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  const CoordsBadgeControl = L.Control.extend({
    options: { position: 'bottomleft' },
    onAdd() {
      const container = L.DomUtil.create('div', 'leaflet-control map-coords-badge');
      container.setAttribute('aria-live', 'off');
      container.textContent = 'Lat — | Lon —';
      L.DomEvent.disableClickPropagation(container);
      coordsBadgeEl = container;
      return container;
    }
  });
  new CoordsBadgeControl().addTo(map);
  L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);
  if (map.attributionControl && isMobileMapViewport()) {
    map.attributionControl.setPosition('bottomleft');
  }

  const GlobalViewControl = L.Control.extend({
    options: { position: 'bottomright' },
    onAdd() {
      const container = L.DomUtil.create('div', 'leaflet-bar leaflet-control map-custom-control');
      const btn = L.DomUtil.create('button', 'map-ctrl-btn', container);
      btn.type = 'button';
      btn.title = 'Visão global';
      btn.setAttribute('aria-label', 'Voltar à visão global do mapa');
      btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
      L.DomEvent.disableClickPropagation(container);
      L.DomEvent.on(btn, 'click', () => resetGlobalView());
      return container;
    }
  });
  const GeolocateControl = L.Control.extend({
    options: { position: 'bottomright' },
    onAdd() {
      const container = L.DomUtil.create('div', 'leaflet-bar leaflet-control map-custom-control');
      const btn = L.DomUtil.create('button', 'map-ctrl-btn', container);
      btn.type = 'button';
      btn.id = 'map-geolocate-ctrl';
      btn.title = 'Minha localização (fallback Brasil)';
      btn.setAttribute('aria-label', 'Centralizar na minha localização');
      btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/><circle cx="12" cy="12" r="7"/></svg>';
      L.DomEvent.disableClickPropagation(container);
      L.DomEvent.on(btn, 'click', () => requestUserGeolocation());
      return container;
    }
  });
  new GeolocateControl().addTo(map);
  new GlobalViewControl().addTo(map);

  map.on('baselayerchange', (e) => {
    if (!e || typeof e.name !== 'string') return;
    if (e.name === VECTOR_LAYER_NAME || e.layer === vectorMapLayer) {
      activeLayerName = VECTOR_LAYER_NAME;
      try {
        localStorage.setItem(MAP_BASE_LAYER_STORAGE_KEY, VECTOR_LAYER_NAME);
        localStorage.setItem(MAP_LAYER_STORAGE_KEY, VECTOR_LAYER_NAME);
      } catch (_) {}
      activateOptionalVectorLayer().catch(() => fallbackFromVectorLayer());
      return;
    }
    if (!Object.prototype.hasOwnProperty.call(baseLayers, e.name)) {
      return;
    }
    activeLayerName = e.name;
    try {
      localStorage.setItem(MAP_BASE_LAYER_STORAGE_KEY, e.name);
      localStorage.setItem(MAP_LAYER_STORAGE_KEY, e.name);
    } catch (_) {}
  });

  map.on('overlayadd', (e) => {
    if (e.layer === powerGridLayer) {
      powerGridActive = true;
      powerGridLastBboxKey = '';
      schedulePowerGridFetch(true);
    } else if (e.layer === envLayer) {
      envLayerActive = true;
      envLayerLastBboxKey = '';
      scheduleEnvLayerFetch(true);
    }
  });

  map.on('overlayremove', (e) => {
    if (e.layer === powerGridLayer) {
      powerGridActive = false;
      cancelPowerGridWork();
      if (powerGridLayer) powerGridLayer.clearLayers();
      powerGridLastBboxKey = '';
      loadedSubstations = [];
      hidePowerGridNotice();
      syncNearestSubstationForCurrentPin({ refresh: true });
    } else if (e.layer === envLayer) {
      envLayerActive = false;
      cancelEnvLayerWork();
      if (envLayer) envLayer.clearLayers();
      envLayerLastBboxKey = '';
      hideEnvLayerNotice();
    }
  });

  map.on('moveend', () => {
    if (powerGridActive) {
      schedulePowerGridFetch(false);
    }
    if (envLayerActive) {
      scheduleEnvLayerFetch(false);
    }
  });

  map.on('mousemove', (e) => {
    const wrapped = e.latlng.wrap();
    updateCoordsBadge(wrapped.lat, wrapped.lng, false);
  });

  map.on('mouseout', () => {
    if (currentLat !== null && currentLon !== null) {
      updateCoordsBadge(currentLat, currentLon, true);
    } else if (coordsBadgeEl) {
      coordsBadgeEl.textContent = 'Lat — | Lon —';
      coordsBadgeEl.classList.remove('is-selected');
    }
  });

  map.on('click', (e) => {
    const wrapped = e.latlng.wrap();
    const coords = normalizeCoords(wrapped.lat, wrapped.lng);
    updateCoordsBadge(coords.lat, coords.lon, true);
    if (areaMeasureState.active) {
      addAreaMeasureVertex(coords.lat, coords.lon);
      return;
    }
    if (distanceMeasureState.active) {
      addDistanceMeasurePoint(coords.lat, coords.lon);
      return;
    }
    ensureRenewHubConfirmStyles();
    clearPendingMapClickMarker();
    pendingMapClickCoords = { lat: coords.lat, lon: coords.lon };
    pendingMapClickMarker = L.marker([coords.lat, coords.lon], { icon: createMapMarkerIcon() })
      .addTo(map)
      .bindPopup(
        `<div class="map-popup">
          <strong>Usar esta localização?</strong>
          <div class="map-popup-coords">${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}</div>
          <div style="font-size:0.8rem;color:#cbd5e1;margin-top:4px;">Confirmar para buscar dados solares (NASA POWER) e previsão 24h (Open-Meteo).</div>
          <div class="map-popup-confirm-actions">
            <button type="button" class="map-popup-confirm-btn is-confirm" data-confirm-map-click>Confirmar</button>
            <button type="button" class="map-popup-confirm-btn" data-cancel-map-click>Cancelar</button>
          </div>
        </div>`
      );
    pendingMapClickMarker.on('popupopen', (popupEv) => {
      const popupEl = popupEv && popupEv.popup ? popupEv.popup.getElement() : null;
      if (!popupEl) return;
      const cBtn = popupEl.querySelector('[data-confirm-map-click]');
      const xBtn = popupEl.querySelector('[data-cancel-map-click]');
      if (cBtn) {
        cBtn.addEventListener('click', (clickEv) => {
          clickEv.preventDefault();
          clickEv.stopPropagation();
          const target = pendingMapClickCoords;
          clearPendingMapClickMarker();
          if (target) {
            currentLocationLabel = '';
            setLocation(target.lat, target.lon);
          }
        });
      }
      if (xBtn) {
        xBtn.addEventListener('click', (clickEv) => {
          clickEv.preventDefault();
          clickEv.stopPropagation();
          clearPendingMapClickMarker();
          if (currentLat !== null && currentLon !== null) {
            updateCoordsBadge(currentLat, currentLon, true);
          }
          showCoordsFeedback('Seleção no mapa cancelada.', { isError: false, restoreAfterMs: 3500 });
        });
      }
      popupEl.addEventListener('keydown', (keyEv) => {
        if (keyEv.key === 'Escape') {
          keyEv.preventDefault();
          clearPendingMapClickMarker();
          if (currentLat !== null && currentLon !== null) {
            updateCoordsBadge(currentLat, currentLon, true);
          }
          showCoordsFeedback('Seleção no mapa cancelada.', { isError: false, restoreAfterMs: 3500 });
        }
      });
      if (cBtn && typeof cBtn.focus === 'function') {
        try { cBtn.focus(); } catch (_) {}
      }
    });
    pendingMapClickMarker.openPopup();
    showCoordsFeedback(`Ponto marcado (${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}). Confirme no popup para carregar dados.`, {
      isError: false,
      restoreAfterMs: 6000
    });
  });

  const mapElForLinks = document.getElementById('map');
  if (mapElForLinks) {
    mapElForLinks.addEventListener('click', (ev) => {
      const confirmMapBtn = ev.target && ev.target.closest ? ev.target.closest('[data-confirm-map-click]') : null;
      if (confirmMapBtn) {
        ev.preventDefault();
        ev.stopPropagation();
        const target = pendingMapClickCoords;
        clearPendingMapClickMarker();
        if (target) {
          currentLocationLabel = '';
          setLocation(target.lat, target.lon);
        }
        return;
      }
      const cancelMapBtn = ev.target && ev.target.closest ? ev.target.closest('[data-cancel-map-click]') : null;
      if (cancelMapBtn) {
        ev.preventDefault();
        ev.stopPropagation();
        clearPendingMapClickMarker();
        if (currentLat !== null && currentLon !== null) {
          updateCoordsBadge(currentLat, currentLon, true);
        }
        showCoordsFeedback('Seleção no mapa cancelada.', { isError: false, restoreAfterMs: 3500 });
        return;
      }
      const hubBtn = ev.target && ev.target.closest ? ev.target.closest('[data-wind-hub-height]') : null;
      if (hubBtn) {
        ev.preventDefault();
        ev.stopPropagation();
        const nextHeight = parseInt(hubBtn.getAttribute('data-wind-hub-height'), 10);
        if (WIND_PROFILE_HUB_HEIGHTS.includes(nextHeight)) {
          updatePopupWindProfileHubHeight(nextHeight, hubBtn);
        }
        return;
      }
      const horizonBtn = ev.target && ev.target.closest ? ev.target.closest('[data-analyze-horizon]') : null;
      if (horizonBtn) {
        ev.preventDefault();
        ev.stopPropagation();
        analyzeCurrentLocationHorizon();
        return;
      }
      const rankingBtn = ev.target && ev.target.closest ? ev.target.closest('[data-add-site-ranking]') : null;
      if (rankingBtn) {
        ev.preventDefault();
        ev.stopPropagation();
        addCurrentLocationToSiteRanking(rankingBtn);
        return;
      }
      const obstacleToggleBtn = ev.target && ev.target.closest ? ev.target.closest('[data-obstacle-shadow-toggle]') : null;
      if (obstacleToggleBtn) {
        ev.preventDefault();
        ev.stopPropagation();
        toggleObstacleShadowOverlay(obstacleToggleBtn);
        return;
      }
      const summaryBtn = ev.target && ev.target.closest ? ev.target.closest('[data-copy-pin-summary]') : null;
      if (summaryBtn) {
        ev.preventDefault();
        ev.stopPropagation();
        copyCurrentPinSummary(summaryBtn);
        return;
      }
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-copy-pin-link], [data-copy-point-link]') : null;
      if (!btn) return;
      ev.preventDefault();
      ev.stopPropagation();
      copyCurrentPointLink(btn);
    });

    mapElForLinks.addEventListener('input', (ev) => {
      const tiltEl = ev.target && ev.target.closest ? ev.target.closest('[data-roof-tilt-range], [data-roof-tilt-input]') : null;
      if (tiltEl) {
        ev.stopPropagation();
        handleRoofOrientationTiltEvent(tiltEl, false);
        return;
      }
      const obstacleHeightEl = ev.target && ev.target.closest ? ev.target.closest('[data-obstacle-height-input]') : null;
      if (obstacleHeightEl) {
        ev.stopPropagation();
        handleObstacleShadowInputEvent(obstacleHeightEl, false);
        return;
      }
      const offGridInputEl = ev.target && ev.target.closest ? ev.target.closest('[data-offgrid-load-input], [data-offgrid-autonomy-input]') : null;
      if (offGridInputEl) {
        ev.stopPropagation();
        handleOffGridInputEvent(offGridInputEl, false);
      }
    });

    mapElForLinks.addEventListener('change', (ev) => {
      const tiltEl = ev.target && ev.target.closest ? ev.target.closest('[data-roof-tilt-range], [data-roof-tilt-input]') : null;
      if (tiltEl) {
        ev.stopPropagation();
        handleRoofOrientationTiltEvent(tiltEl, true);
        return;
      }
      const obstacleCtrlEl = ev.target && ev.target.closest ? ev.target.closest('[data-obstacle-height-input], [data-obstacle-quadrant-select]') : null;
      if (obstacleCtrlEl) {
        ev.stopPropagation();
        handleObstacleShadowInputEvent(obstacleCtrlEl, true);
        return;
      }
      const offGridCtrlEl = ev.target && ev.target.closest ? ev.target.closest('[data-offgrid-load-input], [data-offgrid-autonomy-input], [data-offgrid-battery-select]') : null;
      if (offGridCtrlEl) {
        ev.stopPropagation();
        handleOffGridInputEvent(offGridCtrlEl, true);
      }
    });

    mapElForLinks.addEventListener('toggle', (ev) => {
      const detailsEl = ev.target;
      if (detailsEl && detailsEl.matches && detailsEl.matches('[data-roof-rose-block]')) {
        roofOrientationDetailsOpen = Boolean(detailsEl.open);
      } else if (detailsEl && detailsEl.matches && detailsEl.matches('[data-obstacle-shadow-block]')) {
        obstacleShadowDetailsOpen = Boolean(detailsEl.open);
      } else if (detailsEl && detailsEl.matches && detailsEl.matches('[data-offgrid-block]')) {
        offGridDetailsOpen = Boolean(detailsEl.open);
      }
    }, true);
  }

  if (typeof ResizeObserver === 'function') {
    if (mapElForLinks) {
      const resizeObserver = new ResizeObserver(() => {
        if (map) map.invalidateSize({ animate: false });
      });
      resizeObserver.observe(mapElForLinks);
    }
  }

  const deepLink = parseMapDeepLink();
  if (deepLink) {
    setLocation(deepLink.lat, deepLink.lon, '', { zoom: deepLink.zoom, fly: false });
  }
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function updateCoordsBadge(lat, lon, isSelected = false) {
  if (!coordsBadgeEl) return;
  const coords = normalizeCoords(lat, lon);
  const latHem = coords.lat >= 0 ? 'N' : 'S';
  const lonHem = coords.lon >= 0 ? 'L' : 'O';
  coordsBadgeEl.textContent = `${Math.abs(coords.lat).toFixed(4)}°${latHem}, ${Math.abs(coords.lon).toFixed(4)}°${lonHem}`;
  coordsBadgeEl.classList.toggle('is-selected', Boolean(isSelected));
}

function createMapMarkerIcon() {
  return L.divIcon({
    className: 'renew-map-pin-wrapper',
    html: '<svg class="renew-map-pin-svg" width="32" height="40" viewBox="0 0 32 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><linearGradient id="rhPinGrad" x1="6" y1="2" x2="26" y2="38" gradientUnits="userSpaceOnUse"><stop stop-color="#22d3ee"/><stop offset="1" stop-color="#34d399"/></linearGradient></defs><path d="M16 2C9.373 2 4 7.373 4 14c0 8.8 10.7 21.1 11.2 21.64a1.15 1.15 0 0 0 1.6 0C17.3 35.1 28 22.8 28 14 28 7.373 22.627 2 16 2Z" fill="url(#rhPinGrad)" stroke="#04131c" stroke-width="2"/><circle cx="16" cy="14" r="5" fill="#04131c"/><circle cx="16" cy="14" r="2.4" fill="#eef3f8"/></svg>',
    iconSize: [32, 40],
    iconAnchor: [16, 40],
    popupAnchor: [0, -36]
  });
}

function createHubMarkerIcon(kind) {
  const safeKind = kind === 'wind' ? 'wind' : (kind === 'hybrid' ? 'hybrid' : 'solar');
  const sun = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2.4" fill="currentColor"/><path d="M8 1.4v1.6M8 13v1.6M1.4 8h1.6M13 8h1.6M3.1 3.1l1.1 1.1M11.8 11.8l1.1 1.1M12.9 3.1l-1.1 1.1M4.2 11.8l-1.1 1.1" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
  const turbine = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 8.2 8 14.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="8" cy="7.4" r="1.15" fill="currentColor"/><path d="M8 7.4 12.8 4.6M8 7.4 4.1 3.8M8 7.4 6.2 12.6" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
  const hybrid = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="5.2" cy="6.2" r="1.7" fill="#22d3ee"/><path d="M10.6 8.1 10.6 13.2" stroke="#34d399" stroke-width="1.3" stroke-linecap="round"/><circle cx="10.6" cy="7.4" r="1" fill="#34d399"/><path d="M10.6 7.4 13.6 5.6M10.6 7.4 8.4 5.2" stroke="#34d399" stroke-width="1.2" stroke-linecap="round"/></svg>';
  const glyph = safeKind === 'wind' ? turbine : (safeKind === 'hybrid' ? hybrid : sun);
  return L.divIcon({
    className: `renew-hub-pin-wrapper is-${safeKind}`,
    html: `<span class="renew-hub-marker">${glyph}</span>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    tooltipAnchor: [0, -16]
  });
}

function createRenewableHubsLayer() {
  const group = L.layerGroup();
  RENEWABLE_HUBS.forEach((hub) => {
    const hubMarker = L.marker([hub.lat, hub.lon], {
      icon: createHubMarkerIcon(hub.kind),
      keyboard: true,
      title: hub.name
    });
    hubMarker.bindTooltip(
      `<div class="hub-tooltip"><span class="hub-tooltip-type">${escapeHtml(hub.type)}</span><strong>${escapeHtml(hub.name)}</strong></div>`,
      { direction: 'top', opacity: 0.96, className: 'renew-hub-tooltip', permanent: false }
    );
    hubMarker.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      if (areaMeasureState.active) {
        const coords = normalizeCoords(hub.lat, hub.lon);
        addAreaMeasureVertex(coords.lat, coords.lon);
        return;
      }
      if (distanceMeasureState.active) {
        const coords = normalizeCoords(hub.lat, hub.lon);
        addDistanceMeasurePoint(coords.lat, coords.lon);
        return;
      }
      setLocation(hub.lat, hub.lon, hub.label, { zoom: hub.zoom || 8, fly: true });
    });
    hubMarker.addTo(group);
  });
  return group;
}

function showPowerGridNotice(message, tone = 'info') {
  if (!powerGridNoticeEl) return;
  const safeTone = ['info', 'warn', 'error', 'ok'].includes(tone) ? tone : 'info';
  powerGridNoticeEl.classList.remove('is-info', 'is-warn', 'is-error', 'is-ok');
  powerGridNoticeEl.classList.add('is-visible', `is-${safeTone}`);
  powerGridNoticeEl.textContent = message;
}

function hidePowerGridNotice() {
  if (!powerGridNoticeEl) return;
  powerGridNoticeEl.classList.remove('is-visible', 'is-info', 'is-warn', 'is-error', 'is-ok');
  powerGridNoticeEl.textContent = '';
}

function cancelPowerGridWork() {
  powerGridRequestSeq += 1;
  if (powerGridDebounceTimer) {
    clearTimeout(powerGridDebounceTimer);
    powerGridDebounceTimer = null;
  }
  if (powerGridAbortController) {
    try {
      powerGridAbortController.abort();
    } catch (_) {}
    powerGridAbortController = null;
  }
}

function isValidOverpassResponse(data) {
  if (!data || typeof data !== 'object') return false;
  if (!Array.isArray(data.elements)) return false;
  if (typeof data.remark === 'string' && data.remark.trim() !== '') return false;
  return true;
}

function getCachedPowerGridData(key) {
  if (!key || !powerGridCache.has(key)) return null;
  const entry = powerGridCache.get(key);
  if (!entry || (Date.now() - entry.ts) > POWER_GRID_CACHE_TTL_MS) {
    powerGridCache.delete(key);
    return null;
  }
  // LRU refresh
  powerGridCache.delete(key);
  powerGridCache.set(key, entry);
  return entry.elements;
}

function setCachedPowerGridData(key, elements) {
  if (!key || !Array.isArray(elements)) return;
  if (powerGridCache.has(key)) {
    powerGridCache.delete(key);
  }
  powerGridCache.set(key, { ts: Date.now(), elements });
  while (powerGridCache.size > POWER_GRID_CACHE_MAX_ENTRIES) {
    const oldestKey = powerGridCache.keys().next().value;
    powerGridCache.delete(oldestKey);
  }
}

function formatVoltageTag(rawVoltage) {
  if (!rawVoltage) return '';
  const parts = String(rawVoltage)
    .split(/[;,]/)
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => {
      const num = Number(v);
      if (Number.isFinite(num) && num >= 1000) {
        const kv = num / 1000;
        return Number.isInteger(kv) ? `${kv} kV` : `${kv.toFixed(1)} kV`;
      }
      return v;
    });
  return parts.join(' / ');
}

function buildPowerFeatureTooltip(kindLabel, tags = {}) {
  const name = tags.name || tags.ref || kindLabel;
  const voltage = formatVoltageTag(tags.voltage);
  const operator = tags.operator || '';
  const lines = [`<strong>${escapeHtml(name)}</strong>`];
  if (tags.name || tags.ref) {
    lines.push(`<span>${escapeHtml(kindLabel)}</span>`);
  }
  if (voltage) {
    lines.push(`<span>Tensão: ${escapeHtml(voltage)}</span>`);
  }
  if (operator) {
    lines.push(`<span>Operador: ${escapeHtml(operator)}</span>`);
  }
  return `<div class="hub-tooltip">${lines.join('<br>')}</div>`;
}

function buildPowerFeaturePopupHtml(kindLabel, tags = {}) {
  const name = tags.name || tags.ref || kindLabel;
  const voltage = formatVoltageTag(tags.voltage);
  const operator = tags.operator ? String(tags.operator).trim() : '';
  const substationType = tags.substation ? String(tags.substation).trim() : '';
  const details = [
    `<div class="power-popup-meta"><span>Tipo:</span> <b>${escapeHtml(kindLabel)}</b></div>`
  ];
  if (voltage) {
    details.push(`<div class="power-popup-meta"><span>Tensão:</span> <b>${escapeHtml(voltage)}</b></div>`);
  }
  if (operator) {
    details.push(`<div class="power-popup-meta"><span>Operador:</span> <b>${escapeHtml(operator)}</b></div>`);
  }
  if (substationType) {
    details.push(`<div class="power-popup-meta"><span>Função:</span> <b>${escapeHtml(substationType)}</b></div>`);
  }
  return `<div class="power-popup">
    <div class="power-popup-title">${escapeHtml(name)}</div>
    ${details.join('')}
  </div>`;
}

function toValidCoord(value, min, max) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function extractSubstationCoords(el) {
  if (!el || typeof el !== 'object') return null;
  const directLat = toValidCoord(el.lat, -90, 90);
  const directLon = toValidCoord(el.lon, -180, 180);
  if (directLat !== null && directLon !== null) {
    return { lat: directLat, lon: directLon };
  }
  if (el.center && typeof el.center === 'object') {
    const cLat = toValidCoord(el.center.lat, -90, 90);
    const cLon = toValidCoord(el.center.lon, -180, 180);
    if (cLat !== null && cLon !== null) {
      return { lat: cLat, lon: cLon };
    }
  }
  if (el.bounds && typeof el.bounds === 'object') {
    const minLat = toValidCoord(el.bounds.minlat, -90, 90);
    const maxLat = toValidCoord(el.bounds.maxlat, -90, 90);
    const minLon = toValidCoord(el.bounds.minlon, -180, 180);
    const maxLon = toValidCoord(el.bounds.maxlon, -180, 180);
    if (minLat !== null && maxLat !== null && minLon !== null && maxLon !== null) {
      return { lat: (minLat + maxLat) / 2, lon: (minLon + maxLon) / 2 };
    }
  }
  if (Array.isArray(el.geometry) && el.geometry.length > 0) {
    let sumLat = 0;
    let sumLon = 0;
    let count = 0;
    for (const pt of el.geometry) {
      if (!pt || typeof pt !== 'object') continue;
      const gLat = toValidCoord(pt.lat, -90, 90);
      const gLon = toValidCoord(pt.lon, -180, 180);
      if (gLat !== null && gLon !== null) {
        sumLat += gLat;
        sumLon += gLon;
        count++;
      }
    }
    if (count > 0) {
      return { lat: sumLat / count, lon: sumLon / count };
    }
  }
  return null;
}

function extractSubstationsFromOverpassElements(elements) {
  if (!Array.isArray(elements)) return [];
  const result = [];
  const seen = new Set();
  for (const el of elements) {
    if (!el || typeof el !== 'object') continue;
    const tags = el.tags || {};
    if (tags.power !== 'substation') continue;
    const coords = extractSubstationCoords(el);
    if (!coords) continue;
    const id = el.id !== undefined && el.id !== null ? `${el.type || 'node'}/${el.id}` : '';
    if (id) {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    result.push({
      id,
      name: String(tags.name || tags.ref || '').trim(),
      lat: coords.lat,
      lon: coords.lon,
      voltage: formatVoltageTag(tags.voltage),
      operator: String(tags.operator || '').trim(),
      substationType: String(tags.substation || '').trim()
    });
  }
  return result;
}

function bearingToCardinalEn(deg) {
  if (typeof deg !== 'number' || !Number.isFinite(deg)) return 'N';
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return CARDINAL_DIRS_EN[idx];
}

function computeNearestSubstation(pinLat, pinLon, substations) {
  const lat = toValidCoord(pinLat, -90, 90);
  const lon = toValidCoord(pinLon, -180, 180);
  if (lat === null || lon === null) {
    return { available: false, reason: 'invalid_coords', totalLoaded: 0 };
  }
  if (!Array.isArray(substations) || substations.length === 0) {
    return { available: false, reason: 'no_substations', totalLoaded: 0 };
  }

  let best = null;
  let bestDistKm = Infinity;
  let totalLoaded = 0;

  for (const raw of substations) {
    if (!raw || typeof raw !== 'object') continue;
    const coords = extractSubstationCoords(raw);
    if (!coords) continue;
    const distM = haversineDistanceM(lat, lon, coords.lat, coords.lon);
    if (!Number.isFinite(distM) || distM < 0) continue;
    totalLoaded++;
    const distKm = distM / 1000;
    if (distKm < bestDistKm) {
      const tags = (raw.tags && typeof raw.tags === 'object') ? raw.tags : {};
      const rawName = typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : String(tags.name || tags.ref || '').trim();
      const rawVoltage = typeof raw.voltage === 'string' && raw.voltage.trim()
        ? raw.voltage.trim()
        : formatVoltageTag(tags.voltage);
      const rawOperator = typeof raw.operator === 'string' && raw.operator.trim()
        ? raw.operator.trim()
        : String(tags.operator || '').trim();
      const rawType = typeof raw.substationType === 'string' && raw.substationType.trim()
        ? raw.substationType.trim()
        : String(tags.substation || '').trim();
      bestDistKm = distKm;
      best = {
        id: raw.id !== undefined && raw.id !== null ? String(raw.id) : '',
        name: rawName || 'Subestação OSM',
        lat: coords.lat,
        lon: coords.lon,
        voltage: rawVoltage,
        operator: rawOperator,
        substationType: rawType
      };
    }
  }

  if (!best || !Number.isFinite(bestDistKm) || totalLoaded === 0) {
    return { available: false, reason: 'no_substations', totalLoaded: 0 };
  }

  const isZeroDist = bestDistKm < 1e-6;
  const rawBearing = isZeroDist ? 0 : computeInitialBearingDeg(lat, lon, best.lat, best.lon);
  const bearingDeg = (!isZeroDist && typeof rawBearing === 'number' && Number.isFinite(rawBearing)) ? Math.round(rawBearing) % 360 : 0;
  const cardinal = isZeroDist ? '' : bearingToCardinalEn(bearingDeg);

  let tier;
  let tierLabel;
  let tierIcon;
  if (bestDistKm <= 2) {
    tier = 'low';
    tierLabel = 'Conexão Próxima (≤ 2 km)';
    tierIcon = '⚡';
  } else if (bestDistKm <= 10) {
    tier = 'moderate';
    tierLabel = 'Conexão Moderada (2–10 km)';
    tierIcon = '🔌';
  } else {
    tier = 'high';
    tierLabel = 'Conexão Distante (> 10 km)';
    tierIcon = '⚠️';
  }

  return {
    available: true,
    id: best.id,
    name: best.name,
    distanceKm: Number(bestDistKm.toFixed(3)),
    bearingDeg,
    cardinal,
    voltage: best.voltage,
    operator: best.operator,
    substationType: best.substationType,
    lat: best.lat,
    lon: best.lon,
    tier,
    tierLabel,
    tierIcon,
    totalLoaded
  };
}

function syncNearestSubstationForCurrentPin(options = {}) {
  let next = null;
  if (powerGridActive && Array.isArray(loadedSubstations) && loadedSubstations.length > 0 && currentLat !== null && currentLon !== null) {
    const computed = computeNearestSubstation(currentLat, currentLon, loadedSubstations);
    if (computed && computed.available) {
      next = computed;
    }
  }
  currentMetrics.nearestSubstation = next;
  if (options.refresh !== false) {
    if (typeof refreshCurrentSiteViabilitySync === 'function') {
      refreshCurrentSiteViabilitySync();
    } else {
      if (typeof updateMarkerPopup === 'function' && marker) {
        updateMarkerPopup();
      }
      if (typeof emitRenewHubUpdate === 'function') {
        emitRenewHubUpdate('renewhub:data-updated');
      }
    }
  }
  return next;
}

function renderPowerGridElements(elements) {
  if (!powerGridLayer) return { linesCount: 0, substationsCount: 0 };
  powerGridLayer.clearLayers();
  const safeElements = Array.isArray(elements) ? elements.slice(0, POWER_GRID_MAX_ELEMENTS) : [];

  let linesCount = 0;
  let substationsCount = 0;

  safeElements.forEach((el) => {
    if (!el || typeof el !== 'object') return;
    const tags = el.tags || {};
    if (el.type === 'way' && tags.power === 'line' && Array.isArray(el.geometry) && el.geometry.length >= 2) {
      const latlngs = el.geometry
        .filter((pt) => pt && Number.isFinite(pt.lat) && Number.isFinite(pt.lon))
        .map((pt) => [pt.lat, pt.lon]);
      if (latlngs.length < 2) return;
      const voltageNum = Number(String(tags.voltage || '').split(/[;,]/)[0]);
      const isHighVoltage = Number.isFinite(voltageNum) && voltageNum >= 138000;
      const line = L.polyline(latlngs, {
        color: isHighVoltage ? '#f97316' : '#f59e0b',
        weight: isHighVoltage ? 3 : 2,
        opacity: 0.9,
        renderer: getSharedCanvasRenderer()
      });
      line.bindTooltip(buildPowerFeatureTooltip('Linha de Transmissão', tags), {
        sticky: true,
        opacity: 0.96,
        className: 'renew-hub-tooltip'
      });
      line.bindPopup(buildPowerFeaturePopupHtml('Linha de Transmissão', tags), { maxWidth: 280 });
      line.addTo(powerGridLayer);
      linesCount++;
    } else if (tags.power === 'substation') {
      const tooltipHtml = buildPowerFeatureTooltip('Subestação', tags);
      const popupHtml = buildPowerFeaturePopupHtml('Subestação', tags);
      if (el.type === 'way' && Array.isArray(el.geometry) && el.geometry.length >= 3) {
        const latlngs = el.geometry
          .filter((pt) => pt && Number.isFinite(pt.lat) && Number.isFinite(pt.lon))
          .map((pt) => [pt.lat, pt.lon]);
        if (latlngs.length >= 3) {
          const poly = L.polygon(latlngs, {
            color: '#ea580c',
            fillColor: '#f59e0b',
            fillOpacity: 0.35,
            weight: 2,
            renderer: getSharedCanvasRenderer()
          });
          poly.bindTooltip(tooltipHtml, {
            sticky: true,
            opacity: 0.96,
            className: 'renew-hub-tooltip'
          });
          poly.bindPopup(popupHtml, { maxWidth: 280 });
          poly.addTo(powerGridLayer);
          substationsCount++;
          return;
        }
      }
      const coords = extractSubstationCoords(el);
      if (coords) {
        const subMarker = L.circleMarker([coords.lat, coords.lon], {
          radius: 6,
          color: '#ea580c',
          fillColor: '#fde047',
          fillOpacity: 0.92,
          weight: 2,
          renderer: getSharedCanvasRenderer()
        });
        subMarker.bindTooltip(tooltipHtml, {
          direction: 'top',
          opacity: 0.96,
          className: 'renew-hub-tooltip'
        });
        subMarker.bindPopup(popupHtml, { maxWidth: 280 });
        subMarker.addTo(powerGridLayer);
        substationsCount++;
      }
    }
  });

  loadedSubstations = extractSubstationsFromOverpassElements(safeElements);
  syncNearestSubstationForCurrentPin({ refresh: true });

  return { linesCount, substationsCount };
}

function schedulePowerGridFetch(immediate = false) {
  if (!powerGridActive || !map || !powerGridLayer) return;

  if (map.getZoom() < POWER_GRID_MIN_ZOOM) {
    cancelPowerGridWork();
    powerGridLayer.clearLayers();
    powerGridLastBboxKey = '';
    loadedSubstations = [];
    showPowerGridNotice(`Aproxime o zoom (z ≥ ${POWER_GRID_MIN_ZOOM}) para carregar subestações e linhas OSM`, 'warn');
    syncNearestSubstationForCurrentPin({ refresh: true });
    return;
  }

  if (powerGridDebounceTimer) {
    clearTimeout(powerGridDebounceTimer);
    powerGridDebounceTimer = null;
  }

  const delay = immediate ? 80 : POWER_GRID_DEBOUNCE_MS;
  powerGridDebounceTimer = setTimeout(() => {
    powerGridDebounceTimer = null;
    fetchPowerGridForCurrentView();
  }, delay);
}

async function fetchPowerGridForCurrentView() {
  if (!powerGridActive || !map || !powerGridLayer) return;
  if (map.getZoom() < POWER_GRID_MIN_ZOOM) {
    powerGridLayer.clearLayers();
    powerGridLastBboxKey = '';
    loadedSubstations = [];
    showPowerGridNotice(`Aproxime o zoom (z ≥ ${POWER_GRID_MIN_ZOOM}) para carregar subestações e linhas OSM`, 'warn');
    syncNearestSubstationForCurrentPin({ refresh: true });
    return;
  }

  const bounds = map.getBounds();
  const sw = bounds.getSouthWest().wrap();
  const ne = bounds.getNorthEast().wrap();
  const south = Math.max(-85, Math.min(85, sw.lat));
  const north = Math.max(-85, Math.min(85, ne.lat));
  let west = sw.lng;
  let east = ne.lng;
  if (west > east) {
    // Evita bbox invertida no antimeridiano
    east = 180;
  }

  const bboxKey = [south, west, north, east].map((n) => n.toFixed(3)).join(',');
  if (bboxKey === powerGridLastBboxKey) return;

  cancelPowerGridWork();
  const reqSeq = ++powerGridRequestSeq;

  const cachedElements = getCachedPowerGridData(bboxKey);
  if (cachedElements) {
    const counts = renderPowerGridElements(cachedElements);
    powerGridLastBboxKey = bboxKey;
    if (counts.linesCount === 0 && counts.substationsCount === 0) {
      showPowerGridNotice('Nenhuma subestação ou linha mapeada nesta área (OSM).', 'info');
    } else {
      showPowerGridNotice(`Rede Elétrica: ${counts.linesCount} linha(s) • ${counts.substationsCount} subestação(ões)`, 'ok');
    }
    return;
  }

  const controller = new AbortController();
  powerGridAbortController = controller;
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    try {
      controller.abort();
    } catch (_) {}
  }, POWER_GRID_TIMEOUT_MS);

  showPowerGridNotice('Carregando Rede Elétrica (OSM/Overpass)…', 'info');

  const bbox = `${south.toFixed(5)},${west.toFixed(5)},${north.toFixed(5)},${east.toFixed(5)}`;
  const query = `[out:json][timeout:10];(way["power"="line"](${bbox});node["power"="substation"](${bbox});way["power"="substation"](${bbox});relation["power"="substation"](${bbox}););out center geom qt ${POWER_GRID_MAX_ELEMENTS};`;

  try {
    const res = await fetch(OVERPASS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!powerGridActive || powerGridAbortController !== controller || reqSeq !== powerGridRequestSeq) return;

    if (res.status === 429) {
      showPowerGridNotice('Overpass API com limite de requisições (HTTP 429). Aguarde e mova o mapa novamente.', 'warn');
      return;
    }
    if (res.status === 504) {
      showPowerGridNotice('Overpass API sobrecarregada (HTTP 504). Aproxime mais o mapa e tente novamente.', 'warn');
      return;
    }
    if (!res.ok) {
      throw new Error(`Overpass HTTP ${res.status}`);
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType && !contentType.includes('json')) {
      showPowerGridNotice('Overpass API retornou resposta fora do padrão JSON. Mapa operando normalmente.', 'warn');
      return;
    }

    let data;
    try {
      data = await res.json();
    } catch (_) {
      showPowerGridNotice('Não foi possível interpretar a resposta da Overpass API. Mapa operando normalmente.', 'warn');
      return;
    }
    if (!powerGridActive || powerGridAbortController !== controller || reqSeq !== powerGridRequestSeq) return;

    if (!isValidOverpassResponse(data)) {
      showPowerGridNotice('Overpass API retornou aviso ou resposta incompleta (Rede Elétrica). Aproxime o mapa e tente novamente.', 'warn');
      return;
    }

    const elements = data.elements.slice(0, POWER_GRID_MAX_ELEMENTS);
    setCachedPowerGridData(bboxKey, elements);
    const counts = renderPowerGridElements(elements);
    powerGridLastBboxKey = bboxKey;

    if (counts.linesCount === 0 && counts.substationsCount === 0) {
      showPowerGridNotice('Nenhuma subestação ou linha mapeada nesta área (OSM).', 'info');
    } else {
      showPowerGridNotice(`Rede Elétrica: ${counts.linesCount} linha(s) • ${counts.substationsCount} subestação(ões)`, 'ok');
    }
  } catch (err) {
    clearTimeout(timeoutId);
    if (!powerGridActive || powerGridAbortController !== controller || reqSeq !== powerGridRequestSeq) return;
    if (err && err.name === 'AbortError') {
      if (timedOut) {
        showPowerGridNotice('Tempo esgotado na Overpass API. Aproxime mais o mapa e tente novamente.', 'warn');
      }
      return;
    }
    console.warn('Erro Overpass Rede Elétrica:', err);
    showPowerGridNotice('Rede Elétrica indisponível no momento (Overpass). Mapa operando normalmente.', 'error');
  } finally {
    if (powerGridAbortController === controller) {
      powerGridAbortController = null;
    }
  }
}

function showEnvLayerNotice(message, tone = 'info') {
  if (!envLayerNoticeEl) return;
  const safeTone = ['info', 'warn', 'error', 'ok'].includes(tone) ? tone : 'info';
  envLayerNoticeEl.classList.remove('is-info', 'is-warn', 'is-error', 'is-ok');
  envLayerNoticeEl.classList.add('is-visible', `is-${safeTone}`);
  envLayerNoticeEl.textContent = message;
}

function hideEnvLayerNotice() {
  if (!envLayerNoticeEl) return;
  envLayerNoticeEl.classList.remove('is-visible', 'is-info', 'is-warn', 'is-error', 'is-ok');
  envLayerNoticeEl.textContent = '';
}

function cancelEnvLayerWork() {
  if (envLayerDebounceTimer) {
    clearTimeout(envLayerDebounceTimer);
    envLayerDebounceTimer = null;
  }
  if (envLayerAbortController) {
    try {
      envLayerAbortController.abort();
    } catch (_) {}
    envLayerAbortController = null;
  }
}

function getCachedEnvLayerData(key) {
  if (!key || !envLayerCache.has(key)) return null;
  const entry = envLayerCache.get(key);
  if (!entry || (Date.now() - entry.ts) > ENV_LAYER_CACHE_TTL_MS) {
    envLayerCache.delete(key);
    return null;
  }
  // LRU refresh
  envLayerCache.delete(key);
  envLayerCache.set(key, entry);
  return entry.elements;
}

function setCachedEnvLayerData(key, elements) {
  if (!key || !Array.isArray(elements)) return;
  if (envLayerCache.has(key)) {
    envLayerCache.delete(key);
  }
  envLayerCache.set(key, { ts: Date.now(), elements });
  while (envLayerCache.size > ENV_LAYER_CACHE_MAX_ENTRIES) {
    const oldestKey = envLayerCache.keys().next().value;
    envLayerCache.delete(oldestKey);
  }
}

function classifyEnvOsmFeature(tags = {}) {
  if (!tags || typeof tags !== 'object') return null;
  if (tags.boundary === 'protected_area') {
    return { kind: 'protected', label: 'Área Protegida (UC)' };
  }
  if (tags.leisure === 'nature_reserve') {
    return { kind: 'protected', label: 'Reserva Natural' };
  }
  if (tags.natural === 'wetland') {
    return { kind: 'water', label: 'Área Úmida / Brejo' };
  }
  if (tags.natural === 'water') {
    return { kind: 'water', label: 'Corpo Hídrico' };
  }
  return null;
}

function buildEnvFeatureTooltipHtml(featureInfo, tags = {}) {
  const name = tags.name || tags.official_name || featureInfo.label;
  const lines = [`<strong>${escapeHtml(name)}</strong>`];
  if (tags.name || tags.official_name) {
    lines.push(`<span>${escapeHtml(featureInfo.label)}</span>`);
  }
  return `<div class="hub-tooltip">${lines.join('<br>')}</div>`;
}

function buildEnvFeaturePopupHtml(featureInfo, tags = {}) {
  const name = tags.name || tags.official_name || featureInfo.label;
  const details = [];
  details.push(`<div class="env-popup-meta"><span>Categoria:</span> <b>${escapeHtml(featureInfo.label)}</b></div>`);
  if (tags.protect_class) {
    details.push(`<div class="env-popup-meta"><span>Classe de proteção:</span> <b>${escapeHtml(String(tags.protect_class))}</b></div>`);
  }
  if (tags.wetland) {
    details.push(`<div class="env-popup-meta"><span>Tipo:</span> <b>${escapeHtml(String(tags.wetland))}</b></div>`);
  } else if (tags.water) {
    details.push(`<div class="env-popup-meta"><span>Tipo hídrico:</span> <b>${escapeHtml(String(tags.water))}</b></div>`);
  }
  if (tags.operator) {
    details.push(`<div class="env-popup-meta"><span>Gestor:</span> <b>${escapeHtml(String(tags.operator))}</b></div>`);
  }
  return `<div class="env-popup">
    <div class="env-popup-title">${escapeHtml(name)}</div>
    ${details.join('')}
    <div class="env-popup-disclaimer">${escapeHtml(ENV_SCREENING_DISCLAIMER)}</div>
  </div>`;
}

function getEnvFeatureStyle(kind) {
  if (kind === 'protected') {
    return {
      color: '#d97706',
      fillColor: '#65a30d',
      fillOpacity: 0.24,
      weight: 2,
      dashArray: '4 3'
    };
  }
  return {
    color: '#0284c7',
    fillColor: '#38bdf8',
    fillOpacity: 0.26,
    weight: 1.8
  };
}

function renderEnvLayerElements(elements) {
  if (!envLayer) return { protectedCount: 0, waterCount: 0 };
  envLayer.clearLayers();
  const safeElements = Array.isArray(elements) ? elements.slice(0, ENV_LAYER_MAX_ELEMENTS) : [];
  let protectedCount = 0;
  let waterCount = 0;

  safeElements.forEach((el) => {
    if (!el || typeof el !== 'object') return;
    const tags = el.tags || {};
    const info = classifyEnvOsmFeature(tags);
    if (!info) return;

    const style = getEnvFeatureStyle(info.kind);
    const popupHtml = buildEnvFeaturePopupHtml(info, tags);
    const tooltipHtml = buildEnvFeatureTooltipHtml(info, tags);
    let rendered = false;

    const attachAndAdd = (layer) => {
      layer.bindPopup(popupHtml, { maxWidth: 280 });
      layer.bindTooltip(tooltipHtml, {
        sticky: true,
        opacity: 0.95,
        className: 'renew-hub-tooltip'
      });
      layer.addTo(envLayer);
      rendered = true;
    };

    if (el.type === 'way' && Array.isArray(el.geometry) && el.geometry.length >= 3) {
      const latlngs = el.geometry
        .filter((pt) => pt && Number.isFinite(pt.lat) && Number.isFinite(pt.lon))
        .map((pt) => [pt.lat, pt.lon]);
      if (latlngs.length >= 3) {
        attachAndAdd(L.polygon(latlngs, { ...style, renderer: getSharedCanvasRenderer() }));
      }
    } else if (el.type === 'relation' && Array.isArray(el.members)) {
      const rings = [];
      el.members.forEach((m) => {
        if (m && m.role !== 'inner' && Array.isArray(m.geometry) && m.geometry.length >= 3) {
          const ring = m.geometry
            .filter((pt) => pt && Number.isFinite(pt.lat) && Number.isFinite(pt.lon))
            .map((pt) => [pt.lat, pt.lon]);
          if (ring.length >= 3) rings.push(ring);
        }
      });
      if (rings.length > 0) {
        rings.slice(0, 6).forEach((ring) => attachAndAdd(L.polygon(ring, { ...style, renderer: getSharedCanvasRenderer() })));
      } else if (el.bounds && Number.isFinite(el.bounds.minlat) && Number.isFinite(el.bounds.maxlat) && Number.isFinite(el.bounds.minlon) && Number.isFinite(el.bounds.maxlon)) {
        const cLat = (el.bounds.minlat + el.bounds.maxlat) / 2;
        const cLon = (el.bounds.minlon + el.bounds.maxlon) / 2;
        attachAndAdd(L.circleMarker([cLat, cLon], {
          radius: 7,
          color: style.color,
          fillColor: style.fillColor,
          fillOpacity: 0.65,
          weight: 2,
          renderer: getSharedCanvasRenderer()
        }));
      }
    } else if (el.type === 'node' && Number.isFinite(el.lat) && Number.isFinite(el.lon)) {
      attachAndAdd(L.circleMarker([el.lat, el.lon], {
        radius: 6,
        color: style.color,
        fillColor: style.fillColor,
        fillOpacity: 0.65,
        weight: 2,
        renderer: getSharedCanvasRenderer()
      }));
    }

    if (rendered) {
      if (info.kind === 'protected') protectedCount++;
      else waterCount++;
    }
  });

  return { protectedCount, waterCount };
}

function scheduleEnvLayerFetch(immediate = false) {
  if (!envLayerActive || !map || !envLayer) return;

  if (map.getZoom() < ENV_LAYER_MIN_ZOOM) {
    cancelEnvLayerWork();
    envLayer.clearLayers();
    envLayerLastBboxKey = '';
    showEnvLayerNotice(`Aproxime o mapa (zoom ≥ ${ENV_LAYER_MIN_ZOOM}) para carregar Áreas Protegidas/Hídricas (OSM)`, 'warn');
    return;
  }

  if (envLayerDebounceTimer) {
    clearTimeout(envLayerDebounceTimer);
    envLayerDebounceTimer = null;
  }

  const delay = immediate ? 80 : ENV_LAYER_DEBOUNCE_MS;
  envLayerDebounceTimer = setTimeout(() => {
    envLayerDebounceTimer = null;
    fetchEnvLayerForCurrentView();
  }, delay);
}

async function fetchEnvLayerForCurrentView() {
  if (!envLayerActive || !map || !envLayer) return;
  if (map.getZoom() < ENV_LAYER_MIN_ZOOM) {
    showEnvLayerNotice(`Aproxime o mapa (zoom ≥ ${ENV_LAYER_MIN_ZOOM}) para carregar Áreas Protegidas/Hídricas (OSM)`, 'warn');
    return;
  }

  const bounds = map.getBounds();
  const sw = bounds.getSouthWest().wrap();
  const ne = bounds.getNorthEast().wrap();
  const south = Math.max(-85, Math.min(85, sw.lat));
  const north = Math.max(-85, Math.min(85, ne.lat));
  let west = sw.lng;
  let east = ne.lng;
  if (west > east) {
    east = 180;
  }

  const bboxKey = [south, west, north, east].map((n) => n.toFixed(3)).join(',');
  if (bboxKey === envLayerLastBboxKey) return;

  cancelEnvLayerWork();

  const cachedElements = getCachedEnvLayerData(bboxKey);
  if (cachedElements) {
    const counts = renderEnvLayerElements(cachedElements);
    envLayerLastBboxKey = bboxKey;
    if (counts.protectedCount === 0 && counts.waterCount === 0) {
      showEnvLayerNotice('Nenhuma área protegida ou corpo hídrico mapeado nesta área (OSM).', 'info');
    } else {
      showEnvLayerNotice(`Triagem OSM: ${counts.protectedCount} área(s) protegida(s) • ${counts.waterCount} hídrica(s)`, 'ok');
    }
    return;
  }

  const controller = new AbortController();
  envLayerAbortController = controller;
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    try {
      controller.abort();
    } catch (_) {}
  }, ENV_LAYER_TIMEOUT_MS);

  showEnvLayerNotice('Carregando Áreas Protegidas/Hídricas (OSM/Overpass)…', 'info');

  const bbox = `${south.toFixed(5)},${west.toFixed(5)},${north.toFixed(5)},${east.toFixed(5)}`;
  const query = `[out:json][timeout:10];(way["boundary"="protected_area"](${bbox});relation["boundary"="protected_area"](${bbox});way["leisure"="nature_reserve"](${bbox});relation["leisure"="nature_reserve"](${bbox});way["natural"="wetland"](${bbox});relation["natural"="wetland"](${bbox});way["natural"="water"](${bbox}););out geom qt ${ENV_LAYER_MAX_ELEMENTS};`;

  try {
    const res = await fetch(OVERPASS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!envLayerActive || envLayerAbortController !== controller) return;

    if (res.status === 429) {
      showEnvLayerNotice('Overpass API com limite de requisições (HTTP 429) para triagem ambiental. Aguarde e mova o mapa novamente.', 'warn');
      return;
    }
    if (res.status === 504) {
      showEnvLayerNotice('Overpass API sobrecarregada (HTTP 504). Aproxime mais o mapa e tente novamente.', 'warn');
      return;
    }
    if (!res.ok) {
      throw new Error(`Overpass HTTP ${res.status}`);
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType && !contentType.includes('json')) {
      showEnvLayerNotice('Overpass API retornou resposta fora do padrão JSON. Mapa operando normalmente.', 'warn');
      return;
    }

    let data;
    try {
      data = await res.json();
    } catch (_) {
      showEnvLayerNotice('Não foi possível interpretar a resposta da Overpass API. Mapa operando normalmente.', 'warn');
      return;
    }
    if (!envLayerActive || envLayerAbortController !== controller) return;

    if (
      !data ||
      typeof data !== 'object' ||
      !Array.isArray(data.elements) ||
      (typeof data.remark === 'string' && data.remark.trim() !== '')
    ) {
      showEnvLayerNotice('Overpass API retornou aviso ou resposta incompleta (triagem ambiental). Aproxime o mapa e tente novamente.', 'warn');
      return;
    }
    const elements = data.elements.slice(0, ENV_LAYER_MAX_ELEMENTS);
    setCachedEnvLayerData(bboxKey, elements);
    const counts = renderEnvLayerElements(elements);
    envLayerLastBboxKey = bboxKey;

    if (counts.protectedCount === 0 && counts.waterCount === 0) {
      showEnvLayerNotice('Nenhuma área protegida ou corpo hídrico mapeado nesta área (OSM).', 'info');
    } else {
      showEnvLayerNotice(`Triagem OSM: ${counts.protectedCount} área(s) protegida(s) • ${counts.waterCount} hídrica(s)`, 'ok');
    }
  } catch (err) {
    clearTimeout(timeoutId);
    if (!envLayerActive || envLayerAbortController !== controller) return;
    if (err && err.name === 'AbortError') {
      if (timedOut) {
        showEnvLayerNotice('Tempo esgotado na Overpass API (triagem ambiental). Aproxime mais o mapa e tente novamente.', 'warn');
      }
      return;
    }
    console.warn('Erro Overpass Áreas Protegidas/Hídricas:', err);
    showEnvLayerNotice('Triagem ambiental OSM indisponível no momento (Overpass). Mapa operando normalmente.', 'error');
  } finally {
    if (envLayerAbortController === controller) {
      envLayerAbortController = null;
    }
  }
}

let searchDebounceTimer = null;
let lastNominatimRequestAt = 0;
let nominatimQueue = Promise.resolve();

function enqueueNominatim(task) {
  const run = nominatimQueue.then(task, task);
  nominatimQueue = run.then(() => {}, () => {});
  return run;
}
let activeSearchToken = 0;
let lastSearchItems = [];
let activeResultIndex = -1;

function setLocation(lat, lon, label = '', options = {}) {
  if (!map) {
    ensureMapReady().then(() => setLocation(lat, lon, label, options)).catch(() => {});
    return;
  }
  clearPendingMapClickMarker();
  const coords = normalizeCoords(lat, lon);
  const targetZoom = Number.isFinite(options.zoom) ? options.zoom : Math.max(map ? map.getZoom() : 10, 10);
  const shouldFly = options.fly !== false;

  currentLat = coords.lat;
  currentLon = coords.lon;
  currentLocationLabel = label;
  resetHorizonState();
  clearObstacleShadowOverlay();
  obstacleShadowOverlayActive = false;
  obstacleShadowQuadrant = null;
  currentMetrics.astronomy = computeSolarTelemetry(coords.lat, coords.lon);
  updateCoordsBadge(coords.lat, coords.lon, true);
  updateSavedLocationsControlState();

  clearCoordsFeedbackTimer();
  const coordsEl = document.getElementById('current-coords');
  if (coordsEl) {
    coordsEl.removeAttribute('data-status');
    coordsEl.style.color = '';
    coordsEl.textContent = formatCurrentCoordsText();
  }

  if (marker) map.removeLayer(marker);
  const titleText = label ? escapeHtml(label) : 'Ponto selecionado';
  marker = L.marker([coords.lat, coords.lon], { icon: createMapMarkerIcon() }).addTo(map)
    .bindPopup(`<div class="map-popup"><strong>${titleText}</strong><div class="map-popup-coords">${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}</div><div class="map-popup-loading">Consultando NASA POWER e Open-Meteo...</div><div class="map-popup-actions"><button type="button" class="map-popup-copy-link-btn map-popup-share-btn" data-copy-pin-link data-copy-point-link aria-label="Copiar link direto deste ponto no mapa">🔗 Link</button></div><div class="map-popup-share-status" data-pin-share-status role="status" aria-live="polite"></div></div>`)
    .openPopup();

  if (map) {
    if (shouldFly) {
      flyMapTo([coords.lat, coords.lon], targetZoom, 1.05);
    } else {
      map.setView([coords.lat, coords.lon], targetZoom);
    }
  }

  fetchLocationData(coords.lat, coords.lon);
}

function hideSearchResults() {
  const list = document.getElementById('search-results');
  if (!list) return;
  list.classList.add('hidden');
  list.innerHTML = '';
  lastSearchItems = [];
  activeResultIndex = -1;
}

function parseCoordinateQuery(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 80) return null;

  let parts;
  if (/[,;]/.test(trimmed)) {
    if (/^[,;]|[,;]$/.test(trimmed)) return null;
    parts = trimmed.split(/\s*[,;]\s*/).filter(Boolean);
    if (parts.length !== 2) return null;
  } else {
    const pairRe = /^\s*([+-]?\d+(?:\.\d+)?\s*[°º]?\s*[NSns]?|[NSns]\s*\d+(?:\.\d+)?\s*[°º]?)\s+([+-]?\d+(?:\.\d+)?\s*[°º]?\s*[EWOewoLl]?|[EWOewoLl]\s*\d+(?:\.\d+)?\s*[°º]?)\s*$/;
    const m = trimmed.match(pairRe);
    if (!m) return null;
    parts = [m[1].trim(), m[2].trim()];
  }

  if (parts.length !== 2) return null;

  const parseAxis = (token, posChars, negChars) => {
    const clean = token.trim();
    const suffixRe = /^([+-]?)(\d+(?:\.\d+)?)\s*[°º]?\s*([A-Za-z]?)$/;
    const prefixRe = /^([A-Za-z])\s*(\d+(?:\.\d+)?)\s*[°º]?$/;
    let sign = '';
    let numStr = '';
    let hem = '';

    const sm = clean.match(suffixRe);
    if (sm) {
      sign = sm[1];
      numStr = sm[2];
      hem = sm[3].toUpperCase();
    } else {
      const pm = clean.match(prefixRe);
      if (!pm) return null;
      hem = pm[1].toUpperCase();
      numStr = pm[2];
    }

    const val = Number(numStr);
    if (!Number.isFinite(val)) return null;

    if (hem) {
      if (sign) return null;
      if (posChars.includes(hem)) return val;
      if (negChars.includes(hem)) return val === 0 ? 0 : -val;
      return null;
    }

    return sign === '-' ? (val === 0 ? 0 : -val) : val;
  };

  const lat = parseAxis(parts[0], ['N'], ['S']);
  const lon = parseAxis(parts[1], ['E', 'L'], ['W', 'O']);

  if (lat === null || lon === null || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

  const latHem = lat >= 0 ? 'N' : 'S';
  const lonHem = lon >= 0 ? 'L' : 'O';
  const label = `${Math.abs(lat).toFixed(4)}°${latHem}, ${Math.abs(lon).toFixed(4)}°${lonHem}`;
  return { lat, lon, label };
}

function parseMapDeepLink(searchStr = typeof window !== 'undefined' ? window.location.search : '') {
  try {
    const params = new URLSearchParams(searchStr || '');
    const latRaw = params.get('lat');
    const lonRaw = params.get('lon');
    if (latRaw === null || lonRaw === null) return null;
    const latTrim = latRaw.trim();
    const lonTrim = lonRaw.trim();
    if (!latTrim || !lonTrim) return null;

    const latNum = Number(latTrim);
    const lonNum = Number(lonTrim);
    if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) return null;

    const lat = clampNumber(latNum, -90, 90);
    const lon = clampNumber(lonNum, -180, 180);

    const zoomRaw = params.get('zoom');
    let zoom = 11;
    if (zoomRaw !== null && zoomRaw.trim() !== '') {
      const zoomNum = Number(zoomRaw.trim());
      if (Number.isFinite(zoomNum)) {
        zoom = Math.round(clampNumber(zoomNum, 2, 18));
      }
    }

    return { lat, lon, zoom };
  } catch (_) {
    return null;
  }
}

function buildPinShareUrl(lat, lon, zoom = 11, baseHref = null) {
  if (lat === null || lat === undefined || lon === null || lon === undefined) return '';
  if (typeof lat === 'string' && lat.trim() === '') return '';
  if (typeof lon === 'string' && lon.trim() === '') return '';
  const latNum = Number(lat);
  const lonNum = Number(lon);
  if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) return '';
  if (latNum < -90 || latNum > 90 || lonNum < -180 || lonNum > 180) return '';

  let safeZoom = 11;
  if (zoom !== null && zoom !== undefined && String(zoom).trim() !== '') {
    const zoomNum = Number(zoom);
    if (Number.isFinite(zoomNum)) {
      safeZoom = Math.round(clampNumber(zoomNum, 2, 18));
    }
  }

  const href = (typeof baseHref === 'string' && baseHref.trim() !== '')
    ? baseHref.trim()
    : (typeof window !== 'undefined' && window.location && window.location.href ? window.location.href : '');
  if (!href) return '';

  try {
    const url = new URL(href);
    url.searchParams.set('lat', latNum.toFixed(5));
    url.searchParams.set('lon', lonNum.toFixed(5));
    url.searchParams.set('zoom', String(safeZoom));
    return url.toString();
  } catch (_) {
    return '';
  }
}

function buildPointShareUrl(lat, lon, zoom) {
  const effectiveZoom = (zoom !== null && zoom !== undefined && Number.isFinite(Number(zoom)))
    ? Number(zoom)
    : (map ? map.getZoom() : 11);
  const url = buildPinShareUrl(lat, lon, effectiveZoom);
  return url || null;
}

function buildPinTechnicalSummary(siteData) {
  if (!siteData || typeof siteData !== 'object') return '';
  const isFin = (v) => typeof v === 'number' && Number.isFinite(v);
  const lines = [];

  const rawName = typeof siteData.name === 'string'
    ? siteData.name.trim()
    : (typeof siteData.label === 'string' ? siteData.label.trim() : '');
  lines.push(rawName ? `RenewHub — ${rawName}` : 'RenewHub — Resumo Técnico do Ponto');

  const hasValidCoords = isFin(siteData.lat) && isFin(siteData.lon)
    && siteData.lat >= -90 && siteData.lat <= 90
    && siteData.lon >= -180 && siteData.lon <= 180;
  const headerParts = [];
  if (hasValidCoords) {
    headerParts.push(`Coords: ${siteData.lat.toFixed(5)}, ${siteData.lon.toFixed(5)}`);
  }
  if (isFin(siteData.elevation)) {
    headerParts.push(`Elevação: ${Math.round(siteData.elevation)} m`);
  }
  if (headerParts.length > 0) {
    lines.push(headerParts.join(' | '));
  }

  // Solar: GHI & GTI
  const ghi = isFin(siteData.climatologyGhi) ? siteData.climatologyGhi : (isFin(siteData.ghi) ? siteData.ghi : null);
  const gti = isFin(siteData.forecastGti24h) ? siteData.forecastGti24h : (isFin(siteData.gti) ? siteData.gti : null);
  const solarParts = [];
  if (ghi !== null) solarParts.push(`GHI ${ghi.toFixed(2)} kWh/m²/dia`);
  if (gti !== null) solarParts.push(`GTI ótimo ${gti.toFixed(2)} kWh/m²/dia`);
  if (solarParts.length > 0) {
    lines.push(`Solar: ${solarParts.join(' | ')}`);
  }

  // Eólica: Vento 50m / 80m & Classe IEC
  const ws50 = isFin(siteData.ws50m) ? siteData.ws50m : (isFin(siteData.wind50m) ? siteData.wind50m : null);
  const ws80 = isFin(siteData.windSpeed80mAvg)
    ? siteData.windSpeed80mAvg
    : (isFin(siteData.ws80m) ? siteData.ws80m : (isFin(siteData.wind80m) ? siteData.wind80m : null));
  const iecRaw = (siteData.windProfile && typeof siteData.windProfile.iecLabel === 'string' && siteData.windProfile.iecLabel.trim())
    ? siteData.windProfile.iecLabel.trim()
    : (typeof siteData.iecLabel === 'string' && siteData.iecLabel.trim()
      ? siteData.iecLabel.trim()
      : (typeof siteData.iecClass === 'string' && siteData.iecClass.trim() ? siteData.iecClass.trim() : ''));
  const windParts = [];
  if (ws50 !== null) windParts.push(`50m ${ws50.toFixed(1)} m/s`);
  if (ws80 !== null) windParts.push(`80m ${ws80.toFixed(1)} m/s`);
  if (iecRaw) windParts.push(`IEC: ${iecRaw}`);
  if (windParts.length > 0) {
    lines.push(`Eólica: ${windParts.join(' | ')}`);
  }

  // Score de Viabilidade
  const vs = siteData.viabilityScore;
  if (vs && typeof vs === 'object' && vs.available !== false && isFin(vs.score)) {
    const band = typeof vs.classification === 'string' && vs.classification.trim()
      ? vs.classification.trim()
      : (typeof vs.label === 'string' && vs.label.trim() ? vs.label.trim() : '');
    lines.push(`Viabilidade: ${Math.round(vs.score)}/100${band ? ` (${band})` : ''}`);
  }

  // Complementaridade Sazonal
  const seas = siteData.seasonality;
  if (seas && typeof seas === 'object' && seas.available !== false) {
    const seasParts = [];
    const seasLabel = typeof seas.label === 'string' && seas.label.trim()
      ? seas.label.trim()
      : (typeof seas.classification === 'string' && seas.classification.trim() ? seas.classification.trim() : '');
    if (seasLabel) seasParts.push(seasLabel);
    if (isFin(seas.pearsonR)) seasParts.push(`r = ${seas.pearsonR.toFixed(2)}`);
    if (isFin(seas.cvSolarPct) && isFin(seas.cvHybridPct)) {
      seasParts.push(`CV ${seas.cvSolarPct.toFixed(1)}% → ${seas.cvHybridPct.toFixed(1)}%`);
    }
    if (seasParts.length > 0) {
      lines.push(`Complementaridade Sazonal: ${seasParts.join(' | ')}`);
    }
  }

  // Limpeza FV & Estresse Térmico
  const pv = siteData.pvMaintenance;
  if (pv && typeof pv === 'object' && pv.available !== false) {
    const pvParts = [];
    if (isFin(pv.annualMeanSoilingPct)) {
      pvParts.push(`Sujidade média ${pv.annualMeanSoilingPct.toFixed(1)}%`);
    }
    const hotMonths = Array.isArray(pv.thermalStressMonths)
      ? pv.thermalStressMonths.filter((m) => typeof m === 'string' && m.trim() !== '')
      : [];
    if (hotMonths.length > 0) {
      pvParts.push(`Estresse >35 °C: ${hotMonths.join(', ')}`);
    } else if (pv.hasThermalData && isFin(pv.peakMaxTempC)) {
      pvParts.push(`Sem meses >35 °C (pico ${pv.peakMaxTempC.toFixed(1)} °C)`);
    }
    if (pvParts.length > 0) {
      lines.push(`Limpeza FV & Térmico: ${pvParts.join(' | ')}`);
    }
  }

  // Conexão Elétrica (Subestação OSM mais próxima)
  const sub = siteData.nearestSubstation;
  if (sub && typeof sub === 'object' && sub.available !== false && isFin(sub.distanceKm) && sub.distanceKm >= 0) {
    const subName = typeof sub.name === 'string' && sub.name.trim() ? sub.name.trim() : 'Subestação OSM';
    const subParts = [`${subName} a ${sub.distanceKm.toFixed(2)} km`];
    if (typeof sub.cardinal === 'string' && sub.cardinal.trim()) {
      subParts[0] += ` (${sub.cardinal.trim()})`;
    }
    if (typeof sub.voltage === 'string' && sub.voltage.trim()) {
      subParts.push(sub.voltage.trim());
    }
    if (typeof sub.tierLabel === 'string' && sub.tierLabel.trim()) {
      subParts.push(sub.tierLabel.trim());
    }
    lines.push(`Conexão Elétrica (OSM): ${subParts.join(' | ')}`);
  }

  // Link direto do pin
  const shareUrl = (typeof siteData.shareUrl === 'string' && siteData.shareUrl.trim() !== '')
    ? siteData.shareUrl.trim()
    : (hasValidCoords ? buildPinShareUrl(siteData.lat, siteData.lon, siteData.zoom, siteData.baseHref) : '');
  if (shareUrl) {
    lines.push(`Link: ${shareUrl}`);
  }

  return lines.join('\n');
}

function buildCurrentPinSiteData() {
  return {
    name: currentLocationLabel || '',
    lat: currentLat,
    lon: currentLon,
    zoom: map ? map.getZoom() : 11,
    elevation: currentMetrics.elevation,
    climatologyGhi: currentMetrics.climatologyGhi,
    ghi: currentMetrics.ghi,
    forecastGti24h: currentMetrics.forecastGti24h,
    ws50m: currentMetrics.ws50m,
    windSpeed80mAvg: currentMetrics.windSpeed80mAvg,
    windProfile: currentMetrics.windProfile,
    viabilityScore: currentMetrics.viabilityScore,
    seasonality: currentMetrics.seasonality,
    pvMaintenance: currentMetrics.pvMaintenance,
    nearestSubstation: currentMetrics.nearestSubstation
  };
}

async function copyTextToClipboard(text) {
  if (typeof text !== 'string' || !text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {}
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch (_) {
    return false;
  }
}

function showPinShareFeedback(triggerBtn, ok, liveMessage) {
  if (triggerBtn) {
    const prevText = triggerBtn.dataset.origLabel || triggerBtn.textContent || '';
    triggerBtn.dataset.origLabel = prevText;
    triggerBtn.textContent = ok ? '✓ Copiado' : 'Falha ao copiar';
    triggerBtn.classList.toggle('is-copied', ok);
    triggerBtn.classList.toggle('is-error', !ok);
    if (triggerBtn._copyTimer) clearTimeout(triggerBtn._copyTimer);
    triggerBtn._copyTimer = setTimeout(() => {
      triggerBtn.textContent = prevText;
      triggerBtn.classList.remove('is-copied', 'is-error');
      triggerBtn._copyTimer = null;
    }, 2200);

    const popupRoot = triggerBtn.closest ? triggerBtn.closest('.map-popup') : null;
    const statusEl = popupRoot ? popupRoot.querySelector('[data-pin-share-status]') : null;
    if (statusEl) {
      statusEl.textContent = ok ? liveMessage : 'Falha ao copiar';
      statusEl.classList.toggle('is-error', !ok);
      if (statusEl._statusTimer) clearTimeout(statusEl._statusTimer);
      statusEl._statusTimer = setTimeout(() => {
        statusEl.textContent = '';
        statusEl.classList.remove('is-error');
        statusEl._statusTimer = null;
      }, 2800);
    }
  }
}

async function copyCurrentPointLink(triggerBtn = null) {
  if (currentLat === null || currentLon === null) return;
  const url = buildPinShareUrl(currentLat, currentLon, map ? map.getZoom() : 11);
  if (!url) return;
  const ok = await copyTextToClipboard(url);
  showPinShareFeedback(triggerBtn, ok, '✓ Link direto copiado');
  showCoordsFeedback(ok ? 'Link copiado! Compartilhe para abrir este ponto exato.' : 'Não foi possível copiar o link automaticamente.', {
    isError: !ok,
    restoreAfterMs: 3500
  });
}

async function copyCurrentPinSummary(triggerBtn = null) {
  if (currentLat === null || currentLon === null) return;
  const summary = buildPinTechnicalSummary(buildCurrentPinSiteData());
  if (!summary) return;
  const ok = await copyTextToClipboard(summary);
  showPinShareFeedback(triggerBtn, ok, '✓ Resumo técnico copiado');
  showCoordsFeedback(ok ? 'Resumo técnico copiado para a área de transferência.' : 'Não foi possível copiar o resumo automaticamente.', {
    isError: !ok,
    restoreAfterMs: 3500
  });
}

function selectSearchResult(item) {
  if (!item) return;
  const input = document.getElementById('location-input');
  if (input) input.value = item.label;
  hideSearchResults();
  const targetZoom = Number.isFinite(item.zoom) ? item.zoom : 10;
  setLocation(item.lat, item.lon, item.label, { zoom: targetZoom, fly: !item.bbox });
  if (item.bbox && map) {
    const bounds = L.latLngBounds(
      [item.bbox.south, item.bbox.west],
      [item.bbox.north, item.bbox.east]
    );
    map.fitBounds(bounds, { padding: [28, 28], maxZoom: 14, animate: !prefersReducedMotion() });
  }
}

function renderSearchResults(items) {
  const list = document.getElementById('search-results');
  if (!list) return;
  lastSearchItems = items;
  activeResultIndex = -1;
  list.innerHTML = '';

  if (!items || items.length === 0) {
    list.classList.add('hidden');
    return;
  }

  items.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = 'search-result-item';
    li.setAttribute('role', 'option');
    li.dataset.index = String(index);

    const title = document.createElement('span');
    title.className = 'search-result-name';
    title.textContent = item.name;

    const sub = document.createElement('span');
    sub.className = 'search-result-sub';
    sub.textContent = item.subtitle;

    li.appendChild(title);
    if (item.subtitle) li.appendChild(sub);
    li.addEventListener('mousedown', (e) => {
      e.preventDefault();
      selectSearchResult(item);
    });
    list.appendChild(li);
  });

  const usedOsm = items.some((item) => item && item.source === 'nominatim');
  let attr = list.querySelector('.search-osm-attr');
  if (usedOsm) {
    if (!attr) {
      attr = document.createElement('li');
      attr.className = 'search-osm-attr';
      attr.textContent = '© OpenStreetMap contributors';
      list.appendChild(attr);
    }
  }

  list.classList.remove('hidden');
}

function highlightSearchResult(nextIndex) {
  const list = document.getElementById('search-results');
  if (!list || lastSearchItems.length === 0) return;
  activeResultIndex = (nextIndex + lastSearchItems.length) % lastSearchItems.length;
  const rows = list.querySelectorAll('.search-result-item');
  rows.forEach((row, idx) => {
    row.classList.toggle('is-active', idx === activeResultIndex);
  });
}

async function geocodeGlobal(query) {
  // Primário: Open-Meteo Geocoding API (rápido, global, sem chave)
  try {
    const omUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=pt&format=json`;
    const res = await fetch(omUrl);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.results) && data.results.length > 0) {
        return data.results.map((r) => {
          const parts = [r.admin1, r.country].filter(Boolean);
          const subtitle = parts.join(', ');
          return {
            lat: Number(r.latitude),
            lon: Number(r.longitude),
            name: r.name,
            subtitle,
            label: subtitle ? `${r.name}, ${subtitle}` : r.name
          };
        });
      }
    }
  } catch (err) {
    console.warn('Open-Meteo Geocoding indisponível, usando fallback Nominatim:', err);
  }

  // Fallback: Nominatim OpenStreetMap — fila global de no máximo 1 req/s
  const nomUrl = await enqueueNominatim(async () => {
    const waitMs = Math.max(0, 1000 - (Date.now() - lastNominatimRequestAt));
    if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
    lastNominatimRequestAt = Date.now();
    return `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=6&accept-language=pt`;
  });
  const res = await fetch(nomUrl);
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data)) return [];
  return data.map((r) => {
    const full = String(r.display_name || query);
    const parts = full.split(',').map((p) => p.trim()).filter(Boolean);
    return {
      lat: parseFloat(r.lat),
      lon: parseFloat(r.lon),
      name: parts[0] || full,
      subtitle: parts.slice(1, 4).join(', '),
      label: parts.slice(0, 3).join(', ') || full,
      source: 'nominatim',
      bbox: Array.isArray(r.boundingbox) && r.boundingbox.length === 4 ? {
        south: Number(r.boundingbox[0]),
        north: Number(r.boundingbox[1]),
        west: Number(r.boundingbox[2]),
        east: Number(r.boundingbox[3])
      } : null
    };
  });
}

function setupGlobalSearch() {
  const input = document.getElementById('location-input');
  const searchBtn = document.getElementById('search-btn');
  if (!input || !searchBtn) return;

  searchBtn.addEventListener('click', () => searchLocation(true));

  input.addEventListener('input', () => {
    const query = input.value.trim();
    if (searchDebounceTimer !== null) clearTimeout(searchDebounceTimer);
    if (query.length < 2) {
      hideSearchResults();
      return;
    }
    searchDebounceTimer = setTimeout(() => {
      searchLocation(false);
    }, 320);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && lastSearchItems.length > 0) {
      e.preventDefault();
      highlightSearchResult(activeResultIndex + 1);
    } else if (e.key === 'ArrowUp' && lastSearchItems.length > 0) {
      e.preventDefault();
      highlightSearchResult(activeResultIndex <= 0 ? lastSearchItems.length - 1 : activeResultIndex - 1);
    } else if (e.key === 'Escape') {
      hideSearchResults();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeResultIndex >= 0 && lastSearchItems[activeResultIndex]) {
        selectSearchResult(lastSearchItems[activeResultIndex]);
      } else if (lastSearchItems.length > 0) {
        selectSearchResult(lastSearchItems[0]);
      } else {
        searchLocation(true);
      }
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.map-search-overlay')) {
      hideSearchResults();
    }
  });
}

async function searchLocation(autoSelectFirst = true) {
  const input = document.getElementById('location-input');
  const query = input ? input.value.trim() : '';
  if (!query) {
    hideSearchResults();
    if (autoSelectFirst) {
      showCoordsFeedback('Digite uma cidade, país ou endereço para buscar, ou clique no mapa.', {
        isError: false,
        restoreAfterMs: currentLat !== null ? 5000 : 0
      });
    }
    return;
  }

  const parsedCoord = parseCoordinateQuery(query);
  if (parsedCoord) {
    const targetZoom = Math.max(map ? map.getZoom() : 11, 11);
    const coordItem = {
      lat: parsedCoord.lat,
      lon: parsedCoord.lon,
      name: `Ir para ${parsedCoord.label}`,
      subtitle: `Coordenada direta (${parsedCoord.lat.toFixed(5)}, ${parsedCoord.lon.toFixed(5)})`,
      label: parsedCoord.label,
      zoom: targetZoom,
      isDirectCoord: true
    };
    activeSearchToken++;
    if (autoSelectFirst) {
      selectSearchResult(coordItem);
      showCoordsFeedback(`Coordenada localizada: ${parsedCoord.label}`, {
        isError: false,
        restoreAfterMs: 3500
      });
    } else {
      renderSearchResults([coordItem]);
    }
    return;
  }

  const token = ++activeSearchToken;
  try {
    const items = await geocodeGlobal(query);
    if (token !== activeSearchToken) return;

    if (items.length > 0) {
      if (autoSelectFirst) {
        selectSearchResult(items[0]);
      } else {
        renderSearchResults(items);
      }
    } else {
      hideSearchResults();
      if (autoSelectFirst) {
        showCoordsFeedback('Local não encontrado. Tente outro termo ou clique no mapa.', {
          isError: false,
          restoreAfterMs: currentLat !== null ? 6000 : 0
        });
      }
    }
  } catch (err) {
    if (token !== activeSearchToken) return;
    console.error('Erro na busca global:', err);
    hideSearchResults();
    if (autoSelectFirst) {
      showCoordsFeedback('Falha na geocodificação. Clique diretamente no mapa para selecionar o ponto.', {
        isError: true,
        restoreAfterMs: currentLat !== null ? 6000 : 0
      });
    }
  }
}

function setGeolocateBusy(isBusy) {
  ['geolocate-btn', 'map-geolocate-ctrl'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.disabled = isBusy;
    el.classList.toggle('is-loading', isBusy);
    el.setAttribute('aria-busy', isBusy ? 'true' : 'false');
  });
}

function applyBrazilFallback(reasonText) {
  setGeolocateBusy(false);
  setLocation(BRAZIL_FALLBACK.lat, BRAZIL_FALLBACK.lon, BRAZIL_FALLBACK.label, {
    zoom: BRAZIL_FALLBACK.zoom,
    fly: true
  });
  showCoordsFeedback(reasonText, {
    isError: false,
    restoreAfterMs: 7000
  });
}

async function requestUserGeolocation() {
  const confirmed = await showRenewHubConfirm({
    title: 'Usar sua geolocalização?',
    message: 'O RenewHub solicitará sua localização atual ao navegador para consultar dados solares (NASA POWER) e meteorológicos (Open-Meteo).',
    confirmLabel: 'Permitir e localizar',
    cancelLabel: 'Cancelar'
  });
  if (!confirmed) {
    showCoordsFeedback('Geolocalização cancelada pelo usuário.', { isError: false, restoreAfterMs: 4000 });
    return;
  }

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    const useFallback = await showRenewHubConfirm({
      title: 'Geolocalização não suportada',
      message: 'Seu navegador não oferece suporte à geolocalização. Deseja carregar a localização padrão do Brasil (Brasília, DF)?',
      confirmLabel: 'Usar Brasília, DF',
      cancelLabel: 'Cancelar'
    });
    if (useFallback) {
      applyBrazilFallback('Geolocalização não suportada — exibindo fallback Brasil (Brasília, DF).');
    } else {
      showCoordsFeedback('Geolocalização não suportada neste navegador.', { isError: true, restoreAfterMs: 5000 });
    }
    return;
  }

  setGeolocateBusy(true);
  showCoordsFeedback('Obtendo sua localização...', { isError: false, restoreAfterMs: 0 });

  navigator.geolocation.getCurrentPosition(
    (position) => {
      setGeolocateBusy(false);
      const { latitude, longitude } = position.coords;
      setLocation(latitude, longitude, 'Sua localização', { zoom: 11, fly: true });
    },
    async (err) => {
      setGeolocateBusy(false);
      let reason = 'Não foi possível obter sua localização.';
      if (err && err.code === 1) {
        reason = 'Permissão de geolocalização negada pelo navegador.';
      } else if (err && err.code === 2) {
        reason = 'Sinal de localização indisponível no momento.';
      } else if (err && err.code === 3) {
        reason = 'Tempo esgotado ao aguardar a geolocalização.';
      }
      showCoordsFeedback(reason, { isError: true, restoreAfterMs: 6000 });
      const useFallback = await showRenewHubConfirm({
        title: 'Geolocalização indisponível',
        message: reason + ' Deseja carregar a localização de referência do Brasil (Brasília, DF)?',
        confirmLabel: 'Usar Brasília, DF',
        cancelLabel: 'Agora não'
      });
      if (useFallback) {
        applyBrazilFallback(reason + ' Exibindo fallback Brasil (Brasília, DF).');
      }
    },
    {
      enableHighAccuracy: false,
      timeout: 8000,
      maximumAge: 300000
    }
  );
}

const coordApiCache = new Map();
let coordCacheHydrated = false;

function hydrateCoordApiCache() {
  if (coordCacheHydrated) return;
  coordCacheHydrated = true;
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(COORD_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (item && typeof item.key === 'string' && typeof item.ts === 'number' && item.data !== undefined) {
        coordApiCache.set(item.key, { ts: item.ts, data: item.data });
      }
    }
  } catch (_) {}
}

function persistCoordApiCache() {
  if (typeof localStorage === 'undefined') return;
  try {
    const entries = Array.from(coordApiCache.entries())
      .slice(-COORD_CACHE_STORAGE_MAX_ENTRIES)
      .map(([key, val]) => ({ key, ts: val.ts, data: val.data }));
    localStorage.setItem(COORD_CACHE_STORAGE_KEY, JSON.stringify(entries));
  } catch (_) {
    try {
      const compact = Array.from(coordApiCache.entries())
        .slice(-8)
        .map(([key, val]) => ({ key, ts: val.ts, data: val.data }));
      localStorage.setItem(COORD_CACHE_STORAGE_KEY, JSON.stringify(compact));
    } catch (_) {}
  }
}

function getCoordCacheKey(namespace, lat, lon) {
  return `${namespace}:${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;
}

let lastApiCacheMeta = null;

function formatCacheTimestampPtBr(ts) {
  if (!Number.isFinite(ts)) return '';
  try {
    return new Date(ts).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (_) {
    return '';
  }
}

function updateCacheStatusBar(meta) {
  lastApiCacheMeta = meta || null;
  if (typeof document === 'undefined') return;
  const coordsEl = document.getElementById('current-coords');
  if (!coordsEl || !coordsEl.parentElement) return;
  let bar = document.getElementById('rh-api-cache-bar');
  if (!meta || currentLat === null || currentLon === null) {
    if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
    return;
  }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'rh-api-cache-bar';
    bar.style.cssText = 'margin-top:6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:0.78rem;color:#94a3b8;';
    coordsEl.parentElement.appendChild(bar);
  }
  const timeStr = formatCacheTimestampPtBr(meta.ts);
  const label = meta.fromCache
    ? (meta.isStale ? `Cache offline (${timeStr})` : `Cache local (${timeStr})`)
    : `Atualizado agora (${timeStr})`;
  bar.innerHTML = `<span>${escapeHtml(label)}</span><button type="button" id="rh-force-refresh-btn" style="border:1px solid rgba(56,189,248,0.4);background:rgba(14,165,233,0.12);color:#7dd3fc;border-radius:6px;padding:3px 8px;font-size:0.76rem;font-weight:600;cursor:pointer;">↻ Atualizar dados</button><button type="button" id="rh-clear-cache-btn" style="border:1px solid rgba(148,163,184,0.35);background:rgba(30,41,59,0.7);color:#cbd5e1;border-radius:6px;padding:3px 8px;font-size:0.76rem;font-weight:600;cursor:pointer;">🗑️ Limpar cache</button>`;
  const btn = bar.querySelector('#rh-force-refresh-btn');
  if (btn) {
    btn.addEventListener('click', () => {
      if (currentLat !== null && currentLon !== null) {
        fetchLocationData(currentLat, currentLon, { forceRefresh: true });
      }
    });
  }
  const clearCacheBtn = bar.querySelector('#rh-clear-cache-btn');
  if (clearCacheBtn) {
    clearCacheBtn.addEventListener('click', async () => {
      const ok = await showRenewHubConfirm({
        title: 'Limpar cache local de clima?',
        message: 'Isso apagará apenas o cache local da NASA POWER e Open-Meteo. Seus locais favoritos, ranking comparativo e demais preferências serão mantidos.',
        confirmLabel: 'Limpar cache',
        cancelLabel: 'Cancelar',
        tone: 'danger'
      });
      if (!ok) return;
      coordApiCache.clear();
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(COORD_CACHE_STORAGE_KEY);
        }
      } catch (_) {}
      updateCacheStatusBar(null);
      showCoordsFeedback('Cache local NASA POWER/Open-Meteo limpo. Favoritos preservados.', {
        isError: false,
        restoreAfterMs: 5000
      });
    });
  }
}

function getCachedCoordMeta(namespace, lat, lon, options = {}) {
  hydrateCoordApiCache();
  const key = getCoordCacheKey(namespace, lat, lon);
  const entry = coordApiCache.get(key);
  if (!entry) return null;
  const isExpired = Date.now() - entry.ts > COORD_CACHE_TTL_MS;
  if (isExpired && !options.allowStale) {
    return null;
  }
  // Atualiza ordem LRU
  coordApiCache.delete(key);
  coordApiCache.set(key, entry);
  return { data: entry.data, ts: entry.ts, isStale: isExpired };
}

function getCachedCoordData(namespace, lat, lon, options = {}) {
  const meta = getCachedCoordMeta(namespace, lat, lon, options);
  return meta ? meta.data : null;
}

function setCachedCoordData(namespace, lat, lon, data) {
  hydrateCoordApiCache();
  const key = getCoordCacheKey(namespace, lat, lon);
  if (coordApiCache.has(key)) {
    coordApiCache.delete(key);
  } else if (coordApiCache.size >= COORD_CACHE_MAX_ENTRIES) {
    const oldestKey = coordApiCache.keys().next().value;
    if (oldestKey !== undefined) coordApiCache.delete(oldestKey);
  }
  coordApiCache.set(key, { ts: Date.now(), data });
  persistCoordApiCache();
}

async function fetchJsonWithTimeout(url, parentSignal, timeoutMs = LOCATION_FETCH_TIMEOUT_MS, label = 'API') {
  const controller = new AbortController();
  let timedOut = false;
  let abortedByParent = false;

  const onParentAbort = () => {
    abortedByParent = true;
    try {
      controller.abort();
    } catch (_) {}
  };

  if (parentSignal) {
    if (parentSignal.aborted) {
      const abortErr = new Error('Requisição substituída');
      abortErr.name = 'AbortError';
      abortErr.isSuperseded = true;
      throw abortErr;
    }
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    try {
      controller.abort();
    } catch (_) {}
  }, timeoutMs);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`${label} HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    if (abortedByParent || (parentSignal && parentSignal.aborted)) {
      const abortErr = new Error('Requisição substituída');
      abortErr.name = 'AbortError';
      abortErr.isSuperseded = true;
      throw abortErr;
    }
    if (timedOut) {
      throw new Error(`${label} tempo esgotado (${Math.round(timeoutMs / 1000)} s)`);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    if (parentSignal) {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
}

async function fetchLocationData(lat, lon, options = {}) {
  const forceRefresh = Boolean(options && options.forceRefresh);
  if (forceRefresh) {
    hydrateCoordApiCache();
    ['power30d', CLIMATOLOGY_CACHE_NAMESPACE, 'openmeteo24h'].forEach((ns) => {
      coordApiCache.delete(getCoordCacheKey(ns, lat, lon));
    });
    persistCoordApiCache();
  }
  if (activeLocationAbortController) {
    try {
      activeLocationAbortController.abort();
    } catch (_) {}
  }
  const locationController = new AbortController();
  activeLocationAbortController = locationController;
  const requestId = ++activeRequestId;
  const panel = document.getElementById('results-panel');
  const loading = document.getElementById('loading');
  panel.classList.remove('hidden');
  if (map) {
    map.invalidateSize();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (map) map.invalidateSize();
      });
    }
  }
  if (loading) loading.classList.remove('hidden');

  destroyChart();

  // Reseta estado para a nova localização (evita vento 80 m / contexto obsoleto)
  resetHorizonState();
  window.renewHubWindData = null;
  latestOpenMeteoHourly = null;
  currentMetrics = {
    ghi: null,
    ghiMin: null,
    ghiMax: null,
    validGhiDays: 0,
    climatologyGhi: null,
    monthlyGhi: null,
    monthlyWind: null,
    monthlyPrecip: null,
    monthlyT2mMax: null,
    seasonality: null,
    pvMaintenance: null,
    clearnessIndex: null,
    tempAnnual: null,
    windDir50m: null,
    windDir50mCardinal: null,
    wind: null,
    ws10m: null,
    ws50m: null,
    windProfile: null,
    dustAvg24h: null,
    dustMax24h: null,
    aodAvg24h: null,
    aodMax24h: null,
    soilingRisk: null,
    solarPotential: null,
    score: null,
    forecastGhi24h: null,
    forecastGti24h: null,
    forecastTemp24h: null,
    forecastMaxTemp24h: null,
    elevation: null,
    tiltAngle: null,
    azimuthAngle: null,
    windSpeed80mAvg: null,
    windSpeed80mMax: null,
    windDirection80mDominant: null,
    windDirection80mCardinal: null,
    astronomy: computeSolarTelemetry(lat, lon),
    horizon: null,
    nearestSubstation: (powerGridActive && loadedSubstations.length > 0)
      ? (() => {
          const ns = computeNearestSubstation(lat, lon, loadedSubstations);
          return ns && ns.available ? ns : null;
        })()
      : null,
    viabilityScore: null,
    fixedVsTracker: null,
    roofOrientation: null,
    obstacleShadow: null,
    offGrid: null,
    nasaError: false,
    climatologyError: false,
    openMeteoError: false,
    airQualityError: false
  };
  document.getElementById('ghi-value').textContent = '—';
  document.getElementById('wind-value').textContent = '—';
  const potentialEl = document.getElementById('solar-potential');
  if (potentialEl) {
    potentialEl.textContent = '—';
    potentialEl.removeAttribute('title');
  }
  document.getElementById('score-value').textContent = '—';
  const forecastEl = document.getElementById('forecast-ghi');
  if (forecastEl) {
    forecastEl.textContent = '—';
    forecastEl.removeAttribute('title');
  }

  if (window.renewHubLatestData) {
    window.renewHubLatestData = {
      ...getRenewHubState(),
      elevation: null,
      tilt: null,
      azimuth: null,
      gti24h: null,
      wind80m: null,
      windProfile: null,
      seasonality: null,
      pvMaintenance: null,
      viabilityScore: null,
      fixedVsTracker: null,
      roofOrientation: null,
      obstacleShadow: null,
      offGrid: null,
      hourly: null
    };
  }

  // Busca NASA POWER (diário 30d + climatologia anual), Open-Meteo Forecast e Air Quality em paralelo
  await Promise.allSettled([
    fetchPowerData(lat, lon, requestId, locationController.signal),
    fetchClimatologyData(lat, lon, requestId, locationController.signal),
    fetchForecastData(lat, lon, requestId, locationController.signal),
    fetchAirQualityData(lat, lon, requestId, locationController.signal)
  ]);

  if (activeLocationAbortController === locationController) {
    activeLocationAbortController = null;
  }
  if (requestId !== activeRequestId) return;

  applySolarPotential();
  const computedWindProfile = buildCurrentWindProfile();
  currentMetrics.windProfile = computedWindProfile && computedWindProfile.available ? computedWindProfile : null;
  const computedSeasonality = computeSeasonalComplementarity(currentMetrics.monthlyGhi, currentMetrics.monthlyWind);
  currentMetrics.seasonality = computedSeasonality && computedSeasonality.available ? computedSeasonality : null;
  const computedPvMaintenance = computePvCleaningAndThermalCalendar(currentMetrics.monthlyPrecip, currentMetrics.monthlyT2mMax);
  currentMetrics.pvMaintenance = computedPvMaintenance && computedPvMaintenance.available ? computedPvMaintenance : null;
  const computedViability = buildCurrentSiteViabilityScore();
  currentMetrics.viabilityScore = computedViability && computedViability.available ? computedViability : null;
  saveLocationToStorage();

  if (loading) loading.classList.add('hidden');
  const powerMeta = getCachedCoordMeta('power30d', lat, lon, { allowStale: true })
    || getCachedCoordMeta('openmeteo24h', lat, lon, { allowStale: true });
  updateCacheStatusBar(powerMeta
    ? { ts: powerMeta.ts, fromCache: !forceRefresh && (Date.now() - powerMeta.ts > 5000), isStale: powerMeta.isStale }
    : { ts: Date.now(), fromCache: false, isStale: false });
  updateMarkerPopup();
  calculateEconomy();
  emitRenewHubUpdate('renewhub:data-updated');
  handleCompareLocationLoaded();
}

function saveLocationToStorage() {
  if (currentLat === null || currentLon === null) return;
  try {
    localStorage.setItem('renewhub_location', JSON.stringify({
      lat: currentLat,
      lon: currentLon,
      label: currentLocationLabel || `${currentLat.toFixed(4)}, ${currentLon.toFixed(4)}`,
      ghi: currentMetrics.ghi,
      climatologyGhi: currentMetrics.climatologyGhi,
      wind: currentMetrics.wind,
      ws10m: currentMetrics.ws10m,
      ws50m: currentMetrics.ws50m,
      monthlyGhi: currentMetrics.monthlyGhi,
      monthlyWind: currentMetrics.monthlyWind,
      clearnessIndex: currentMetrics.clearnessIndex,
      tempAnnual: currentMetrics.tempAnnual,
      windDir50m: currentMetrics.windDir50m,
      windDir50mCardinal: currentMetrics.windDir50mCardinal,
      dustAvg24h: currentMetrics.dustAvg24h,
      aodAvg24h: currentMetrics.aodAvg24h,
      soilingRisk: currentMetrics.soilingRisk,
      solarPotential: currentMetrics.solarPotential
    }));
  } catch (_) {}
}

function parseNasaClimatologyValue(value, max = Infinity, min = 0) {
  if (typeof value === 'number' && Number.isFinite(value) && value > -900 && value >= min && value <= max) {
    return value;
  }
  return null;
}

function extractMonthlyClimatology(paramObj, max = 100, min = 0, decimals = 2) {
  if (!paramObj || typeof paramObj !== 'object') return null;
  const values = NASA_MONTH_KEYS.map((key) => {
    const parsed = parseNasaClimatologyValue(paramObj[key], max, min);
    return parsed !== null ? parseFloat(parsed.toFixed(decimals)) : null;
  });
  return values.some((v) => v !== null) ? values : null;
}

function computePvCleaningAndThermalCalendar(monthlyPrecip, monthlyT2mMax) {
  const cleanPrecip = Array.from({ length: 12 }, (_, idx) => {
    if (!Array.isArray(monthlyPrecip) || idx >= monthlyPrecip.length) return null;
    const v = parseNasaClimatologyValue(monthlyPrecip[idx], 500, 0);
    return v !== null ? parseFloat(v.toFixed(2)) : null;
  });
  const cleanT2mMax = Array.from({ length: 12 }, (_, idx) => {
    if (!Array.isArray(monthlyT2mMax) || idx >= monthlyT2mMax.length) return null;
    const v = parseNasaClimatologyValue(monthlyT2mMax[idx], 70, -90);
    return v !== null ? parseFloat(v.toFixed(1)) : null;
  });

  const validPrecipCount = cleanPrecip.filter((v) => v !== null).length;
  const validTempCount = cleanT2mMax.filter((v) => v !== null).length;

  if (validPrecipCount === 0 && validTempCount === 0) {
    return {
      available: false,
      hasSoilingData: false,
      hasThermalData: false,
      monthlySoilingPct: null,
      annualMeanSoilingPct: null,
      peakSoilingPct: null,
      dryMonths: [],
      dryMonthIndices: [],
      recommendedCleaningMonths: [],
      recommendedCleaningIndices: [],
      thermalStressMonths: [],
      thermalStressIndices: [],
      peakMaxTempC: null,
      peakMaxTempMonth: null,
      peakMaxTempIndex: null,
      thermalStressWarning: null,
      months: [],
      summary: null
    };
  }

  let monthlySoilingPct = null;
  let annualMeanSoilingPct = null;
  let peakSoilingPct = null;
  const dryMonthIndices = [];
  let recommendedCleaningIndices = [];

  if (validPrecipCount > 0) {
    // Spin-up de 2 ciclos (24 meses) para continuidade sazonal DEZ -> JAN
    let acc = PV_SOILING_BASELINE_PCT;
    const recorded = new Array(12).fill(null);
    for (let step = 0; step < 36; step++) {
      const m = step % 12;
      const p = cleanPrecip[m];
      if (p !== null) {
        if (p < PV_SOILING_DRY_THRESHOLD_MM_DAY) {
          const aridityRatio = Math.max(0, Math.min(1, (PV_SOILING_DRY_THRESHOLD_MM_DAY - p) / PV_SOILING_DRY_THRESHOLD_MM_DAY));
          const increment = 1.8 + aridityRatio * 0.7;
          acc = Math.min(PV_SOILING_MAX_PCT, acc + increment);
        } else if (p < PV_SOILING_RAIN_THRESHOLD_MM_DAY) {
          acc = Math.max(PV_SOILING_INTERMEDIATE_MIN_PCT, acc * 0.5);
        } else {
          acc = PV_SOILING_BASELINE_PCT;
        }
        if (step >= 24) {
          recorded[m] = parseFloat(Math.max(PV_SOILING_BASELINE_PCT, Math.min(PV_SOILING_MAX_PCT, acc)).toFixed(1));
        }
      } else if (step >= 24) {
        recorded[m] = null;
      }
    }

    monthlySoilingPct = recorded;
    const validSoiling = recorded.filter((v) => v !== null && Number.isFinite(v));
    if (validSoiling.length > 0) {
      const soilingSum = validSoiling.reduce((s, v) => s + v, 0);
      annualMeanSoilingPct = parseFloat((soilingSum / validSoiling.length).toFixed(1));
      peakSoilingPct = parseFloat(Math.max(...validSoiling).toFixed(1));
    }

    for (let i = 0; i < 12; i++) {
      if (cleanPrecip[i] !== null && cleanPrecip[i] < PV_SOILING_DRY_THRESHOLD_MM_DAY) {
        dryMonthIndices.push(i);
      }
    }

    if (dryMonthIndices.length >= 10) {
      // Clima árido quase o ano todo: limpeza preventiva trimestral nos meses secos
      const quarterly = [2, 5, 8, 11].filter((idx) => dryMonthIndices.includes(idx));
      recommendedCleaningIndices = quarterly.length > 0 ? quarterly : dryMonthIndices.slice(0, 4);
    } else if (dryMonthIndices.length > 0) {
      const highDry = dryMonthIndices.filter((idx) => monthlySoilingPct[idx] >= 3.0);
      const candidates = highDry.length > 0 ? highDry : dryMonthIndices.slice();
      if (candidates.length > 4) {
        recommendedCleaningIndices = candidates
          .slice()
          .sort((a, b) => (monthlySoilingPct[b] - monthlySoilingPct[a]) || (a - b))
          .slice(0, 4)
          .sort((a, b) => a - b);
      } else {
        recommendedCleaningIndices = candidates;
      }
    }
  }

  const dryMonths = dryMonthIndices.map((idx) => MONTHLY_LABELS_UPPER_PT[idx]);
  const recommendedCleaningMonths = recommendedCleaningIndices.map((idx) => MONTHLY_LABELS_UPPER_PT[idx]);

  const thermalStressIndices = [];
  let peakMaxTempC = null;
  let peakMaxTempIndex = null;
  if (validTempCount > 0) {
    for (let i = 0; i < 12; i++) {
      const t = cleanT2mMax[i];
      if (t === null) continue;
      if (peakMaxTempC === null || t > peakMaxTempC) {
        peakMaxTempC = t;
        peakMaxTempIndex = i;
      }
      if (t > PV_THERMAL_STRESS_THRESHOLD_C) {
        thermalStressIndices.push(i);
      }
    }
  }

  const thermalStressMonths = thermalStressIndices.map((idx) => MONTHLY_LABELS_UPPER_PT[idx]);
  const peakMaxTempMonth = peakMaxTempIndex !== null ? MONTHLY_LABELS_UPPER_PT[peakMaxTempIndex] : null;
  const thermalStressWarning = thermalStressMonths.length > 0 && peakMaxTempC !== null
    ? `Estresse térmico (>35 °C) em ${thermalStressMonths.join(', ')} (pico ${peakMaxTempC.toFixed(1)} °C em ${peakMaxTempMonth}) — possível queda de rendimento FV.`
    : null;

  const drySet = new Set(dryMonthIndices);
  const cleaningSet = new Set(recommendedCleaningIndices);
  const thermalSet = new Set(thermalStressIndices);

  const months = MONTHLY_LABELS_UPPER_PT.map((label, index) => ({
    index,
    label,
    precipMmDay: cleanPrecip[index],
    soilingPct: monthlySoilingPct ? monthlySoilingPct[index] : null,
    t2mMaxC: cleanT2mMax[index],
    isDry: drySet.has(index),
    isCleaningRecommended: cleaningSet.has(index),
    isThermalStress: thermalSet.has(index)
  }));

  const summaryParts = [];
  if (annualMeanSoilingPct !== null) {
    if (recommendedCleaningMonths.length > 0) {
      summaryParts.push(`Sujidade média ${annualMeanSoilingPct.toFixed(1)}%/ano; limpeza sugerida em ${recommendedCleaningMonths.join(', ')}.`);
    } else {
      summaryParts.push(`Sujidade média baixa (${annualMeanSoilingPct.toFixed(1)}%/ano) com autolimpeza pela chuva.`);
    }
  }
  if (thermalStressMonths.length > 0) {
    summaryParts.push(`Estresse térmico >35 °C em ${thermalStressMonths.join(', ')}.`);
  } else if (peakMaxTempC !== null) {
    summaryParts.push(`Sem meses >35 °C (pico ${peakMaxTempC.toFixed(1)} °C em ${peakMaxTempMonth}).`);
  }

  return {
    available: true,
    hasSoilingData: validPrecipCount > 0,
    hasThermalData: validTempCount > 0,
    monthlySoilingPct,
    annualMeanSoilingPct,
    peakSoilingPct,
    dryMonths,
    dryMonthIndices,
    recommendedCleaningMonths,
    recommendedCleaningIndices,
    thermalStressMonths,
    thermalStressIndices,
    peakMaxTempC,
    peakMaxTempMonth,
    peakMaxTempIndex,
    thermalStressWarning,
    months,
    summary: summaryParts.join(' ')
  };
}

function computeSolarPotential(climatologyGhi, avgGhi30d) {
  if (typeof climatologyGhi === 'number' && Number.isFinite(climatologyGhi) && climatologyGhi > 0) {
    return {
      value: Math.round(climatologyGhi * 365 * 0.85),
      source: 'climatology'
    };
  }
  if (typeof avgGhi30d === 'number' && Number.isFinite(avgGhi30d) && avgGhi30d > 0) {
    return {
      value: Math.round(avgGhi30d * 365 * 0.85),
      source: 'daily30d'
    };
  }
  return { value: null, source: null };
}

function applySolarPotential() {
  const result = computeSolarPotential(currentMetrics.climatologyGhi, currentMetrics.ghi);
  currentMetrics.solarPotential = result.value;

  const potentialEl = document.getElementById('solar-potential');
  if (!potentialEl) return;

  potentialEl.textContent = result.value !== null ? result.value : '—';
  if (result.source === 'climatology') {
    potentialEl.title = 'Potencial estimado pela climatologia anual NASA POWER (ALLSKY_SFC_SW_DWN ANN)';
  } else if (result.source === 'daily30d') {
    potentialEl.title = 'Potencial estimado pela média dos últimos 30 dias (fallback)';
  } else {
    potentialEl.removeAttribute('title');
  }
}

function applyClimatologyMetrics(lat, lon, parsed) {
  currentMetrics.climatologyError = false;
  currentMetrics.climatologyGhi = parsed.climatologyGhi;
  currentMetrics.ws10m = typeof parsed.ws10m === 'number' && Number.isFinite(parsed.ws10m) ? parsed.ws10m : null;
  currentMetrics.ws50m = parsed.ws50m;
  currentMetrics.clearnessIndex = parsed.clearnessIndex;
  currentMetrics.tempAnnual = parsed.tempAnnual;
  currentMetrics.windDir50m = parsed.windDir50m;
  currentMetrics.windDir50mCardinal = parsed.windDir50mCardinal;
  currentMetrics.monthlyGhi = Array.isArray(parsed.monthlyGhi) ? parsed.monthlyGhi.slice() : null;
  currentMetrics.monthlyWind = Array.isArray(parsed.monthlyWind) ? parsed.monthlyWind.slice() : null;
  currentMetrics.monthlyPrecip = Array.isArray(parsed.monthlyPrecip) ? parsed.monthlyPrecip.slice() : null;
  currentMetrics.monthlyT2mMax = Array.isArray(parsed.monthlyT2mMax) ? parsed.monthlyT2mMax.slice() : null;
  const computedSeasonality = computeSeasonalComplementarity(currentMetrics.monthlyGhi, currentMetrics.monthlyWind);
  currentMetrics.seasonality = computedSeasonality && computedSeasonality.available ? computedSeasonality : null;
  const computedPvMaintenance = computePvCleaningAndThermalCalendar(currentMetrics.monthlyPrecip, currentMetrics.monthlyT2mMax);
  currentMetrics.pvMaintenance = computedPvMaintenance && computedPvMaintenance.available ? computedPvMaintenance : null;
  const computedOffGrid = computeCurrentOffGridSizing();
  currentMetrics.offGrid = computedOffGrid && computedOffGrid.available ? computedOffGrid : null;

  window.dispatchEvent(new CustomEvent('renewhub:climatology', {
    detail: {
      lat,
      lon,
      label: currentLocationLabel || `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
      climatologyGhi: currentMetrics.climatologyGhi,
      ws10m: currentMetrics.ws10m,
      ws50m: currentMetrics.ws50m,
      clearnessIndex: currentMetrics.clearnessIndex,
      tempAnnual: currentMetrics.tempAnnual,
      windDir50m: currentMetrics.windDir50m,
      windDir50mCardinal: currentMetrics.windDir50mCardinal,
      monthlyGhi: currentMetrics.monthlyGhi,
      monthlyWind: currentMetrics.monthlyWind,
      monthlyPrecip: currentMetrics.monthlyPrecip,
      monthlyT2mMax: currentMetrics.monthlyT2mMax,
      seasonality: currentMetrics.seasonality,
      pvMaintenance: currentMetrics.pvMaintenance,
      monthlyLabels: MONTHLY_LABELS_PT.slice()
    }
  }));
  renderMapMonthChart();
}

function ensureMapMonthClose(panel) {
  if (!panel) return;
  let btn = panel.querySelector('.map-month-close');
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'map-month-close';
    btn.setAttribute('aria-label', 'Fechar gráfico mensal');
    btn.textContent = '✕';
    panel.insertBefore(btn, panel.firstChild);
  }
  if (btn.dataset.bound === '1') return;
  btn.dataset.bound = '1';
  btn.addEventListener('click', () => panel.classList.add('hidden'));
}

async function renderMapMonthChart() {
  const panel = document.getElementById('map-month-panel');
  const canvas = document.getElementById('map-month-chart');
  const title = document.getElementById('map-month-title');
  if (!panel || !canvas || !title) return;
  const monthly = Array.isArray(currentMetrics.monthlyGhi) ? currentMetrics.monthlyGhi : null;
  ensureMapMonthClose(panel);
  if (!monthly || monthly.length < 12) {
    panel.classList.add('hidden');
    title.textContent = 'Sem série mensal para este ponto';
    return;
  }
  panel.classList.remove('hidden');
  const sizeEl = document.getElementById('system-size');
  const sizeKw = sizeEl && Number(sizeEl.value) > 0 ? Number(sizeEl.value) : 1;
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const values = monthly.map((ghi, idx) => {
    const n = Number(ghi);
    return Number.isFinite(n) ? Math.round(n * days[idx] * sizeKw * 0.85) : 0;
  });
  title.textContent = `Geração estimada mensal (kWh) · ${sizeKw.toLocaleString('pt-BR')} kWp · PR 85%`;
  try {
    await ensureChartJs();
  } catch (_) {
    title.textContent = 'Geração estimada (kWh/kWp) · Demonstrativo';
    return;
  }
  if (typeof Chart === 'undefined') return;
  if (mapMonthChart) {
    mapMonthChart.destroy();
    mapMonthChart = null;
  }
  mapMonthChart = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels: MONTHLY_LABELS_PT,
      datasets: [{
        label: 'Geração estimada (kWh)',
        data: values,
        backgroundColor: 'rgba(6, 182, 212, 0.72)',
        borderColor: '#34d399',
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#a8b8ce' }, grid: { display: false } },
        y: { ticks: { color: '#a8b8ce' }, grid: { color: 'rgba(46, 65, 96, 0.6)' } }
      }
    }
  });
}

async function fetchClimatologyData(lat, lon, requestId, signal) {
  const cached = getCachedCoordData(CLIMATOLOGY_CACHE_NAMESPACE, lat, lon);
  if (cached) {
    if (requestId !== activeRequestId) return;
    applyClimatologyMetrics(lat, lon, cached);
    return;
  }

  const url = `https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN,WS10M,WS50M,ALLSKY_KT,T2M,WD50M,PRECTOTCORR,T2M_MAX&community=RE&longitude=${encodeURIComponent(lon)}&latitude=${encodeURIComponent(lat)}&format=JSON`;

  try {
    const data = await fetchJsonWithTimeout(url, signal, LOCATION_FETCH_TIMEOUT_MS, 'NASA POWER Climatology');
    if (requestId !== activeRequestId) return;

    const props = data?.properties?.parameter || {};
    const annGhi = parseNasaClimatologyValue(props.ALLSKY_SFC_SW_DWN?.ANN, 100, 0);
    const annWs10m = parseNasaClimatologyValue(props.WS10M?.ANN, 100, 0);
    const annWs50m = parseNasaClimatologyValue(props.WS50M?.ANN, 100, 0);
    const annKt = parseNasaClimatologyValue(props.ALLSKY_KT?.ANN, 1.05, 0);
    const annT2m = parseNasaClimatologyValue(props.T2M?.ANN, 70, -90);
    const annWd50m = parseNasaClimatologyValue(props.WD50M?.ANN, 360.01, 0);

    const monthlyGhi = extractMonthlyClimatology(props.ALLSKY_SFC_SW_DWN, 100, 0, 2);
    const monthlyWind = extractMonthlyClimatology(props.WS50M, 100, 0, 2);
    const monthlyPrecip = extractMonthlyClimatology(props.PRECTOTCORR, 500, 0, 2);
    const monthlyT2mMax = extractMonthlyClimatology(props.T2M_MAX, 70, -90, 1);

    const windDir50m = annWd50m !== null ? Math.round(annWd50m) % 360 : null;
    const parsed = {
      climatologyGhi: annGhi !== null ? parseFloat(annGhi.toFixed(2)) : null,
      ws10m: annWs10m !== null ? parseFloat(annWs10m.toFixed(2)) : null,
      ws50m: annWs50m !== null ? parseFloat(annWs50m.toFixed(2)) : null,
      clearnessIndex: annKt !== null ? parseFloat(annKt.toFixed(2)) : null,
      tempAnnual: annT2m !== null ? parseFloat(annT2m.toFixed(1)) : null,
      windDir50m,
      windDir50mCardinal: windDir50m !== null ? degToCardinal(windDir50m) : null,
      monthlyGhi,
      monthlyWind,
      monthlyPrecip,
      monthlyT2mMax
    };

    const hasAnyClimatology = parsed.climatologyGhi !== null || parsed.ws10m !== null || parsed.ws50m !== null ||
      parsed.clearnessIndex !== null || parsed.tempAnnual !== null || parsed.windDir50m !== null ||
      parsed.monthlyPrecip !== null || parsed.monthlyT2mMax !== null;
    if (hasAnyClimatology) {
      setCachedCoordData(CLIMATOLOGY_CACHE_NAMESPACE, lat, lon, parsed);
    }

    applyClimatologyMetrics(lat, lon, parsed);
  } catch (err) {
    if (requestId !== activeRequestId || (err && err.name === 'AbortError' && err.isSuperseded)) return;
    const staleClimatology = getCachedCoordData(CLIMATOLOGY_CACHE_NAMESPACE, lat, lon, { allowStale: true });
    if (staleClimatology) {
      applyClimatologyMetrics(lat, lon, staleClimatology);
      showCoordsFeedback(`${formatCurrentCoordsText()} — Sem conexão com NASA POWER Climatology; usando cache local.`, {
        isError: false,
        restoreAfterMs: 7000
      });
      return;
    }
    currentMetrics.climatologyError = true;
    currentMetrics.climatologyGhi = null;
    currentMetrics.ws10m = null;
    currentMetrics.ws50m = null;
    currentMetrics.windProfile = null;
    currentMetrics.clearnessIndex = null;
    currentMetrics.tempAnnual = null;
    currentMetrics.windDir50m = null;
    currentMetrics.windDir50mCardinal = null;
    currentMetrics.monthlyGhi = null;
    currentMetrics.monthlyWind = null;
    currentMetrics.monthlyPrecip = null;
    currentMetrics.monthlyT2mMax = null;
    currentMetrics.seasonality = null;
    currentMetrics.pvMaintenance = null;
    currentMetrics.offGrid = null;
    if (window.renewHubLatestData) {
      window.renewHubLatestData.seasonality = null;
      window.renewHubLatestData.pvMaintenance = null;
      window.renewHubLatestData.offGrid = null;
    }
    console.error('Erro NASA POWER Climatology:', err);
  }
}

function computeHourlyPositiveStats(values, limit = 24) {
  if (!Array.isArray(values) || values.length === 0) return { avg: null, max: null };
  const slice = values.slice(0, limit);
  let sum = 0;
  let count = 0;
  let max = -Infinity;
  for (let i = 0; i < slice.length; i++) {
    const v = slice[i];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      sum += v;
      count++;
      if (v > max) max = v;
    }
  }
  if (count === 0) return { avg: null, max: null };
  return { avg: sum / count, max };
}

function classifySoilingRisk(dustAvg, dustMax, aodAvg) {
  const hasDust = typeof dustAvg === 'number' && Number.isFinite(dustAvg);
  const hasDustMax = typeof dustMax === 'number' && Number.isFinite(dustMax);
  const hasAod = typeof aodAvg === 'number' && Number.isFinite(aodAvg);
  if (!hasDust && !hasAod) return null;
  if ((hasDust && dustAvg >= 50) || (hasDustMax && dustMax >= 100) || (hasAod && aodAvg >= 0.45)) {
    return 'Alto';
  }
  if ((hasDust && dustAvg >= 20) || (hasDustMax && dustMax >= 50) || (hasAod && aodAvg >= 0.2)) {
    return 'Moderado';
  }
  return 'Baixo';
}

function applyAirQualityMetrics(parsed) {
  currentMetrics.airQualityError = false;
  currentMetrics.dustAvg24h = parsed.dustAvg24h;
  currentMetrics.dustMax24h = parsed.dustMax24h;
  currentMetrics.aodAvg24h = parsed.aodAvg24h;
  currentMetrics.aodMax24h = parsed.aodMax24h;
  currentMetrics.soilingRisk = parsed.soilingRisk;
}

async function fetchAirQualityData(lat, lon, requestId, signal) {
  const cached = getCachedCoordData('airQuality', lat, lon);
  if (cached) {
    if (requestId !== activeRequestId) return;
    applyAirQualityMetrics(cached);
    return;
  }

  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&hourly=dust,aerosol_optical_depth&forecast_days=1&timezone=auto`;

  try {
    const data = await fetchJsonWithTimeout(url, signal, AIR_QUALITY_TIMEOUT_MS, 'Open-Meteo Air Quality');
    if (requestId !== activeRequestId) return;

    const hourly = data?.hourly || {};
    const dustStats = computeHourlyPositiveStats(hourly.dust, 24);
    const aodStats = computeHourlyPositiveStats(hourly.aerosol_optical_depth, 24);

    const parsed = {
      dustAvg24h: dustStats.avg !== null ? parseFloat(dustStats.avg.toFixed(1)) : null,
      dustMax24h: dustStats.max !== null ? parseFloat(dustStats.max.toFixed(1)) : null,
      aodAvg24h: aodStats.avg !== null ? parseFloat(aodStats.avg.toFixed(2)) : null,
      aodMax24h: aodStats.max !== null ? parseFloat(aodStats.max.toFixed(2)) : null,
      soilingRisk: classifySoilingRisk(dustStats.avg, dustStats.max, aodStats.avg)
    };

    if (parsed.dustAvg24h !== null || parsed.aodAvg24h !== null) {
      setCachedCoordData('airQuality', lat, lon, parsed);
    }

    applyAirQualityMetrics(parsed);
  } catch (err) {
    if (requestId !== activeRequestId || (err && err.name === 'AbortError' && err.isSuperseded)) return;
    currentMetrics.airQualityError = true;
    currentMetrics.dustAvg24h = null;
    currentMetrics.dustMax24h = null;
    currentMetrics.aodAvg24h = null;
    currentMetrics.aodMax24h = null;
    currentMetrics.soilingRisk = null;
    console.warn('Open-Meteo Air Quality indisponível (fallback parcial):', err);
  }
}

function hasValidPower30dData(data) {
  const props = data?.properties?.parameter || {};
  const ghi = props.ALLSKY_SFC_SW_DWN || {};
  const wind = props.WS10M || {};
  const hasValidGhi = Object.values(ghi).some((v) => typeof v === 'number' && Number.isFinite(v) && v > -900 && v > 0 && v < 100);
  const hasValidWind = Object.values(wind).some((v) => typeof v === 'number' && Number.isFinite(v) && v > -900 && v >= 0 && v < 50);
  return hasValidGhi || hasValidWind;
}

async function fetchPowerData(lat, lon, requestId, signal) {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 30);
  const fmt = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');

  const url = `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=ALLSKY_SFC_SW_DWN,WS10M&community=RE&longitude=${encodeURIComponent(lon)}&latitude=${encodeURIComponent(lat)}&start=${fmt(start)}&end=${fmt(end)}&format=JSON`;

  const cachedPower = getCachedCoordData('power30d', lat, lon);
  if (cachedPower) {
    if (requestId !== activeRequestId) return;
    processPowerData(cachedPower);
    return;
  }

  try {
    const data = await fetchJsonWithTimeout(url, signal, LOCATION_FETCH_TIMEOUT_MS, 'NASA POWER');
    if (requestId !== activeRequestId) return;
    if (hasValidPower30dData(data)) {
      setCachedCoordData('power30d', lat, lon, data);
    }
    processPowerData(data);
  } catch (err) {
    if (requestId !== activeRequestId || (err && err.name === 'AbortError' && err.isSuperseded)) return;
    const stalePower = getCachedCoordData('power30d', lat, lon, { allowStale: true });
    if (stalePower) {
      processPowerData(stalePower);
      showCoordsFeedback(`${formatCurrentCoordsText()} — Modo offline/fallback: exibindo dados NASA POWER do cache local.`, {
        isError: false,
        restoreAfterMs: 7000
      });
      return;
    }
    currentMetrics.nasaError = true;
    currentMetrics.windProfile = null;
    destroyChart();
    console.error('Erro NASA POWER:', err);
    document.getElementById('ghi-value').textContent = 'Erro';
    document.getElementById('wind-value').textContent = '—';
    document.getElementById('solar-potential').textContent = '—';
    document.getElementById('score-value').textContent = '—';
    showCoordsFeedback(`${formatCurrentCoordsText()} — Falha ao consultar NASA POWER. Tente novamente ou escolha outro ponto.`, {
      isError: true
    });
  }
}

function computeSolarPanelAngles(lat) {
  const tilt = Math.round(Math.min(Math.max(Math.abs(lat), 5), 60));
  const azimuth = lat < 0 ? 180 : 0;
  return { tilt, azimuth };
}

function clampNumber(value, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function formatDayLengthHours(hours) {
  const safeHours = clampNumber(hours, 0, 24);
  const totalMin = Math.round(safeHours * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h ${String(m).padStart(2, '0')}min`;
}

function computeDayLengthHours(latDeg, declDeg) {
  const phiRad = (clampNumber(latDeg, -89.999, 89.999) * Math.PI) / 180;
  const declRad = (clampNumber(declDeg, -23.44, 23.44) * Math.PI) / 180;
  const cosHourAngle = -Math.tan(phiRad) * Math.tan(declRad);
  if (!Number.isFinite(cosHourAngle)) {
    return (latDeg * declDeg) >= 0 ? 24 : 0;
  }
  if (cosHourAngle <= -1) return 24;
  if (cosHourAngle >= 1) return 0;
  const omegaDeg = (Math.acos(clampNumber(cosHourAngle, -1, 1)) * 180) / Math.PI;
  return clampNumber((2 / 15) * omegaDeg, 0, 24);
}

function computeSolarTelemetry(lat, lon, date = new Date()) {
  const rawLat = Number(lat);
  const rawLon = Number(lon);
  const safeLat = Number.isFinite(rawLat) ? clampNumber(rawLat, -90, 90) : 0;
  const safeLon = Number.isFinite(rawLon) ? clampNumber(normalizeLon180(rawLon), -180, 180) : 0;
  const refDate = (date instanceof Date && Number.isFinite(date.getTime())) ? date : new Date();
  const startOfYearUtc = Date.UTC(refDate.getUTCFullYear(), 0, 0);
  const todayUtc = Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), refDate.getUTCDate());
  const dayOfYear = clampNumber(Math.floor((todayUtc - startOfYearUtc) / 86400000), 1, 366);

  const declTodayDeg = 23.44 * Math.sin(((2 * Math.PI) / 365) * (284 + dayOfYear));
  const isSouthHemisphere = safeLat < 0;
  const summerDeclDeg = isSouthHemisphere ? -23.44 : 23.44;
  const winterDeclDeg = isSouthHemisphere ? 23.44 : -23.44;

  const optimalTilt = Math.round(clampNumber(Math.abs(safeLat) * 0.87 + 3.1, 5, 60));
  const optimalAzimuth = isSouthHemisphere ? 0 : 180;
  const optimalAzimuthLabel = isSouthHemisphere ? '0° (Norte)' : '180° (Sul)';
  const hemisphere = isSouthHemisphere ? 'Sul' : 'Norte';

  const elevationToday = Number(clampNumber(90 - Math.abs(safeLat - declTodayDeg), 0, 90).toFixed(1));
  const elevationEquinox = Number(clampNumber(90 - Math.abs(safeLat), 0, 90).toFixed(1));
  const elevationSummerSolstice = Number(clampNumber(90 - Math.abs(safeLat - summerDeclDeg), 0, 90).toFixed(1));
  const elevationWinterSolstice = Number(clampNumber(90 - Math.abs(safeLat - winterDeclDeg), 0, 90).toFixed(1));

  const dayLengthTodayHours = Number(computeDayLengthHours(safeLat, declTodayDeg).toFixed(2));
  const dayLengthSummerHours = Number(computeDayLengthHours(safeLat, summerDeclDeg).toFixed(2));
  const dayLengthWinterHours = Number(computeDayLengthHours(safeLat, winterDeclDeg).toFixed(2));

  return {
    lat: Number(safeLat.toFixed(4)),
    lon: Number(safeLon.toFixed(4)),
    hemisphere,
    dayOfYear,
    declinationTodayDeg: Number(declTodayDeg.toFixed(2)),
    optimalTilt,
    optimalAzimuth,
    optimalAzimuthLabel,
    elevationToday,
    elevationEquinox,
    elevationSummerSolstice,
    elevationWinterSolstice,
    dayLengthTodayHours,
    dayLengthTodayLabel: formatDayLengthHours(dayLengthTodayHours),
    dayLengthSummerHours,
    dayLengthSummerLabel: formatDayLengthHours(dayLengthSummerHours),
    dayLengthWinterHours,
    dayLengthWinterLabel: formatDayLengthHours(dayLengthWinterHours)
  };
}

function buildAstronomySimulatorUrl(lat, lon, tilt, label = '', ghi = null, wind = null) {
  const numLat = Number(lat);
  const numLon = Number(lon);
  const numTilt = Number(tilt);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLon)) return null;
  const safeLat = clampNumber(numLat, -90, 90).toFixed(4);
  const safeLon = clampNumber(normalizeLon180(numLon), -180, 180).toFixed(4);
  const safeTilt = String(Math.round(clampNumber(Number.isFinite(numTilt) ? numTilt : 15, 0, 90)));
  const parts = [
    `lat=${encodeURIComponent(safeLat)}`,
    `lon=${encodeURIComponent(safeLon)}`,
    `tilt=${encodeURIComponent(safeTilt)}`
  ];
  const cleanLabel = typeof label === 'string' ? label.trim().slice(0, 100) : '';
  if (cleanLabel) {
    parts.push(`loc=${encodeURIComponent(cleanLabel)}`);
  }
  if (typeof ghi === 'number' && Number.isFinite(ghi) && ghi > 0) {
    parts.push(`ghi=${encodeURIComponent(ghi.toFixed(2))}`);
  }
  if (typeof wind === 'number' && Number.isFinite(wind) && wind >= 0) {
    parts.push(`wind=${encodeURIComponent(wind.toFixed(2))}`);
  }
  return `simulador.html?${parts.join('&')}`;
}

function degToCardinal(deg) {
  if (typeof deg !== 'number' || !Number.isFinite(deg)) return null;
  const dirs = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

function getNext24hStartIndex(times, totalLen, offsetSeconds = 0, nowMs = Date.now()) {
  const localNow = new Date(nowMs + offsetSeconds * 1000);
  const currentHourIso = localNow.toISOString().slice(0, 13) + ':00';
  let startIdx = times.findIndex((t) => t >= currentHourIso);
  if (startIdx === -1 || startIdx > totalLen - 24) {
    startIdx = Math.max(0, totalLen - 24);
  }
  return startIdx;
}

function computeNext24hHourlySumKwh(data, field, nowMs = Date.now()) {
  const times = data?.hourly?.time;
  const series = data?.hourly?.[field];
  if (!Array.isArray(times) || !Array.isArray(series) || times.length === 0 || series.length === 0) {
    return null;
  }
  const offsetSeconds = typeof data.utc_offset_seconds === 'number' ? data.utc_offset_seconds : 0;
  const startIdx = getNext24hStartIndex(times, series.length, offsetSeconds, nowMs);
  const next24 = series
    .slice(startIdx, startIdx + 24)
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
  if (next24.length === 0) return null;
  return next24.reduce((sum, val) => sum + val, 0) / 1000;
}

function computeWind80mSummary(data, nowMs = Date.now()) {
  const times = Array.isArray(data?.hourly?.time) ? data.hourly.time : [];
  const speeds = Array.isArray(data?.hourly?.wind_speed_80m) ? data.hourly.wind_speed_80m : [];
  const dirs = Array.isArray(data?.hourly?.wind_direction_80m) ? data.hourly.wind_direction_80m : [];
  if (times.length === 0 || speeds.length === 0) return null;

  const offsetSeconds = typeof data.utc_offset_seconds === 'number' ? data.utc_offset_seconds : 0;
  const startIdx = getNext24hStartIndex(times, speeds.length, offsetSeconds, nowMs);

  const nextTimes = times.slice(startIdx, startIdx + 24);
  const nextSpeeds = speeds.slice(startIdx, startIdx + 24);
  const nextDirs = dirs.slice(startIdx, startIdx + 24);

  const validSpeeds = nextSpeeds.filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
  if (validSpeeds.length === 0) return null;

  const avg = validSpeeds.reduce((s, v) => s + v, 0) / validSpeeds.length;
  const max = Math.max(...validSpeeds);

  let sinSum = 0;
  let cosSum = 0;
  let weightSum = 0;
  for (let i = 0; i < nextSpeeds.length; i++) {
    const spd = nextSpeeds[i];
    const dir = nextDirs[i];
    if (typeof spd === 'number' && Number.isFinite(spd) && spd >= 0 && typeof dir === 'number' && Number.isFinite(dir)) {
      const weight = Math.max(spd, 0.1);
      const rad = (dir * Math.PI) / 180;
      sinSum += Math.sin(rad) * weight;
      cosSum += Math.cos(rad) * weight;
      weightSum += weight;
    }
  }
  const dominantDeg = weightSum > 0
    ? ((Math.atan2(sinSum, cosSum) * 180) / Math.PI + 360) % 360
    : null;

  return {
    avg,
    max,
    dominantDeg,
    dominantCardinal: degToCardinal(dominantDeg),
    hourly: {
      time: times,
      wind_speed_80m: speeds,
      wind_direction_80m: dirs
    },
    next24h: {
      time: nextTimes,
      wind_speed_80m: nextSpeeds,
      wind_direction_80m: nextDirs
    }
  };
}

let latestOpenMeteoHourly = null;

async function fetchForecastData(lat, lon, requestId, signal) {
  const forecastEl = document.getElementById('forecast-ghi');
  const { tilt, azimuth } = computeSolarPanelAngles(lat);
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&hourly=shortwave_radiation,global_tilted_irradiance,temperature_2m,wind_speed_80m,wind_direction_80m&tilt=${tilt}&azimuth=${azimuth}&wind_speed_unit=ms&forecast_days=2&timezone=auto`;

  let usedStaleCache = false;
  try {
    let data = getCachedCoordData('openmeteo24h', lat, lon);
    if (!data) {
      try {
        data = await fetchJsonWithTimeout(url, signal, LOCATION_FETCH_TIMEOUT_MS, 'Open-Meteo');
        if (requestId !== activeRequestId) return;
        if (computeNext24hGhiKwh(data) !== null) {
          setCachedCoordData('openmeteo24h', lat, lon, data);
        }
      } catch (fetchErr) {
        if (requestId !== activeRequestId || (fetchErr && fetchErr.name === 'AbortError' && fetchErr.isSuperseded)) throw fetchErr;
        const staleForecast = getCachedCoordData('openmeteo24h', lat, lon, { allowStale: true });
        if (staleForecast) {
          data = staleForecast;
          usedStaleCache = true;
        } else {
          throw fetchErr;
        }
      }
    }
    if (requestId !== activeRequestId) return;
    if (usedStaleCache) {
      showCoordsFeedback(`${formatCurrentCoordsText()} — Open-Meteo indisponível; exibindo previsão em cache local.`, {
        isError: false,
        restoreAfterMs: 7000
      });
    }

    const forecastKwh = computeNext24hGhiKwh(data);
    if (forecastKwh === null) {
      throw new Error('Dados horários de radiação indisponíveis');
    }

    currentMetrics.forecastGhi24h = forecastKwh;
    currentMetrics.tiltAngle = tilt;
    currentMetrics.azimuthAngle = azimuth;
    currentMetrics.elevation = typeof data.elevation === 'number' && Number.isFinite(data.elevation)
      ? data.elevation
      : null;
    currentMetrics.forecastGti24h = computeNext24hHourlySumKwh(data, 'global_tilted_irradiance');

    const tempStats = computeNext24hTempStats(data);
    currentMetrics.forecastTemp24h = tempStats.avg;
    currentMetrics.forecastMaxTemp24h = tempStats.max;

    const wind80 = computeWind80mSummary(data);
    if (wind80) {
      currentMetrics.windSpeed80mAvg = wind80.avg;
      currentMetrics.windSpeed80mMax = wind80.max;
      currentMetrics.windDirection80mDominant = wind80.dominantDeg;
      currentMetrics.windDirection80mCardinal = wind80.dominantCardinal;
    }

    latestOpenMeteoHourly = {
      time: Array.isArray(data?.hourly?.time) ? data.hourly.time : [],
      shortwave_radiation: Array.isArray(data?.hourly?.shortwave_radiation) ? data.hourly.shortwave_radiation : [],
      global_tilted_irradiance: Array.isArray(data?.hourly?.global_tilted_irradiance) ? data.hourly.global_tilted_irradiance : [],
      wind_speed_80m: Array.isArray(data?.hourly?.wind_speed_80m) ? data.hourly.wind_speed_80m : [],
      wind_direction_80m: Array.isArray(data?.hourly?.wind_direction_80m) ? data.hourly.wind_direction_80m : []
    };

    const windPayload = {
      lat,
      lon,
      locationLabel: currentLocationLabel,
      elevation: currentMetrics.elevation,
      tilt,
      azimuth,
      gti24h: currentMetrics.forecastGti24h,
      unit: 'm/s',
      avgSpeed80m: currentMetrics.windSpeed80mAvg,
      maxSpeed80m: currentMetrics.windSpeed80mMax,
      dominantDirection80m: currentMetrics.windDirection80mDominant,
      dominantCardinal80m: currentMetrics.windDirection80mCardinal,
      hourly: wind80 ? wind80.hourly : { time: [], wind_speed_80m: [], wind_direction_80m: [] },
      next24h: wind80 ? wind80.next24h : { time: [], wind_speed_80m: [], wind_direction_80m: [] },
      updatedAt: new Date().toISOString()
    };
    window.renewHubWindData = windPayload;
    window.renewHubLatestData = {
      ...getRenewHubState(),
      elevation: currentMetrics.elevation,
      tilt,
      azimuth,
      gti24h: currentMetrics.forecastGti24h,
      wind80m: windPayload,
      hourly: latestOpenMeteoHourly
    };
    window.dispatchEvent(new CustomEvent('renewhub:wind80m', { detail: windPayload }));

    if (forecastEl) {
      forecastEl.textContent = forecastKwh.toFixed(2);
      const orientLabel = azimuth === 180 ? 'N' : 'S';
      const gtiHint = currentMetrics.forecastGti24h !== null
        ? ` | GTI (${tilt}° ${orientLabel}): ${currentMetrics.forecastGti24h.toFixed(2)} kWh/m²`
        : '';
      forecastEl.title = `Soma de shortwave_radiation nas próximas 24 horas (Open-Meteo)${gtiHint}`;
    }
  } catch (err) {
    if (requestId !== activeRequestId || (err && err.name === 'AbortError' && err.isSuperseded)) return;
    console.error('Erro Open-Meteo:', err);
    currentMetrics.openMeteoError = true;
    currentMetrics.forecastGhi24h = null;
    currentMetrics.forecastGti24h = null;
    currentMetrics.forecastTemp24h = null;
    currentMetrics.forecastMaxTemp24h = null;
    currentMetrics.elevation = null;
    currentMetrics.windSpeed80mAvg = null;
    currentMetrics.windSpeed80mMax = null;
    currentMetrics.windDirection80mDominant = null;
    currentMetrics.windDirection80mCardinal = null;
    currentMetrics.windProfile = null;
    latestOpenMeteoHourly = null;
    window.renewHubWindData = null;
    if (window.renewHubLatestData) window.renewHubLatestData.hourly = null;
    window.dispatchEvent(new CustomEvent('renewhub:wind80m', { detail: null }));
    if (forecastEl) {
      forecastEl.textContent = 'N/D';
      forecastEl.title = 'Não foi possível obter a previsão do Open-Meteo';
    }
  }
}

function computeNext24hGhiKwh(data, nowMs = Date.now()) {
  return computeNext24hHourlySumKwh(data, 'shortwave_radiation', nowMs);
}

function computeNext24hTempStats(data, nowMs = Date.now()) {
  const times = data?.hourly?.time;
  const temps = data?.hourly?.temperature_2m;
  if (!Array.isArray(times) || !Array.isArray(temps) || times.length === 0 || temps.length === 0) {
    return { avg: null, max: null };
  }
  const offsetSeconds = typeof data.utc_offset_seconds === 'number' ? data.utc_offset_seconds : 0;
  const startIdx = getNext24hStartIndex(times, temps.length, offsetSeconds, nowMs);
  const next24 = temps
    .slice(startIdx, startIdx + 24)
    .filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (next24.length === 0) return { avg: null, max: null };
  const avg = next24.reduce((s, v) => s + v, 0) / next24.length;
  const max = Math.max(...next24);
  return { avg: parseFloat(avg.toFixed(1)), max: parseFloat(max.toFixed(1)) };
}

function destroyChart() {
  if (chart) {
    chart.destroy();
    chart = null;
  }
}

function processPowerData(data) {
  const props = data.properties?.parameter || {};
  const ghi = props.ALLSKY_SFC_SW_DWN || {};
  const wind = props.WS10M || {};

  const ghiValues = Object.values(ghi).filter((v) => typeof v === 'number' && Number.isFinite(v) && v > -900 && v > 0 && v < 100);
  const windValues = Object.values(wind).filter((v) => typeof v === 'number' && Number.isFinite(v) && v > -900 && v >= 0 && v < 50);

  const avgGhiNum = ghiValues.length ? ghiValues.reduce((a, b) => a + b, 0) / ghiValues.length : null;
  const avgWindNum = windValues.length ? windValues.reduce((a, b) => a + b, 0) / windValues.length : null;

  const avgGhi = avgGhiNum !== null ? avgGhiNum.toFixed(2) : '—';
  const avgWind = avgWindNum !== null ? avgWindNum.toFixed(2) : '—';

  // Score simples de adequação (0-100)
  let score = 0;
  if (avgGhiNum !== null) {
    score += Math.min(70, (avgGhiNum / 6) * 70); // solar peso maior
  }
  if (avgWindNum !== null) {
    score += Math.min(30, (avgWindNum / 7) * 30); // vento complementar
  }
  const finalScore = (avgGhiNum !== null || avgWindNum !== null)
    ? Math.round(Math.min(100, score))
    : null;

  currentMetrics.ghi = avgGhiNum !== null ? parseFloat(avgGhi) : null;
  currentMetrics.ghiMin = ghiValues.length ? parseFloat(Math.min(...ghiValues).toFixed(2)) : null;
  currentMetrics.ghiMax = ghiValues.length ? parseFloat(Math.max(...ghiValues).toFixed(2)) : null;
  currentMetrics.validGhiDays = ghiValues.length;
  currentMetrics.wind = avgWindNum !== null ? parseFloat(avgWind) : null;
  currentMetrics.score = finalScore;

  document.getElementById('ghi-value').textContent = avgGhi;
  document.getElementById('wind-value').textContent = avgWind;
  document.getElementById('score-value').textContent = finalScore !== null ? finalScore : '—';
  applySolarPotential();

  // Chart dos últimos 15 dias válidos de GHI (filtra -999 da NASA POWER antes do slice)
  const validEntries = Object.entries(ghi)
    .filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v > -900 && v >= 0 && v < 100)
    .slice(-15);
  const labels = validEntries.map(([d]) => d.slice(6, 8) + '/' + d.slice(4, 6));
  const chartData = validEntries.map(([, v]) => v);

  destroyChart();
  if (validEntries.length === 0) return;

  if (typeof Chart === 'undefined') {
    ensureChartJs()
      .then(() => {
        if (typeof Chart !== 'undefined') processPowerData(data);
      })
      .catch(() => {});
    return;
  }

  const ctx = document.getElementById('irradiance-chart').getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 240);
  gradient.addColorStop(0, 'rgba(0, 212, 255, 0.15)');
  gradient.addColorStop(1, 'rgba(0, 212, 255, 0.0)');

  chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'GHI diário (kWh/m²) — últimos 15 dias',
        data: chartData,
        borderColor: '#00d4ff',
        backgroundColor: gradient,
        pointBackgroundColor: '#00d4ff',
        pointBorderColor: '#070b14',
        pointHoverBackgroundColor: '#34d399',
        pointHoverBorderColor: '#eef4fb',
        pointRadius: 3,
        pointHoverRadius: 5,
        borderWidth: 2,
        fill: true,
        tension: 0.2
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: {
          labels: { color: '#eef4fb' }
        },
        tooltip: {
          backgroundColor: 'rgba(15, 23, 42, 0.95)',
          borderColor: 'rgba(0, 212, 255, 0.45)',
          borderWidth: 1,
          titleColor: '#00d4ff',
          bodyColor: '#eef4fb'
        }
      },
      scales: {
        x: {
          ticks: { color: '#9fb0c7' },
          grid: { color: 'rgba(30, 45, 68, 0.7)' }
        },
        y: {
          beginAtZero: true,
          ticks: { color: '#9fb0c7' },
          grid: { color: 'rgba(30, 45, 68, 0.7)' }
        }
      }
    }
  });
}

function computePowerLawAlpha(z1, v1, z2, v2) {
  if (
    typeof z1 !== 'number' || !Number.isFinite(z1) || z1 <= 0 ||
    typeof z2 !== 'number' || !Number.isFinite(z2) || z2 <= z1 ||
    typeof v1 !== 'number' || !Number.isFinite(v1) || v1 <= 0 ||
    typeof v2 !== 'number' || !Number.isFinite(v2) || v2 <= 0
  ) {
    return null;
  }
  const denom = Math.log(z2 / z1);
  const ratio = v2 / v1;
  if (!Number.isFinite(denom) || denom <= 0 || !Number.isFinite(ratio) || ratio <= 0) {
    return null;
  }
  const alpha = Math.log(ratio) / denom;
  return Number.isFinite(alpha) ? alpha : null;
}

function computeAirDensityRho(elevation, tempC) {
  const fmtRho = (val) => val.toFixed(3).replace('.', ',');
  const hasElevation = typeof elevation === 'number' && Number.isFinite(elevation);
  const hasTemp = typeof tempC === 'number' && Number.isFinite(tempC);

  if (hasElevation) {
    const h = clampNumber(elevation, -500, 6000);
    const factor = 1 - 2.25577e-5 * h;
    if (factor > 0) {
      const pressurePa = 101325 * Math.pow(factor, 5.25588);
      if (hasTemp) {
        const t = clampNumber(tempC, -50, 55);
        const rho = pressurePa / (287.05 * (t + 273.15));
        if (Number.isFinite(rho) && rho > 0) {
          return {
            rho,
            rhoSource: 'isa-alt-temp',
            rhoLabel: `${fmtRho(rho)} kg/m³ (ISA alt./temp.)`
          };
        }
      } else {
        const rho = AIR_DENSITY_ISA_SEA_LEVEL * Math.pow(factor, 4.25588);
        if (Number.isFinite(rho) && rho > 0) {
          return {
            rho,
            rhoSource: 'isa-alt',
            rhoLabel: `${fmtRho(rho)} kg/m³ (ISA alt.)`
          };
        }
      }
    }
  } else if (hasTemp) {
    const t = clampNumber(tempC, -50, 55);
    const rho = 101325 / (287.05 * (t + 273.15));
    if (Number.isFinite(rho) && rho > 0) {
      return {
        rho,
        rhoSource: 'isa-temp',
        rhoLabel: `${fmtRho(rho)} kg/m³ (ISA temp.)`
      };
    }
  }

  return {
    rho: AIR_DENSITY_ISA_SEA_LEVEL,
    rhoSource: 'isa-sea-level',
    rhoLabel: '1,225 kg/m³ (ISA)'
  };
}

function classifyIecWindClass(vHub) {
  if (typeof vHub !== 'number' || !Number.isFinite(vHub) || vHub <= 0) {
    return { code: null, label: 'Indisponível' };
  }
  if (vHub <= 7.5) return { code: 'III', label: 'Classe III (Baixo Vento)' };
  if (vHub <= 8.5) return { code: 'II', label: 'Classe II (Vento Médio)' };
  if (vHub <= 10.0) return { code: 'I', label: 'Classe I (Vento Alto)' };
  return { code: 'S', label: 'Classe S (Especial > 10 m/s)' };
}

function computeVerticalWindProfile({ ws10m, ws50m, ws80m, elevation, tempC, hubHeightM } = {}) {
  const isPos = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  const z = isPos(hubHeightM) ? hubHeightM : WIND_PROFILE_DEFAULT_HUB_HEIGHT;
  const rhoInfo = computeAirDensityRho(elevation, tempC);

  let rawAlpha = computePowerLawAlpha(10, ws10m, 50, ws50m);
  let alphaPair = rawAlpha !== null ? 'WS10M/WS50M' : null;
  if (rawAlpha === null) {
    rawAlpha = computePowerLawAlpha(50, ws50m, 80, ws80m);
    if (rawAlpha !== null) alphaPair = 'WS50M/80m';
  }

  let alpha = WIND_SHEAR_ALPHA_FALLBACK;
  let alphaSource = 'fallback';
  if (rawAlpha !== null) {
    if (rawAlpha < WIND_SHEAR_ALPHA_MIN) {
      alpha = WIND_SHEAR_ALPHA_MIN;
      alphaSource = 'clamped';
    } else if (rawAlpha > WIND_SHEAR_ALPHA_MAX) {
      alpha = WIND_SHEAR_ALPHA_MAX;
      alphaSource = 'clamped';
    } else {
      alpha = rawAlpha;
      alphaSource = 'calculated';
    }
  }

  let zRef = null;
  let vRef = null;
  let refSource = null;
  if (isPos(ws50m)) {
    zRef = 50;
    vRef = ws50m;
    refSource = 'WS50M';
  } else if (isPos(ws80m)) {
    zRef = 80;
    vRef = ws80m;
    refSource = 'Open-Meteo 80m';
  } else if (isPos(ws10m)) {
    zRef = 10;
    vRef = ws10m;
    refSource = 'WS10M';
  }

  if (vRef === null || zRef === null) {
    return {
      available: false,
      hubHeightM: z,
      hubHeights: WIND_PROFILE_HUB_HEIGHTS.slice(),
      alpha,
      rawAlpha,
      alphaSource,
      alphaPair,
      refHeightM: null,
      refSpeedMs: null,
      refSource: null,
      speedMs: null,
      powerDensityWm2: null,
      rho: rhoInfo.rho,
      rhoLabel: rhoInfo.rhoLabel,
      rhoSource: rhoInfo.rhoSource,
      iecClass: null,
      iecLabel: null
    };
  }

  const speedMs = vRef * Math.pow(z / zRef, alpha);
  if (!Number.isFinite(speedMs) || speedMs < 0) {
    return {
      available: false,
      hubHeightM: z,
      hubHeights: WIND_PROFILE_HUB_HEIGHTS.slice(),
      alpha,
      rawAlpha,
      alphaSource,
      alphaPair,
      refHeightM: null,
      refSpeedMs: null,
      refSource: null,
      speedMs: null,
      powerDensityWm2: null,
      rho: rhoInfo.rho,
      rhoLabel: rhoInfo.rhoLabel,
      rhoSource: rhoInfo.rhoSource,
      iecClass: null,
      iecLabel: null
    };
  }

  const powerDensityWm2 = 0.5 * rhoInfo.rho * Math.pow(speedMs, 3);
  const iec = classifyIecWindClass(speedMs);

  return {
    available: true,
    hubHeightM: z,
    hubHeights: WIND_PROFILE_HUB_HEIGHTS.slice(),
    alpha,
    rawAlpha,
    alphaSource,
    alphaPair,
    refHeightM: zRef,
    refSpeedMs: vRef,
    refSource,
    speedMs,
    powerDensityWm2: Number.isFinite(powerDensityWm2) ? powerDensityWm2 : null,
    rho: rhoInfo.rho,
    rhoLabel: rhoInfo.rhoLabel,
    rhoSource: rhoInfo.rhoSource,
    iecClass: iec.code,
    iecLabel: iec.label
  };
}

function buildCurrentWindProfile(hubHeightM = currentWindHubHeight) {
  const ws10m = currentMetrics.ws10m !== null ? currentMetrics.ws10m : currentMetrics.wind;
  return computeVerticalWindProfile({
    ws10m,
    ws50m: currentMetrics.ws50m,
    ws80m: currentMetrics.windSpeed80mAvg,
    elevation: currentMetrics.elevation,
    tempC: currentMetrics.tempAnnual,
    hubHeightM
  });
}

function renderWindProfilePopupHtml(profile) {
  if (!profile || !profile.available) return '';
  const speedText = `${profile.speedMs.toFixed(2).replace('.', ',')} m/s`;
  const alphaValText = profile.alpha.toFixed(3).replace('.', ',');
  let alphaMeta = 'padrão 1/7';
  if (profile.alphaSource === 'calculated') {
    alphaMeta = profile.alphaPair || 'calculado';
  } else if (profile.alphaSource === 'clamped') {
    alphaMeta = 'limitado 0,05–0,45';
  }
  const powerText = profile.powerDensityWm2 !== null
    ? `${Math.round(profile.powerDensityWm2).toLocaleString('pt-BR')} W/m²`
    : '—';
  const buttonsHtml = WIND_PROFILE_HUB_HEIGHTS.map((h) => {
    const active = h === profile.hubHeightM;
    return `<button type="button" class="map-popup-wind-btn${active ? ' is-active' : ''}" data-wind-hub-height="${h}" aria-pressed="${active ? 'true' : 'false'}">${h} m</button>`;
  }).join('');

  return `
    <div class="map-popup-wind" data-wind-profile-block>
      <div class="map-popup-wind-header">
        <div class="map-popup-wind-title">Perfil Vertical de Vento</div>
        <div class="map-popup-wind-selector" role="group" aria-label="Altura do cubo eólico">${buttonsHtml}</div>
      </div>
      <div class="map-popup-row"><span>Velocidade v(${profile.hubHeightM} m)</span><b>${speedText}</b></div>
      <div class="map-popup-row"><span>Cisalhamento (α)</span><b>${alphaValText} (${escapeHtml(alphaMeta)})</b></div>
      <div class="map-popup-row"><span>Densidade de potência</span><b>${powerText}</b></div>
      <div class="map-popup-row"><span>Densidade do ar (ρ)</span><b>ρ = ${escapeHtml(profile.rhoLabel)}</b></div>
      <div class="map-popup-row"><span>IEC 61400-1</span><b class="map-popup-wind-iec">${escapeHtml(profile.iecLabel || '—')}</b></div>
    </div>
  `;
}

function updatePopupWindProfileHubHeight(hubHeightM, triggerEl) {
  currentWindHubHeight = hubHeightM;
  const nextProfile = buildCurrentWindProfile(hubHeightM);
  currentMetrics.windProfile = nextProfile && nextProfile.available ? nextProfile : null;

  const isInsidePopup = Boolean(
    triggerEl && triggerEl.closest && triggerEl.closest('.leaflet-popup-content, .map-popup, [data-wind-profile-block]')
  );
  const popupContainer = triggerEl && triggerEl.closest
    ? (triggerEl.closest('.leaflet-popup-content') || triggerEl.closest('.map-popup'))
    : null;

  if (marker && typeof marker.setPopupContent === 'function') {
    updateMarkerPopup();
  } else {
    const block = triggerEl && triggerEl.closest ? triggerEl.closest('[data-wind-profile-block]') : null;
    if (block && currentMetrics.windProfile) {
      block.outerHTML = renderWindProfilePopupHtml(currentMetrics.windProfile);
    }
  }

  if (isInsidePopup) {
    const popupEl = (marker && typeof marker.getPopup === 'function' && marker.getPopup()?.getElement?.())
      || popupContainer
      || document;
    const selector = `[data-wind-profile-block] [data-wind-hub-height="${hubHeightM}"]`;
    const nextBtn = popupEl && typeof popupEl.querySelector === 'function'
      ? popupEl.querySelector(selector)
      : null;
    if (nextBtn && typeof nextBtn.focus === 'function') {
      try {
        nextBtn.focus({ preventScroll: true });
      } catch {
        nextBtn.focus();
      }
    }
  }

  emitRenewHubUpdate('renewhub:data-updated');
}

function isValidMonthlyValue(v) {
  return typeof v === 'number' && Number.isFinite(v) && v > -900 && v >= 0;
}

function isValidMonthlySeries(series) {
  if (!Array.isArray(series) || series.length !== 12) return false;
  for (let i = 0; i < 12; i++) {
    if (!isValidMonthlyValue(series[i])) {
      return false;
    }
  }
  return true;
}

function computeCoeffOfVariationPct(series) {
  if (!Array.isArray(series) || series.length === 0) return null;
  let sum = 0;
  for (let i = 0; i < series.length; i++) {
    if (!isValidMonthlyValue(series[i])) return null;
    sum += series[i];
  }
  const mean = sum / series.length;
  if (!Number.isFinite(mean) || mean <= 0) return null;
  let sqSum = 0;
  for (let i = 0; i < series.length; i++) {
    const diff = series[i] - mean;
    sqSum += diff * diff;
  }
  const std = Math.sqrt(sqSum / series.length);
  if (!Number.isFinite(std)) return null;
  const rawCv = (std / mean) * 100;
  if (!Number.isFinite(rawCv)) return null;
  const rounded = parseFloat(rawCv.toFixed(1));
  return Object.is(rounded, -0) ? 0 : rounded;
}

function computeSeriesSeasonalityStats(series) {
  if (!isValidMonthlySeries(series)) return null;
  let peakIndex = 0;
  let troughIndex = 0;
  let peakValue = series[0];
  let troughValue = series[0];
  for (let i = 1; i < 12; i++) {
    if (series[i] > peakValue) {
      peakValue = series[i];
      peakIndex = i;
    }
    if (series[i] < troughValue) {
      troughValue = series[i];
      troughIndex = i;
    }
  }
  let seasonalRatio = null;
  if (troughValue > 0) {
    const rawRatio = peakValue / troughValue;
    if (Number.isFinite(rawRatio)) {
      seasonalRatio = parseFloat(rawRatio.toFixed(2));
    }
  }
  return {
    peakIndex,
    peakMonth: MONTHLY_LABELS_UPPER_PT[peakIndex],
    peakValue: parseFloat(peakValue.toFixed(2)),
    troughIndex,
    troughMonth: MONTHLY_LABELS_UPPER_PT[troughIndex],
    troughValue: parseFloat(troughValue.toFixed(2)),
    seasonalRatio
  };
}

function classifyHybridComplementarity(pearsonR) {
  if (typeof pearsonR !== 'number' || !Number.isFinite(pearsonR)) {
    return {
      key: 'flat',
      level: 'flat',
      label: 'Sazonalidade Estável',
      icon: '➖',
      description: 'Série solar ou eólica com variância nula ao longo dos 12 meses.'
    };
  }
  if (pearsonR < -0.3) {
    return {
      key: 'high',
      level: 'high',
      label: 'Alta Complementaridade',
      icon: '⚖️',
      description: 'Picos solar e eólico se compensam ao longo do ano.'
    };
  }
  if (pearsonR < 0.3) {
    return {
      key: 'moderate',
      level: 'moderate',
      label: 'Moderada',
      icon: '〰️',
      description: 'Perfis solar e eólico com variação parcialmente independente.'
    };
  }
  return {
    key: 'coincident',
    level: 'coincident',
    label: 'Sazonalidade Coincidente',
    icon: '📈',
    description: 'Picos solar e eólico ocorrem no mesmo período do ano.'
  };
}

function formatSeasonalityPctPt(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'N/D';
  return `${value.toFixed(1).replace('.', ',')}%`;
}

function buildHybridMixSuggestion(level, cvSolarPct, cvHybridPct, cvReductionPct, pearsonR = null) {
  if (level === 'high') {
    if (cvSolarPct !== null && cvHybridPct !== null) {
      if (cvHybridPct < cvSolarPct) {
        return `Mix Híbrido FV + Eólica recomendado (reduz CV sazonal de ${formatSeasonalityPctPt(cvSolarPct)} para ${formatSeasonalityPctPt(cvHybridPct)}). BESS focado em suavização intradiária.`;
      }
      const rPart = (typeof pearsonR === 'number' && Number.isFinite(pearsonR))
        ? ` (r = ${pearsonR.toFixed(2).replace('.', ',')})`
        : '';
      return `Alta complementaridade de fase${rPart}, porém vento volátil eleva o CV híbrido (${formatSeasonalityPctPt(cvSolarPct)} → ${formatSeasonalityPctPt(cvHybridPct)}); balanceie menor fração eólica ou adicione BESS.`;
    }
    return 'Mix Híbrido FV + Eólica recomendado pela alta complementaridade sazonal. BESS focado em suavização intradiária.';
  }
  if (level === 'moderate') {
    if (cvReductionPct !== null && cvReductionPct >= 10) {
      return `Híbrido FV + Eólica com BESS moderado (ganho de suavização sazonal de ${formatSeasonalityPctPt(cvReductionPct)}).`;
    }
    return 'FV dominante + BESS para despacho; eólica como complemento secundário.';
  }
  if (level === 'coincident') {
    return 'Sazonalidade coincidente: priorizar FV + BESS dimensionado para estacionalidade/despacho (eólica adiciona pouca suavização sazonal).';
  }
  return 'Perfil sazonal estável ou sem variação suficiente: dimensionar FV + BESS conforme curva de carga local.';
}

function computeSeasonalComplementarity(monthlyGhi, monthlyWind) {
  let validMonths = 0;
  if (Array.isArray(monthlyGhi) && Array.isArray(monthlyWind)) {
    const pairLen = Math.min(12, monthlyGhi.length, monthlyWind.length);
    for (let i = 0; i < pairLen; i++) {
      if (isValidMonthlyValue(monthlyGhi[i]) && isValidMonthlyValue(monthlyWind[i])) {
        validMonths += 1;
      }
    }
  }

  const hasTwelveValid =
    Array.isArray(monthlyGhi) &&
    monthlyGhi.length === 12 &&
    Array.isArray(monthlyWind) &&
    monthlyWind.length === 12 &&
    validMonths === 12;

  if (!hasTwelveValid) {
    return {
      available: false,
      validMonths,
      solar: null,
      wind: null,
      pearsonR: null,
      level: 'unavailable',
      label: 'Indisponível',
      icon: '➖',
      classification: 'Indisponível',
      classificationKey: 'unavailable',
      classificationDescription: 'Climatologia mensal (12 meses válidos de GHI e Vento) indisponível.',
      cvSolarPct: null,
      cvWindPct: null,
      cvHybridPct: null,
      cvReductionPct: null,
      cvDeltaPp: null,
      mixSuggestion: 'Dados mensais insuficientes para estimar sinergia sazonal FV/Eólico/BESS.',
      months: MONTHLY_LABELS_UPPER_PT.slice()
    };
  }

  const solar = computeSeriesSeasonalityStats(monthlyGhi);
  const wind = computeSeriesSeasonalityStats(monthlyWind);
  let pearsonR = null;

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < 12; i++) {
    sumX += monthlyGhi[i];
    sumY += monthlyWind[i];
  }
  const meanX = sumX / 12;
  const meanY = sumY / 12;
  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (let i = 0; i < 12; i++) {
    const dx = monthlyGhi[i] - meanX;
    const dy = monthlyWind[i] - meanY;
    cov += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }
  const denom = Math.sqrt(varX * varY);
  if (Number.isFinite(denom) && denom > 0) {
    const rawR = cov / denom;
    if (Number.isFinite(rawR)) {
      const clamped = Math.max(-1, Math.min(1, rawR));
      const rounded = parseFloat(clamped.toFixed(3));
      pearsonR = Object.is(rounded, -0) ? 0 : rounded;
    }
  }

  const cvSolarPct = computeCoeffOfVariationPct(monthlyGhi);
  const cvWindPct = computeCoeffOfVariationPct(monthlyWind);
  let cvHybridPct = null;
  if (Number.isFinite(meanX) && meanX > 0 && Number.isFinite(meanY) && meanY > 0) {
    const hybridSeries = new Array(12);
    for (let i = 0; i < 12; i++) {
      hybridSeries[i] = 0.5 * (monthlyGhi[i] / meanX) + 0.5 * (monthlyWind[i] / meanY);
    }
    cvHybridPct = computeCoeffOfVariationPct(hybridSeries);
  }

  let cvReductionPct = null;
  let cvDeltaPp = null;
  if (cvSolarPct !== null && cvHybridPct !== null) {
    const rawDelta = cvSolarPct - cvHybridPct;
    if (Number.isFinite(rawDelta)) {
      const roundedDelta = parseFloat(rawDelta.toFixed(1));
      cvDeltaPp = Object.is(roundedDelta, -0) ? 0 : roundedDelta;
    }
    if (cvSolarPct > 0) {
      const rawReduction = ((cvSolarPct - cvHybridPct) / cvSolarPct) * 100;
      if (Number.isFinite(rawReduction)) {
        const roundedReduction = parseFloat(rawReduction.toFixed(1));
        cvReductionPct = Object.is(roundedReduction, -0) ? 0 : roundedReduction;
      }
    }
  }

  const cls = classifyHybridComplementarity(pearsonR);
  const mixSuggestion = buildHybridMixSuggestion(cls.level, cvSolarPct, cvHybridPct, cvReductionPct, pearsonR);

  return {
    available: true,
    validMonths: 12,
    solar,
    wind,
    pearsonR,
    level: cls.level,
    label: cls.label,
    icon: cls.icon,
    classification: cls.label,
    classificationKey: cls.key,
    classificationDescription: cls.description,
    cvSolarPct,
    cvWindPct,
    cvHybridPct,
    cvReductionPct,
    cvDeltaPp,
    mixSuggestion,
    months: MONTHLY_LABELS_UPPER_PT.slice()
  };
}

function buildSeasonalitySvg(monthlyGhi, monthlyWind, labels) {
  const hasGhi = isValidMonthlySeries(monthlyGhi);
  const hasWind = isValidMonthlySeries(monthlyWind);
  if (!hasGhi && !hasWind) return '';

  const shortLabels = (Array.isArray(labels) && labels.length === 12)
    ? labels.map((lbl, idx) => {
        const s = String(lbl ?? '').trim();
        if (!s) return SEASONALITY_SHORT_LABELS[idx];
        return s.length <= 2 ? s.toUpperCase() : s.charAt(0).toUpperCase();
      })
    : SEASONALITY_SHORT_LABELS;

  const width = 240;
  const height = 68;
  const padLeft = 6;
  const padRight = 6;
  const padTop = 6;
  const padBottom = 14;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const baseY = padTop + plotH;
  const slotW = plotW / 12;
  const barW = 10;

  let barsSvg = '';
  if (hasGhi) {
    const maxGhi = Math.max(...monthlyGhi);
    for (let i = 0; i < 12; i++) {
      const cx = padLeft + i * slotW + slotW / 2;
      const x = cx - barW / 2;
      const val = monthlyGhi[i];
      const barH = (maxGhi > 0 && Number.isFinite(maxGhi))
        ? Math.max(1.5, (val / maxGhi) * (plotH - 4))
        : 1.5;
      const y = baseY - barH;
      barsSvg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${barH.toFixed(1)}" rx="1.5" fill="#00d4ff" fill-opacity="0.72"/>`;
    }
  }

  let windSvg = '';
  if (hasWind) {
    const minW = Math.min(...monthlyWind);
    const maxW = Math.max(...monthlyWind);
    const spanW = maxW - minW;
    const pts = [];
    let dotsSvg = '';
    for (let i = 0; i < 12; i++) {
      const cx = padLeft + i * slotW + slotW / 2;
      let y;
      if (maxW <= 0) {
        y = baseY - 2;
      } else if (spanW <= 0) {
        y = padTop + plotH * 0.45;
      } else {
        const norm = (monthlyWind[i] - minW) / spanW;
        y = baseY - 4 - norm * (plotH - 8);
      }
      pts.push(`${cx.toFixed(1)},${y.toFixed(1)}`);
      dotsSvg += `<circle cx="${cx.toFixed(1)}" cy="${y.toFixed(1)}" r="2.1" fill="#34d399" stroke="#0f172a" stroke-width="0.8"/>`;
    }
    windSvg = `<polyline points="${pts.join(' ')}" fill="none" stroke="#34d399" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>${dotsSvg}`;
  }

  let labelsSvg = '';
  for (let i = 0; i < 12; i++) {
    const cx = padLeft + i * slotW + slotW / 2;
    labelsSvg += `<text x="${cx.toFixed(1)}" y="65" text-anchor="middle" font-size="8" font-weight="600" fill="#94a3b8">${escapeHtml(shortLabels[i])}</text>`;
  }

  const parts = [];
  if (hasGhi) parts.push('irradiância solar GHI em barras');
  if (hasWind) parts.push('vento a 50 m em linha');
  const ariaLabel = `Sazonalidade mensal de 12 meses: ${parts.join(' e ')}`;

  return `<svg class="map-popup-season-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeHtml(ariaLabel)}"><line x1="${padLeft}" y1="${baseY}" x2="${padLeft + plotW}" y2="${baseY}" stroke="rgba(148,163,184,0.28)" stroke-width="0.8"/>${barsSvg}${windSvg}${labelsSvg}</svg>`;
}

function renderSeasonalityPopupHtml(seasonality, monthlyGhi, monthlyWind) {
  const data = seasonality || computeSeasonalComplementarity(monthlyGhi, monthlyWind);
  if (!data || !data.available) {
    return `
      <div class="map-popup-season" data-seasonality-block>
        <div class="map-popup-season-header">
          <div class="map-popup-season-title">Sazonalidade &amp; Sinergia Híbrida (12m)</div>
        </div>
        <div class="map-popup-season-empty">Climatologia mensal (12m) indisponível para este ponto.</div>
      </div>
    `;
  }

  const svgHtml = buildSeasonalitySvg(monthlyGhi, monthlyWind);
  const rText = data.pearsonR !== null
    ? `r = ${data.pearsonR.toFixed(2).replace('.', ',')}`
    : 'r = N/D';
  const levelKey = data.level || data.classificationKey || 'flat';
  const badgeClass = levelKey === 'high'
    ? 'is-high'
    : (levelKey === 'moderate' ? 'is-mid' : (levelKey === 'coincident' ? 'is-coincident' : 'is-na'));
  const badgeIcon = data.icon || '➖';
  const badgeLabel = data.label || data.classification || 'Sazonalidade Estável';

  let cvMetricsHtml = '';
  if (data.cvSolarPct !== null && data.cvHybridPct !== null) {
    let deltaHtml = '';
    if (data.cvReductionPct !== null) {
      if (data.cvReductionPct > 0) {
        deltaHtml = `<span class="map-popup-season-delta is-gain">−${escapeHtml(formatSeasonalityPctPt(data.cvReductionPct))}</span>`;
      } else if (data.cvReductionPct < 0) {
        deltaHtml = `<span class="map-popup-season-delta is-increase">+${escapeHtml(formatSeasonalityPctPt(Math.abs(data.cvReductionPct)))}</span>`;
      } else {
        deltaHtml = `<span class="map-popup-season-delta is-neutral">0,0%</span>`;
      }
    }
    cvMetricsHtml = `
      <div class="map-popup-season-cv">
        <span>CV Solar: <b>${escapeHtml(formatSeasonalityPctPt(data.cvSolarPct))}</b></span>
        <span class="map-popup-season-arrow" aria-hidden="true">→</span>
        <span>CV Mix Híbrido: <b>${escapeHtml(formatSeasonalityPctPt(data.cvHybridPct))}</b></span>
        ${deltaHtml}
      </div>
    `;
  } else if (data.cvSolarPct !== null) {
    cvMetricsHtml = `
      <div class="map-popup-season-cv">
        <span>CV Solar: <b>${escapeHtml(formatSeasonalityPctPt(data.cvSolarPct))}</b></span>
      </div>
    `;
  }

  const mixHtml = data.mixSuggestion
    ? `<div class="map-popup-season-mix">${escapeHtml(data.mixSuggestion)}</div>`
    : '';

  const solarRow = data.solar
    ? `<div class="map-popup-row"><span>Solar (GHI) pico / vale</span><b>${escapeHtml(data.solar.peakMonth)} ${data.solar.peakValue.toFixed(2).replace('.', ',')} / ${escapeHtml(data.solar.troughMonth)} ${data.solar.troughValue.toFixed(2).replace('.', ',')}${data.solar.seasonalRatio !== null ? ` (${data.solar.seasonalRatio.toFixed(2).replace('.', ',')}×)` : ''}</b></div>`
    : '';
  const windRow = data.wind
    ? `<div class="map-popup-row"><span>Eólica (50m) pico / vale</span><b>${escapeHtml(data.wind.peakMonth)} ${data.wind.peakValue.toFixed(2).replace('.', ',')} / ${escapeHtml(data.wind.troughMonth)} ${data.wind.troughValue.toFixed(2).replace('.', ',')}${data.wind.seasonalRatio !== null ? ` (${data.wind.seasonalRatio.toFixed(2).replace('.', ',')}×)` : ''}</b></div>`
    : '';

  const legendItems = [];
  if (data.solar) legendItems.push('<span><i class="is-ghi"></i>GHI (kWh/m²)</span>');
  if (data.wind) legendItems.push('<span><i class="is-wind"></i>Vento 50 m (m/s)</span>');
  const legendHtml = legendItems.length ? `<div class="map-popup-season-legend">${legendItems.join('')}</div>` : '';

  return `
    <div class="map-popup-season" data-seasonality-block>
      <div class="map-popup-season-header">
        <div class="map-popup-season-title">Sazonalidade &amp; Sinergia Híbrida (12m)</div>
        <span class="map-popup-season-badge ${badgeClass}" title="${escapeHtml(data.classificationDescription || '')}"><span class="map-popup-season-icon" aria-hidden="true">${escapeHtml(badgeIcon)}</span> ${escapeHtml(badgeLabel)} · ${escapeHtml(rText)}</span>
      </div>
      ${svgHtml ? `<div class="map-popup-season-chart">${svgHtml}${legendHtml}</div>` : ''}
      ${cvMetricsHtml}
      ${mixHtml}
      ${solarRow}
      ${windRow}
    </div>
  `;
}

function buildHorizonCacheKey(lat, lon) {
  return `${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;
}

function getCachedHorizonProfile(key) {
  const entry = horizonElevationCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > HORIZON_CACHE_TTL_MS) {
    horizonElevationCache.delete(key);
    return null;
  }
  horizonElevationCache.delete(key);
  horizonElevationCache.set(key, entry);
  return entry.data;
}

function setCachedHorizonProfile(key, data) {
  if (!data || !data.available) return;
  if (horizonElevationCache.has(key)) {
    horizonElevationCache.delete(key);
  } else if (horizonElevationCache.size >= HORIZON_CACHE_MAX_ENTRIES) {
    const oldestKey = horizonElevationCache.keys().next().value;
    if (oldestKey !== undefined) horizonElevationCache.delete(oldestKey);
  }
  horizonElevationCache.set(key, { ts: Date.now(), data });
}

function cancelHorizonWork() {
  if (horizonState.abortController) {
    try {
      horizonState.abortController.abort();
    } catch (_) {}
    horizonState.abortController = null;
  }
  horizonState.requestSeq += 1;
}

function resetHorizonState() {
  cancelHorizonWork();
  horizonState.status = 'idle';
  horizonState.lat = null;
  horizonState.lon = null;
  horizonState.data = null;
  horizonState.errorMessage = '';
  if (currentMetrics) {
    currentMetrics.horizon = null;
  }
  if (window.renewHubLatestData) {
    window.renewHubLatestData.horizon = null;
  }
}

function computeHorizonSamplePoints(lat, lon) {
  const numLat = Number(lat);
  const numLon = Number(lon);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLon)) return [];

  const baseLat = clampNumber(numLat, -89.9, 89.9);
  const baseLon = normalizeLon180(numLon);
  const cosLat = Math.max(HORIZON_MIN_COS_LAT, Math.cos((baseLat * Math.PI) / 180));

  const points = [
    {
      lat: baseLat,
      lon: baseLon,
      azimuthDeg: null,
      cardinal: 'Centro',
      radiusM: 0,
      isCenter: true
    }
  ];

  for (let i = 0; i < HORIZON_AZIMUTHS_DEG.length; i += 1) {
    const azimuthDeg = HORIZON_AZIMUTHS_DEG[i];
    const cardinal = HORIZON_CARDINALS_PT[i];
    const azRad = (azimuthDeg * Math.PI) / 180;
    const cosAz = Math.cos(azRad);
    const sinAz = Math.sin(azRad);

    for (let rIdx = 0; rIdx < HORIZON_RADII_M.length; rIdx += 1) {
      const radiusM = HORIZON_RADII_M[rIdx];
      const dLat = (radiusM * cosAz) / 111320;
      const dLon = (radiusM * sinAz) / (111320 * cosLat);
      const sampleLat = clampNumber(baseLat + dLat, -89.9, 89.9);
      const sampleLon = normalizeLon180(baseLon + dLon);
      points.push({
        lat: sampleLat,
        lon: sampleLon,
        azimuthDeg,
        cardinal,
        radiusM,
        isCenter: false
      });
    }
  }

  return points;
}

function computeSolarPathCurve(latDeg, declDeg, stepMinutes = 15) {
  const safeLat = clampNumber(Number(latDeg), -89.9, 89.9);
  const safeDecl = Number(declDeg);
  if (!Number.isFinite(safeLat) || !Number.isFinite(safeDecl)) return [];

  const RAD = Math.PI / 180;
  const phi = safeLat * RAD;
  const delta = safeDecl * RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.max(1e-6, Math.cos(phi));
  const sinDelta = Math.sin(delta);
  const cosDelta = Math.cos(delta);

  const curve = [];
  for (let minute = 0; minute < 1440; minute += stepMinutes) {
    const hourAngleRad = (((minute / 60) - 12) * 15) * RAD;
    const sinAlt = clampNumber(
      sinPhi * sinDelta + cosPhi * cosDelta * Math.cos(hourAngleRad),
      -1,
      1
    );
    const altRad = Math.asin(sinAlt);
    const altDeg = (altRad * 180) / Math.PI;
    if (!Number.isFinite(altDeg) || altDeg <= 0) continue;

    const cosAlt = Math.cos(altRad);
    let azDeg;
    if (cosAlt < 1e-6) {
      azDeg = safeLat >= 0 ? 180 : 0;
    } else {
      const sinAz = (-cosDelta * Math.sin(hourAngleRad)) / cosAlt;
      const cosAz = (sinDelta - sinPhi * sinAlt) / (cosPhi * cosAlt);
      azDeg = (((Math.atan2(sinAz, cosAz) * 180) / Math.PI) + 360) % 360;
    }

    if (Number.isFinite(azDeg) && Number.isFinite(sinAlt)) {
      curve.push({ altDeg, azDeg, sinAlt });
    }
  }

  return curve;
}

function interpolateHorizonAngleAtAzimuth(sectors, azDeg) {
  if (!Array.isArray(sectors) || sectors.length !== 8 || !Number.isFinite(azDeg)) return 0;
  const normAz = ((azDeg % 360) + 360) % 360;
  const idxFloat = normAz / 45;
  const i0 = Math.floor(idxFloat) % 8;
  const i1 = (i0 + 1) % 8;
  const t = idxFloat - Math.floor(idxFloat);
  const a0 = Number.isFinite(sectors[i0]?.angleDeg) ? sectors[i0].angleDeg : 0;
  const a1 = Number.isFinite(sectors[i1]?.angleDeg) ? sectors[i1].angleDeg : 0;
  return clampNumber(a0 * (1 - t) + a1 * t, 0, HORIZON_MAX_ANGLE_DEG);
}

function computeHorizonProfile(lat, lon, samplePoints, elevations) {
  const numLat = Number(lat);
  const numLon = Number(lon);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLon)) return null;
  if (!Array.isArray(samplePoints) || !Array.isArray(elevations)) return null;
  if (samplePoints.length < 17 || elevations.length < samplePoints.length) return null;

  const centerPt = samplePoints[0];
  const centerElev = Number(elevations[0]);
  if (!centerPt || !Number.isFinite(centerElev)) return null;

  const safeLat = clampNumber(numLat, -89.9, 89.9);
  const safeLon = normalizeLon180(numLon);

  const sectorMap = new Map();
  for (let i = 0; i < HORIZON_AZIMUTHS_DEG.length; i += 1) {
    sectorMap.set(HORIZON_AZIMUTHS_DEG[i], {
      azimuthDeg: HORIZON_AZIMUTHS_DEG[i],
      cardinal: HORIZON_CARDINALS_PT[i],
      angleDeg: 0,
      dominantRadiusM: HORIZON_RADII_M[0],
      elevationM: centerElev,
      validCount: 0
    });
  }

  for (let i = 1; i < samplePoints.length; i += 1) {
    const pt = samplePoints[i];
    const elev = Number(elevations[i]);
    if (!pt || !Number.isFinite(elev)) continue;
    const entry = sectorMap.get(pt.azimuthDeg);
    if (!entry) continue;

    const rawDistM = haversineDistanceM(centerPt.lat, centerPt.lon, pt.lat, pt.lon);
    const distM = (Number.isFinite(rawDistM) && rawDistM > 0)
      ? rawDistM
      : (Number.isFinite(pt.radiusM) && pt.radiusM > 0 ? pt.radiusM : 0);
    if (distM <= 0) continue;

    const deltaZ = elev - centerElev;
    const angleDeg = (rawDistM > 0 && deltaZ > 0)
      ? clampNumber((Math.atan2(deltaZ, distM) * 180) / Math.PI, 0, HORIZON_MAX_ANGLE_DEG)
      : 0;

    if (entry.validCount === 0 || angleDeg > entry.angleDeg) {
      entry.angleDeg = angleDeg;
      entry.dominantRadiusM = pt.radiusM;
      entry.elevationM = elev;
    }
    entry.validCount += 1;
  }

  const sectors = [];
  let maxAngleDeg = 0;
  let maxAzimuthDeg = 0;
  let maxCardinal = HORIZON_CARDINALS_PT[0];
  let sumAngles = 0;

  for (let i = 0; i < HORIZON_AZIMUTHS_DEG.length; i += 1) {
    const entry = sectorMap.get(HORIZON_AZIMUTHS_DEG[i]);
    if (!entry || entry.validCount === 0) return null;
    const cleanAngle = clampNumber(entry.angleDeg, 0, HORIZON_MAX_ANGLE_DEG);
    sectors.push({
      azimuthDeg: entry.azimuthDeg,
      cardinal: entry.cardinal,
      angleDeg: cleanAngle,
      dominantRadiusM: entry.dominantRadiusM,
      elevationM: entry.elevationM
    });
    sumAngles += cleanAngle;
    if (cleanAngle > maxAngleDeg) {
      maxAngleDeg = cleanAngle;
      maxAzimuthDeg = entry.azimuthDeg;
      maxCardinal = entry.cardinal;
    }
  }

  const meanAngleDeg = sumAngles / sectors.length;
  const summerDecl = safeLat >= 0 ? 23.44 : -23.44;
  const winterDecl = -summerDecl;
  const summerPath = computeSolarPathCurve(safeLat, summerDecl);
  const winterPath = computeSolarPathCurve(safeLat, winterDecl);
  const equinoxPath = computeSolarPathCurve(safeLat, 0);

  const weightedCurves = [
    { weight: 0.25, points: summerPath },
    { weight: 0.50, points: equinoxPath },
    { weight: 0.25, points: winterPath }
  ];

  let totalSolarWeight = 0;
  let shadedSolarWeight = 0;

  for (let c = 0; c < weightedCurves.length; c += 1) {
    const { weight, points } = weightedCurves[c];
    for (let j = 0; j < points.length; j += 1) {
      const sp = points[j];
      if (!Number.isFinite(sp.sinAlt) || sp.sinAlt <= 0) continue;
      const w = weight * sp.sinAlt;
      totalSolarWeight += w;
      const horizonAngle = interpolateHorizonAngleAtAzimuth(sectors, sp.azDeg);
      if (sp.altDeg < horizonAngle) {
        shadedSolarWeight += w;
      }
    }
  }

  const annualShadingLossPct = totalSolarWeight > 0
    ? clampNumber((shadedSolarWeight / totalSolarWeight) * 100, 0, 100)
    : 0;

  let classificationKey = 'free';
  let classification = 'Horizonte livre';
  if (annualShadingLossPct > 8) {
    classificationKey = 'relevant';
    classification = 'Sombreamento relevante';
  } else if (annualShadingLossPct >= 2) {
    classificationKey = 'mild';
    classification = 'Sombreamento leve';
  }

  return {
    available: true,
    lat: safeLat,
    lon: safeLon,
    centerElevationM: centerElev,
    sampleCount: samplePoints.length,
    radiiM: HORIZON_RADII_M.slice(),
    sectors,
    maxAngleDeg,
    maxAzimuthDeg,
    maxCardinal,
    meanAngleDeg,
    annualShadingLossPct,
    classificationKey,
    classification,
    solarPaths: {
      summer: summerPath,
      winter: winterPath
    }
  };
}

function buildHorizonPolarSvg(profile) {
  if (!profile || !profile.available || !Array.isArray(profile.sectors) || profile.sectors.length !== 8) {
    return '';
  }

  const cx = 90;
  const cy = 90;
  const maxR = 66;
  const project = (altDeg, azDeg) => {
    const safeAlt = clampNumber(Number(altDeg), 0, 90);
    const r = maxR * (1 - safeAlt / 90);
    const rad = (Number(azDeg) * Math.PI) / 180;
    const x = cx + r * Math.sin(rad);
    const y = cy - r * Math.cos(rad);
    return {
      x: Number.isFinite(x) ? x : cx,
      y: Number.isFinite(y) ? y : cy
    };
  };

  // Outer horizon circle path (0 deg) + inner topographic horizon polygon for evenodd fill
  const outerCircleD = `M ${cx.toFixed(1)} ${(cy - maxR).toFixed(1)} A ${maxR} ${maxR} 0 1 0 ${cx.toFixed(1)} ${(cy + maxR).toFixed(1)} A ${maxR} ${maxR} 0 1 0 ${cx.toFixed(1)} ${(cy - maxR).toFixed(1)} Z`;

  // Smoothly sample 32 azimuths around 360 deg using interpolated horizon angles for a clean polar ridge
  const ridgePts = [];
  for (let az = 0; az < 360; az += 11.25) {
    const angle = interpolateHorizonAngleAtAzimuth(profile.sectors, az);
    const p = project(angle, az);
    ridgePts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  }
  const ridgePathD = `M ${ridgePts.join(' L ')} Z`;
  const obstructionFillD = `${outerCircleD} ${ridgePathD}`;

  const buildSolarArcPath = (curve) => {
    if (!Array.isArray(curve) || curve.length < 2) return '';
    const pts = curve.map((pt) => {
      const p = project(pt.altDeg, pt.azDeg);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    });
    return `M ${pts.join(' L ')}`;
  };

  const summerD = buildSolarArcPath(profile.solarPaths && profile.solarPaths.summer);
  const winterD = buildSolarArcPath(profile.solarPaths && profile.solarPaths.winter);

  const r30 = (maxR * (1 - 30 / 90)).toFixed(1);
  const r60 = (maxR * (1 - 60 / 90)).toFixed(1);

  const maxStr = `${profile.maxAngleDeg.toFixed(1).replace('.', ',')}°`;
  const lossStr = `${profile.annualShadingLossPct.toFixed(1).replace('.', ',')}%`;
  const ariaLabel = `Curva de horizonte topográfico 360 graus. Obstrução máxima de ${maxStr} no setor ${profile.maxCardinal}, perda anual estimada por sombreamento de ${lossStr}, classificação ${profile.classification}.`;

  return `
    <svg class="map-popup-horizon-svg" viewBox="0 0 180 180" role="img" aria-label="${escapeHtml(ariaLabel)}">
      <circle cx="${cx}" cy="${cy}" r="${maxR}" fill="rgba(15, 23, 42, 0.78)" stroke="rgba(148, 163, 184, 0.45)" stroke-width="1" />
      <circle cx="${cx}" cy="${cy}" r="${r30}" fill="none" stroke="rgba(148, 163, 184, 0.25)" stroke-width="0.8" stroke-dasharray="2 2" />
      <circle cx="${cx}" cy="${cy}" r="${r60}" fill="none" stroke="rgba(148, 163, 184, 0.25)" stroke-width="0.8" stroke-dasharray="2 2" />
      <line x1="${cx}" y1="${cy - maxR}" x2="${cx}" y2="${cy + maxR}" stroke="rgba(148, 163, 184, 0.2)" stroke-width="0.7" />
      <line x1="${cx - maxR}" y1="${cy}" x2="${cx + maxR}" y2="${cy}" stroke="rgba(148, 163, 184, 0.2)" stroke-width="0.7" />
      <path d="${obstructionFillD}" fill="rgba(248, 113, 113, 0.34)" fill-rule="evenodd" />
      <path d="${ridgePathD}" fill="none" stroke="#f87171" stroke-width="1.35" stroke-linejoin="round" />
      ${summerD ? `<path d="${summerD}" fill="none" stroke="#f59e0b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />` : ''}
      ${winterD ? `<path d="${winterD}" fill="none" stroke="#00d4ff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="3 2" />` : ''}
      <circle cx="${cx}" cy="${cy}" r="1.8" fill="#cbd5e1" />
      <text x="${cx}" y="14" text-anchor="middle" fill="#e2e8f0" font-size="9.5" font-weight="700">N</text>
      <text x="169" y="${cy + 3}" text-anchor="middle" fill="#cbd5e1" font-size="9.5" font-weight="600">L</text>
      <text x="${cx}" y="174" text-anchor="middle" fill="#cbd5e1" font-size="9.5" font-weight="600">S</text>
      <text x="11" y="${cy + 3}" text-anchor="middle" fill="#cbd5e1" font-size="9.5" font-weight="600">O</text>
      <text x="${cx + 3}" y="${(cy - Number(r30) + 8).toFixed(1)}" fill="#94a3b8" font-size="7.5">30°</text>
      <text x="${cx + 3}" y="${(cy - Number(r60) + 8).toFixed(1)}" fill="#94a3b8" font-size="7.5">60°</text>
    </svg>
  `;
}

function renderHorizonPopupHtml() {
  if (currentLat === null || currentLon === null) return '';

  const status = horizonState.status;
  const data = horizonState.data;
  const matchesCurrent = horizonState.lat === currentLat
    && horizonState.lon === currentLon;

  if (status === 'loading') {
    return `
      <div class="map-popup-horizon" data-horizon-block>
        <div class="map-popup-horizon-header">
          <div class="map-popup-horizon-title">Horizonte Topográfico 360°</div>
        </div>
        <button type="button" class="map-popup-horizon-btn" disabled aria-busy="true">Analisando horizonte 360°...</button>
        <div class="map-popup-horizon-note">Consultando relevo em lote (17 pts · 500 m e 2 km)...</div>
      </div>
    `;
  }

  if (status === 'ready' && matchesCurrent && Boolean(data && data.available)) {
    const svgHtml = buildHorizonPolarSvg(data);
    const badgeClass = data.classificationKey === 'free'
      ? 'is-free'
      : (data.classificationKey === 'mild' ? 'is-mild' : 'is-relevant');
    const maxStr = `${data.maxAngleDeg.toFixed(1).replace('.', ',')}° (${data.maxCardinal})`;
    const lossStr = `${data.annualShadingLossPct.toFixed(1).replace('.', ',')}%`;
    const elevStr = `${Math.round(data.centerElevationM)} m`;

    return `
      <div class="map-popup-horizon" data-horizon-block>
        <div class="map-popup-horizon-header">
          <div class="map-popup-horizon-title">Horizonte Topográfico 360°</div>
          <span class="map-popup-horizon-badge ${badgeClass}">${escapeHtml(data.classification)}</span>
        </div>
        ${svgHtml ? `<div class="map-popup-horizon-chart">${svgHtml}<div class="map-popup-horizon-legend"><span><i class="is-ridge"></i>Relevo</span><span><i class="is-summer"></i>Solst. Verão</span><span><i class="is-winter"></i>Solst. Inverno</span></div></div>` : ''}
        <div class="map-popup-row"><span>Obstrução máx. (500 m / 2 km)</span><b>${escapeHtml(maxStr)}</b></div>
        <div class="map-popup-row"><span>Perda anual estimada</span><b>${escapeHtml(lossStr)}</b></div>
        <div class="map-popup-row"><span>Cota do ponto</span><b>${escapeHtml(elevStr)}</b></div>
      </div>
    `;
  }

  if (status === 'error') {
    const msg = horizonState.errorMessage || 'Relevo 360° indisponível (offline ou erro na Open-Meteo Elevation).';
    return `
      <div class="map-popup-horizon" data-horizon-block>
        <div class="map-popup-horizon-header">
          <div class="map-popup-horizon-title">Horizonte Topográfico 360°</div>
        </div>
        <div class="map-popup-horizon-error">${escapeHtml(msg)}</div>
        <button type="button" class="map-popup-horizon-btn" data-analyze-horizon aria-label="Tentar novamente análise de horizonte topográfico 360°">Tentar novamente</button>
      </div>
    `;
  }

  return `
    <div class="map-popup-horizon" data-horizon-block>
      <div class="map-popup-horizon-header">
        <div class="map-popup-horizon-title">Horizonte Topográfico 360°</div>
      </div>
      <button type="button" class="map-popup-horizon-btn" data-analyze-horizon aria-label="Analisar Horizonte 360° para este ponto">Analisar Horizonte 360°</button>
      <div class="map-popup-horizon-note">Sob demanda · 1 lote (17 pts) com trajetória solar</div>
    </div>
  `;
}

async function analyzeCurrentLocationHorizon() {
  if (currentLat === null || currentLon === null) return null;
  const lat = currentLat;
  const lon = currentLon;
  cancelHorizonWork();
  const cacheKey = buildHorizonCacheKey(lat, lon);
  const cached = getCachedHorizonProfile(cacheKey);
  if (cached) {
    horizonState.status = 'ready';
    horizonState.lat = lat;
    horizonState.lon = lon;
    horizonState.data = cached;
    horizonState.errorMessage = '';
    currentMetrics.horizon = cached;
    updateMarkerPopup();
    emitRenewHubUpdate('renewhub:horizon-updated');
    return cached;
  }
  const reqSeq = horizonState.requestSeq;
  const controller = new AbortController();
  horizonState.abortController = controller;
  horizonState.status = 'loading';
  horizonState.lat = lat;
  horizonState.lon = lon;
  horizonState.data = null;
  horizonState.errorMessage = '';
  currentMetrics.horizon = null;
  updateMarkerPopup();

  const samplePoints = computeHorizonSamplePoints(lat, lon);
  if (samplePoints.length < 17) {
    horizonState.status = 'error';
    horizonState.errorMessage = 'Coordenadas inválidas para análise de horizonte.';
    updateMarkerPopup();
    emitRenewHubUpdate('renewhub:horizon-updated');
    return null;
  }

  const latParam = samplePoints.map((p) => p.lat.toFixed(5)).join(',');
  const lonParam = samplePoints.map((p) => p.lon.toFixed(5)).join(',');
  const url = `${OPEN_METEO_ELEVATION_ENDPOINT}?latitude=${latParam}&longitude=${lonParam}`;

  try {
    const response = await fetchJsonWithTimeout(
      url,
      controller.signal,
      HORIZON_TIMEOUT_MS,
      'Open-Meteo Elevation'
    );
    if (reqSeq !== horizonState.requestSeq || currentLat !== lat || currentLon !== lon) {
      return null;
    }
    const elevations = Array.isArray(response && response.elevation) ? response.elevation : null;
    const profile = computeHorizonProfile(lat, lon, samplePoints, elevations);
    if (!profile) {
      horizonState.status = 'error';
      horizonState.data = null;
      horizonState.errorMessage = 'Dados de elevação insuficientes para calcular o horizonte 360°.';
      currentMetrics.horizon = null;
      updateMarkerPopup();
      emitRenewHubUpdate('renewhub:horizon-updated');
      return null;
    }

    setCachedHorizonProfile(cacheKey, profile);
    horizonState.status = 'ready';
    horizonState.data = profile;
    horizonState.errorMessage = '';
    currentMetrics.horizon = profile;
    updateMarkerPopup();
    emitRenewHubUpdate('renewhub:horizon-updated');
    return profile;
  } catch (err) {
    if (reqSeq !== horizonState.requestSeq || currentLat !== lat || currentLon !== lon) {
      return null;
    }
    if (err && (err.isSuperseded || (err.name === 'AbortError' && controller.signal.aborted))) {
      return null;
    }
    horizonState.status = 'error';
    horizonState.data = null;
    horizonState.errorMessage = 'Não foi possível consultar o relevo 360° (offline ou Open-Meteo Elevation indisponível).';
    currentMetrics.horizon = null;
    updateMarkerPopup();
    emitRenewHubUpdate('renewhub:horizon-updated');
    return null;
  } finally {
    if (horizonState.abortController === controller) {
      horizonState.abortController = null;
    }
  }
}

function scoreSiteViabilitySolar(ghi) {
  return clampNumber(((ghi - 2.5) / (6.5 - 2.5)) * 100, 0, 100);
}

function scoreSiteViabilityWind(windMs) {
  return clampNumber(((windMs - 2.0) / (9.0 - 2.0)) * 100, 0, 100);
}

function scoreSiteViabilitySlope(slopePct) {
  if (slopePct <= 3) return 100;
  if (slopePct <= 15) return clampNumber(100 - ((slopePct - 3) / (15 - 3)) * 60, 40, 100);
  if (slopePct <= 30) return clampNumber(40 - ((slopePct - 15) / (30 - 15)) * 40, 0, 40);
  return 0;
}

function scoreSiteViabilityGrid(gridKm) {
  if (gridKm <= 1) return 100;
  if (gridKm <= 10) return clampNumber(100 - ((gridKm - 1) / (10 - 1)) * 70, 30, 100);
  if (gridKm <= 25) return clampNumber(30 - ((gridKm - 10) / (25 - 10)) * 30, 0, 30);
  return 0;
}

function scoreSiteViabilityHorizon(lossPct) {
  if (lossPct <= 0) return 100;
  if (lossPct <= 15) return clampNumber(100 - (lossPct / 15) * 100, 0, 100);
  return 0;
}

function computeSiteViabilityScore(inputs = {}) {
  const safeInputs = inputs && typeof inputs === 'object' ? inputs : {};
  const factorSpecs = [
    { key: 'solar', label: 'Solar', baseWeight: SITE_VIABILITY_WEIGHTS.solar, raw: safeInputs.solar, scoreFn: scoreSiteViabilitySolar, unit: 'kWh/m²/d' },
    { key: 'wind', label: 'Eólico', baseWeight: SITE_VIABILITY_WEIGHTS.wind, raw: safeInputs.wind, scoreFn: scoreSiteViabilityWind, unit: 'm/s' },
    { key: 'slope', label: 'Declividade', baseWeight: SITE_VIABILITY_WEIGHTS.slope, raw: safeInputs.slope, scoreFn: scoreSiteViabilitySlope, unit: '%' },
    { key: 'grid', label: 'Rede', baseWeight: SITE_VIABILITY_WEIGHTS.grid, raw: safeInputs.grid, scoreFn: scoreSiteViabilityGrid, unit: 'km' },
    { key: 'horizon', label: 'Horizonte 360°', baseWeight: SITE_VIABILITY_WEIGHTS.horizon, raw: safeInputs.horizon, scoreFn: scoreSiteViabilityHorizon, unit: '%' }
  ];

  const active = [];
  const pendingFactors = [];
  let activeWeightSum = 0;

  for (let i = 0; i < factorSpecs.length; i++) {
    const spec = factorSpecs[i];
    const val = spec.raw;
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
      const factorScore = spec.scoreFn(val);
      if (Number.isFinite(factorScore)) {
        activeWeightSum += spec.baseWeight;
        active.push({
          key: spec.key,
          label: spec.label,
          value: val,
          unit: spec.unit,
          baseWeight: spec.baseWeight,
          score: Math.round(clampNumber(factorScore, 0, 100) * 10) / 10
        });
        continue;
      }
    }
    pendingFactors.push({
      key: spec.key,
      label: spec.label,
      baseWeight: spec.baseWeight
    });
  }

  if (active.length === 0 || !Number.isFinite(activeWeightSum) || activeWeightSum <= 0) {
    return {
      available: false,
      score: null,
      classification: null,
      classificationKey: null,
      factors: [],
      pendingFactors,
      activeWeightSum: 0,
      effectiveWeightSum: 0,
      disclaimer: VIABILITY_SCORE_DISCLAIMER
    };
  }

  let weightedSum = 0;
  let effectiveWeightSum = 0;
  const factors = active.map((f) => {
    const effectiveWeight = f.baseWeight / activeWeightSum;
    effectiveWeightSum += effectiveWeight;
    weightedSum += f.score * effectiveWeight;
    return {
      ...f,
      effectiveWeight,
      effectiveWeightPct: Math.round(effectiveWeight * 1000) / 10
    };
  });

  const score = Number.isFinite(weightedSum) ? Math.round(clampNumber(weightedSum, 0, 100)) : null;
  if (score === null) {
    return {
      available: false,
      score: null,
      classification: null,
      classificationKey: null,
      factors: [],
      pendingFactors,
      activeWeightSum: 0,
      effectiveWeightSum: 0,
      disclaimer: VIABILITY_SCORE_DISCLAIMER
    };
  }

  let classification = 'Viabilidade restrita';
  let classificationKey = 'low';
  if (score >= 75) {
    classification = 'Alta viabilidade';
    classificationKey = 'high';
  } else if (score >= 50) {
    classification = 'Viabilidade moderada';
    classificationKey = 'moderate';
  }

  return {
    available: true,
    score,
    classification,
    classificationKey,
    factors,
    pendingFactors,
    activeWeightSum: Math.round(activeWeightSum * 10000) / 10000,
    effectiveWeightSum: Math.round(effectiveWeightSum * 10000) / 10000,
    disclaimer: VIABILITY_SCORE_DISCLAIMER
  };
}

function buildCurrentSiteViabilityScore() {
  const solar = (typeof currentMetrics.climatologyGhi === 'number' && Number.isFinite(currentMetrics.climatologyGhi) && currentMetrics.climatologyGhi >= 0)
    ? currentMetrics.climatologyGhi
    : ((typeof currentMetrics.ghi === 'number' && Number.isFinite(currentMetrics.ghi) && currentMetrics.ghi >= 0) ? currentMetrics.ghi : null);

  const wind = (typeof currentMetrics.ws50m === 'number' && Number.isFinite(currentMetrics.ws50m) && currentMetrics.ws50m >= 0)
    ? currentMetrics.ws50m
    : ((typeof currentMetrics.windSpeed80mAvg === 'number' && Number.isFinite(currentMetrics.windSpeed80mAvg) && currentMetrics.windSpeed80mAvg >= 0) ? currentMetrics.windSpeed80mAvg : null);

  const slope = (
    areaMeasureState &&
    areaMeasureState.terrainStatus === 'ready' &&
    areaMeasureState.terrainData &&
    typeof areaMeasureState.terrainData.slopePct === 'number' &&
    Number.isFinite(areaMeasureState.terrainData.slopePct) &&
    areaMeasureState.terrainData.slopePct >= 0
  ) ? areaMeasureState.terrainData.slopePct : null;

  let grid = null;
  if (distanceMeasureState && Array.isArray(distanceMeasureState.points) && distanceMeasureState.points.length >= 2) {
    const distMetrics = computeGeodesicPathMetrics(distanceMeasureState.points);
    if (distMetrics && typeof distMetrics.totalDistanceM === 'number' && Number.isFinite(distMetrics.totalDistanceM) && distMetrics.totalDistanceM >= 0) {
      grid = distMetrics.totalDistanceM / 1000;
    }
  } else if (
    currentMetrics.nearestSubstation &&
    currentMetrics.nearestSubstation.available &&
    typeof currentMetrics.nearestSubstation.distanceKm === 'number' &&
    Number.isFinite(currentMetrics.nearestSubstation.distanceKm) &&
    currentMetrics.nearestSubstation.distanceKm >= 0
  ) {
    grid = currentMetrics.nearestSubstation.distanceKm;
  }

  const horizon = (
    currentMetrics.horizon &&
    currentMetrics.horizon.available &&
    typeof currentMetrics.horizon.annualShadingLossPct === 'number' &&
    Number.isFinite(currentMetrics.horizon.annualShadingLossPct) &&
    currentMetrics.horizon.annualShadingLossPct >= 0
  ) ? currentMetrics.horizon.annualShadingLossPct : null;

  return computeSiteViabilityScore({ solar, wind, slope, grid, horizon });
}

function renderViabilityScorePopupHtml(viability) {
  if (!viability || !viability.available || typeof viability.score !== 'number' || !Number.isFinite(viability.score)) {
    return '';
  }

  const toneClass = viability.classificationKey === 'high'
    ? 'is-high'
    : (viability.classificationKey === 'moderate' ? 'is-moderate' : 'is-low');

  const weightsText = viability.factors
    .map((f) => `${escapeHtml(f.label)} ${Math.round(f.effectiveWeight * 100)}%`)
    .join(' · ');

  const pendingHtml = Array.isArray(viability.pendingFactors) && viability.pendingFactors.length > 0
    ? `<div class="map-popup-viability-pending">Opcionais pendentes (renormalizados): ${viability.pendingFactors.map((p) => escapeHtml(p.label)).join(', ')}</div>`
    : '';

  return `
    <div class="map-popup-viability" data-viability-block>
      <div class="map-popup-viability-header">
        <div class="map-popup-viability-title">Viabilidade do Sítio (0–100)</div>
        <span class="map-popup-viability-badge ${toneClass}">${viability.score}/100 · ${escapeHtml(viability.classification)}</span>
      </div>
      <div class="map-popup-viability-bar" role="progressbar" aria-valuenow="${viability.score}" aria-valuemin="0" aria-valuemax="100" aria-label="Score de viabilidade do sítio: ${viability.score} de 100">
        <span class="map-popup-viability-fill ${toneClass}" style="width:${viability.score}%"></span>
      </div>
      <div class="map-popup-viability-weights">Pesos efetivos: ${weightsText}</div>
      ${pendingHtml}
      <div class="map-popup-viability-disclaimer">${escapeHtml(viability.disclaimer || VIABILITY_SCORE_DISCLAIMER)}</div>
    </div>
  `;
}

function renderPvMaintenancePopupHtml(pvMaintenance) {
  if (!pvMaintenance || !pvMaintenance.available) return '';

  const soilingRow = pvMaintenance.hasSoilingData && pvMaintenance.annualMeanSoilingPct !== null
    ? `<div class="map-popup-row"><span>Perda média anual (sujidade)</span><b class="map-popup-pv-val">${pvMaintenance.annualMeanSoilingPct.toFixed(1)}%</b></div>`
    : '';

  let cleaningLine = '';
  if (pvMaintenance.hasSoilingData) {
    if (pvMaintenance.recommendedCleaningMonths.length > 0) {
      cleaningLine = `<div class="map-popup-pv-alert is-dry"><span class="map-popup-pv-tag is-dry">Seco</span><span>🧹 Limpeza: <b>${escapeHtml(pvMaintenance.recommendedCleaningMonths.join(', '))}</b></span></div>`;
    } else {
      cleaningLine = `<div class="map-popup-pv-alert is-ok"><span class="map-popup-pv-tag is-ok">Chuva</span><span>🌧️ Autolimpeza natural pela chuva (sem mês seco crítico)</span></div>`;
    }
  }

  let thermalLine = '';
  if (pvMaintenance.hasThermalData) {
    if (pvMaintenance.thermalStressMonths.length > 0 && pvMaintenance.peakMaxTempC !== null) {
      thermalLine = `<div class="map-popup-pv-alert is-hot"><span class="map-popup-pv-tag is-hot">&gt;35°C</span><span>🌡️ Estresse &gt;35°C: <b>${escapeHtml(pvMaintenance.thermalStressMonths.join(', '))}</b> (pico ${pvMaintenance.peakMaxTempC.toFixed(1)} °C)</span></div>`;
    } else if (pvMaintenance.peakMaxTempC !== null) {
      thermalLine = `<div class="map-popup-pv-alert is-ok"><span class="map-popup-pv-tag is-ok">OK</span><span>🌡️ Sem meses &gt;35°C (pico ${pvMaintenance.peakMaxTempC.toFixed(1)} °C em ${escapeHtml(pvMaintenance.peakMaxTempMonth || '—')})</span></div>`;
    }
  }

  const cellsHtml = pvMaintenance.months.map((m) => {
    const classes = ['map-popup-pv-cell'];
    if (m.isCleaningRecommended) classes.push('is-clean');
    else if (m.isDry) classes.push('is-dry');
    if (m.isThermalStress) classes.push('is-hot');

    const badges = [];
    if (m.isCleaningRecommended) badges.push('🧹 Seco');
    else if (m.isDry) badges.push('Seco');
    if (m.isThermalStress) badges.push('🌡️ &gt;35°C');

    const soilingLabel = m.soilingPct !== null ? `${m.soilingPct.toFixed(1)}%` : '—';
    const ariaParts = [
      `${m.label}`,
      m.soilingPct !== null ? `sujidade ${m.soilingPct.toFixed(1)}%` : 'sujidade indisponível',
      m.isCleaningRecommended ? 'mês seco recomendado para limpeza' : (m.isDry ? 'mês seco' : 'chuva regular'),
      m.isThermalStress && m.t2mMaxC !== null ? `estresse térmico ${m.t2mMaxC.toFixed(1)} °C acima de 35 °C` : (m.t2mMaxC !== null ? `máxima ${m.t2mMaxC.toFixed(1)} °C` : 'temperatura indisponível')
    ];

    return `<div class="${classes.join(' ')}" role="listitem" aria-label="${escapeHtml(ariaParts.join(', '))}">
      <span class="map-popup-pv-m">${escapeHtml(m.label)}</span>
      <span class="map-popup-pv-s">${soilingLabel}</span>
      ${badges.length > 0 ? `<span class="map-popup-pv-b">${badges.join(' ')}</span>` : '<span class="map-popup-pv-b is-muted">OK</span>'}
    </div>`;
  }).join('');

  return `
    <div class="map-popup-pv-maint" aria-label="Calendário de Limpeza FV e Estresse Térmico">
      <div class="map-popup-pv-title">Limpeza FV &amp; Estresse Térmico (12m)</div>
      ${soilingRow}
      ${cleaningLine}
      ${thermalLine}
      <div class="map-popup-pv-grid" role="list" aria-label="Grade mensal de sujidade e estresse térmico de janeiro a dezembro">
        ${cellsHtml}
      </div>
    </div>
  `;
}

function renderNearestSubstationPopupHtml(nearest, isLayerActive = powerGridActive, currentZoom = (map ? map.getZoom() : null)) {
  if (nearest && nearest.available && typeof nearest.distanceKm === 'number' && Number.isFinite(nearest.distanceKm)) {
    const distFormatted = nearest.distanceKm.toFixed(2).replace('.', ',');
    const cardinalPart = nearest.cardinal ? ` · ${escapeHtml(nearest.cardinal)}` : '';
    const toneClass = nearest.tier === 'low' ? 'is-low' : (nearest.tier === 'moderate' ? 'is-moderate' : 'is-high');
    const subName = nearest.name ? escapeHtml(nearest.name) : 'Subestação OSM';
    const metaParts = [];
    if (nearest.voltage) metaParts.push(`Tensão: <b>${escapeHtml(nearest.voltage)}</b>`);
    if (nearest.operator) metaParts.push(`Operador: <b>${escapeHtml(nearest.operator)}</b>`);
    const metaHtml = metaParts.length > 0
      ? `<div class="map-popup-substation-meta">${metaParts.join(' · ')}</div>`
      : '';
    return `
      <div class="map-popup-substation" data-substation-block aria-label="Conexão Elétrica OSM">
        <div class="map-popup-substation-header">
          <div class="map-popup-substation-title">Conexão Elétrica (OSM)</div>
          <span class="map-popup-substation-badge ${toneClass}">${escapeHtml(nearest.tierIcon || '⚡')} ${escapeHtml(nearest.tierLabel || '')}</span>
        </div>
        <div class="map-popup-row"><span>Subestação mais próxima</span><b>${distFormatted} km${cardinalPart}</b></div>
        <div class="map-popup-substation-name">${subName}</div>
        ${metaHtml}
      </div>
    `;
  }

  if (isLayerActive) {
    const hintText = (typeof currentZoom === 'number' && currentZoom < POWER_GRID_MIN_ZOOM)
      ? `Aproxime o zoom (z ≥ ${POWER_GRID_MIN_ZOOM}) para calcular a subestação OSM mais próxima.`
      : 'Nenhuma subestação OSM carregada na área visível.';
    return `
      <div class="map-popup-substation is-empty" data-substation-block aria-label="Conexão Elétrica OSM">
        <div class="map-popup-substation-title">Conexão Elétrica (OSM)</div>
        <div class="map-popup-substation-hint">${escapeHtml(hintText)}</div>
      </div>
    `;
  }

  return `
    <div class="map-popup-substation is-inactive" data-substation-block aria-label="Conexão Elétrica OSM">
      <div class="map-popup-substation-title">Conexão Elétrica (OSM)</div>
      <div class="map-popup-substation-hint">Ative a camada “Rede Elétrica” (z ≥ ${POWER_GRID_MIN_ZOOM}) para estimar a distância à subestação mais próxima.</div>
    </div>
  `;
}

function updateMarkerPopup() {
  if (!marker) return;
  const title = currentLocationLabel ? escapeHtml(currentLocationLabel) : 'Ponto analisado';
  const coordsLine = (currentLat !== null && currentLon !== null)
    ? `${currentLat.toFixed(4)}, ${currentLon.toFixed(4)}`
    : '';
  const ghiStr = currentMetrics.ghi !== null ? `${currentMetrics.ghi.toFixed(2)} kWh/m²/dia` : '—';
  const climStr = currentMetrics.climatologyGhi !== null ? `${currentMetrics.climatologyGhi.toFixed(2)} kWh/m²/dia` : null;
  const windStr = currentMetrics.wind !== null ? `${currentMetrics.wind.toFixed(2)} m/s` : '—';
  const ws50Str = currentMetrics.ws50m !== null ? `${currentMetrics.ws50m.toFixed(2)} m/s` : null;
  const forecastStr = currentMetrics.forecastGhi24h !== null ? `${currentMetrics.forecastGhi24h.toFixed(2)} kWh/m²` : 'N/D';
  const scoreVal = currentMetrics.score;
  const scoreStr = scoreVal !== null ? `${scoreVal}/100` : '—';
  const scoreClass = scoreVal === null ? '' : (scoreVal >= 70 ? 'is-high' : scoreVal >= 45 ? 'is-mid' : 'is-low');

  const rows = [
    `<div class="map-popup-row"><span>GHI 30 d (NASA)</span><b>${ghiStr}</b></div>`
  ];
  if (climStr) {
    rows.push(`<div class="map-popup-row"><span>GHI anual (clim.)</span><b>${climStr}</b></div>`);
  }
  rows.push(`<div class="map-popup-row"><span>Vento 10 m</span><b>${windStr}</b></div>`);
  if (ws50Str) {
    const dir50Part = currentMetrics.windDir50m !== null
      ? ` • ${Math.round(currentMetrics.windDir50m)}° ${currentMetrics.windDir50mCardinal || ''}`
      : '';
    rows.push(`<div class="map-popup-row"><span>Vento 50 m (clim.)</span><b>${ws50Str}${dir50Part}</b></div>`);
  }
  if (currentMetrics.clearnessIndex !== null) {
    rows.push(`<div class="map-popup-row"><span>Claridade (KT)</span><b>${currentMetrics.clearnessIndex.toFixed(2)}</b></div>`);
  }
  if (currentMetrics.tempAnnual !== null) {
    rows.push(`<div class="map-popup-row"><span>Temp. média (T2M)</span><b>${currentMetrics.tempAnnual.toFixed(1)} °C</b></div>`);
  }
  rows.push(`<div class="map-popup-row"><span>Prev. 24 h (Open-Meteo)</span><b>${forecastStr}</b></div>`);
  if (currentMetrics.forecastGti24h !== null) {
    const orientLabel = currentMetrics.azimuthAngle === 180 ? ' N' : (currentMetrics.azimuthAngle === 0 ? ' S' : '');
    const tiltLabel = currentMetrics.tiltAngle !== null ? ` (${currentMetrics.tiltAngle}°${orientLabel})` : '';
    rows.push(`<div class="map-popup-row"><span>GTI inclinado 24 h${tiltLabel}</span><b>${currentMetrics.forecastGti24h.toFixed(2)} kWh/m²</b></div>`);
  }
  if (currentMetrics.windSpeed80mAvg !== null) {
    const dirPart = currentMetrics.windDirection80mDominant !== null
      ? ` • ${Math.round(currentMetrics.windDirection80mDominant)}° ${currentMetrics.windDirection80mCardinal || ''}`
      : '';
    rows.push(`<div class="map-popup-row"><span>Vento 80 m (Open-Meteo)</span><b>${currentMetrics.windSpeed80mAvg.toFixed(1)} m/s${dirPart}</b></div>`);
  }
  if (currentMetrics.dustAvg24h !== null || currentMetrics.aodAvg24h !== null) {
    const dustPart = currentMetrics.dustAvg24h !== null ? `${currentMetrics.dustAvg24h.toFixed(1)} µg/m³` : '—';
    const aodPart = currentMetrics.aodAvg24h !== null ? `AOD ${currentMetrics.aodAvg24h.toFixed(2)}` : '';
    const riskPart = currentMetrics.soilingRisk ? ` (${currentMetrics.soilingRisk})` : '';
    rows.push(`<div class="map-popup-row"><span>Poeira / Soiling</span><b>${dustPart}${aodPart ? ' • ' + aodPart : ''}${riskPart}</b></div>`);
  }
  if (currentMetrics.elevation !== null) {
    rows.push(`<div class="map-popup-row"><span>Elevação</span><b>${Math.round(currentMetrics.elevation)} m</b></div>`);
  }

  const astro = (currentLat !== null && currentLon !== null)
    ? (currentMetrics.astronomy || computeSolarTelemetry(currentLat, currentLon))
    : null;
  let astroHtml = '';
  if (astro) {
    const ghiForLink = currentMetrics.climatologyGhi !== null ? currentMetrics.climatologyGhi : currentMetrics.ghi;
    const windForLink = currentMetrics.ws50m !== null ? currentMetrics.ws50m : currentMetrics.wind;
    const simAstroUrl = buildAstronomySimulatorUrl(
      currentLat,
      currentLon,
      astro.optimalTilt,
      currentLocationLabel,
      ghiForLink,
      windForLink
    );
    astroHtml = `
      <div class="map-popup-astro">
        <div class="map-popup-astro-title">Telemetria Astronômica (Hem. ${escapeHtml(astro.hemisphere)})</div>
        <div class="map-popup-row"><span>Inclinação / Azimute ótimo</span><b>${astro.optimalTilt}° • ${escapeHtml(astro.optimalAzimuthLabel)}</b></div>
        <div class="map-popup-row"><span>Elevação solar (V / Eq / I)</span><b>${astro.elevationSummerSolstice.toFixed(1)}° / ${(Number.isFinite(astro.elevationEquinox) ? astro.elevationEquinox : clampNumber(90 - Math.abs(astro.lat), 0, 90)).toFixed(1)}° / ${astro.elevationWinterSolstice.toFixed(1)}°</b></div>
        <div class="map-popup-row"><span>Duração do dia (hoje)</span><b>${escapeHtml(astro.dayLengthTodayLabel)}</b></div>
        <div class="map-popup-row"><span>Solstício Verão / Inverno</span><b>${escapeHtml(astro.dayLengthSummerLabel)} / ${escapeHtml(astro.dayLengthWinterLabel)}</b></div>
        ${simAstroUrl ? `<a class="map-popup-sim-link" href="${escapeHtml(simAstroUrl)}">Simular com inclinação ótima (${astro.optimalTilt}°)</a>` : ''}
      </div>
    `;
  }

  const windProfile = currentMetrics.windProfile || buildCurrentWindProfile();
  if (windProfile && windProfile.available) {
    currentMetrics.windProfile = windProfile;
  }
  const windProfileHtml = renderWindProfilePopupHtml(currentMetrics.windProfile);
  const seasonality = currentMetrics.seasonality || computeSeasonalComplementarity(currentMetrics.monthlyGhi, currentMetrics.monthlyWind);
  if (seasonality && seasonality.available) {
    currentMetrics.seasonality = seasonality;
  }
  const seasonalityHtml = renderSeasonalityPopupHtml(currentMetrics.seasonality, currentMetrics.monthlyGhi, currentMetrics.monthlyWind);
  const pvMaintenance = currentMetrics.pvMaintenance || computePvCleaningAndThermalCalendar(currentMetrics.monthlyPrecip, currentMetrics.monthlyT2mMax);
  if (pvMaintenance && pvMaintenance.available) {
    currentMetrics.pvMaintenance = pvMaintenance;
  }
  const pvMaintenanceHtml = renderPvMaintenancePopupHtml(currentMetrics.pvMaintenance);
  const horizonHtml = renderHorizonPopupHtml();
  const substationHtml = renderNearestSubstationPopupHtml(currentMetrics.nearestSubstation, powerGridActive, map ? map.getZoom() : null);
  const computedViability = buildCurrentSiteViabilityScore();
  currentMetrics.viabilityScore = computedViability && computedViability.available ? computedViability : null;
  const viabilityHtml = renderViabilityScorePopupHtml(currentMetrics.viabilityScore);
  const computedFvt = computeCurrentFixedVsTracker();
  currentMetrics.fixedVsTracker = computedFvt && computedFvt.available ? computedFvt : null;
  const fixedVsTrackerHtml = renderFixedVsTrackerPopupHtml(currentMetrics.fixedVsTracker);
  const computedRoofRose = computeCurrentRoofOrientationRose();
  currentMetrics.roofOrientation = computedRoofRose && computedRoofRose.available ? computedRoofRose : null;
  const roofOrientationHtml = renderRoofOrientationPopupHtml(currentMetrics.roofOrientation);
  const computedObstacleShadow = computeCurrentObstacleShadowSetback();
  currentMetrics.obstacleShadow = computedObstacleShadow && computedObstacleShadow.available ? computedObstacleShadow : null;
  const obstacleShadowHtml = renderObstacleShadowPopupHtml(currentMetrics.obstacleShadow);
  const computedOffGrid = computeCurrentOffGridSizing();
  currentMetrics.offGrid = computedOffGrid && computedOffGrid.available ? computedOffGrid : null;
  const offGridHtml = renderOffGridPopupHtml(computedOffGrid);

  const html = `<div class="map-popup">
    <div class="map-popup-header">
      <strong>${title}</strong>
      <span class="map-popup-score ${scoreClass}">${scoreStr}</span>
    </div>
    ${coordsLine ? `<div class="map-popup-coords">${coordsLine}</div>` : ''}
    <div class="map-popup-grid">${rows.join('')}</div>
    ${viabilityHtml}
    ${substationHtml}
    ${windProfileHtml}
    ${seasonalityHtml}
    ${pvMaintenanceHtml}
    ${fixedVsTrackerHtml}
    ${roofOrientationHtml}
    ${obstacleShadowHtml}
    ${offGridHtml}
    ${astroHtml}
    ${horizonHtml}
    <div class="map-popup-actions">
      <button type="button" class="map-popup-ranking-btn" data-add-site-ranking aria-label="Adicionar este local ao ranking comparativo">${getPopupRankingButtonLabel()}</button>
      <button type="button" class="map-popup-copy-link-btn map-popup-share-btn" data-copy-pin-link data-copy-point-link aria-label="Copiar link direto deste ponto no mapa">🔗 Link</button>
      <button type="button" class="map-popup-copy-link-btn map-popup-share-btn" data-copy-pin-summary aria-label="Copiar resumo técnico deste ponto">📋 Resumo</button>
    </div>
    <div class="map-popup-share-status" data-pin-share-status role="status" aria-live="polite"></div>
    <div class="map-popup-ranking-status" data-ranking-popup-status role="status" aria-live="polite"></div>
  </div>`;

  marker.setPopupContent(html);
}

function calculateEconomy() {
  const sizeInput = parseFloat(document.getElementById('system-size')?.value);
  const tariffInput = parseFloat(document.getElementById('tariff')?.value);
  const costPerKwpInput = parseFloat(document.getElementById('cost-per-kwp')?.value);

  const warnings = [];
  let size = 5;
  if (!Number.isFinite(sizeInput) || sizeInput <= 0) {
    warnings.push('Potência inválida — usando padrão de 5 kWp.');
  } else if (sizeInput < 0.1 || sizeInput > 100000) {
    size = Math.min(100000, Math.max(0.1, sizeInput));
    warnings.push(`Potência ajustada para ${size} kWp (faixa permitida: 0,1 a 100.000 kWp).`);
  } else {
    size = sizeInput;
  }

  let tariff = 0.85;
  if (!Number.isFinite(tariffInput) || tariffInput <= 0) {
    warnings.push('Tarifa inválida — usando padrão de R$ 0,85/kWh.');
  } else if (tariffInput < 0.05 || tariffInput > 50) {
    tariff = Math.min(50, Math.max(0.05, tariffInput));
    warnings.push(`Tarifa ajustada para R$ ${tariff.toFixed(2)}/kWh (faixa permitida: R$ 0,05 a R$ 50,00).`);
  } else {
    tariff = tariffInput;
  }

  let costPerKwp = 4500;
  if (!Number.isFinite(costPerKwpInput) || costPerKwpInput <= 0) {
    warnings.push('CAPEX inválido — usando padrão de R$ 4.500/kWp.');
  } else if (costPerKwpInput < 500 || costPerKwpInput > 50000) {
    costPerKwp = Math.min(50000, Math.max(500, costPerKwpInput));
    warnings.push(`CAPEX ajustado para R$ ${costPerKwp.toLocaleString('pt-BR')}/kWp (faixa permitida: R$ 500 a R$ 50.000).`);
  } else {
    costPerKwp = costPerKwpInput;
  }

  const potentialText = document.getElementById('solar-potential')?.textContent;
  const parsedPotential = parseFloat(potentialText);
  const potential = (typeof currentMetrics.solarPotential === 'number' && Number.isFinite(currentMetrics.solarPotential) && currentMetrics.solarPotential > 0)
    ? currentMetrics.solarPotential
    : (Number.isFinite(parsedPotential) && parsedPotential > 0 ? parsedPotential : null);

  const resultsEl = document.getElementById('calc-results');
  if (potential === null) {
    currentCalc = null;
    if (resultsEl) {
      resultsEl.innerHTML = '<div class="calc-row"><strong>Potencial solar indisponível</strong> <span>Selecione um ponto com dados NASA POWER válidos para calcular.</span></div>';
    }
    emitRenewHubUpdate('renewhub:calc-updated');
    return;
  }

  const annualProduction = size * potential;
  const annualSavings = annualProduction * tariff;
  const monthlySavings = annualSavings / 12;
  const estimatedCost = size * costPerKwp;
  const payback = annualSavings > 0 ? estimatedCost / annualSavings : null;
  const annualRoiPct = estimatedCost > 0 ? (annualSavings / estimatedCost) * 100 : null;
  const co2Factor = getCo2FactorKgPerKwh();
  const co2SavingsKg = annualProduction * co2Factor;
  const co2SavingsTons = co2SavingsKg / 1000;
  const capacityFactor = (potential / HOURS_PER_YEAR) * 100;

  currentCalc = {
    size,
    tariff,
    costPerKwp,
    potential,
    annualProduction,
    annualSavings,
    monthlySavings,
    estimatedCost,
    payback,
    annualRoiPct,
    co2Factor,
    co2SavingsKg,
    co2SavingsTons,
    capacityFactor
  };

  const fmtInt = (n) => Math.round(n).toLocaleString('pt-BR');
  const fmtDec = (n, digits = 1) => n.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });

  if (!resultsEl) return;
  ensureRenewHubConfirmStyles();
  const warningHtml = warnings.length > 0
    ? `<div class="calc-validation-notice" role="alert">⚠️ ${warnings.map((w) => escapeHtml(w)).join(' ')}</div>`
    : '';

  resultsEl.innerHTML = `
    ${warningHtml}
    <div class="calc-row"><strong>Geração anual estimada</strong> <span>${fmtInt(annualProduction)} kWh/ano</span></div>
    <div class="calc-row"><strong>Economia anual estimada</strong> <span>R$ ${fmtInt(annualSavings)} (~R$ ${fmtInt(monthlySavings)}/mês)</span></div>
    <div class="calc-row"><strong>Investimento estimado</strong> <span>R$ ${fmtInt(estimatedCost)} (R$ ${fmtInt(costPerKwp)}/kWp)</span></div>
    <div class="calc-row"><strong>Payback simples</strong> <span>${payback !== null ? fmtDec(payback, 1) + ' anos' : '—'}</span></div>
    <div class="calc-row"><strong>ROI anual estimado</strong> <span>${annualRoiPct !== null ? fmtDec(annualRoiPct, 1) + '% ao ano' : '—'}</span></div>
    <div class="calc-row calc-eco"><strong>CO₂ evitado (~${fmtDec(co2Factor, 3)} kg/kWh)</strong> <span>${fmtInt(co2SavingsKg)} kg/ano (${fmtDec(co2SavingsTons, 2)} t/ano)</span></div>
    <div class="calc-row"><strong>Fator de capacidade</strong> <span>${fmtDec(capacityFactor, 1)}%</span></div>
  `;
  emitRenewHubUpdate('renewhub:calc-updated');
}

function escapeCsvField(value) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (!/^-?\d+(\.\d+)?$/.test(str) && /^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  if (/[",\n\r]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function buildCsvContent() {
  const exportedAt = new Date().toISOString();
  const rows = [
    ['Métrica', 'Valor', 'Unidade'],
    ['Data da Exportação (UTC)', exportedAt, 'ISO 8601'],
    ['Local', currentLocationLabel || 'Selecionado no mapa', ''],
    ['Latitude', currentLat !== null ? currentLat.toFixed(6) : '', 'graus'],
    ['Longitude', currentLon !== null ? currentLon.toFixed(6) : '', 'graus'],
    ['Irradiação Solar (GHI - média 30d NASA)', currentMetrics.ghi !== null ? currentMetrics.ghi.toFixed(2) : 'N/D', 'kWh/m²/dia'],
    ['Irradiação Solar (GHI - climatologia anual NASA)', currentMetrics.climatologyGhi !== null ? currentMetrics.climatologyGhi.toFixed(2) : 'N/D', 'kWh/m²/dia'],
    ['Velocidade do Vento (média 10m)', currentMetrics.wind !== null ? currentMetrics.wind.toFixed(2) : 'N/D', 'm/s'],
    ['Velocidade do Vento 50m (climatologia anual NASA)', currentMetrics.ws50m !== null ? currentMetrics.ws50m.toFixed(2) : 'N/D', 'm/s'],
    ['Direção do Vento 50m (WD50M climatologia NASA)', currentMetrics.windDir50m !== null ? `${currentMetrics.windDir50m}° ${currentMetrics.windDir50mCardinal || ''}`.trim() : 'N/D', 'graus'],
    ['Índice de Claridade Atmosférica (ALLSKY_KT NASA)', currentMetrics.clearnessIndex !== null ? currentMetrics.clearnessIndex.toFixed(2) : 'N/D', 'adimensional'],
    ['Temperatura Média Anual (T2M NASA)', currentMetrics.tempAnnual !== null ? currentMetrics.tempAnnual.toFixed(1) : 'N/D', '°C'],
    ['Poeira Média 24h (Open-Meteo Air Quality)', currentMetrics.dustAvg24h !== null ? currentMetrics.dustAvg24h.toFixed(1) : 'N/D', 'µg/m³'],
    ['Poeira Pico 24h (Open-Meteo Air Quality)', currentMetrics.dustMax24h !== null ? currentMetrics.dustMax24h.toFixed(1) : 'N/D', 'µg/m³'],
    ['Profundidade Óptica de Aerossol - AOD 24h', currentMetrics.aodAvg24h !== null ? currentMetrics.aodAvg24h.toFixed(2) : 'N/D', 'adimensional'],
    ['Risco de Sujidade (Soiling)', currentMetrics.soilingRisk || 'N/D', 'classe'],
    ['Potencial Solar', currentMetrics.solarPotential !== null ? currentMetrics.solarPotential : 'N/D', 'kWh/kWp/ano'],
    ['Score de Adequação', currentMetrics.score !== null ? currentMetrics.score : 'N/D', '/ 100'],
    ['Previsão GHI 24h (Open-Meteo)', currentMetrics.forecastGhi24h !== null ? currentMetrics.forecastGhi24h.toFixed(2) : 'N/D', 'kWh/m²'],
    ['Previsão GTI Inclinado 24h (Open-Meteo)', currentMetrics.forecastGti24h !== null ? currentMetrics.forecastGti24h.toFixed(2) : 'N/D', 'kWh/m²'],
    ['Velocidade do Vento 80m (média 24h Open-Meteo)', currentMetrics.windSpeed80mAvg !== null ? currentMetrics.windSpeed80mAvg.toFixed(2) : 'N/D', 'm/s'],
    ['Direção Predominante Vento 80m', currentMetrics.windDirection80mDominant !== null ? Math.round(currentMetrics.windDirection80mDominant) : 'N/D', 'graus'],
    ['Elevação do Terreno', currentMetrics.elevation !== null ? Math.round(currentMetrics.elevation) : 'N/D', 'm'],
    ['Tamanho do Sistema', currentCalc ? currentCalc.size : '', 'kWp'],
    ['Tarifa Média', currentCalc ? currentCalc.tariff.toFixed(2) : '', 'R$/kWh'],
    ['Custo por kWp', currentCalc ? currentCalc.costPerKwp.toFixed(2) : '', 'R$/kWp'],
    ['Custo Estimado do Sistema', currentCalc ? Math.round(currentCalc.estimatedCost) : '', 'R$'],
    ['Produção Anual Estimada', currentCalc ? Math.round(currentCalc.annualProduction) : '', 'kWh/ano'],
    ['Economia Anual Estimada', currentCalc ? Math.round(currentCalc.annualSavings) : '', 'R$/ano'],
    ['Payback Aproximado', currentCalc && currentCalc.payback !== null ? currentCalc.payback.toFixed(1) : 'N/D', 'anos'],
    ['ROI Anual Estimado', currentCalc && currentCalc.annualRoiPct !== null ? currentCalc.annualRoiPct.toFixed(1) : 'N/D', '%/ano'],
    ['Economia de CO2 Estimada', currentCalc ? Math.round(currentCalc.co2SavingsKg) : '', 'kg CO2/ano'],
    ['Economia de CO2 Estimada (toneladas)', currentCalc ? currentCalc.co2SavingsTons.toFixed(2) : '', 't CO2/ano'],
    ['Fator de Capacidade Aproximado', currentCalc ? currentCalc.capacityFactor.toFixed(1) : '', '%']
  ];

  return rows.map((row) => row.map(escapeCsvField).join(',')).join('\r\n');
}

function exportCsv() {
  if (currentLat === null || currentLon === null) {
    showCoordsFeedback('Selecione um ponto no mapa ou faça uma busca antes de exportar o CSV.', {
      isError: false
    });
    return;
  }

  if (!currentCalc) {
    calculateEconomy();
  }

  const csvContent = buildCsvContent();
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const dateStamp = new Date().toISOString().slice(0, 10);
  const latStr = currentLat.toFixed(2);
  const lonStr = currentLon.toFixed(2);
  const filename = `renewhub-analise_${latStr}_${lonStr}_${dateStamp}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function injectMapCoreStyles() {
  if (document.getElementById('renewhub-map-core-style')) return;
  const style = document.createElement('style');
  style.id = 'renewhub-map-core-style';
  style.textContent = `
    .map-powergrid-notice {
      display: none;
      box-sizing: border-box;
      background: rgba(10, 18, 30, 0.92);
      color: #e2e8f0;
      border: 1px solid rgba(245, 158, 11, 0.5);
      border-radius: 6px;
      padding: 6px 10px;
      font: 500 12px/1.35 system-ui, -apple-system, sans-serif;
      max-width: min(310px, calc(100% - 24px));
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
      backdrop-filter: blur(6px);
    }
    .map-powergrid-notice.is-visible {
      display: block;
    }
    .map-powergrid-notice.is-info {
      border-color: rgba(245, 158, 11, 0.5);
    }
    .map-powergrid-notice.is-warn {
      border-color: rgba(251, 146, 60, 0.78);
    }
    .map-powergrid-notice.is-error {
      border-color: rgba(248, 113, 113, 0.8);
    }
    .map-powergrid-notice.is-ok {
      border-color: rgba(52, 211, 153, 0.65);
    }
    .leaflet-container.is-area-measuring {
      cursor: crosshair;
    }
    .map-area-control {
      margin-top: 8px;
    }
    .map-area-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 36px;
      padding: 7px 12px;
      border-radius: 8px;
      border: 1px solid rgba(52, 211, 153, 0.48);
      background: rgba(7, 11, 20, 0.92);
      color: #eef4fb;
      font: 600 12px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
      backdrop-filter: blur(8px);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.38);
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .map-area-btn:hover {
      background: rgba(15, 23, 42, 0.96);
      border-color: #34d399;
      color: #34d399;
    }
    .map-area-btn:focus-visible,
    .map-area-panel button:focus-visible,
    .map-area-panel a:focus-visible {
      outline: 2px solid #00d4ff;
      outline-offset: 2px;
    }
    .map-area-btn.is-active {
      background: rgba(52, 211, 153, 0.2);
      border-color: #34d399;
      color: #34d399;
      box-shadow: 0 0 0 2px rgba(52, 211, 153, 0.25), 0 4px 14px rgba(0, 0, 0, 0.45);
    }
    .map-area-vertex-icon {
      background: transparent;
      border: none;
    }
    .map-area-vertex-dot {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: rgba(7, 11, 20, 0.92);
      border: 2px solid #00d4ff;
      color: #eef4fb;
      font: 700 10px/1 system-ui, -apple-system, sans-serif;
      box-shadow: 0 0 0 2px rgba(52, 211, 153, 0.32), 0 2px 6px rgba(0, 0, 0, 0.55);
    }
    .map-area-panel {
      position: absolute;
      left: 12px;
      bottom: 52px;
      z-index: 655;
      width: min(360px, calc(100% - 24px));
      max-height: min(68vh, 460px);
      overflow-y: auto;
      background: rgba(7, 11, 20, 0.95);
      color: #e2e8f0;
      border: 1px solid rgba(52, 211, 153, 0.48);
      border-radius: 12px;
      padding: 12px 14px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
      backdrop-filter: blur(10px);
      font: 400 12px/1.4 system-ui, -apple-system, sans-serif;
    }
    .map-area-panel.is-hidden {
      display: none;
    }
    .map-area-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
    }
    .map-area-title {
      font-size: 13px;
      font-weight: 700;
      color: #f8fafc;
      margin: 0;
    }
    .map-area-badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      background: rgba(0, 212, 255, 0.14);
      color: #7dd3fc;
      border: 1px solid rgba(0, 212, 255, 0.32);
    }
    .map-area-hint {
      margin: 0 0 10px;
      color: #cbd5e1;
      font-size: 12px;
    }
    .map-area-gcr-group {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
      margin-bottom: 10px;
    }
    .map-area-gcr-btn.is-fpv.is-selected {
      background: rgba(56, 189, 248, 0.2);
      border-color: #38bdf8;
      color: #f0f9ff;
    }
    .map-area-gcr-btn.is-wind {
      grid-column: 1 / -1;
    }
    .map-area-gcr-btn.is-wind.is-selected {
      background: rgba(52, 211, 153, 0.2);
      border-color: #34d399;
      color: #ecfdf5;
    }
    .map-area-wind-box {
      background: rgba(13, 19, 32, 0.92);
      border: 1px solid rgba(52, 211, 153, 0.36);
      border-radius: 10px;
      padding: 9px 10px;
      margin-bottom: 10px;
      box-sizing: border-box;
    }
    .map-area-wind-source {
      font-size: 11px;
      color: #cbd5e1;
      margin: 0 0 8px;
    }
    .map-area-wind-source strong {
      color: #6ee7b7;
    }
    .map-area-wind-hero {
      background: rgba(15, 23, 42, 0.94);
      border: 1px solid rgba(52, 211, 153, 0.45);
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 8px;
    }
    .map-area-wind-hero-label {
      display: block;
      font-size: 11px;
      font-weight: 600;
      color: #cbd5e1;
      margin-bottom: 2px;
    }
    .map-area-wind-hero-val {
      display: block;
      font-size: 15px;
      font-weight: 700;
      color: #6ee7b7;
    }
    .map-area-wind-hero-sub {
      display: block;
      font-size: 10.5px;
      color: #cbd5e1;
      margin-top: 2px;
    }
    .map-area-wind-warn {
      margin: 0;
      padding: 8px 10px;
      border-radius: 8px;
      background: rgba(120, 53, 15, 0.38);
      border: 1px solid rgba(251, 191, 36, 0.52);
      color: #fef08a;
      font-size: 11.5px;
      font-weight: 600;
      line-height: 1.4;
    }
    .map-area-fpv-box {
      background: rgba(13, 19, 32, 0.92);
      border: 1px solid rgba(56, 189, 248, 0.34);
      border-radius: 10px;
      padding: 9px 10px;
      margin-bottom: 10px;
      box-sizing: border-box;
    }
    .map-area-fpv-source {
      font-size: 11px;
      color: #cbd5e1;
      margin: 0 0 8px;
    }
    .map-area-fpv-source strong {
      color: #38bdf8;
    }
    .map-area-fpv-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 7px;
      margin-bottom: 8px;
    }
    .map-area-fpv-field {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }
    .map-area-fpv-field.is-full {
      grid-column: 1 / -1;
    }
    .map-area-fpv-label {
      font-size: 10.5px;
      font-weight: 600;
      color: #cbd5e1;
    }
    .map-area-fpv-row {
      display: flex;
      gap: 6px;
      min-width: 0;
    }
    .map-area-fpv-input,
    .map-area-fpv-select {
      width: 100%;
      min-width: 0;
      box-sizing: border-box;
      min-height: 30px;
      padding: 4px 7px;
      border-radius: 6px;
      border: 1px solid rgba(148, 163, 184, 0.36);
      background: rgba(15, 23, 42, 0.95);
      color: #f1f5f9;
      font: 600 12px/1.2 system-ui, -apple-system, sans-serif;
    }
    .map-area-fpv-select {
      width: 68px;
      flex: 0 0 68px;
    }
    .map-area-fpv-input:focus-visible,
    .map-area-fpv-select:focus-visible {
      outline: 2px solid #38bdf8;
      outline-offset: 1px;
    }
    .map-area-fpv-helper {
      font-size: 10px;
      color: #94a3b8;
    }
    .map-area-fpv-warn {
      margin: 0 0 8px;
      padding: 5px 8px;
      border-radius: 6px;
      background: rgba(251, 191, 36, 0.14);
      border: 1px solid rgba(251, 191, 36, 0.45);
      color: #fbbf24;
      font-size: 11px;
      font-weight: 600;
    }
    .map-area-fpv-warn.is-hidden {
      display: none;
    }
    .map-area-fpv-water-card {
      background: rgba(15, 23, 42, 0.92);
      border: 1px solid rgba(56, 189, 248, 0.45);
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 8px;
    }
    .map-area-fpv-water-label {
      display: block;
      font-size: 11px;
      font-weight: 600;
      color: #cbd5e1;
      margin-bottom: 2px;
    }
    .map-area-fpv-water-val {
      display: block;
      font-size: 15px;
      font-weight: 700;
      color: #38bdf8;
    }
    .map-area-fpv-water-sub {
      display: block;
      font-size: 10.5px;
      color: #cbd5e1;
      margin-top: 2px;
    }
    .map-area-gcr-btn {
      min-height: 36px;
      padding: 5px 6px;
      border-radius: 8px;
      border: 1px solid rgba(148, 163, 184, 0.32);
      background: rgba(15, 23, 42, 0.85);
      color: #cbd5e1;
      font: 600 11px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
      text-align: center;
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .map-area-gcr-btn:hover {
      border-color: #00d4ff;
      color: #f8fafc;
    }
    .map-area-gcr-btn.is-selected {
      background: rgba(0, 212, 255, 0.18);
      border-color: #00d4ff;
      color: #e0f2fe;
    }
    .map-area-gcr-sub {
      display: block;
      font-size: 10px;
      font-weight: 500;
      color: #94a3b8;
      margin-top: 2px;
    }
    .map-area-gcr-btn.is-selected .map-area-gcr-sub {
      color: #7dd3fc;
    }
    .map-area-metrics {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      margin-bottom: 10px;
    }
    .map-area-metric {
      background: rgba(15, 23, 42, 0.8);
      border: 1px solid rgba(148, 163, 184, 0.22);
      border-radius: 8px;
      padding: 7px 9px;
    }
    .map-area-metric-label {
      display: block;
      font-size: 10.5px;
      color: #94a3b8;
      margin-bottom: 2px;
    }
    .map-area-metric-value {
      display: block;
      font-size: 13.5px;
      font-weight: 700;
      color: #f8fafc;
    }
    .map-area-metric-value.is-accent {
      color: #34d399;
    }
    .map-area-terrain {
      background: rgba(15, 23, 42, 0.78);
      border: 1px solid rgba(148, 163, 184, 0.24);
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 10px;
    }
    .map-area-terrain-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 6px;
    }
    .map-area-terrain-title {
      font-size: 11px;
      font-weight: 700;
      color: #cbd5e1;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .map-area-terrain-note {
      font-size: 10px;
      color: #94a3b8;
    }
    .map-area-terrain-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
    }
    .map-area-terrain-status {
      margin: 0;
      font-size: 11.5px;
      color: #94a3b8;
    }
    .map-area-terrain-val {
      display: block;
      font-size: 12.5px;
      font-weight: 700;
      color: #f8fafc;
    }
    .map-area-terrain-val.is-warn {
      color: #fbbf24;
    }
    .map-area-terrain-sub {
      display: block;
      font-size: 10.5px;
      color: #94a3b8;
      margin-top: 1px;
    }
    .map-area-slope-alert {
      margin-top: 7px;
      padding: 6px 8px;
      border-radius: 7px;
      background: rgba(245, 158, 11, 0.16);
      border: 1px solid rgba(251, 191, 36, 0.55);
      color: #fde68a;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.35;
    }
    .map-area-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }
    .map-area-action-btn {
      min-height: 36px;
      padding: 6px 10px;
      border-radius: 8px;
      border: 1px solid rgba(148, 163, 184, 0.35);
      background: rgba(15, 23, 42, 0.9);
      color: #e2e8f0;
      font: 600 12px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
    }
    .map-area-action-btn:hover:not(:disabled) {
      border-color: #00d4ff;
      color: #00d4ff;
    }
    .map-area-action-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .map-area-sim-slot {
      flex: 1 1 100%;
      display: flex;
    }
    .map-area-sim-link {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: 1 1 100%;
      min-height: 36px;
      margin-top: 2px;
      padding: 7px 12px;
      border-radius: 8px;
      border: 1px solid rgba(52, 211, 153, 0.7);
      background: rgba(16, 185, 129, 0.22);
      color: #ecfdf5;
      font: 700 12px/1.2 system-ui, -apple-system, sans-serif;
      text-decoration: none;
      text-align: center;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .map-area-sim-link:hover {
      background: rgba(16, 185, 129, 0.34);
      border-color: #34d399;
      color: #ffffff;
    }
    .map-area-sim-link.is-disabled {
      pointer-events: none;
      opacity: 0.48;
      border-color: rgba(148, 163, 184, 0.35);
      background: rgba(15, 23, 42, 0.7);
      color: #94a3b8;
    }
    .map-area-file-input {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
      border: 0;
    }
    .map-area-polygon-name {
      margin: 0 0 7px;
      padding: 5px 8px;
      border-radius: 7px;
      background: rgba(0, 212, 255, 0.1);
      border: 1px solid rgba(0, 212, 255, 0.32);
      color: #bae6fd;
      font-size: 11.5px;
      font-weight: 600;
      line-height: 1.3;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .map-area-polygon-name.is-hidden {
      display: none;
    }
    .map-area-import-notice {
      margin: 0 0 8px;
      padding: 6px 8px;
      border-radius: 7px;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.35;
      border: 1px solid rgba(148, 163, 184, 0.35);
      background: rgba(15, 23, 42, 0.85);
      color: #cbd5e1;
    }
    .map-area-import-notice.is-hidden {
      display: none;
    }
    .map-area-import-notice.is-success {
      border-color: rgba(52, 211, 153, 0.55);
      background: rgba(16, 185, 129, 0.14);
      color: #a7f3d0;
    }
    .map-area-import-notice.is-error {
      border-color: rgba(248, 113, 113, 0.6);
      background: rgba(239, 68, 68, 0.14);
      color: #fecaca;
    }
    .map-area-io-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 8px;
    }
    .map-area-io-btn {
      flex: 1 1 auto;
      min-height: 34px;
      padding: 5px 9px;
      border-radius: 8px;
      border: 1px solid rgba(0, 212, 255, 0.38);
      background: rgba(15, 23, 42, 0.92);
      color: #e0f2fe;
      font: 600 11.5px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
      transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
    }
    .map-area-io-btn:hover:not(:disabled) {
      border-color: #00d4ff;
      background: rgba(0, 212, 255, 0.14);
      color: #ffffff;
    }
    .map-area-io-btn:disabled {
      opacity: 0.42;
      cursor: not-allowed;
    }
    .map-popup-wind {
      margin-top: 8px;
      padding-top: 7px;
      border-top: 1px solid rgba(148, 163, 184, 0.24);
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .map-popup-wind-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
      margin-bottom: 3px;
    }
    .map-popup-wind-title {
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      color: #34d399;
    }
    .map-popup-wind-selector {
      display: inline-flex;
      align-items: center;
      gap: 3px;
    }
    .map-popup-wind-btn {
      padding: 2px 6px;
      border-radius: 5px;
      border: 1px solid rgba(148, 163, 184, 0.35);
      background: rgba(15, 23, 42, 0.88);
      color: #cbd5e1;
      font: 600 10px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .map-popup-wind-btn:hover {
      border-color: #34d399;
      color: #ffffff;
    }
    .map-popup-wind-btn.is-active {
      border-color: #34d399;
      background: rgba(16, 185, 129, 0.24);
      color: #ecfdf5;
    }
    .map-popup-wind-btn:focus-visible {
      outline: 2px solid #00d4ff;
      outline-offset: 1px;
    }
    .map-popup-wind-iec {
      color: #7dd3fc;
    }
    .map-popup-astro {
      margin-top: 8px;
      padding-top: 7px;
      border-top: 1px solid rgba(148, 163, 184, 0.24);
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .map-popup-astro-title {
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      color: #7dd3fc;
      margin-bottom: 2px;
    }
    .map-popup-sim-link {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-top: 6px;
      padding: 6px 10px;
      border-radius: 7px;
      border: 1px solid rgba(52, 211, 153, 0.65);
      background: rgba(16, 185, 129, 0.2);
      color: #ecfdf5 !important;
      font: 700 11.5px/1.2 system-ui, -apple-system, sans-serif;
      text-decoration: none;
      text-align: center;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .map-popup-sim-link:hover {
      background: rgba(16, 185, 129, 0.34);
      border-color: #34d399;
      color: #ffffff !important;
    }
    .map-popup-actions {
      margin-top: 7px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .map-popup-copy-link-btn,
    .map-popup-share-btn {
      flex: 1 1 auto;
      min-width: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-height: 28px;
      padding: 4px 9px;
      border-radius: 7px;
      border: 1px solid rgba(56, 189, 248, 0.55);
      background: #0f172a;
      color: #f1f5f9;
      font: 600 11px/1.2 system-ui, -apple-system, sans-serif;
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .map-popup-copy-link-btn:hover,
    .map-popup-share-btn:hover {
      border-color: #38bdf8;
      color: #38bdf8;
      background: #1e293b;
    }
    .map-popup-copy-link-btn.is-copied,
    .map-popup-share-btn.is-copied {
      border-color: #34d399;
      color: #ecfdf5;
      background: rgba(16, 185, 129, 0.28);
    }
    .map-popup-copy-link-btn.is-error,
    .map-popup-share-btn.is-error {
      border-color: #f87171;
      color: #fee2e2;
      background: rgba(239, 68, 68, 0.24);
    }
    .map-popup-copy-link-btn:focus-visible,
    .map-popup-share-btn:focus-visible {
      outline: 2px solid #38bdf8;
      outline-offset: 2px;
    }
    .map-popup-share-status {
      margin-top: 4px;
      font-size: 10.5px;
      line-height: 1.3;
      color: #34d399;
      min-height: 0;
    }
    .map-popup-share-status.is-error {
      color: #fca5a5;
    }
    @media (max-width: 480px) {
      .map-popup-actions {
        gap: 5px;
      }
      .map-popup-copy-link-btn,
      .map-popup-share-btn {
        padding: 4px 7px;
        font-size: 10.5px;
      }
    }
    .map-favs-control {
      margin-top: 6px;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .map-favs-btn,
    .map-favs-save-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-height: 32px;
      padding: 5px 9px;
      border-radius: 8px;
      border: 1px solid rgba(148, 163, 184, 0.35);
      background: rgba(7, 11, 20, 0.9);
      color: #e2e8f0;
      font: 600 11.5px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
      transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
    }
    .map-favs-btn:hover,
    .map-favs-save-btn:hover {
      border-color: #00d4ff;
      color: #00d4ff;
      background: rgba(15, 23, 42, 0.96);
    }
    .map-favs-btn.is-active {
      border-color: #fbbf24;
      color: #fde68a;
      background: rgba(251, 191, 36, 0.14);
    }
    .map-favs-save-btn {
      border-color: rgba(52, 211, 153, 0.45);
      color: #a7f3d0;
    }
    .map-favs-save-btn:hover {
      border-color: #34d399;
      color: #34d399;
    }
    #map .map-favs-panel {
      position: absolute;
      left: 12px;
      bottom: 52px;
      z-index: 660;
      width: min(350px, calc(100% - 24px));
      max-height: min(64vh, 430px);
      overflow-y: auto;
      background: rgba(7, 11, 20, 0.96);
      color: #e2e8f0;
      border: 1px solid rgba(251, 191, 36, 0.45);
      border-radius: 12px;
      padding: 11px 12px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.58);
      backdrop-filter: blur(10px);
      font: 400 12px/1.35 system-ui, -apple-system, sans-serif;
    }
    #map .map-favs-panel.is-hidden {
      display: none;
    }
    .map-favs-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
    }
    .map-favs-title {
      margin: 0;
      font-size: 13px;
      font-weight: 700;
      color: #fde68a;
    }
    .map-favs-header-actions {
      display: flex;
      align-items: center;
      gap: 5px;
    }
    .map-favs-notice {
      margin: 0 0 8px;
      padding: 5px 8px;
      border-radius: 7px;
      background: rgba(0, 212, 255, 0.12);
      border: 1px solid rgba(0, 212, 255, 0.3);
      color: #bae6fd;
      font-size: 11px;
    }
    .map-favs-empty {
      margin: 4px 0 2px;
      color: #94a3b8;
      font-size: 11.5px;
    }
    .map-favs-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .map-favs-item {
      border: 1px solid rgba(148, 163, 184, 0.24);
      border-radius: 9px;
      background: rgba(15, 23, 42, 0.72);
      padding: 7px 8px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .map-favs-item-main {
      background: transparent;
      border: none;
      padding: 0;
      color: inherit;
      text-align: left;
      cursor: pointer;
      width: 100%;
    }
    .map-favs-item-main:hover .map-favs-item-name {
      color: #00d4ff;
    }
    .map-favs-item-name {
      display: block;
      font-weight: 700;
      font-size: 12px;
      color: #f8fafc;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .map-favs-item-meta {
      display: block;
      font-size: 10.5px;
      color: #94a3b8;
      margin-top: 2px;
    }
    .map-favs-item-actions {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
    }
    .map-favs-mini-btn {
      padding: 3px 7px;
      border-radius: 6px;
      border: 1px solid rgba(148, 163, 184, 0.32);
      background: rgba(15, 23, 42, 0.92);
      color: #cbd5e1;
      font: 600 10.5px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
    }
    .map-favs-mini-btn:hover {
      border-color: #00d4ff;
      color: #00d4ff;
    }
    .map-favs-mini-btn.is-pin-a {
      border-color: rgba(52, 211, 153, 0.45);
      color: #a7f3d0;
    }
    .map-favs-mini-btn.is-pin-b {
      border-color: rgba(0, 212, 255, 0.45);
      color: #bae6fd;
    }
    .map-favs-mini-btn.is-remove {
      margin-left: auto;
      border-color: rgba(248, 113, 113, 0.35);
      color: #fca5a5;
    }
    .map-favs-mini-btn.is-remove:hover {
      border-color: #f87171;
      color: #f87171;
    }
    .map-favs-mini-btn.is-export {
      border-color: rgba(52, 211, 153, 0.45);
      color: #a7f3d0;
    }
    .map-favs-mini-btn.is-export:hover:not(:disabled) {
      border-color: #34d399;
      color: #ecfdf5;
      background: rgba(16, 185, 129, 0.2);
    }
    .map-favs-mini-btn:disabled {
      opacity: 0.42;
      cursor: not-allowed;
    }
    .map-favs-footer {
      margin-top: 9px;
      padding-top: 8px;
      border-top: 1px solid rgba(148, 163, 184, 0.2);
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .map-favs-btn:focus-visible,
    .map-favs-save-btn:focus-visible,
    .map-favs-item-main:focus-visible,
    .map-favs-mini-btn:focus-visible,
    #map .map-favs-panel:focus-visible {
      outline: 2px solid #00d4ff;
      outline-offset: 2px;
    }
    .map-popup-season {
      margin-top: 8px;
      padding-top: 7px;
      border-top: 1px dashed rgba(148, 163, 184, 0.25);
      display: grid;
      gap: 4px;
    }
    .map-popup-season-header {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 2px;
    }
    .map-popup-season-title {
      font-size: 11px;
      font-weight: 700;
      color: #67e8f9;
      letter-spacing: 0.02em;
    }
    .map-popup-season-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
      width: fit-content;
      max-width: 100%;
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
      line-height: 1.3;
      border: 1px solid rgba(148, 163, 184, 0.38);
      background: rgba(15, 23, 42, 0.88);
      color: #f1f5f9;
    }
    .map-popup-season-icon {
      font-size: 11px;
      line-height: 1;
    }
    .map-popup-season-badge.is-high {
      border-color: rgba(52, 211, 153, 0.6);
      background: rgba(15, 23, 42, 0.9);
      color: #34d399;
    }
    .map-popup-season-badge.is-mid {
      border-color: rgba(56, 189, 248, 0.58);
      background: rgba(15, 23, 42, 0.9);
      color: #38bdf8;
    }
    .map-popup-season-badge.is-coincident {
      border-color: rgba(251, 191, 36, 0.6);
      background: rgba(15, 23, 42, 0.9);
      color: #fbbf24;
    }
    .map-popup-season-badge.is-na {
      border-color: rgba(148, 163, 184, 0.4);
      background: rgba(15, 23, 42, 0.9);
      color: #cbd5e1;
    }
    .map-popup-season-cv {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 6px;
      padding: 5px 7px;
      border-radius: 6px;
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.24);
      font-size: 10.5px;
      line-height: 1.35;
      color: #cbd5e1;
      max-width: 100%;
      box-sizing: border-box;
    }
    .map-popup-season-cv b {
      color: #f1f5f9;
      font-weight: 700;
    }
    .map-popup-season-arrow {
      color: #38bdf8;
      font-weight: 700;
    }
    .map-popup-season-delta {
      display: inline-flex;
      align-items: center;
      padding: 1px 5px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
      background: #0d1320;
      border: 1px solid rgba(148, 163, 184, 0.3);
    }
    .map-popup-season-delta.is-gain {
      color: #34d399;
      border-color: rgba(52, 211, 153, 0.48);
    }
    .map-popup-season-delta.is-increase {
      color: #fda4af;
      border-color: rgba(253, 164, 175, 0.48);
    }
    .map-popup-season-delta.is-neutral {
      color: #cbd5e1;
    }
    .map-popup-season-mix {
      padding: 5px 7px;
      border-radius: 6px;
      background: #0d1320;
      border-left: 2px solid #38bdf8;
      font-size: 10.5px;
      line-height: 1.4;
      color: #f1f5f9;
      overflow-wrap: anywhere;
      box-sizing: border-box;
    }
    .map-popup-season-chart {
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.2);
      border-radius: 8px;
      padding: 5px 6px 4px;
    }
    .map-popup-season-svg {
      display: block;
      width: 100%;
      height: auto;
    }
    .map-popup-season-legend {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin-top: 3px;
      font-size: 9.5px;
      color: #94a3b8;
    }
    .map-popup-season-legend span {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .map-popup-season-legend i {
      display: inline-block;
      width: 8px;
      height: 6px;
      border-radius: 2px;
    }
    .map-popup-season-legend i.is-ghi {
      background: #00d4ff;
      opacity: 0.8;
    }
    .map-popup-season-legend i.is-wind {
      background: #34d399;
      height: 2px;
      border-radius: 999px;
    }
    .map-popup-season-empty {
      font-size: 11px;
      color: #94a3b8;
    }
    .map-popup-horizon {
      margin-top: 8px;
      padding-top: 7px;
      border-top: 1px solid rgba(148, 163, 184, 0.22);
    }
    .map-popup-horizon-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 6px;
    }
    .map-popup-horizon-title {
      font-size: 11px;
      font-weight: 700;
      color: #cbd5e1;
      letter-spacing: 0.02em;
    }
    .map-popup-horizon-badge {
      font-size: 10px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .map-popup-horizon-badge.is-free {
      background: rgba(16, 185, 129, 0.18);
      color: #6ee7b7;
      border: 1px solid rgba(16, 185, 129, 0.4);
    }
    .map-popup-horizon-badge.is-mild {
      background: rgba(245, 158, 11, 0.18);
      color: #fcd34d;
      border: 1px solid rgba(245, 158, 11, 0.4);
    }
    .map-popup-horizon-badge.is-relevant {
      background: rgba(248, 113, 113, 0.18);
      color: #fca5a5;
      border: 1px solid rgba(248, 113, 113, 0.45);
    }
    .map-popup-horizon-btn {
      width: 100%;
      padding: 6px 10px;
      border-radius: 7px;
      border: 1px solid rgba(0, 212, 255, 0.45);
      background: rgba(0, 212, 255, 0.12);
      color: #e0f7ff;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .map-popup-horizon-btn:hover:not(:disabled) {
      background: rgba(0, 212, 255, 0.22);
      border-color: rgba(0, 212, 255, 0.75);
    }
    .map-popup-horizon-btn:disabled {
      opacity: 0.65;
      cursor: wait;
    }
    .map-popup-horizon-note {
      margin-top: 4px;
      font-size: 10px;
      color: #94a3b8;
    }
    .map-popup-horizon-error {
      margin-bottom: 6px;
      padding: 5px 7px;
      border-radius: 6px;
      background: rgba(248, 113, 113, 0.12);
      border: 1px solid rgba(248, 113, 113, 0.3);
      color: #fca5a5;
      font-size: 10.5px;
      line-height: 1.35;
    }
    .map-popup-horizon-chart {
      display: flex;
      flex-direction: column;
      align-items: center;
      margin: 4px 0 6px;
    }
    .map-popup-horizon-svg {
      width: 148px;
      height: 148px;
      max-width: 100%;
      display: block;
    }
    .map-popup-horizon-legend {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
      margin-top: 4px;
      font-size: 9.5px;
      color: #94a3b8;
    }
    .map-popup-horizon-legend span {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .map-popup-horizon-legend i {
      display: inline-block;
      width: 9px;
      height: 3px;
      border-radius: 2px;
    }
    .map-popup-horizon-legend i.is-ridge {
      background: #f87171;
    }
    .map-popup-horizon-legend i.is-summer {
      background: #f59e0b;
    }
    .map-popup-horizon-legend i.is-winter {
      background: #00d4ff;
    }
    .map-distance-control {
      margin-top: 6px;
    }
    .map-distance-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 11px;
      border-radius: 8px;
      border: 1px solid rgba(52, 211, 153, 0.44);
      background: rgba(7, 11, 20, 0.9);
      color: #eef4fb;
      font: 600 12px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
      backdrop-filter: blur(8px);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.38);
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .map-distance-btn:hover {
      background: rgba(15, 23, 42, 0.96);
      border-color: #34d399;
      color: #34d399;
    }
    .map-distance-btn.is-active {
      background: rgba(52, 211, 153, 0.18);
      border-color: #34d399;
      color: #34d399;
    }
    .map-distance-btn:focus-visible,
    .map-distance-panel:focus-visible,
    .map-distance-action-btn:focus-visible {
      outline: 2px solid #00d4ff;
      outline-offset: 2px;
    }
    #map.is-distance-measuring,
    #map.is-distance-measuring .leaflet-grab {
      cursor: crosshair;
    }
    .map-distance-vertex-icon {
      background: transparent;
      border: none;
    }
    .map-distance-vertex-dot {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 999px;
      background: #070b14;
      color: #34d399;
      border: 2px solid #00d4ff;
      font: 700 10.5px/1 system-ui, -apple-system, sans-serif;
      box-shadow: 0 0 0 2px rgba(0, 212, 255, 0.25), 0 3px 8px rgba(0, 0, 0, 0.45);
    }
    .map-distance-panel {
      position: absolute;
      left: 12px;
      bottom: 48px;
      z-index: 645;
      width: min(390px, calc(100% - 24px));
      border-radius: 12px;
      background: rgba(7, 11, 20, 0.95);
      color: #eef4fb;
      border: 1px solid rgba(52, 211, 153, 0.42);
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52);
      backdrop-filter: blur(10px);
      font: 400 12px/1.35 system-ui, -apple-system, sans-serif;
      padding: 10px 12px;
    }
    .map-distance-panel.is-hidden {
      display: none;
    }
    .map-distance-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
      padding-bottom: 6px;
      border-bottom: 1px solid rgba(148, 163, 184, 0.2);
    }
    .map-distance-title {
      font-weight: 700;
      font-size: 12.5px;
      color: #34d399;
    }
    .map-distance-pts {
      font-size: 11px;
      color: #94a3b8;
      font-weight: 600;
    }
    .map-distance-hint {
      margin: 0 0 8px;
      font-size: 11.5px;
      color: #cbd5e1;
    }
    .map-distance-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
      margin-bottom: 8px;
    }
    .map-distance-stat {
      background: rgba(15, 23, 42, 0.8);
      border: 1px solid rgba(148, 163, 184, 0.16);
      border-radius: 8px;
      padding: 6px 8px;
    }
    .map-distance-stat span {
      display: block;
      font-size: 10px;
      color: #94a3b8;
      margin-bottom: 2px;
    }
    .map-distance-stat strong {
      display: block;
      font-size: 12.5px;
      color: #eef4fb;
      font-weight: 700;
    }
    .map-distance-feeder {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 8px;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 600;
      margin-bottom: 8px;
      border: 1px solid rgba(148, 163, 184, 0.24);
      background: rgba(15, 23, 42, 0.8);
      color: #cbd5e1;
    }
    .map-distance-feeder.is-low {
      background: rgba(52, 211, 153, 0.14);
      border-color: rgba(52, 211, 153, 0.45);
      color: #6ee7b7;
    }
    .map-distance-feeder.is-medium {
      background: rgba(245, 158, 11, 0.14);
      border-color: rgba(245, 158, 11, 0.45);
      color: #fcd34d;
    }
    .map-distance-feeder.is-high {
      background: rgba(248, 113, 113, 0.14);
      border-color: rgba(248, 113, 113, 0.45);
      color: #fca5a5;
    }
    .map-distance-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .map-distance-action-btn {
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid rgba(148, 163, 184, 0.32);
      background: rgba(15, 23, 42, 0.88);
      color: #e2e8f0;
      font: 600 11px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
      transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
    }
    .map-distance-action-btn:hover:not(:disabled) {
      border-color: #00d4ff;
      color: #00d4ff;
    }
    .map-distance-action-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .map-distance-action-btn.is-pin {
      border-color: rgba(52, 211, 153, 0.45);
      color: #a7f3d0;
    }
    .map-distance-action-btn.is-pin:hover:not(:disabled) {
      border-color: #34d399;
      color: #34d399;
      background: rgba(52, 211, 153, 0.12);
    }
    .map-distance-action-btn.is-close:hover:not(:disabled) {
      border-color: #f87171;
      color: #f87171;
    }
    .map-distance-action-btn.is-elev {
      border-color: rgba(0, 212, 255, 0.45);
      color: #7dd3fc;
    }
    .map-distance-action-btn.is-elev:hover:not(:disabled) {
      border-color: #00d4ff;
      color: #00d4ff;
      background: rgba(0, 212, 255, 0.12);
    }
    .map-distance-action-btn.is-substation {
      border-color: rgba(251, 191, 36, 0.5);
      color: #fde68a;
    }
    .map-distance-action-btn.is-substation:hover:not(:disabled) {
      border-color: #fbbf24;
      color: #fef3c7;
      background: rgba(251, 191, 36, 0.14);
    }
    .map-distance-elevation {
      margin-bottom: 8px;
      padding: 7px 8px;
      border-radius: 8px;
      background: rgba(15, 23, 42, 0.9);
      border: 1px solid rgba(0, 212, 255, 0.24);
    }
    .map-distance-elevation-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 4px 6px;
      margin-bottom: 5px;
      font-size: 10.5px;
      font-weight: 700;
      color: #7dd3fc;
    }
    .map-distance-elevation-svg {
      display: block;
      width: 100%;
      height: auto;
      max-height: 76px;
      border-radius: 4px;
      background: #020617;
    }
    .map-distance-elevation-summary {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 10px;
      margin-top: 5px;
      font-size: 10.5px;
      color: #cbd5e1;
      line-height: 1.35;
    }
    .map-distance-elevation-summary strong {
      color: #f8fafc;
      font-weight: 700;
    }
    .map-distance-slope-badge {
      display: flex;
      align-items: center;
      gap: 5px;
      margin-top: 6px;
      padding: 5px 7px;
      border-radius: 6px;
      font-size: 10.5px;
      font-weight: 700;
      line-height: 1.3;
      border: 1px solid rgba(148, 163, 184, 0.28);
      background: #0f172a;
      color: #e2e8f0;
    }
    .map-distance-slope-badge.is-gentle {
      background: #0f2922;
      border-color: rgba(52, 211, 153, 0.45);
      color: #a7f3d0;
    }
    .map-distance-slope-badge.is-moderate {
      background: #2b210e;
      border-color: rgba(245, 158, 11, 0.5);
      color: #fde68a;
    }
    .map-distance-slope-badge.is-steep {
      background: #2d121d;
      border-color: rgba(251, 113, 133, 0.55);
      color: #fda4af;
    }
    .map-distance-elevation-status {
      margin: 0 0 8px;
      padding: 6px 8px;
      border-radius: 8px;
      font-size: 11px;
      color: #94a3b8;
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.18);
    }
    .map-distance-elevation-status.is-error {
      color: #fcd34d;
      border-color: rgba(245, 158, 11, 0.35);
      background: rgba(245, 158, 11, 0.1);
    }
    .map-env-notice {
      max-width: min(310px, calc(100% - 24px));
    }
    .env-popup {
      font-family: inherit;
      font-size: 11.5px;
      color: #edf2f7;
      line-height: 1.4;
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.28);
      border-radius: 8px;
      padding: 8px 9px;
    }
    .env-popup-title {
      font-weight: 700;
      font-size: 12.5px;
      margin-bottom: 4px;
      color: #f8fafc;
    }
    .env-popup-meta {
      margin-bottom: 2px;
      color: #cbd5e1;
    }
    .env-popup-meta b {
      color: #f8fafc;
    }
    .env-popup-disclaimer {
      margin-top: 6px;
      padding-top: 5px;
      border-top: 1px solid rgba(148, 163, 184, 0.28);
      font-size: 10px;
      color: #fbbf24;
      font-weight: 600;
      line-height: 1.35;
    }
    .power-popup {
      font-family: inherit;
      font-size: 11.5px;
      color: #edf2f7;
      line-height: 1.4;
      background: rgba(15, 23, 42, 0.94);
      border: 1px solid rgba(245, 158, 11, 0.42);
      border-radius: 8px;
      padding: 8px 9px;
    }
    .power-popup-title {
      font-weight: 700;
      font-size: 12.5px;
      margin-bottom: 4px;
      color: #f8fafc;
    }
    .power-popup-meta {
      margin-bottom: 2px;
      color: #cbd5e1;
    }
    .power-popup-meta b {
      color: #f8fafc;
    }
    .map-popup-substation {
      margin-top: 8px;
      padding: 7px 8px;
      border-radius: 8px;
      background: rgba(15, 23, 42, 0.92);
      border: 1px solid rgba(148, 163, 184, 0.28);
      color: #edf2f7;
    }
    .map-popup-substation.is-inactive {
      background: rgba(15, 23, 42, 0.72);
      border-style: dashed;
    }
    .map-popup-substation-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
      margin-bottom: 4px;
    }
    .map-popup-substation-title {
      font-size: 11px;
      font-weight: 700;
      color: #f8fafc;
    }
    .map-popup-substation-badge {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      font-size: 10px;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .map-popup-substation-badge.is-low {
      background: rgba(16, 185, 129, 0.20);
      color: #6ee7b7;
      border: 1px solid rgba(110, 231, 183, 0.40);
    }
    .map-popup-substation-badge.is-moderate {
      background: rgba(245, 158, 11, 0.20);
      color: #fcd34d;
      border: 1px solid rgba(252, 211, 77, 0.40);
    }
    .map-popup-substation-badge.is-high {
      background: rgba(239, 68, 68, 0.22);
      color: #fca5a5;
      border: 1px solid rgba(252, 165, 165, 0.42);
    }
    .map-popup-substation-name {
      margin-top: 2px;
      font-size: 11px;
      font-weight: 600;
      color: #f8fafc;
      word-break: break-word;
    }
    .map-popup-substation-meta {
      margin-top: 2px;
      font-size: 10px;
      color: #cbd5e1;
      line-height: 1.35;
      word-break: break-word;
    }
    .map-popup-substation-meta b {
      color: #f8fafc;
    }
    .map-popup-substation-hint {
      margin-top: 3px;
      font-size: 10px;
      color: #cbd5e1;
      line-height: 1.35;
    }
    .map-popup-viability {
      margin-top: 8px;
      padding: 7px 8px;
      border-radius: 8px;
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.28);
      color: #edf2f7;
    }
    .map-popup-viability-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 5px;
    }
    .map-popup-viability-title {
      font-size: 11px;
      font-weight: 700;
      color: #f8fafc;
    }
    .map-popup-viability-badge {
      font-size: 10px;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .map-popup-viability-badge.is-high {
      background: rgba(16, 185, 129, 0.22);
      color: #34d399;
      border: 1px solid rgba(52, 211, 153, 0.35);
    }
    .map-popup-viability-badge.is-moderate {
      background: rgba(245, 158, 11, 0.22);
      color: #fbbf24;
      border: 1px solid rgba(251, 191, 36, 0.35);
    }
    .map-popup-viability-badge.is-low {
      background: rgba(239, 68, 68, 0.22);
      color: #f87171;
      border: 1px solid rgba(248, 113, 113, 0.35);
    }
    .map-popup-viability-bar {
      width: 100%;
      height: 6px;
      border-radius: 999px;
      background: rgba(30, 41, 59, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.22);
      overflow: hidden;
      margin-bottom: 5px;
    }
    .map-popup-viability-fill {
      display: block;
      height: 100%;
      border-radius: 999px;
      transition: width 0.2s ease;
    }
    .map-popup-viability-fill.is-high {
      background: #34d399;
    }
    .map-popup-viability-fill.is-moderate {
      background: #fbbf24;
    }
    .map-popup-viability-fill.is-low {
      background: #f87171;
    }
    .map-popup-viability-weights {
      font-size: 10px;
      color: #cbd5e1;
      line-height: 1.35;
    }
    .map-popup-viability-pending {
      margin-top: 3px;
      font-size: 9.5px;
      color: #fbbf24;
      line-height: 1.3;
    }
    .map-popup-viability-disclaimer {
      margin-top: 4px;
      padding-top: 4px;
      border-top: 1px dashed rgba(148, 163, 184, 0.28);
      font-size: 9.5px;
      color: #fbbf24;
      line-height: 1.3;
    }
    .map-popup-ranking-btn {
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid rgba(56, 189, 248, 0.45);
      background: rgba(15, 23, 42, 0.88);
      color: #38bdf8;
      font: 600 11px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
    }
    .map-popup-ranking-btn:hover {
      background: rgba(56, 189, 248, 0.16);
      color: #edf2f7;
    }
    .map-popup-ranking-status {
      margin-top: 4px;
      font-size: 10.5px;
      color: #34d399;
      min-height: 0;
    }
    .map-popup-ranking-status.is-warn {
      color: #fbbf24;
    }
    .map-ranking-control {
      margin-top: 6px;
    }
    .map-ranking-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      border-radius: 8px;
      border: 1px solid rgba(56, 189, 248, 0.42);
      background: rgba(7, 11, 20, 0.92);
      color: #edf2f7;
      font: 600 12px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
      backdrop-filter: blur(8px);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.38);
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .map-ranking-btn:hover {
      background: rgba(15, 23, 42, 0.96);
      border-color: #38bdf8;
      color: #38bdf8;
    }
    .map-ranking-btn.is-active {
      background: rgba(56, 189, 248, 0.18);
      border-color: #34d399;
      color: #34d399;
    }
    .map-ranking-panel {
      position: absolute;
      left: 12px;
      bottom: 44px;
      z-index: 660;
      width: min(640px, calc(100% - 24px));
      max-height: min(68vh, 430px);
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 10px;
      background: rgba(15, 23, 42, 0.94);
      border: 1px solid rgba(148, 163, 184, 0.28);
      color: #edf2f7;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.5);
      backdrop-filter: blur(10px);
      font-family: system-ui, -apple-system, sans-serif;
    }
    .map-ranking-panel.is-hidden {
      display: none;
    }
    .map-ranking-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .map-ranking-title {
      margin: 0;
      font-size: 13px;
      font-weight: 700;
      color: #f8fafc;
    }
    .map-ranking-close-btn,
    .map-ranking-action-btn {
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid rgba(148, 163, 184, 0.32);
      background: rgba(30, 41, 59, 0.85);
      color: #edf2f7;
      font: 600 11px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
    }
    .map-ranking-close-btn:hover,
    .map-ranking-action-btn:hover:not(:disabled) {
      border-color: #38bdf8;
      color: #38bdf8;
    }
    .map-ranking-action-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .map-ranking-action-btn.is-primary {
      border-color: rgba(52, 211, 153, 0.45);
      color: #34d399;
    }
    .map-ranking-action-btn.is-danger {
      border-color: rgba(248, 113, 113, 0.4);
      color: #f87171;
    }
    .map-ranking-toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }
    .map-ranking-notice {
      font-size: 11px;
      color: #34d399;
      background: rgba(30, 41, 59, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.24);
      border-radius: 6px;
      padding: 5px 8px;
    }
    .map-ranking-notice.is-warn {
      color: #fbbf24;
      border-color: rgba(251, 191, 36, 0.35);
    }
    .map-ranking-table-wrap {
      overflow: auto;
      border-radius: 8px;
      border: 1px solid rgba(148, 163, 184, 0.24);
      background: rgba(15, 23, 42, 0.88);
    }
    .map-ranking-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
      color: #edf2f7;
    }
    .map-ranking-table th,
    .map-ranking-table td {
      padding: 6px 7px;
      text-align: left;
      border-bottom: 1px solid rgba(148, 163, 184, 0.16);
      white-space: nowrap;
    }
    .map-ranking-table thead th {
      background: rgba(30, 41, 59, 0.92);
      color: #cbd5e1;
      font-weight: 700;
      position: sticky;
      top: 0;
      z-index: 1;
    }
    .map-ranking-sort-btn {
      background: transparent;
      border: none;
      color: #cbd5e1;
      font: 700 11px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
      padding: 0;
      display: inline-flex;
      align-items: center;
      gap: 3px;
    }
    .map-ranking-sort-btn:hover,
    .map-ranking-sort-btn.is-active {
      color: #38bdf8;
    }
    .map-ranking-table tbody tr.is-top-rank {
      background: rgba(16, 185, 129, 0.14);
    }
    .map-ranking-rank-badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
      background: rgba(30, 41, 59, 0.85);
      color: #cbd5e1;
    }
    .map-ranking-rank-badge.is-top {
      background: rgba(16, 185, 129, 0.25);
      color: #34d399;
      border: 1px solid rgba(52, 211, 153, 0.4);
    }
    .map-ranking-site-btn {
      background: transparent;
      border: none;
      padding: 0;
      color: #38bdf8;
      font: 600 11.5px/1.25 system-ui, -apple-system, sans-serif;
      cursor: pointer;
      text-align: left;
      max-width: 170px;
      overflow: hidden;
      text-overflow: ellipsis;
      display: inline-block;
      vertical-align: middle;
    }
    .map-ranking-site-btn:hover {
      text-decoration: underline;
      color: #edf2f7;
    }
    .map-ranking-remove-btn {
      padding: 2px 6px;
      border-radius: 5px;
      border: 1px solid rgba(248, 113, 113, 0.35);
      background: rgba(30, 41, 59, 0.72);
      color: #f87171;
      font: 600 10.5px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer;
    }
    .map-ranking-remove-btn:hover {
      background: rgba(239, 68, 68, 0.2);
      color: #edf2f7;
    }
    .map-ranking-empty {
      padding: 12px 10px;
      font-size: 11.5px;
      color: #cbd5e1;
      background: rgba(30, 41, 59, 0.55);
      border-radius: 8px;
      border: 1px dashed rgba(148, 163, 184, 0.28);
    }
    @media (max-width: 640px) {
      .map-popup-substation-header {
        flex-direction: column;
        align-items: flex-start;
      }
      .map-popup-substation-badge {
        font-size: 9.5px;
      }
      .map-popup-viability-header {
        flex-direction: column;
        align-items: flex-start;
      }
      .map-popup-viability-badge {
        font-size: 9.5px;
      }
      .map-distance-panel {
        left: 8px;
        bottom: 44px;
        width: calc(100% - 16px);
      }
      .map-distance-btn {
        font-size: 11px;
        padding: 5px 8px;
      }
      .map-distance-grid {
        grid-template-columns: 1fr;
      }
      .map-distance-elevation {
        padding: 6px 7px;
      }
      .map-distance-elevation-summary {
        font-size: 10px;
        gap: 3px 8px;
      }
      .map-distance-action-btn {
        font-size: 10.5px;
        padding: 4px 7px;
      }
      .map-area-panel {
        left: 8px;
        bottom: 44px;
        width: calc(100% - 16px);
      }
      #map .map-favs-panel {
        left: 8px;
        bottom: 44px;
        width: calc(100% - 16px);
      }
      .map-favs-btn,
      .map-favs-save-btn {
        font-size: 11px;
        padding: 4px 7px;
      }
      .map-popup-wind-header {
        flex-direction: column;
        align-items: flex-start;
      }
      .map-popup-wind-selector {
        width: 100%;
        justify-content: space-between;
      }
      .map-popup-wind-btn {
        flex: 1 1 auto;
        text-align: center;
        padding: 4px 4px;
        font-size: 10px;
      }
      .map-popup-season-badge {
        font-size: 9.5px;
        padding: 2px 6px;
      }
      .map-popup-season-cv,
      .map-popup-season-mix {
        font-size: 10px;
        padding: 4px 6px;
      }
      .map-popup-season-legend {
        font-size: 9px;
      }
      .map-popup-horizon-header {
        flex-direction: column;
        align-items: flex-start;
      }
      .map-popup-horizon-svg {
        width: 132px;
        height: 132px;
      }
      .map-popup-horizon-legend {
        font-size: 9px;
        gap: 6px;
      }
      .map-ranking-panel {
        left: 8px;
        bottom: 44px;
        width: calc(100% - 16px);
        padding: 8px 9px;
      }
      .map-ranking-btn {
        font-size: 11px;
        padding: 5px 8px;
      }
      .map-ranking-table th,
      .map-ranking-table td {
        padding: 5px 5px;
        font-size: 10.5px;
      }
      .map-ranking-site-btn {
        max-width: 120px;
      }
    }
    .map-popup-pv-maint {
      margin-top: 8px;
      padding: 8px 9px;
      border-radius: 8px;
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.28);
      color: #f1f5f9;
      font-size: 11px;
      line-height: 1.35;
    }
    .map-popup-pv-title {
      font-weight: 700;
      font-size: 11.5px;
      color: #38bdf8;
      margin-bottom: 5px;
      letter-spacing: 0.01em;
    }
    .map-popup-pv-val { color: #f1f5f9; }
    .map-popup-pv-alert {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      margin-top: 4px;
      padding: 4px 6px;
      border-radius: 6px;
      background: rgba(30, 41, 59, 0.85);
      color: #f1f5f9;
      font-size: 10.5px;
    }
    .map-popup-pv-alert.is-dry { border-left: 3px solid #fbbf24; }
    .map-popup-pv-alert.is-hot { border-left: 3px solid #fda4af; }
    .map-popup-pv-alert.is-ok { border-left: 3px solid #34d399; color: #cbd5e1; }
    .map-popup-pv-tag {
      flex-shrink: 0;
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.02em;
    }
    .map-popup-pv-tag.is-dry { background: rgba(251, 191, 36, 0.22); color: #fbbf24; }
    .map-popup-pv-tag.is-hot { background: rgba(244, 63, 94, 0.26); color: #fda4af; }
    .map-popup-pv-tag.is-ok { background: rgba(52, 211, 153, 0.2); color: #34d399; }
    .map-popup-pv-grid {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 4px;
      margin-top: 6px;
    }
    .map-popup-pv-cell {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 4px 2px;
      border-radius: 5px;
      background: rgba(30, 41, 59, 0.78);
      border: 1px solid rgba(148, 163, 184, 0.22);
      color: #f1f5f9;
      text-align: center;
    }
    .map-popup-pv-cell.is-dry { border-color: rgba(251, 191, 36, 0.55); background: rgba(251, 191, 36, 0.12); }
    .map-popup-pv-cell.is-clean { border-color: #fbbf24; background: rgba(251, 191, 36, 0.18); }
    .map-popup-pv-cell.is-hot { box-shadow: inset 0 -2px 0 #fda4af; }
    .map-popup-pv-m { font-size: 9.5px; font-weight: 700; color: #cbd5e1; }
    .map-popup-pv-s { font-size: 10px; font-weight: 700; color: #f1f5f9; }
    .map-popup-pv-b { font-size: 8.5px; font-weight: 600; color: #fbbf24; line-height: 1.15; margin-top: 1px; }
    .map-popup-pv-b.is-muted { color: #94a3b8; }
    @media (max-width: 640px) {
      .map-popup-pv-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .map-popup-pv-maint { padding: 7px 7px; font-size: 10.5px; }
    }
    .map-popup-fvt {
      margin-top: 8px;
      padding: 8px 9px;
      border-radius: 8px;
      background: rgba(15, 23, 42, 0.9);
      border: 1px solid rgba(56, 189, 248, 0.34);
      color: #f8fafc;
      font-size: 11px;
    }
    .map-popup-fvt-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 6px;
    }
    .map-popup-fvt-title {
      font-weight: 700;
      font-size: 11.5px;
      color: #f8fafc;
    }
    .map-popup-fvt-badge {
      flex-shrink: 0;
      padding: 1px 6px;
      border-radius: 999px;
      background: rgba(52, 211, 153, 0.22);
      border: 1px solid rgba(52, 211, 153, 0.48);
      color: #34d399;
      font-size: 10px;
      font-weight: 700;
    }
    .map-popup-fvt-table {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .map-popup-fvt-row {
      display: grid;
      grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 1fr);
      gap: 6px;
      align-items: center;
      padding: 2px 0;
      border-bottom: 1px solid rgba(148, 163, 184, 0.14);
      color: #cbd5e1;
      font-size: 10.5px;
    }
    .map-popup-fvt-row.is-head {
      font-weight: 700;
      font-size: 9.5px;
      color: #94a3b8;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }
    .map-popup-fvt-row b {
      color: #f8fafc;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .map-popup-fvt-row b.is-accent {
      color: #38bdf8;
    }
    .map-popup-fvt-row.is-head span:not(:first-child) {
      text-align: right;
    }
    .map-popup-fvt-capex {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-top: 6px;
      padding: 5px 7px;
      border-radius: 6px;
      background: rgba(30, 41, 59, 0.9);
      border: 1px solid rgba(148, 163, 184, 0.28);
      color: #e2e8f0;
      font-size: 10.5px;
    }
    .map-popup-fvt-capex.is-pos {
      border-color: rgba(52, 211, 153, 0.45);
    }
    .map-popup-fvt-capex.is-pos b {
      color: #34d399;
      font-size: 11.5px;
    }
    .map-popup-fvt-capex.is-neg {
      border-color: rgba(251, 113, 133, 0.5);
    }
    .map-popup-fvt-capex.is-neg b {
      color: #fda4af;
      font-size: 11.5px;
    }
    .map-popup-fvt-meta {
      margin-top: 5px;
      font-size: 9.5px;
      color: #cbd5e1;
    }
    .map-popup-fvt-link {
      margin-top: 6px;
    }
    .map-area-fvt {
      margin-top: 8px;
      padding: 8px 9px;
      border-radius: 8px;
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(56, 189, 248, 0.34);
      color: #f8fafc;
    }
    .map-area-fvt-summary {
      cursor: pointer;
      font-weight: 700;
      font-size: 11.5px;
      color: #f8fafc;
      list-style: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .map-area-fvt-summary::-webkit-details-marker { display: none; }
    .map-area-fvt-sub {
      font-size: 10px;
      font-weight: 600;
      color: #38bdf8;
    }
    .map-area-fvt-controls {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
      margin-top: 8px;
    }
    .map-area-fvt-field {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }
    .map-area-fvt-field label {
      font-size: 9.5px;
      font-weight: 600;
      color: #cbd5e1;
    }
    .map-area-fvt-field input {
      width: 100%;
      box-sizing: border-box;
      padding: 4px 6px;
      border-radius: 5px;
      border: 1px solid rgba(148, 163, 184, 0.38);
      background: #0f172a;
      color: #f8fafc;
      font-size: 11px;
      font-variant-numeric: tabular-nums;
    }
    .map-area-fvt-results {
      margin-top: 8px;
    }
    .map-area-fvt-sim-row {
      margin-top: 7px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .map-area-fvt-ref {
      font-size: 9.5px;
      color: #cbd5e1;
    }
    .map-area-fvt-sim-btn {
      display: inline-block;
      padding: 5px 9px;
      border-radius: 6px;
      background: rgba(56, 189, 248, 0.18);
      border: 1px solid rgba(56, 189, 248, 0.55);
      color: #f8fafc;
      font-size: 10.5px;
      font-weight: 700;
      text-decoration: none;
    }
    .map-area-fvt-sim-btn:hover {
      background: rgba(56, 189, 248, 0.3);
    }
    @media (max-width: 640px) {
      .map-area-fvt-controls {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .map-popup-fvt-row {
        font-size: 10px;
        gap: 4px;
      }
    }

    .map-popup-roof-rose {
      margin-top: 8px;
      background: rgba(15, 23, 42, 0.92);
      border: 1px solid rgba(56, 189, 248, 0.38);
      border-radius: 8px;
      padding: 6px 8px;
      color: #f8fafc;
    }
    .map-popup-roof-rose-summary {
      list-style: none;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 11px;
      font-weight: 700;
      color: #f8fafc;
      user-select: none;
    }
    .map-popup-roof-rose-summary::-webkit-details-marker {
      display: none;
    }
    .map-popup-roof-rose-summary-title {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
    }
    .map-popup-roof-rose-pill {
      flex-shrink: 0;
      font-size: 10px;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.2);
      border: 1px solid rgba(52, 211, 153, 0.55);
      color: #a7f3d0;
      font-variant-numeric: tabular-nums;
    }
    .map-popup-roof-rose-body {
      margin-top: 7px;
      padding-top: 7px;
      border-top: 1px solid rgba(148, 163, 184, 0.22);
    }
    .map-popup-roof-rose-ctrl {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 10.5px;
      color: #e2e8f0;
      margin-bottom: 6px;
      flex-wrap: wrap;
    }
    .map-popup-roof-rose-ctrl-inputs {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .map-popup-roof-rose-range {
      width: 86px;
      accent-color: #38bdf8;
      cursor: pointer;
    }
    .map-popup-roof-rose-num {
      width: 48px;
      padding: 2px 5px;
      border-radius: 5px;
      border: 1px solid rgba(148, 163, 184, 0.55);
      background: #0f172a;
      color: #f8fafc;
      font-size: 11px;
      font-weight: 700;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .map-popup-roof-rose-meta-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 10px;
      color: #cbd5e1;
      margin-bottom: 5px;
      flex-wrap: wrap;
    }
    .map-popup-roof-rose-alert {
      font-size: 10px;
      font-weight: 600;
      color: #fecdd3;
      background: rgba(159, 18, 57, 0.35);
      border: 1px solid rgba(251, 113, 133, 0.55);
      border-radius: 6px;
      padding: 4px 6px;
      margin-bottom: 6px;
    }
    .map-popup-roof-rose-alert.is-ok {
      color: #a7f3d0;
      background: rgba(6, 95, 70, 0.35);
      border-color: rgba(52, 211, 153, 0.5);
    }
    .map-popup-roof-rose-svg-wrap {
      display: flex;
      justify-content: center;
      margin: 4px 0 6px;
    }
    .map-popup-roof-rose-svg {
      width: 100%;
      max-width: 210px;
      height: auto;
      display: block;
    }
    .map-popup-roof-rose-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10px;
      font-variant-numeric: tabular-nums;
    }
    .map-popup-roof-rose-table th {
      text-align: left;
      font-weight: 700;
      color: #cbd5e1;
      padding: 3px 4px;
      border-bottom: 1px solid rgba(148, 163, 184, 0.3);
    }
    .map-popup-roof-rose-table td {
      padding: 3px 4px;
      color: #f1f5f9;
      border-bottom: 1px solid rgba(148, 163, 184, 0.14);
    }
    .map-popup-roof-rose-table tr.is-best td {
      background: rgba(16, 185, 129, 0.16);
      color: #ecfdf5;
      font-weight: 700;
    }
    .map-popup-roof-rose-table tr.is-high-loss td {
      background: rgba(159, 18, 57, 0.22);
      color: #ffe4e6;
    }
    .map-popup-roof-rose-status {
      white-space: nowrap;
      font-weight: 700;
    }
    .map-popup-roof-rose-status.is-best {
      color: #6ee7b7;
    }
    .map-popup-roof-rose-status.is-ok {
      color: #7dd3fc;
    }
    .map-popup-roof-rose-status.is-high-loss {
      color: #fda4af;
    }
    .map-popup-roof-rose-ref {
      margin-top: 5px;
      font-size: 9.5px;
      color: #cbd5e1;
    }
    @media (max-width: 640px) {
      .map-popup-roof-rose-summary {
        font-size: 10.5px;
      }
      .map-popup-roof-rose-table {
        font-size: 9.5px;
      }
      .map-popup-roof-rose-range {
        width: 72px;
      }
    }

    .map-popup-obstacle-shadow {
      margin-top: 8px;
      border-radius: 8px;
      border: 1px solid rgba(245, 158, 11, 0.36);
      background: #0b1220;
      color: #f8fafc;
      font-size: 11px;
    }
    .map-popup-obstacle-shadow-summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 7px 9px;
      cursor: pointer;
      list-style: none;
      font-weight: 700;
      color: #f8fafc;
      user-select: none;
    }
    .map-popup-obstacle-shadow-summary::-webkit-details-marker {
      display: none;
    }
    .map-popup-obstacle-shadow-title {
      font-size: 11px;
      line-height: 1.25;
      color: #f8fafc;
    }
    .map-popup-obstacle-shadow-pill {
      flex-shrink: 0;
      padding: 2px 7px;
      border-radius: 999px;
      background: #1e293b;
      border: 1px solid rgba(245, 158, 11, 0.48);
      color: #fde68a;
      font-size: 10px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .map-popup-obstacle-shadow-body {
      padding: 0 9px 9px;
      border-top: 1px solid rgba(148, 163, 184, 0.22);
    }
    .map-popup-obstacle-shadow-ctrls {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin: 8px 0 7px;
    }
    .map-popup-obstacle-shadow-field {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .map-popup-obstacle-shadow-field label {
      font-size: 10px;
      font-weight: 600;
      color: #cbd5e1;
    }
    .map-popup-obstacle-shadow-num,
    .map-popup-obstacle-shadow-select {
      width: 100%;
      box-sizing: border-box;
      padding: 4px 6px;
      border-radius: 6px;
      border: 1px solid rgba(148, 163, 184, 0.48);
      background: #0f172a;
      color: #f8fafc;
      font-size: 11px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .map-popup-obstacle-shadow-metrics {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      margin-bottom: 7px;
    }
    .map-popup-obstacle-shadow-card {
      padding: 6px 7px;
      border-radius: 6px;
      background: #0f172a;
      border: 1px solid rgba(148, 163, 184, 0.26);
    }
    .map-popup-obstacle-shadow-card-label {
      font-size: 9.5px;
      color: #cbd5e1;
      margin-bottom: 2px;
    }
    .map-popup-obstacle-shadow-card-val {
      font-size: 13px;
      font-weight: 700;
      color: #f8fafc;
      font-variant-numeric: tabular-nums;
    }
    .map-popup-obstacle-shadow-card-sub {
      font-size: 9.5px;
      color: #cbd5e1;
      margin-top: 1px;
      font-variant-numeric: tabular-nums;
    }
    .map-popup-obstacle-shadow-alert {
      padding: 5px 7px;
      border-radius: 6px;
      font-size: 10px;
      line-height: 1.35;
      font-weight: 600;
      margin-bottom: 6px;
      background: #3b0a18;
      border: 1px solid #fb7185;
      color: #ffe4e6;
    }
    .map-popup-obstacle-shadow-alert.is-ok {
      background: #062c22;
      border-color: #34d399;
      color: #d1fae5;
    }
    .map-popup-obstacle-shadow-alert.is-warn {
      background: #3b2307;
      border-color: #f59e0b;
      color: #fef3c7;
    }
    .map-popup-obstacle-shadow-toggle {
      width: 100%;
      padding: 6px 8px;
      border-radius: 6px;
      border: 1px solid #38bdf8;
      background: #0c2a3e;
      color: #e0f2fe;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      text-align: center;
    }
    .map-popup-obstacle-shadow-toggle:hover:not(:disabled) {
      background: #103a56;
    }
    .map-popup-obstacle-shadow-toggle.is-active {
      background: #3b0a18;
      border-color: #fb7185;
      color: #ffe4e6;
    }
    .map-popup-obstacle-shadow-toggle:disabled {
      opacity: 0.72;
      cursor: not-allowed;
      background: #1e293b;
      border-color: rgba(148, 163, 184, 0.4);
      color: #cbd5e1;
    }
    .map-popup-obstacle-shadow-ref {
      margin-top: 5px;
      font-size: 9.5px;
      color: #cbd5e1;
    }
    @media (max-width: 640px) {
      .map-popup-obstacle-shadow-summary {
        font-size: 10.5px;
      }
      .map-popup-obstacle-shadow-ctrls,
      .map-popup-obstacle-shadow-metrics {
        grid-template-columns: 1fr;
      }
    }

    .map-popup-offgrid {
      margin-top: 8px;
      border: 1px solid rgba(56, 189, 248, 0.34);
      border-radius: 8px;
      background: #0f172a;
      color: #f8fafc;
      overflow: hidden;
    }
    .map-popup-offgrid-summary {
      list-style: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 7px 9px;
      cursor: pointer;
      font-size: 11px;
      font-weight: 700;
      color: #e2e8f0;
      background: #0b1220;
      user-select: none;
    }
    .map-popup-offgrid-summary::-webkit-details-marker {
      display: none;
    }
    .map-popup-offgrid-title {
      color: #e2e8f0;
      line-height: 1.25;
    }
    .map-popup-offgrid-pill {
      flex-shrink: 0;
      padding: 2px 7px;
      border-radius: 999px;
      background: #0c2a3e;
      border: 1px solid #38bdf8;
      color: #e0f2fe;
      font-size: 10px;
      font-weight: 700;
      white-space: nowrap;
    }
    .map-popup-offgrid-body {
      padding: 8px 9px;
      border-top: 1px solid rgba(148, 163, 184, 0.22);
      font-size: 11px;
      color: #e2e8f0;
    }
    .map-popup-offgrid-empty {
      padding: 8px;
      border-radius: 6px;
      background: #0b1220;
      border: 1px solid rgba(148, 163, 184, 0.3);
      color: #cbd5e1;
      font-size: 11px;
      line-height: 1.35;
    }
    .map-popup-offgrid-controls {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
      margin-bottom: 8px;
    }
    .map-popup-offgrid-field {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }
    .map-popup-offgrid-field label {
      font-size: 10px;
      font-weight: 600;
      color: #cbd5e1;
    }
    .map-popup-offgrid-num,
    .map-popup-offgrid-select {
      width: 100%;
      box-sizing: border-box;
      padding: 4px 6px;
      border-radius: 6px;
      border: 1px solid rgba(56, 189, 248, 0.5);
      background: #0b1220;
      color: #f8fafc;
      font-size: 11px;
      font-weight: 600;
    }
    .map-popup-offgrid-num:focus-visible,
    .map-popup-offgrid-select:focus-visible,
    .map-popup-offgrid-sim-link:focus-visible {
      outline: 2px solid #38bdf8;
      outline-offset: 2px;
    }
    .map-popup-offgrid-metrics {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
      margin-bottom: 7px;
    }
    .map-popup-offgrid-card {
      padding: 6px 7px;
      border-radius: 6px;
      background: #0b1220;
      border: 1px solid rgba(148, 163, 184, 0.25);
    }
    .map-popup-offgrid-card.is-wide {
      grid-column: 1 / -1;
    }
    .map-popup-offgrid-card-label {
      font-size: 9.5px;
      color: #cbd5e1;
      margin-bottom: 2px;
    }
    .map-popup-offgrid-card-val {
      font-size: 12.5px;
      font-weight: 700;
      color: #f8fafc;
      line-height: 1.25;
    }
    .map-popup-offgrid-card-sub {
      font-size: 9.5px;
      color: #cbd5e1;
      margin-top: 2px;
      line-height: 1.25;
    }
    .map-popup-offgrid-alert {
      padding: 6px 8px;
      border-radius: 6px;
      border: 1px solid rgba(148, 163, 184, 0.35);
      font-size: 10.5px;
      font-weight: 600;
      line-height: 1.3;
      margin-bottom: 7px;
    }
    .map-popup-offgrid-alert.is-ok {
      background: #063b2a;
      border-color: #34d399;
      color: #d1fae5;
    }
    .map-popup-offgrid-alert.is-warn {
      background: #3b2307;
      border-color: #f59e0b;
      color: #fef3c7;
    }
    .map-popup-offgrid-sim-link {
      display: block;
      width: 100%;
      box-sizing: border-box;
      padding: 6px 8px;
      border-radius: 6px;
      border: 1px solid #38bdf8;
      background: #0c2a3e;
      color: #e0f2fe;
      font-size: 11px;
      font-weight: 700;
      text-align: center;
      text-decoration: none;
    }
    .map-popup-offgrid-sim-link:hover {
      background: #103a56;
      color: #f0f9ff;
    }
    .map-popup-offgrid-ref {
      margin-top: 5px;
      font-size: 9.5px;
      color: #cbd5e1;
    }
    @media (max-width: 640px) {
      .map-popup-offgrid-summary {
        font-size: 10.5px;
      }
      .map-popup-offgrid-controls,
      .map-popup-offgrid-metrics {
        grid-template-columns: 1fr;
      }
    }

  `;
  document.head.appendChild(style);
}

function injectCompareStyles() {
  if (document.getElementById('renewhub-map-compare-style')) return;
  const style = document.createElement('style');
  style.id = 'renewhub-map-compare-style';
  style.textContent = `
    .map-compare-control { margin-top: 8px; }
    .map-compare-btn {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 7px 11px; border-radius: 8px;
      border: 1px solid rgba(0, 212, 255, 0.42);
      background: rgba(7, 11, 20, 0.9); color: #eef4fb;
      font: 600 12px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer; backdrop-filter: blur(8px);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.38);
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .map-compare-btn:hover { background: rgba(15, 23, 42, 0.96); border-color: #00d4ff; color: #00d4ff; }
    .map-compare-btn.is-active {
      background: rgba(0, 212, 255, 0.18); border-color: #34d399; color: #34d399;
    }
    .map-compare-marker-a {
      display: flex; align-items: center; justify-content: center;
      width: 26px; height: 26px; border-radius: 999px;
      background: #070b14; color: #34d399;
      border: 2px solid #34d399;
      font: 700 12px/1 system-ui, -apple-system, sans-serif;
      box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.25), 0 4px 10px rgba(0, 0, 0, 0.45);
    }
    #map .map-compare-panel {
      position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%);
      z-index: 650; width: min(560px, calc(100% - 24px)); max-height: 66%;
      overflow-y: auto; border-radius: 12px;
      background: rgba(7, 11, 20, 0.95); color: #eef4fb;
      border: 1px solid rgba(0, 212, 255, 0.38);
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55);
      backdrop-filter: blur(10px);
      font: 400 12px/1.35 system-ui, -apple-system, sans-serif;
      padding: 10px 12px;
    }
    .map-compare-panel:focus-visible,
    .map-compare-table-wrap:focus-visible,
    .map-compare-btn:focus-visible,
    .map-compare-action-btn:focus-visible {
      outline: 2px solid #00d4ff;
      outline-offset: 2px;
    }
    #map .map-compare-panel.is-hidden { display: none; }
    .map-compare-sr-only {
      position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
      overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
    }
    .map-compare-banner {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
    }
    .map-compare-banner-text { color: #e2e8f0; }
    .map-compare-banner-text strong { color: #34d399; }
    .map-compare-header {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      margin-bottom: 8px; padding-bottom: 6px;
      border-bottom: 1px solid rgba(148, 163, 184, 0.2);
      flex-wrap: wrap;
    }
    .map-compare-title { font-weight: 700; font-size: 12.5px; color: #00d4ff; }
    .map-compare-actions { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
    .map-compare-action-btn {
      padding: 4px 7px; border-radius: 6px;
      border: 1px solid rgba(148, 163, 184, 0.32);
      background: rgba(15, 23, 42, 0.85); color: #e2e8f0;
      font: 600 10.5px/1.2 system-ui, -apple-system, sans-serif;
      cursor: pointer; transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
    }
    .map-compare-action-btn:hover { border-color: #00d4ff; color: #00d4ff; }
    #map .map-compare-action-btn.is-export { border-color: rgba(52, 211, 153, 0.42); color: #a7f3d0; }
    #map .map-compare-action-btn.is-export:hover { border-color: #34d399; color: #34d399; background: rgba(52, 211, 153, 0.12); }
    .map-compare-action-btn.is-close:hover { border-color: #f87171; color: #f87171; }
    .map-compare-table-wrap {
      width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch;
      border-radius: 6px;
    }
    .map-compare-table {
      width: 100%; min-width: 420px; border-collapse: collapse; table-layout: fixed;
    }
    .map-compare-table th, .map-compare-table td {
      padding: 5px 6px; border-bottom: 1px solid rgba(148, 163, 184, 0.14);
      vertical-align: middle; text-align: center;
    }
    .map-compare-table tbody tr:last-child th,
    .map-compare-table tbody tr:last-child td { border-bottom: none; }
    .map-compare-table thead th { font-weight: 700; font-size: 11.5px; color: #9fb0c7; }
    .map-compare-col-metric { width: 31%; text-align: left !important; color: #9fb0c7; font-weight: 600; font-size: 11.5px; }
    .map-compare-loc-name {
      display: block; color: #eef4fb; font-weight: 700; font-size: 11.5px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .map-compare-loc-coords { display: block; color: #94a3b8; font-size: 10px; font-weight: 400; }
    .map-compare-badge {
      display: inline-block; padding: 1px 5px; border-radius: 4px;
      font-size: 10px; font-weight: 700; margin-right: 4px;
    }
    .map-compare-badge.is-a { background: rgba(52, 211, 153, 0.18); color: #34d399; border: 1px solid rgba(52, 211, 153, 0.45); }
    .map-compare-badge.is-b { background: rgba(0, 212, 255, 0.18); color: #00d4ff; border: 1px solid rgba(0, 212, 255, 0.45); }
    .map-compare-val { font-weight: 600; color: #e2e8f0; }
    .map-compare-val.is-winner { color: #34d399; font-weight: 700; }
    .map-compare-sub { display: block; font-size: 10px; font-weight: 400; color: #94a3b8; margin-top: 1px; }
    .map-compare-unavail { color: #64748b; font-weight: 500; font-style: italic; }
    .map-compare-soiling {
      display: inline-block; margin-left: 4px; padding: 1px 5px; border-radius: 4px;
      font-size: 9.5px; font-weight: 700; vertical-align: middle;
    }
    .map-compare-soiling.is-low { background: rgba(52, 211, 153, 0.18); color: #34d399; }
    .map-compare-soiling.is-mid { background: rgba(251, 191, 36, 0.18); color: #fbbf24; }
    .map-compare-soiling.is-high { background: rgba(248, 113, 113, 0.2); color: #fca5a5; }
    .map-compare-delta {
      display: inline-block; margin-left: 4px; padding: 1px 4px; border-radius: 4px;
      font-size: 10px; font-weight: 700;
      background: rgba(148, 163, 184, 0.16); color: #cbd5e1;
    }
    .map-compare-delta.is-pos { background: rgba(52, 211, 153, 0.18); color: #34d399; }
    .map-compare-delta.is-neg { background: rgba(248, 113, 113, 0.18); color: #fca5a5; }
    @media (max-width: 640px) {
      .map-compare-btn span { font-size: 11px; }
      #map .map-compare-panel { bottom: 8px; padding: 8px 9px; font-size: 11px; width: calc(100% - 14px); }
      .map-compare-table th, .map-compare-table td { padding: 4px 4px; }
      .map-compare-action-btn { font-size: 10px; padding: 3px 6px; }
      .map-area-io-actions { gap: 4px; }
      .map-area-io-btn { font-size: 11px; padding: 5px 7px; min-height: 32px; }
    }
  `;
  document.head.appendChild(style);
}

function createCompareAMarkerIcon() {
  return L.divIcon({
    className: 'map-compare-marker-a-wrapper',
    html: '<div class="map-compare-marker-a" title="Local A (referência)">A</div>',
    iconSize: [26, 26],
    iconAnchor: [13, 13]
  });
}

function captureCurrentLocationSnapshot() {
  if (currentLat === null || currentLon === null) return null;
  const ghiAnnual = currentMetrics.climatologyGhi !== null
    ? currentMetrics.climatologyGhi
    : currentMetrics.ghi;
  const ws50m = currentMetrics.ws50m !== null
    ? currentMetrics.ws50m
    : currentMetrics.wind;
  const solarPotential = currentMetrics.solarPotential !== null
    ? currentMetrics.solarPotential
    : (ghiAnnual !== null ? Math.round(ghiAnnual * 365 * 0.85) : null);

  return {
    lat: currentLat,
    lon: currentLon,
    label: currentLocationLabel || `${currentLat.toFixed(4)}, ${currentLon.toFixed(4)}`,
    ghiAnnual,
    ws50m,
    windDir50m: currentMetrics.windDir50m,
    windDir50mCardinal: currentMetrics.windDir50mCardinal,
    clearnessIndex: currentMetrics.clearnessIndex,
    tempAnnual: currentMetrics.tempAnnual,
    dustAvg24h: currentMetrics.dustAvg24h,
    dustMax24h: currentMetrics.dustMax24h,
    aodAvg24h: currentMetrics.aodAvg24h,
    aodMax24h: currentMetrics.aodMax24h,
    soilingRisk: currentMetrics.soilingRisk,
    score: currentMetrics.score,
    solarPotential
  };
}

function setCompareAMarker(loc) {
  if (compareState.markerA && map) {
    map.removeLayer(compareState.markerA);
    compareState.markerA = null;
  }
  if (!loc || !map) return;
  compareState.markerA = L.marker([loc.lat, loc.lon], {
    icon: createCompareAMarkerIcon(),
    interactive: true,
    zIndexOffset: 500
  }).addTo(map).bindTooltip(`Local A: ${escapeHtml(loc.label)}`, { direction: 'top', offset: [0, -12] });
}

function updateCompareButtonState() {
  if (!compareState.controlBtn) return;
  compareState.controlBtn.classList.toggle('is-active', compareState.active);
  compareState.controlBtn.setAttribute('aria-pressed', compareState.active ? 'true' : 'false');
}

function clearCompareMode() {
  compareState.active = false;
  compareState.waitingForA = false;
  compareState.waitingForB = false;
  compareState.locationA = null;
  compareState.locationB = null;
  setCompareAMarker(null);
  updateCompareButtonState();
  if (compareState.panelEl) {
    compareState.panelEl.classList.add('is-hidden');
    compareState.panelEl.innerHTML = '';
  }
}

function pinCurrentAsLocationA() {
  const snap = captureCurrentLocationSnapshot();
  if (!snap) {
    compareState.active = true;
    compareState.waitingForA = true;
    compareState.waitingForB = false;
    compareState.locationA = null;
    compareState.locationB = null;
    setCompareAMarker(null);
    updateCompareButtonState();
    renderComparePanel();
    return;
  }
  compareState.active = true;
  compareState.waitingForA = false;
  compareState.waitingForB = true;
  compareState.locationA = snap;
  compareState.locationB = null;
  setCompareAMarker(snap);
  updateCompareButtonState();
  renderComparePanel();
}

function toggleCompareMode() {
  if (compareState.active) {
    clearCompareMode();
    return;
  }
  if (areaMeasureState.active) {
    exitAreaMeasureMode();
  }
  if (distanceMeasureState.active) {
    exitDistanceMeasureMode();
  }
  if (savedLocationsState.open) {
    closeSavedLocationsPanel();
  }
  if (siteRankingState.open) {
    closeSiteRankingPanel();
  }
  pinCurrentAsLocationA();
}

function handleCompareLocationLoaded() {
  if (!compareState.active) return;
  const snap = captureCurrentLocationSnapshot();
  if (!snap) return;

  if (compareState.waitingForA) {
    compareState.locationA = snap;
    compareState.locationB = null;
    compareState.waitingForA = false;
    compareState.waitingForB = true;
    setCompareAMarker(snap);
    renderComparePanel();
    return;
  }

  if (
    compareState.waitingForB &&
    compareState.locationA &&
    Math.abs(compareState.locationA.lat - snap.lat) < 0.0001 &&
    Math.abs(compareState.locationA.lon - snap.lon) < 0.0001
  ) {
    // Atualiza métricas do Local A caso tenha sido fixado antes do término do carregamento
    compareState.locationA = snap;
    renderComparePanel();
    return;
  }

  compareState.locationB = snap;
  compareState.waitingForB = false;
  renderComparePanel();
}

function formatCompareMetric(value, unit, digits = 2) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const formatted = digits === 0 ? Math.round(value).toLocaleString('pt-BR') : value.toFixed(digits);
  return unit ? `${formatted} ${unit}` : formatted;
}

function compareWinnerSide(valA, valB, { lowerIsBetter = false } = {}) {
  const okA = typeof valA === 'number' && Number.isFinite(valA);
  const okB = typeof valB === 'number' && Number.isFinite(valB);
  if (!okA || !okB || valA === valB) return null;
  if (lowerIsBetter) {
    return valA < valB ? 'A' : 'B';
  }
  return valA > valB ? 'A' : 'B';
}

function formatDeltaPercent(valA, valB) {
  if (typeof valA !== 'number' || typeof valB !== 'number' || !Number.isFinite(valA) || !Number.isFinite(valB) || valA <= 0) {
    return '';
  }
  const pct = ((valB - valA) / valA) * 100;
  const sign = pct > 0 ? '+' : '';
  const cls = pct > 0.05 ? 'is-pos' : (pct < -0.05 ? 'is-neg' : '');
  return `<span class="map-compare-delta ${cls}" title="Diferença do Local B em relação ao Local A">${sign}${pct.toFixed(1)}%</span>`;
}

function formatCompareWindCell(loc) {
  if (typeof loc.ws50m !== 'number' || !Number.isFinite(loc.ws50m)) {
    return '<span class="map-compare-unavail">Indisponível</span>';
  }
  const speed = `${loc.ws50m.toFixed(2)} m/s`;
  const dir = typeof loc.windDir50m === 'number' && Number.isFinite(loc.windDir50m)
    ? `<span class="map-compare-sub">${Math.round(loc.windDir50m)}° ${escapeHtml(loc.windDir50mCardinal || '')}</span>`
    : '';
  return `${speed}${dir}`;
}

function formatCompareSoilingCell(loc) {
  const hasDust = typeof loc.dustAvg24h === 'number' && Number.isFinite(loc.dustAvg24h);
  const hasAod = typeof loc.aodAvg24h === 'number' && Number.isFinite(loc.aodAvg24h);
  if (!hasDust && !hasAod) {
    return '<span class="map-compare-unavail">Indisponível</span>';
  }
  const dustMain = hasDust ? `${loc.dustAvg24h.toFixed(1)} µg/m³` : '—';
  const riskClass = loc.soilingRisk === 'Alto' ? 'is-high' : (loc.soilingRisk === 'Moderado' ? 'is-mid' : 'is-low');
  const riskBadge = loc.soilingRisk
    ? `<span class="map-compare-soiling ${riskClass}">${escapeHtml(loc.soilingRisk)}</span>`
    : '';
  const subParts = [];
  if (typeof loc.dustMax24h === 'number' && Number.isFinite(loc.dustMax24h)) {
    subParts.push(`pico ${loc.dustMax24h.toFixed(1)}`);
  }
  if (hasAod) {
    subParts.push(`AOD ${loc.aodAvg24h.toFixed(2)}`);
  }
  const subLine = subParts.length ? `<span class="map-compare-sub">${subParts.join(' • ')}</span>` : '';
  return `${dustMain}${riskBadge}${subLine}`;
}

function renderComparePanel() {
  const panel = compareState.panelEl;
  if (!panel) return;
  if (!compareState.active) {
    panel.classList.add('is-hidden');
    panel.innerHTML = '';
    return;
  }

  panel.classList.remove('is-hidden');

  if (compareState.waitingForA) {
    panel.innerHTML = `
      <div class="map-compare-banner">
        <div class="map-compare-banner-text"><strong>Comparar 2 locais:</strong> clique primeiro no mapa ou busque um local para definir o <strong>Local A</strong>.</div>
        <button type="button" class="map-compare-action-btn is-close" data-compare-action="close">Fechar</button>
      </div>
    `;
    return;
  }

  if (compareState.waitingForB || !compareState.locationB) {
    const labelA = escapeHtml(compareState.locationA ? compareState.locationA.label : 'Local A');
    panel.innerHTML = `
      <div class="map-compare-banner">
        <div class="map-compare-banner-text"><strong>Local A fixado</strong> (${labelA}) — clique no mapa ou busque o <strong>Local B</strong>.</div>
        <button type="button" class="map-compare-action-btn is-close" data-compare-action="close">Fechar</button>
      </div>
    `;
    return;
  }

  const a = compareState.locationA;
  const b = compareState.locationB;
  const winGhi = compareWinnerSide(a.ghiAnnual, b.ghiAnnual);
  const winPot = compareWinnerSide(a.solarPotential, b.solarPotential);
  const winKt = compareWinnerSide(a.clearnessIndex, b.clearnessIndex);
  const winWind = compareWinnerSide(a.ws50m, b.ws50m);
  const winDust = compareWinnerSide(a.dustAvg24h, b.dustAvg24h, { lowerIsBetter: true });
  const winScore = compareWinnerSide(a.score, b.score);
  const potDelta = formatDeltaPercent(a.solarPotential, b.solarPotential);

  panel.innerHTML = `
    <div class="map-compare-header">
      <div class="map-compare-title">Comparação Pin A vs Pin B</div>
      <div class="map-compare-actions">
        <button type="button" class="map-compare-action-btn is-export" data-compare-action="export-geojson" title="Baixar comparativo em formato GeoJSON">Exportar GeoJSON</button>
        <button type="button" class="map-compare-action-btn is-export" data-compare-action="export-csv" title="Baixar comparativo em formato CSV">Exportar CSV</button>
        <button type="button" class="map-compare-action-btn" data-compare-action="swap" title="Inverter Local A e Local B">Inverter A/B</button>
        <button type="button" class="map-compare-action-btn" data-compare-action="new-a" title="Fixar o Local B atual como novo Local A">Novo Local A</button>
        <button type="button" class="map-compare-action-btn is-close" data-compare-action="close">Fechar</button>
      </div>
    </div>
    <div class="map-compare-table-wrap" tabindex="0" role="region" aria-label="Tabela comparativa de métricas entre Local A e Local B">
      <table class="map-compare-table">
        <caption class="map-compare-sr-only">Comparação de métricas renováveis e qualidade do ar entre Pin A e Pin B</caption>
        <thead>
          <tr>
            <th scope="col" class="map-compare-col-metric">Métrica</th>
            <th scope="col">
              <span class="map-compare-loc-name" title="${escapeHtml(a.label)}"><span class="map-compare-badge is-a">A</span>${escapeHtml(a.label)}</span>
              <span class="map-compare-loc-coords">${a.lat.toFixed(3)}, ${a.lon.toFixed(3)}</span>
            </th>
            <th scope="col">
              <span class="map-compare-loc-name" title="${escapeHtml(b.label)}"><span class="map-compare-badge is-b">B</span>${escapeHtml(b.label)}</span>
              <span class="map-compare-loc-coords">${b.lat.toFixed(3)}, ${b.lon.toFixed(3)}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" class="map-compare-col-metric">GHI anual</th>
            <td class="map-compare-val ${winGhi === 'A' ? 'is-winner' : ''}">${formatCompareMetric(a.ghiAnnual, 'kWh/m²/dia', 2)}</td>
            <td class="map-compare-val ${winGhi === 'B' ? 'is-winner' : ''}">${formatCompareMetric(b.ghiAnnual, 'kWh/m²/dia', 2)}</td>
          </tr>
          <tr>
            <th scope="row" class="map-compare-col-metric">Potencial solar</th>
            <td class="map-compare-val ${winPot === 'A' ? 'is-winner' : ''}">${formatCompareMetric(a.solarPotential, 'kWh/kWp/ano', 0)}</td>
            <td class="map-compare-val ${winPot === 'B' ? 'is-winner' : ''}">${formatCompareMetric(b.solarPotential, 'kWh/kWp/ano', 0)}${potDelta}</td>
          </tr>
          <tr>
            <th scope="row" class="map-compare-col-metric">Claridade (KT)</th>
            <td class="map-compare-val ${winKt === 'A' ? 'is-winner' : ''}">${a.clearnessIndex !== null && a.clearnessIndex !== undefined ? formatCompareMetric(a.clearnessIndex, '', 2) : '<span class="map-compare-unavail">Indisponível</span>'}</td>
            <td class="map-compare-val ${winKt === 'B' ? 'is-winner' : ''}">${b.clearnessIndex !== null && b.clearnessIndex !== undefined ? formatCompareMetric(b.clearnessIndex, '', 2) : '<span class="map-compare-unavail">Indisponível</span>'}</td>
          </tr>
          <tr>
            <th scope="row" class="map-compare-col-metric">Temp. média (T2M)</th>
            <td class="map-compare-val">${a.tempAnnual !== null && a.tempAnnual !== undefined ? formatCompareMetric(a.tempAnnual, '°C', 1) : '<span class="map-compare-unavail">Indisponível</span>'}</td>
            <td class="map-compare-val">${b.tempAnnual !== null && b.tempAnnual !== undefined ? formatCompareMetric(b.tempAnnual, '°C', 1) : '<span class="map-compare-unavail">Indisponível</span>'}</td>
          </tr>
          <tr>
            <th scope="row" class="map-compare-col-metric">Vento 50 m</th>
            <td class="map-compare-val ${winWind === 'A' ? 'is-winner' : ''}">${formatCompareWindCell(a)}</td>
            <td class="map-compare-val ${winWind === 'B' ? 'is-winner' : ''}">${formatCompareWindCell(b)}</td>
          </tr>
          <tr>
            <th scope="row" class="map-compare-col-metric">Poeira &amp; AOD</th>
            <td class="map-compare-val ${winDust === 'A' ? 'is-winner' : ''}">${formatCompareSoilingCell(a)}</td>
            <td class="map-compare-val ${winDust === 'B' ? 'is-winner' : ''}">${formatCompareSoilingCell(b)}</td>
          </tr>
          <tr>
            <th scope="row" class="map-compare-col-metric">Score</th>
            <td class="map-compare-val ${winScore === 'A' ? 'is-winner' : ''}">${formatCompareMetric(a.score, '/ 100', 0)}</td>
            <td class="map-compare-val ${winScore === 'B' ? 'is-winner' : ''}">${formatCompareMetric(b.score, '/ 100', 0)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

function triggerFileDownload(content, mimeType, filename) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildCompareGeoJson(a, b) {
  const exportedAt = new Date().toISOString();
  const potDeltaPct = (typeof a.solarPotential === 'number' && typeof b.solarPotential === 'number' && a.solarPotential > 0)
    ? parseFloat((((b.solarPotential - a.solarPotential) / a.solarPotential) * 100).toFixed(2))
    : null;

  const makeFeature = (pin, loc) => ({
    type: 'Feature',
    id: `pin-${pin.toLowerCase()}`,
    geometry: {
      type: 'Point',
      coordinates: [Number(loc.lon), Number(loc.lat)]
    },
    properties: {
      pin,
      label: loc.label,
      latitude: Number(loc.lat),
      longitude: Number(loc.lon),
      ghiAnnualKwhM2Day: loc.ghiAnnual ?? null,
      solarPotentialKwhKwpYear: loc.solarPotential ?? null,
      clearnessIndexKt: loc.clearnessIndex ?? null,
      temperatureAnnualC: loc.tempAnnual ?? null,
      windSpeed50mMs: loc.ws50m ?? null,
      windDirection50mDeg: loc.windDir50m ?? null,
      windDirection50mCardinal: loc.windDir50mCardinal ?? null,
      dustAvg24hUgM3: loc.dustAvg24h ?? null,
      dustMax24hUgM3: loc.dustMax24h ?? null,
      aodAvg24h: loc.aodAvg24h ?? null,
      aodMax24h: loc.aodMax24h ?? null,
      soilingRisk: loc.soilingRisk ?? null,
      score: loc.score ?? null
    }
  });

  return {
    type: 'FeatureCollection',
    metadata: {
      source: 'RenewHub',
      exportedAt,
      comparison: {
        solarPotentialDeltaPctBvsA: potDeltaPct
      }
    },
    features: [makeFeature('A', a), makeFeature('B', b)]
  };
}

function exportCompareGeoJson() {
  if (!compareState.locationA || !compareState.locationB) return;
  const geojson = buildCompareGeoJson(compareState.locationA, compareState.locationB);
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerFileDownload(
    JSON.stringify(geojson, null, 2),
    'application/geo+json;charset=utf-8',
    `renewhub-comparativo_${dateStamp}.geojson`
  );
}

function buildCompareCsvContent(a, b) {
  const exportedAt = new Date().toISOString();
  const fmtNum = (v, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : 'Indisponível');
  const fmtDir = (loc) => (typeof loc.windDir50m === 'number' && Number.isFinite(loc.windDir50m)
    ? `${Math.round(loc.windDir50m)}° ${loc.windDir50mCardinal || ''}`.trim()
    : 'Indisponível');
  const potDeltaPct = (typeof a.solarPotential === 'number' && typeof b.solarPotential === 'number' && a.solarPotential > 0)
    ? `${(((b.solarPotential - a.solarPotential) / a.solarPotential) * 100).toFixed(1)}%`
    : 'N/D';

  const rows = [
    ['Métrica', 'Pin A', 'Pin B', 'Unidade'],
    ['Data da Exportação (UTC)', exportedAt, exportedAt, 'ISO 8601'],
    ['Local', a.label, b.label, ''],
    ['Latitude', fmtNum(a.lat, 6), fmtNum(b.lat, 6), 'graus'],
    ['Longitude', fmtNum(a.lon, 6), fmtNum(b.lon, 6), 'graus'],
    ['GHI anual (ALLSKY_SFC_SW_DWN)', fmtNum(a.ghiAnnual, 2), fmtNum(b.ghiAnnual, 2), 'kWh/m²/dia'],
    ['Potencial solar estimado', fmtNum(a.solarPotential, 0), fmtNum(b.solarPotential, 0), 'kWh/kWp/ano'],
    ['Diferença Potencial Solar (B vs A)', '—', potDeltaPct, '%'],
    ['Índice de claridade (ALLSKY_KT)', fmtNum(a.clearnessIndex, 2), fmtNum(b.clearnessIndex, 2), 'adimensional'],
    ['Temperatura média anual (T2M)', fmtNum(a.tempAnnual, 1), fmtNum(b.tempAnnual, 1), '°C'],
    ['Vento 50 m (WS50M)', fmtNum(a.ws50m, 2), fmtNum(b.ws50m, 2), 'm/s'],
    ['Direção vento 50 m (WD50M)', fmtDir(a), fmtDir(b), 'graus / cardeal'],
    ['Poeira média 24h (dust)', fmtNum(a.dustAvg24h, 1), fmtNum(b.dustAvg24h, 1), 'µg/m³'],
    ['Poeira pico 24h (dust)', fmtNum(a.dustMax24h, 1), fmtNum(b.dustMax24h, 1), 'µg/m³'],
    ['AOD médio 24h (aerosol_optical_depth)', fmtNum(a.aodAvg24h, 2), fmtNum(b.aodAvg24h, 2), 'adimensional'],
    ['AOD pico 24h (aerosol_optical_depth)', fmtNum(a.aodMax24h, 2), fmtNum(b.aodMax24h, 2), 'adimensional'],
    ['Risco de sujidade (soiling)', a.soilingRisk || 'Indisponível', b.soilingRisk || 'Indisponível', 'classe'],
    ['Score de adequação', fmtNum(a.score, 0), fmtNum(b.score, 0), '/ 100']
  ];

  return rows.map((row) => row.map(escapeCsvField).join(',')).join('\r\n');
}

function exportCompareCsv() {
  if (!compareState.locationA || !compareState.locationB) return;
  const csvContent = buildCompareCsvContent(compareState.locationA, compareState.locationB);
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerFileDownload(
    '\uFEFF' + csvContent,
    'text/csv;charset=utf-8;',
    `renewhub-comparativo_${dateStamp}.csv`
  );
}

function handleComparePanelKeydown(ev) {
  if (ev.key === 'Escape' && compareState.active) {
    ev.preventDefault();
    clearCompareMode();
    if (compareState.controlBtn) compareState.controlBtn.focus();
  }
}

function handleComparePanelClick(ev) {
  const btn = ev.target && ev.target.closest ? ev.target.closest('[data-compare-action]') : null;
  if (!btn) return;
  const action = btn.getAttribute('data-compare-action');
  if (action === 'close') {
    clearCompareMode();
    if (compareState.controlBtn) compareState.controlBtn.focus();
  } else if (action === 'export-geojson') {
    exportCompareGeoJson();
  } else if (action === 'export-csv') {
    exportCompareCsv();
  } else if (action === 'swap' && compareState.locationA && compareState.locationB) {
    const prevA = compareState.locationA;
    compareState.locationA = compareState.locationB;
    compareState.locationB = prevA;
    setCompareAMarker(compareState.locationA);
    renderComparePanel();
  } else if (action === 'new-a') {
    pinCurrentAsLocationA();
  }
}


function normalizeLon180(lon) {
  const num = Number(lon);
  if (!Number.isFinite(num)) return 0;
  return ((((num + 180) % 360) + 360) % 360) - 180;
}

function computeGeodesicPolygonAreaM2(points) {
  if (!Array.isArray(points) || points.length < 3) return 0;
  const RAD = Math.PI / 180;
  const n = points.length;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const lat1 = p1.lat * RAD;
    const lat2 = p2.lat * RAD;
    const lon1 = normalizeLon180(p1.lon) * RAD;
    const lon2 = normalizeLon180(p2.lon) * RAD;
    let dLon = lon2 - lon1;
    if (dLon > Math.PI) dLon -= 2 * Math.PI;
    if (dLon < -Math.PI) dLon += 2 * Math.PI;
    sum += dLon * (2 + Math.sin(lat1) + Math.sin(lat2));
  }
  const area = Math.abs((sum * WGS84_RADIUS_M * WGS84_RADIUS_M) / 2);
  return Number.isFinite(area) ? area : 0;
}

function sanitizeSimulatorKwp(rawKwp) {
  const num = Number(rawKwp);
  if (!Number.isFinite(num) || num <= 0) return null;
  const clamped = Math.min(AREA_KWP_MAX, Math.max(AREA_KWP_MIN, num));
  return clamped.toFixed(2);
}

function computePolygonCentroid(points) {
  if (!Array.isArray(points) || points.length === 0) return null;
  let latSum = 0;
  let lonSum = 0;
  let sinSum = 0;
  let cosSum = 0;
  let validCount = 0;
  for (const p of points) {
    if (p && Number.isFinite(p.lat) && Number.isFinite(p.lon)) {
      const lonNorm = normalizeLon180(p.lon);
      const rad = (lonNorm * Math.PI) / 180;
      latSum += p.lat;
      lonSum += lonNorm;
      sinSum += Math.sin(rad);
      cosSum += Math.cos(rad);
      validCount += 1;
    }
  }
  if (validCount === 0) return null;
  const lonAvg = (Math.abs(sinSum) < 1e-12 && Math.abs(cosSum) < 1e-12)
    ? (lonSum / validCount)
    : ((Math.atan2(sinSum, cosSum) * 180) / Math.PI);
  return {
    lat: clampNumber(latSum / validCount, -90, 90),
    lon: clampNumber(normalizeLon180(lonAvg), -180, 180)
  };
}

function buildSimulatorKwpUrl(rawKwp, rawModules = null, points = null, customLoc = '') {
  const safeKwp = sanitizeSimulatorKwp(rawKwp);
  if (!safeKwp) return null;
  const derivedModules = Number.isFinite(Number(rawModules)) && Number(rawModules) > 0
    ? Math.round(Number(rawModules))
    : Math.max(1, Math.round((Number(safeKwp) * 1000) / AREA_MODULE_WP));
  const clampedModules = Math.min(AREA_SIMULATOR_PQTY_MAX, Math.max(AREA_SIMULATOR_PQTY_MIN, derivedModules));
  const parts = [
    `panel=${encodeURIComponent(AREA_SIMULATOR_PANEL_ID)}`,
    `pqty=${encodeURIComponent(String(clampedModules))}`,
    `kwp=${encodeURIComponent(safeKwp)}`
  ];
  const centroid = computePolygonCentroid(points);
  const linkLat = centroid ? centroid.lat : currentLat;
  const linkLon = centroid ? centroid.lon : currentLon;
  if (typeof linkLat === 'number' && Number.isFinite(linkLat) && typeof linkLon === 'number' && Number.isFinite(linkLon)) {
    parts.push(`lat=${encodeURIComponent(clampNumber(linkLat, -90, 90).toFixed(4))}`);
    parts.push(`lon=${encodeURIComponent(clampNumber(normalizeLon180(linkLon), -180, 180).toFixed(4))}`);
  }
  const locSource = (typeof customLoc === 'string' && customLoc.trim())
    ? customLoc
    : (typeof currentLocationLabel === 'string' ? currentLocationLabel : '');
  const cleanLoc = locSource.trim().slice(0, 100);
  if (cleanLoc) {
    parts.push(`loc=${encodeURIComponent(cleanLoc)}`);
  }
  return `simulador.html?${parts.join('&')}`;
}

function computePolygonPerimeterM(points) {
  if (!Array.isArray(points) || points.length < 2) return 0;
  const valid = [];
  for (const p of points) {
    if (p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon))) {
      valid.push({ lat: Number(p.lat), lon: Number(p.lon) });
    }
  }
  const n = valid.length;
  if (n < 2) return 0;
  if (n === 2) {
    const d = haversineDistanceM(valid[0].lat, valid[0].lon, valid[1].lat, valid[1].lon);
    return Number.isFinite(d) && d >= 0 ? d : 0;
  }
  let total = 0;
  for (let i = 0; i < n; i++) {
    const p1 = valid[i];
    const p2 = valid[(i + 1) % n];
    const seg = haversineDistanceM(p1.lat, p1.lon, p2.lat, p2.lon);
    if (Number.isFinite(seg) && seg >= 0) {
      total += seg;
    }
  }
  return Number.isFinite(total) && total >= 0 ? total : 0;
}

function computeAreaPvEstimate(points, profileId, customLoc = '') {
  const profile = AREA_GCR_PROFILES[profileId] || AREA_GCR_PROFILES.roof;
  const totalAreaM2 = computeGeodesicPolygonAreaM2(points);
  const perimeterM = computePolygonPerimeterM(points);
  const usableAreaM2 = totalAreaM2 * profile.gcr;
  const modules = Math.floor(usableAreaM2 / AREA_MODULE_AREA_M2);
  const kwp = (modules * AREA_MODULE_WP) / 1000;
  return {
    profile,
    totalAreaM2,
    perimeterM,
    usableAreaM2,
    modules,
    kwp,
    simulatorKwp: sanitizeSimulatorKwp(kwp),
    simulatorUrl: modules >= 1 ? buildSimulatorKwpUrl(kwp, modules, points, customLoc) : null
  };
}

function convertReservoirAreaToM2(rawValue, unit = 'm2') {
  if (rawValue === null || rawValue === undefined || rawValue === '') return null;
  const num = Number(typeof rawValue === 'string' ? rawValue.replace(',', '.').trim() : rawValue);
  if (!Number.isFinite(num) || num <= 0) return null;
  const factor = unit === 'ha' ? 10000 : 1;
  const m2 = num * factor;
  return Number.isFinite(m2) && m2 > 0 ? m2 : null;
}

function parseFvtFiniteNumber(raw, fallback) {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'string') {
    const trimmed = raw.trim().replace(',', '.');
    if (trimmed === '') return fallback;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : fallback;
  }
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : fallback;
  }
  return fallback;
}

function buildFixedVsTrackerSimulatorUrl(rawKwp, mode = 'tracker', points = null, customLoc = '') {
  const safeKwp = sanitizeSimulatorKwp(rawKwp);
  if (!safeKwp) return null;
  const safeMode = mode === 'fixed' ? 'fixed' : 'tracker';
  const parts = [
    `kwp=${encodeURIComponent(safeKwp)}`,
    `mode=${safeMode}`
  ];
  const centroid = computePolygonCentroid(points);
  const linkLat = centroid ? centroid.lat : currentLat;
  const linkLon = centroid ? centroid.lon : currentLon;
  if (typeof linkLat === 'number' && Number.isFinite(linkLat) && typeof linkLon === 'number' && Number.isFinite(linkLon)) {
    parts.push(`lat=${encodeURIComponent(clampNumber(linkLat, -90, 90).toFixed(4))}`);
    parts.push(`lon=${encodeURIComponent(clampNumber(normalizeLon180(linkLon), -180, 180).toFixed(4))}`);
  }
  const locSource = (typeof customLoc === 'string' && customLoc.trim())
    ? customLoc
    : (typeof currentLocationLabel === 'string' ? currentLocationLabel : '');
  const cleanLoc = locSource.trim().slice(0, 100);
  if (cleanLoc) {
    parts.push(`loc=${encodeURIComponent(cleanLoc)}`);
  }
  return `simulador.html?${parts.join('&')}`;
}

function computeFixedVsTrackerComparison(params = {}) {
  const input = (params && typeof params === 'object') ? params : {};

  const lat = parseFvtFiniteNumber(input.lat, NaN);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { available: false, reason: 'invalid_lat', referenceLabel: FVT_REFERENCE_LABEL };
  }

  const ghiKwhM2Day = parseFvtFiniteNumber(input.ghiKwhM2Day, NaN);
  if (!Number.isFinite(ghiKwhM2Day) || ghiKwhM2Day <= 0) {
    return { available: false, reason: 'invalid_ghi', referenceLabel: FVT_REFERENCE_LABEL };
  }

  const rawAreaM2 = parseFvtFiniteNumber(input.areaM2, NaN);
  const hasArea = Number.isFinite(rawAreaM2) && rawAreaM2 > 0;
  const areaM2 = hasArea ? rawAreaM2 : null;
  const areaHa = hasArea ? rawAreaM2 / 10000 : null;

  const gcrFixed = clampNumber(
    parseFvtFiniteNumber(input.gcrFixed, FVT_GCR_FIXED_DEFAULT),
    FVT_GCR_MIN,
    FVT_GCR_MAX
  );
  const gcrTracker = clampNumber(
    parseFvtFiniteNumber(input.gcrTracker, FVT_GCR_TRACKER_DEFAULT),
    FVT_GCR_MIN,
    FVT_GCR_MAX
  );
  const omDeltaPctCapexYear = clampNumber(
    parseFvtFiniteNumber(input.omDeltaPctCapexYear, FVT_OM_DELTA_DEFAULT_PCT),
    FVT_OM_DELTA_MIN_PCT,
    FVT_OM_DELTA_MAX_PCT
  );

  const absLat = Math.abs(lat);
  const fixedTransposition = clampNumber(1 + 0.0022 * Math.min(absLat, 45), 1.0, 1.12);
  const specificYieldFixed = ghiKwhM2Day * 365 * fixedTransposition * FVT_PERFORMANCE_RATIO;

  // Ganho HSAT sobre Fixo (referência NREL PVWatts / PVLIB) com penalização de backtracking para GCR > 0,35
  const rawGainPct = 23.5 - 0.16 * Math.min(absLat, 60) - Math.max(0, gcrTracker - 0.35) * 18;
  const trackerGainPct = clampNumber(rawGainPct, FVT_TRACKER_GAIN_MIN_PCT, FVT_TRACKER_GAIN_MAX_PCT);
  const specificYieldTracker = specificYieldFixed * (1 + trackerGainPct / 100);

  // Densidade de potência (MWp/ha) = (10.000 m²/ha * GCR * 0,21 kWp/m²) / 1.000
  const densityFixedMwpHa = (10000 * gcrFixed * FVT_MODULE_DENSITY_KWP_M2) / 1000;
  const densityTrackerMwpHa = (10000 * gcrTracker * FVT_MODULE_DENSITY_KWP_M2) / 1000;

  let kwpFixed = null;
  let annualMwhFixed = null;
  let kwpTracker = null;
  let annualMwhTracker = null;
  let annualMwhDelta = null;
  let annualMwhDeltaPct = null;

  if (hasArea && areaHa !== null) {
    kwpFixed = areaHa * densityFixedMwpHa * 1000;
    annualMwhFixed = (kwpFixed * specificYieldFixed) / 1000;
    kwpTracker = areaHa * densityTrackerMwpHa * 1000;
    annualMwhTracker = (kwpTracker * specificYieldTracker) / 1000;
    annualMwhDelta = annualMwhTracker - annualMwhFixed;
    annualMwhDeltaPct = annualMwhFixed > 0 ? (annualMwhDelta / annualMwhFixed) * 100 : null;
  }

  // Sobrepreço máximo de CAPEX (%) para LCOE equivalente considerando delta de O&M anual do tracker
  const fixedAnnualCharge = FVT_CRF + FVT_BASE_OM_RATE;
  const trackerAnnualCharge = FVT_CRF + FVT_BASE_OM_RATE + (omDeltaPctCapexYear / 100);
  let maxCapexPremiumPct = null;
  if (
    Number.isFinite(specificYieldFixed) &&
    specificYieldFixed > 0 &&
    Number.isFinite(specificYieldTracker) &&
    specificYieldTracker > 0 &&
    Number.isFinite(fixedAnnualCharge) &&
    fixedAnnualCharge > 0 &&
    Number.isFinite(trackerAnnualCharge) &&
    trackerAnnualCharge > 0
  ) {
    const capexRatio = (specificYieldTracker / specificYieldFixed) * (fixedAnnualCharge / trackerAnnualCharge);
    if (Number.isFinite(capexRatio)) {
      maxCapexPremiumPct = (capexRatio - 1) * 100;
    }
  }

  const kwpRefTracker = (kwpTracker !== null && kwpTracker > 0) ? kwpTracker : 100;
  const kwpRefFixed = (kwpFixed !== null && kwpFixed > 0) ? kwpFixed : 100;
  const simulatorKwpTracker = sanitizeSimulatorKwp(kwpRefTracker);
  const simulatorKwpFixed = sanitizeSimulatorKwp(kwpRefFixed);
  const simulatorUrlTracker = buildFixedVsTrackerSimulatorUrl(
    kwpRefTracker,
    'tracker',
    Array.isArray(input.points) ? input.points : null,
    typeof input.locationLabel === 'string' ? input.locationLabel : ''
  );
  const simulatorUrlFixed = buildFixedVsTrackerSimulatorUrl(
    kwpRefFixed,
    'fixed',
    Array.isArray(input.points) ? input.points : null,
    typeof input.locationLabel === 'string' ? input.locationLabel : ''
  );

  return {
    available: true,
    hasArea,
    lat: Number(lat.toFixed(4)),
    ghiKwhM2Day: Number(ghiKwhM2Day.toFixed(2)),
    areaM2: areaM2 !== null ? Number(areaM2.toFixed(1)) : null,
    areaHa: areaHa !== null ? Number(areaHa.toFixed(3)) : null,
    gcrFixed: Number(gcrFixed.toFixed(2)),
    gcrTracker: Number(gcrTracker.toFixed(2)),
    omDeltaPctCapexYear: Number(omDeltaPctCapexYear.toFixed(2)),
    fixedTransposition: Number(fixedTransposition.toFixed(4)),
    trackerGainPct: Number(trackerGainPct.toFixed(1)),
    specificYieldFixed: Math.round(specificYieldFixed),
    specificYieldTracker: Math.round(specificYieldTracker),
    densityFixedMwpHa: Number(densityFixedMwpHa.toFixed(3)),
    densityTrackerMwpHa: Number(densityTrackerMwpHa.toFixed(3)),
    kwpFixed: kwpFixed !== null ? Number(kwpFixed.toFixed(1)) : null,
    annualMwhFixed: annualMwhFixed !== null ? Number(annualMwhFixed.toFixed(1)) : null,
    kwpTracker: kwpTracker !== null ? Number(kwpTracker.toFixed(1)) : null,
    annualMwhTracker: annualMwhTracker !== null ? Number(annualMwhTracker.toFixed(1)) : null,
    annualMwhDelta: annualMwhDelta !== null ? Number(annualMwhDelta.toFixed(1)) : null,
    annualMwhDeltaPct: annualMwhDeltaPct !== null ? Number(annualMwhDeltaPct.toFixed(1)) : null,
    maxCapexPremiumPct: maxCapexPremiumPct !== null ? Number(maxCapexPremiumPct.toFixed(1)) : null,
    simulatorKwpTracker,
    simulatorKwpFixed,
    simulatorUrlTracker,
    simulatorUrlFixed,
    assumptions: {
      lifetimeYears: FVT_LIFETIME_YEARS,
      discountRatePct: Number((FVT_DISCOUNT_RATE * 100).toFixed(1)),
      baseOmPctCapexYear: Number((FVT_BASE_OM_RATE * 100).toFixed(1)),
      crf: Number(FVT_CRF.toFixed(6)),
      moduleDensityWpM2: Math.round(FVT_MODULE_DENSITY_KWP_M2 * 1000),
      performanceRatio: FVT_PERFORMANCE_RATIO
    },
    referenceLabel: FVT_REFERENCE_LABEL
  };
}

function getCurrentPinGhiForComparator() {
  if (typeof currentMetrics.climatologyGhi === 'number' && Number.isFinite(currentMetrics.climatologyGhi) && currentMetrics.climatologyGhi > 0) {
    return currentMetrics.climatologyGhi;
  }
  if (typeof currentMetrics.ghi === 'number' && Number.isFinite(currentMetrics.ghi) && currentMetrics.ghi > 0) {
    return currentMetrics.ghi;
  }
  return null;
}

function computeCurrentFixedVsTracker(explicitAreaM2 = null) {
  const ghi = getCurrentPinGhiForComparator();
  const hasPolygon = areaMeasureState.active && areaMeasureState.points.length >= 3;
  const polyArea = (explicitAreaM2 !== null && Number.isFinite(explicitAreaM2) && explicitAreaM2 > 0)
    ? explicitAreaM2
    : (hasPolygon ? computeGeodesicPolygonAreaM2(areaMeasureState.points) : null);
  return computeFixedVsTrackerComparison({
    lat: currentLat,
    ghiKwhM2Day: ghi,
    areaM2: polyArea,
    gcrFixed: areaMeasureState.fvtGcrFixed,
    gcrTracker: areaMeasureState.fvtGcrTracker,
    omDeltaPctCapexYear: areaMeasureState.fvtOmDeltaPct,
    points: hasPolygon ? areaMeasureState.points : null,
    locationLabel: currentLocationLabel
  });
}

function renderFixedVsTrackerPopupHtml(fvt) {
  if (!fvt || !fvt.available) return '';
  const prem = fvt.maxCapexPremiumPct;
  const premValid = typeof prem === 'number' && Number.isFinite(prem);
  const premSign = premValid && prem >= 0 ? '+' : '';
  const premText = premValid
    ? `${premSign}${prem.toFixed(1).replace('.', ',')}%`
    : 'N/D';
  const premToneClass = premValid ? (prem >= 0 ? 'is-pos' : 'is-neg') : '';
  const gainText = `+${fvt.trackerGainPct.toFixed(1).replace('.', ',')}%`;
  const omText = `+${fvt.omDeltaPctCapexYear.toFixed(1).replace('.', ',')}%/ano`;

  const yieldFixedStr = fvt.specificYieldFixed.toLocaleString('pt-BR');
  const yieldTrackerStr = fvt.specificYieldTracker.toLocaleString('pt-BR');
  const densFixedStr = fvt.densityFixedMwpHa.toFixed(2).replace('.', ',');
  const densTrackerStr = fvt.densityTrackerMwpHa.toFixed(2).replace('.', ',');

  const areaRowsHtml = (fvt.hasArea && fvt.kwpFixed !== null && fvt.kwpTracker !== null && fvt.annualMwhFixed !== null && fvt.annualMwhTracker !== null)
    ? `
        <div class="map-popup-fvt-row">
          <span>Potência (área)</span>
          <b>${fvt.kwpFixed.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kWp</b>
          <b>${fvt.kwpTracker.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kWp</b>
        </div>
        <div class="map-popup-fvt-row">
          <span>Geração anual</span>
          <b>${fvt.annualMwhFixed.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MWh</b>
          <b>${fvt.annualMwhTracker.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MWh</b>
        </div>
      `
    : '';

  const simLinkHtml = fvt.simulatorUrlTracker
    ? `<a class="map-popup-sim-link map-popup-fvt-link" href="${escapeHtml(fvt.simulatorUrlTracker)}">Simular Tracker (${escapeHtml(fvt.simulatorKwpTracker || '100')} kWp)</a>`
    : '';

  return `
    <div class="map-popup-fvt" data-fvt-popup-block aria-label="Comparador Estrutura Fixa versus Tracker 1-Eixo">
      <div class="map-popup-fvt-header">
        <div class="map-popup-fvt-title">Fixo vs. Tracker 1-Eixo (HSAT)</div>
        <span class="map-popup-fvt-badge">${escapeHtml(gainText)} rend.</span>
      </div>
      <div class="map-popup-fvt-table" role="table" aria-label="Comparativo técnico Fixo e Tracker">
        <div class="map-popup-fvt-row is-head" role="row">
          <span role="columnheader">Métrica</span>
          <span role="columnheader">Fixo (GCR ${fvt.gcrFixed.toFixed(2).replace('.', ',')})</span>
          <span role="columnheader">Tracker (${fvt.gcrTracker.toFixed(2).replace('.', ',')})</span>
        </div>
        <div class="map-popup-fvt-row" role="row">
          <span>kWh/kWp·ano</span>
          <b>${escapeHtml(yieldFixedStr)}</b>
          <b class="is-accent">${escapeHtml(yieldTrackerStr)}</b>
        </div>
        <div class="map-popup-fvt-row" role="row">
          <span>MWp/ha</span>
          <b>${escapeHtml(densFixedStr)}</b>
          <b>${escapeHtml(densTrackerStr)}</b>
        </div>
        ${areaRowsHtml}
      </div>
      <div class="map-popup-fvt-capex ${premToneClass}">
        <span>Sobrepreço máx. CAPEX (LCOE igual)</span>
        <b>${escapeHtml(premText)}</b>
      </div>
      <div class="map-popup-fvt-meta">${escapeHtml(fvt.referenceLabel)} • Δ O&amp;M ${escapeHtml(omText)}</div>
      ${simLinkHtml}
    </div>
  `;
}


const ROOF_ORIENTATION_DEFAULT_TILT_DEG = 15;
const ROOF_ORIENTATION_MIN_TILT_DEG = 0;
const ROOF_ORIENTATION_MAX_TILT_DEG = 60;
const ROOF_ORIENTATION_PR = 0.80;
const ROOF_ORIENTATION_HIGH_LOSS_PCT = 15;
const ROOF_ORIENTATION_FACES = [
  { code: 'N', name: 'Norte', azimuthDeg: 0 },
  { code: 'NE', name: 'Nordeste', azimuthDeg: 45 },
  { code: 'L', name: 'Leste', azimuthDeg: 90 },
  { code: 'SE', name: 'Sudeste', azimuthDeg: 135 },
  { code: 'S', name: 'Sul', azimuthDeg: 180 },
  { code: 'SO', name: 'Sudoeste', azimuthDeg: 225 },
  { code: 'O', name: 'Oeste', azimuthDeg: 270 },
  { code: 'NO', name: 'Noroeste', azimuthDeg: 315 }
];
const ROOF_ORIENTATION_REP_DOYS = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];
let currentRoofTiltDeg = ROOF_ORIENTATION_DEFAULT_TILT_DEG;
let roofOrientationDetailsOpen = false;

function computeRoofOrientationRose(lat, ghiKwhM2Day, tiltDeg = ROOF_ORIENTATION_DEFAULT_TILT_DEG) {
  if (typeof lat !== 'number' || !Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { available: false, faces: [] };
  }
  if (typeof ghiKwhM2Day !== 'number' || !Number.isFinite(ghiKwhM2Day) || ghiKwhM2Day <= 0) {
    return { available: false, faces: [] };
  }

  let parsedTilt = ROOF_ORIENTATION_DEFAULT_TILT_DEG;
  if (tiltDeg !== null && tiltDeg !== undefined && String(tiltDeg).trim() !== '') {
    const numTilt = Number(tiltDeg);
    if (Number.isFinite(numTilt)) {
      parsedTilt = numTilt;
    }
  }
  const safeTilt = Math.round(
    Math.min(ROOF_ORIENTATION_MAX_TILT_DEG, Math.max(ROOF_ORIENTATION_MIN_TILT_DEG, parsedTilt)) * 10
  ) / 10;

  const DEG2RAD = Math.PI / 180;
  const phi = lat * DEG2RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const beta = safeTilt * DEG2RAD;
  const sinBeta = Math.sin(beta);
  const cosBeta = Math.cos(beta);

  const fDir = 0.65;
  const fDif = 0.35;
  const albedo = 0.20;
  const skyView = (1 + cosBeta) / 2;
  const groundView = (1 - cosBeta) / 2;

  const normals = ROOF_ORIENTATION_FACES.map((face) => {
    const gamma = face.azimuthDeg * DEG2RAD;
    return {
      nN: sinBeta * Math.cos(gamma),
      nE: sinBeta * Math.sin(gamma),
      nU: cosBeta
    };
  });

  const sumTilted = new Array(ROOF_ORIENTATION_FACES.length).fill(0);
  let sumHoriz = 0;

  for (let m = 0; m < ROOF_ORIENTATION_REP_DOYS.length; m += 1) {
    const doy = ROOF_ORIENTATION_REP_DOYS[m];
    const delta = 23.45 * DEG2RAD * Math.sin((2 * Math.PI * (284 + doy)) / 365);
    const sinDelta = Math.sin(delta);
    const cosDelta = Math.cos(delta);

    for (let hour = 5; hour <= 19; hour += 1) {
      const omega = (hour - 12) * 15 * DEG2RAD;
      const cosOmega = Math.cos(omega);
      const cosZ = sinPhi * sinDelta + cosPhi * cosDelta * cosOmega;
      if (cosZ <= 0.05) continue;

      sumHoriz += cosZ;
      const sN = sinDelta * cosPhi - cosDelta * sinPhi * cosOmega;
      const sE = -cosDelta * Math.sin(omega);
      const sU = cosZ;

      for (let i = 0; i < normals.length; i += 1) {
        const n = normals[i];
        const cosTheta = Math.max(0, sN * n.nN + sE * n.nE + sU * n.nU);
        const iTilted = fDir * cosTheta + fDif * cosZ * skyView + albedo * cosZ * groundView;
        sumTilted[i] += iTilted;
      }
    }
  }

  const rawFaces = ROOF_ORIENTATION_FACES.map((face, i) => {
    const transpositionFactor = safeTilt === 0
      ? 1
      : (sumHoriz > 0 ? sumTilted[i] / sumHoriz : 1);
    const rawYield = ghiKwhM2Day * 365 * transpositionFactor * ROOF_ORIENTATION_PR;
    return {
      code: face.code,
      name: face.name,
      azimuthDeg: face.azimuthDeg,
      transpositionFactor: Math.round(transpositionFactor * 10000) / 10000,
      rawYield,
      specificYieldKwhKwp: Math.round(rawYield)
    };
  });

  let maxRawYield = 0;
  let bestIdx = 0;
  let worstIdx = 0;
  for (let i = 0; i < rawFaces.length; i += 1) {
    if (rawFaces[i].rawYield > maxRawYield) {
      maxRawYield = rawFaces[i].rawYield;
      bestIdx = i;
    }
    if (rawFaces[i].rawYield < rawFaces[worstIdx].rawYield) {
      worstIdx = i;
    }
  }

  const allFacesEqual = safeTilt === 0;
  const faces = rawFaces.map((f, i) => {
    const relativePct = allFacesEqual || maxRawYield <= 0
      ? 100
      : Math.min(100, Math.round(((f.rawYield / maxRawYield) * 100) * 10) / 10);
    const lossPct = allFacesEqual
      ? 0
      : Math.max(0, Math.round((100 - relativePct) * 10) / 10);
    const highLossAlert = lossPct > ROOF_ORIENTATION_HIGH_LOSS_PCT;
    const isBest = allFacesEqual ? true : (i === bestIdx || lossPct < 0.5);

    let statusLabel = 'Bom';
    let statusIcon = '✓';
    if (allFacesEqual) {
      statusLabel = 'Igual (0°)';
      statusIcon = '★';
    } else if (isBest) {
      statusLabel = 'Melhor';
      statusIcon = '★';
    } else if (highLossAlert) {
      statusLabel = 'Perda >15%';
      statusIcon = '⚠️';
    }

    return {
      code: f.code,
      name: f.name,
      azimuthDeg: f.azimuthDeg,
      transpositionFactor: f.transpositionFactor,
      specificYieldKwhKwp: f.specificYieldKwhKwp,
      relativePct,
      lossPct,
      highLossAlert,
      isBest,
      statusLabel,
      statusIcon
    };
  });

  const bestFace = faces[bestIdx];
  const worstFace = faces[worstIdx];
  const highLossFaces = faces.filter((f) => f.highLossAlert).map((f) => f.code);
  const hemisphere = Math.abs(lat) < 5
    ? 'Equatorial (|lat| < 5°)'
    : (lat < 0 ? 'Sul' : 'Norte');

  return {
    available: true,
    lat: Math.round(lat * 10000) / 10000,
    ghiKwhM2Day: Math.round(ghiKwhM2Day * 1000) / 1000,
    tiltDeg: safeTilt,
    allFacesEqual,
    hemisphere,
    bestFace,
    worstFace,
    highLossFaces,
    faces,
    referenceLabel: 'Referência: NREL PVWatts / PVLIB'
  };
}

function computeCurrentRoofOrientationRose(explicitTiltDeg = currentRoofTiltDeg) {
  const ghi = getCurrentPinGhiForComparator();
  if (typeof currentLat !== 'number' || !Number.isFinite(currentLat) || ghi === null) {
    return { available: false, faces: [] };
  }
  return computeRoofOrientationRose(currentLat, ghi, explicitTiltDeg);
}

function getRoofOrientationPillText(rose) {
  if (!rose || !rose.available) return '';
  if (rose.allFacesEqual) {
    return `Todas ★ • ${rose.tiltDeg}°`;
  }
  return `${rose.bestFace.code} ★ • ${rose.tiltDeg}°`;
}

function buildRoofOrientationRoseSvg(rose) {
  if (!rose || !rose.available || !Array.isArray(rose.faces) || rose.faces.length !== 8) {
    return '';
  }

  const cx = 110;
  const cy = 110;
  const maxR = 72;
  const DEG2RAD = Math.PI / 180;

  const highLossText = rose.highLossFaces.length > 0
    ? `. Perda acima de 15% nas faces: ${rose.highLossFaces.join(', ')}`
    : '. Nenhuma face com perda acima de 15%';
  const bestSummaryText = rose.allFacesEqual
    ? `Todas as 8 faces empatam em 100% (${rose.bestFace.specificYieldKwhKwp} kWh/kWp ao ano)`
    : `Melhor face: ${rose.bestFace.code} (${rose.bestFace.specificYieldKwhKwp} kWh/kWp ao ano, 100%)`;
  const ariaLabel = `Rosa de rendimento por orientação de telhado para inclinação ${rose.tiltDeg} graus, hemisfério ${rose.hemisphere}. ${bestSummaryText}${highLossText}.`;

  const ringLevels = [
    { pct: 70, dash: '2,2', stroke: 'rgba(148,163,184,0.32)' },
    { pct: 85, dash: '3,2', stroke: 'rgba(251,113,133,0.55)' },
    { pct: 100, dash: '', stroke: 'rgba(148,163,184,0.45)' }
  ];

  const ringsSvg = ringLevels.map((ring) => {
    const r = (ring.pct / 100) * maxR;
    const dashAttr = ring.dash ? ` stroke-dasharray="${ring.dash}"` : '';
    return `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="none" stroke="${ring.stroke}" stroke-width="1"${dashAttr} />`;
  }).join('');

  const ringLabelsSvg = ringLevels.map((ring) => {
    const y = cy - (ring.pct / 100) * maxR - 2;
    return `<text x="${(cx + 3).toFixed(1)}" y="${y.toFixed(1)}" fill="#cbd5e1" font-size="8" font-family="system-ui, sans-serif">${ring.pct}%</text>`;
  }).join('');

  const points = [];
  const spokes = [];
  const dots = [];
  const labels = [];

  for (let i = 0; i < rose.faces.length; i += 1) {
    const face = rose.faces[i];
    const angleRad = (face.azimuthDeg - 90) * DEG2RAD;
    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);

    const endX = cx + maxR * cosA;
    const endY = cy + maxR * sinA;
    spokes.push(`<line x1="${cx}" y1="${cy}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}" stroke="rgba(148,163,184,0.22)" stroke-width="1" />`);

    const safeRel = Number.isFinite(face.relativePct) ? Math.max(10, Math.min(100, face.relativePct)) : 100;
    const pr = (safeRel / 100) * maxR;
    const px = cx + pr * cosA;
    const py = cy + pr * sinA;
    points.push(`${px.toFixed(1)},${py.toFixed(1)}`);

    const dotFill = face.isBest ? '#34d399' : (face.highLossAlert ? '#fb7185' : '#38bdf8');
    const dotR = face.isBest ? 4.4 : (face.highLossAlert ? 3.8 : 2.8);
    dots.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${dotR}" fill="${dotFill}" stroke="#0f172a" stroke-width="1.2" />`);

    const labelR = maxR + 17;
    const lx = cx + labelR * cosA;
    const ly = cy + labelR * sinA + 3.5;
    const labelColor = face.isBest ? '#6ee7b7' : (face.highLossAlert ? '#fda4af' : '#f8fafc');
    const suffix = face.isBest ? '★' : (face.highLossAlert ? '!' : '');
    labels.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" fill="${labelColor}" font-size="10" font-weight="700" font-family="system-ui, sans-serif">${escapeHtml(face.code)}${suffix}</text>`);
  }

  return `<svg class="map-popup-roof-rose-svg" viewBox="0 0 220 220" role="img" aria-label="${escapeHtml(ariaLabel)}" xmlns="http://www.w3.org/2000/svg"><title>${escapeHtml(ariaLabel)}</title><rect x="0" y="0" width="220" height="220" rx="8" fill="#0f172a" />${ringsSvg}${spokes.join('')}<polygon points="${points.join(' ')}" fill="rgba(56,189,248,0.22)" stroke="#38bdf8" stroke-width="2" stroke-linejoin="round" />${dots.join('')}${ringLabelsSvg}${labels.join('')}</svg>`;
}

function renderRoofOrientationOutputHtml(rose) {
  if (!rose || !rose.available) return '';
  const tiltStr = String(rose.tiltDeg);
  const svgHtml = buildRoofOrientationRoseSvg(rose);
  const alertHtml = rose.highLossFaces.length > 0
    ? `<div class="map-popup-roof-rose-alert" role="status">⚠️ Perda &gt;15% nas faces: <b>${escapeHtml(rose.highLossFaces.join(', '))}</b></div>`
    : `<div class="map-popup-roof-rose-alert is-ok" role="status">✓ Nenhuma face com perda &gt;15% nesta inclinação (${escapeHtml(tiltStr)}°)</div>`;

  const bestMetaHtml = rose.allFacesEqual
    ? `<span>Melhor: <b>★ Todas iguais (0°)</b> (${escapeHtml(rose.bestFace.specificYieldKwhKwp.toLocaleString('pt-BR'))} kWh/kWp·ano)</span>`
    : `<span>Melhor: <b>★ ${escapeHtml(rose.bestFace.code)}</b> (${escapeHtml(rose.bestFace.specificYieldKwhKwp.toLocaleString('pt-BR'))} kWh/kWp·ano)</span>`;

  const rowsHtml = rose.faces.map((face) => {
    const rowClass = face.isBest ? 'is-best' : (face.highLossAlert ? 'is-high-loss' : '');
    const statusClass = face.isBest ? 'is-best' : (face.highLossAlert ? 'is-high-loss' : 'is-ok');
    const yieldStr = face.specificYieldKwhKwp.toLocaleString('pt-BR');
    const relStr = `${face.relativePct.toFixed(1).replace('.', ',')}%`;
    return `<tr class="${rowClass}">
      <td>${escapeHtml(face.code)} (${face.azimuthDeg}°)</td>
      <td>${escapeHtml(yieldStr)}</td>
      <td>${escapeHtml(relStr)}</td>
      <td><span class="map-popup-roof-rose-status ${statusClass}">${escapeHtml(face.statusIcon)} ${escapeHtml(face.statusLabel)}</span></td>
    </tr>`;
  }).join('');

  return `
      <div class="map-popup-roof-rose-meta-row">
        <span>Hemisfério: <b>${escapeHtml(rose.hemisphere)}</b></span>
        ${bestMetaHtml}
      </div>
      ${alertHtml}
      <div class="map-popup-roof-rose-svg-wrap">${svgHtml}</div>
      <table class="map-popup-roof-rose-table" aria-label="Rendimento estimado por orientação do telhado em 8 faces">
        <thead>
          <tr>
            <th scope="col">Face</th>
            <th scope="col">kWh/kWp·ano</th>
            <th scope="col">Rel.</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div class="map-popup-roof-rose-ref">${escapeHtml(rose.referenceLabel)} • PR 80%</div>
  `;
}

function renderRoofOrientationPopupInnerHtml(rose) {
  if (!rose || !rose.available) return '';
  const tiltStr = String(rose.tiltDeg);
  const pillText = getRoofOrientationPillText(rose);
  return `
    <summary class="map-popup-roof-rose-summary">
      <span class="map-popup-roof-rose-summary-title">🧭 Rosa de Orientação do Telhado (8 Faces)</span>
      <span class="map-popup-roof-rose-pill" data-roof-rose-pill>${escapeHtml(pillText)}</span>
    </summary>
    <div class="map-popup-roof-rose-body">
      <div class="map-popup-roof-rose-ctrl" role="group" aria-label="Inclinação do telhado (0°–60°)">
        <span>Inclinação do telhado (0°–60°)</span>
        <span class="map-popup-roof-rose-ctrl-inputs">
          <input type="range" class="map-popup-roof-rose-range" min="0" max="60" step="1" value="${escapeHtml(tiltStr)}" data-roof-tilt-range aria-label="Inclinação do telhado em graus" />
          <input type="number" class="map-popup-roof-rose-num" min="0" max="60" step="1" value="${escapeHtml(tiltStr)}" data-roof-tilt-input aria-label="Valor numérico da inclinação do telhado em graus" />
        </span>
      </div>
      <div class="map-popup-roof-rose-output" data-roof-rose-output>${renderRoofOrientationOutputHtml(rose)}</div>
    </div>
  `;
}

function renderRoofOrientationPopupHtml(rose) {
  if (!rose || !rose.available) return '';
  const openAttr = roofOrientationDetailsOpen ? ' open' : '';
  return `<details class="map-popup-roof-rose" data-roof-rose-block${openAttr} aria-label="Rosa de rendimento por orientação de telhado">${renderRoofOrientationPopupInnerHtml(rose)}</details>`;
}

function handleRoofOrientationTiltEvent(targetEl, isCommit) {
  if (!targetEl) return;
  const raw = String(targetEl.value ?? '').trim();
  if (raw === '') {
    if (!isCommit) return;
    currentRoofTiltDeg = ROOF_ORIENTATION_DEFAULT_TILT_DEG;
  } else {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      if (!isCommit) return;
      currentRoofTiltDeg = ROOF_ORIENTATION_DEFAULT_TILT_DEG;
    } else {
      currentRoofTiltDeg = Math.round(
        Math.min(ROOF_ORIENTATION_MAX_TILT_DEG, Math.max(ROOF_ORIENTATION_MIN_TILT_DEG, parsed)) * 10
      ) / 10;
    }
  }

  const nextRose = computeCurrentRoofOrientationRose(currentRoofTiltDeg);
  currentMetrics.roofOrientation = nextRose && nextRose.available ? nextRose : null;

  const block = targetEl.closest ? targetEl.closest('[data-roof-rose-block]') : null;
  if (block && currentMetrics.roofOrientation) {
    roofOrientationDetailsOpen = true;
    block.open = true;
    const tiltStr = String(currentMetrics.roofOrientation.tiltDeg);
    const pillEl = block.querySelector('[data-roof-rose-pill]');
    if (pillEl) {
      pillEl.textContent = getRoofOrientationPillText(currentMetrics.roofOrientation);
    }
    const outputEl = block.querySelector('[data-roof-rose-output]');
    if (outputEl) {
      outputEl.innerHTML = renderRoofOrientationOutputHtml(currentMetrics.roofOrientation);
    }
    const rangeEl = block.querySelector('[data-roof-tilt-range]');
    const numEl = block.querySelector('[data-roof-tilt-input]');
    if (rangeEl && rangeEl !== targetEl) {
      rangeEl.value = tiltStr;
    }
    if (numEl && numEl !== targetEl) {
      numEl.value = tiltStr;
    }
    if (isCommit) {
      targetEl.value = tiltStr;
    }
  }

  emitRenewHubUpdate('renewhub:updated');
}

// ===== Recuo de Sombra de Obstáculo Local no Solstício de Inverno (Duffie & Beckman / PVLIB) =====
const OBSTACLE_SHADOW_MIN_HEIGHT_M = 0.1;
const OBSTACLE_SHADOW_MAX_HEIGHT_M = 200;
const OBSTACLE_SHADOW_DEFAULT_HEIGHT_M = 3.0;
const OBSTACLE_SHADOW_MIN_ELEV_DEG = 0.5;
const OBSTACLE_SHADOW_SOLSTICE_DECL_DEG = 23.44;
const OBSTACLE_SHADOW_WINDOW_HOUR_ANGLE_DEG = 45;
const OBSTACLE_SHADOW_MAX_DRAW_RADIUS_M = 5000;
const OBSTACLE_SHADOW_QUADRANTS = [
  { code: 'N', name: 'Norte' },
  { code: 'NE', name: 'Nordeste' },
  { code: 'L', name: 'Leste' },
  { code: 'SE', name: 'Sudeste' },
  { code: 'S', name: 'Sul' },
  { code: 'SO', name: 'Sudoeste' },
  { code: 'O', name: 'Oeste' },
  { code: 'NO', name: 'Noroeste' }
];
const OBSTACLE_SHADOW_QUADRANT_CODES = OBSTACLE_SHADOW_QUADRANTS.map((q) => q.code);

let obstacleShadowHeightM = OBSTACLE_SHADOW_DEFAULT_HEIGHT_M;
let obstacleShadowQuadrant = null;
let obstacleShadowDetailsOpen = false;
let obstacleShadowOverlayActive = false;
let obstacleShadowLayerGroup = null;

function computeObstacleShadowSetback(lat, deltaHM = OBSTACLE_SHADOW_DEFAULT_HEIGHT_M, quadrant = null) {
  if (typeof lat !== 'number' || !Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { available: false };
  }

  let parsedHeight = OBSTACLE_SHADOW_DEFAULT_HEIGHT_M;
  if (deltaHM !== null && deltaHM !== undefined && String(deltaHM).trim() !== '') {
    const numH = Number(deltaHM);
    if (Number.isFinite(numH)) {
      parsedHeight = numH;
    }
  }
  const safeDeltaHM = Math.round(
    Math.min(OBSTACLE_SHADOW_MAX_HEIGHT_M, Math.max(OBSTACLE_SHADOW_MIN_HEIGHT_M, parsedHeight)) * 100
  ) / 100;

  const isSouth = lat < 0;
  const defaultQuadrant = isSouth ? 'N' : 'S';
  let safeQuadrant = defaultQuadrant;
  if (typeof quadrant === 'string') {
    const normalized = quadrant.trim().toUpperCase();
    if (OBSTACLE_SHADOW_QUADRANT_CODES.includes(normalized)) {
      safeQuadrant = normalized;
    }
  }

  const declDeg = isSouth ? OBSTACLE_SHADOW_SOLSTICE_DECL_DEG : -OBSTACLE_SHADOW_SOLSTICE_DECL_DEG;
  const solsticeDateLabel = isSouth ? '21/Jun (Solstício de Inverno Sul)' : '21/Dez (Solstício de Inverno Norte)';
  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;
  const phi = lat * DEG2RAD;
  const delta = declDeg * DEG2RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinDelta = Math.sin(delta);
  const cosDelta = Math.cos(delta);

  const calcElevationDeg = (omegaDeg) => {
    const cosOmega = Math.cos(omegaDeg * DEG2RAD);
    const sinAlpha = Math.max(-1, Math.min(1, sinPhi * sinDelta + cosPhi * cosDelta * cosOmega));
    return Math.asin(sinAlpha) * RAD2DEG;
  };

  const noonElevRaw = calcElevationDeg(0);
  const windowElevRaw = calcElevationDeg(OBSTACLE_SHADOW_WINDOW_HOUR_ANGLE_DEG);
  const noonElevationDeg = Math.round(noonElevRaw * 100) / 100;
  const windowElevationDeg = Math.round(windowElevRaw * 100) / 100;

  const noonPolarNight = !Number.isFinite(noonElevRaw) || noonElevRaw <= OBSTACLE_SHADOW_MIN_ELEV_DEG;
  let noonSetbackM = null;
  if (!noonPolarNight) {
    const tanNoon = Math.tan(noonElevRaw * DEG2RAD);
    if (Number.isFinite(tanNoon) && tanNoon > 0) {
      const rawNoon = safeDeltaHM / tanNoon;
      if (Number.isFinite(rawNoon) && rawNoon > 0) {
        noonSetbackM = Math.round(rawNoon * 100) / 100;
      }
    }
  }

  const windowPolarOrLowSun = !Number.isFinite(windowElevRaw) || windowElevRaw <= OBSTACLE_SHADOW_MIN_ELEV_DEG;
  let windowSetbackM = null;
  if (!windowPolarOrLowSun) {
    const tanWindow = Math.tan(windowElevRaw * DEG2RAD);
    if (Number.isFinite(tanWindow) && tanWindow > 0) {
      const rawWindow = safeDeltaHM / tanWindow;
      if (Number.isFinite(rawWindow) && rawWindow > 0) {
        windowSetbackM = Math.round(rawWindow * 100) / 100;
      }
    }
  }

  const noonWarning = noonPolarNight
    ? 'Noite polar / sol rasante ao meio-dia solar no solstício (alta latitude)'
    : null;
  const windowWarning = windowPolarOrLowSun
    ? 'Sol abaixo do horizonte na janela 09h–15h (alta latitude)'
    : null;

  let equatorialRisk = false;
  let riskLabel = '✓ Quadrante fora da trajetória equatorial principal';
  if (lat <= -5) {
    equatorialRisk = safeQuadrant === 'N' || safeQuadrant === 'NE' || safeQuadrant === 'NO';
    if (equatorialRisk) {
      riskLabel = '⚠️ Obstáculo no quadrante equatorial (Norte): alto risco de sombra no inverno';
    }
  } else if (lat >= 5) {
    equatorialRisk = safeQuadrant === 'S' || safeQuadrant === 'SE' || safeQuadrant === 'SO';
    if (equatorialRisk) {
      riskLabel = '⚠️ Obstáculo no quadrante equatorial (Sul): alto risco de sombra no inverno';
    }
  } else {
    equatorialRisk = safeQuadrant === 'N' || safeQuadrant === 'S';
    riskLabel = equatorialRisk
      ? '⚠️ Faixa equatorial (|lat| < 5°): sol passa ao Norte e ao Sul ao longo do ano'
      : '✓ Faixa equatorial (|lat| < 5°): quadrante lateral com menor impacto no meio-dia solar';
  }

  const hemisphere = Math.abs(lat) < 5
    ? 'Equatorial (|lat| < 5°)'
    : (isSouth ? 'Sul' : 'Norte');

  return {
    available: true,
    lat: Math.round(lat * 10000) / 10000,
    deltaHM: safeDeltaHM,
    quadrant: safeQuadrant,
    hemisphere,
    solsticeDateLabel,
    declinationDeg: declDeg,
    noonElevationDeg,
    noonSetbackM,
    noonPolarNight,
    noonWarning,
    windowElevationDeg,
    windowSetbackM,
    windowPolarOrLowSun,
    windowWarning,
    equatorialRisk,
    riskLabel,
    referenceLabel: 'Referência: Duffie & Beckman / PVLIB'
  };
}

function computeCurrentObstacleShadowSetback(
  explicitHeightM = obstacleShadowHeightM,
  explicitQuadrant = obstacleShadowQuadrant
) {
  if (typeof currentLat !== 'number' || !Number.isFinite(currentLat)) {
    return { available: false };
  }
  return computeObstacleShadowSetback(currentLat, explicitHeightM, explicitQuadrant);
}

function clearObstacleShadowOverlay() {
  if (obstacleShadowLayerGroup) {
    if (typeof obstacleShadowLayerGroup.clearLayers === 'function') {
      obstacleShadowLayerGroup.clearLayers();
    }
    if (map && typeof map.removeLayer === 'function') {
      try {
        map.removeLayer(obstacleShadowLayerGroup);
      } catch {
        // ignore if already detached
      }
    }
    obstacleShadowLayerGroup = null;
  }
}

function renderObstacleShadowOverlay(setback) {
  clearObstacleShadowOverlay();
  if (!obstacleShadowOverlayActive || !map || typeof L === 'undefined' || !setback || !setback.available) {
    return false;
  }
  if (typeof currentLat !== 'number' || !Number.isFinite(currentLat) || typeof currentLon !== 'number' || !Number.isFinite(currentLon)) {
    return false;
  }

  const group = L.layerGroup();
  let added = 0;

  if (
    typeof setback.noonSetbackM === 'number' &&
    Number.isFinite(setback.noonSetbackM) &&
    setback.noonSetbackM > 0 &&
    setback.noonSetbackM <= OBSTACLE_SHADOW_MAX_DRAW_RADIUS_M
  ) {
    const noonCircle = L.circle([currentLat, currentLon], {
      radius: setback.noonSetbackM,
      color: '#38bdf8',
      weight: 2,
      fillColor: '#38bdf8',
      fillOpacity: 0.14,
      interactive: true
    });
    const noonLabel = `Recuo meio-dia solar: ${setback.noonSetbackM.toFixed(1).replace('.', ',')} m (Δh ${setback.deltaHM.toFixed(1).replace('.', ',')} m, ${setback.quadrant})`;
    if (typeof noonCircle.bindTooltip === 'function') {
      noonCircle.bindTooltip(noonLabel, { sticky: true });
    }
    group.addLayer(noonCircle);
    added += 1;
  }

  if (
    typeof setback.windowSetbackM === 'number' &&
    Number.isFinite(setback.windowSetbackM) &&
    setback.windowSetbackM > 0 &&
    setback.windowSetbackM <= OBSTACLE_SHADOW_MAX_DRAW_RADIUS_M
  ) {
    const winCircle = L.circle([currentLat, currentLon], {
      radius: setback.windowSetbackM,
      color: '#f59e0b',
      weight: 2,
      dashArray: '6, 5',
      fillColor: '#f59e0b',
      fillOpacity: 0.06,
      interactive: true
    });
    const winLabel = `Recuo janela 09h–15h: ${setback.windowSetbackM.toFixed(1).replace('.', ',')} m (Δh ${setback.deltaHM.toFixed(1).replace('.', ',')} m, ${setback.quadrant})`;
    if (typeof winCircle.bindTooltip === 'function') {
      winCircle.bindTooltip(winLabel, { sticky: true });
    }
    group.addLayer(winCircle);
    added += 1;
  }

  if (added > 0) {
    group.addTo(map);
    obstacleShadowLayerGroup = group;
    return true;
  }
  return false;
}

function getObstacleShadowPillText(setback) {
  if (!setback || !setback.available) return '';
  if (typeof setback.noonSetbackM === 'number' && Number.isFinite(setback.noonSetbackM)) {
    return `${setback.noonSetbackM.toFixed(1).replace('.', ',')} m • ${setback.quadrant}`;
  }
  return `Alta lat. • ${setback.quadrant}`;
}

function renderObstacleShadowOutputHtml(setback) {
  if (!setback || !setback.available) return '';

  const noonValStr = typeof setback.noonSetbackM === 'number' && Number.isFinite(setback.noonSetbackM)
    ? `${setback.noonSetbackM.toFixed(2).replace('.', ',')} m`
    : 'N/D';
  const noonSubStr = setback.noonPolarNight
    ? `αₛ ${setback.noonElevationDeg.toFixed(1).replace('.', ',')}° (noite polar)`
    : `αₛ ${setback.noonElevationDeg.toFixed(1).replace('.', ',')}° (ω = 0°)`;

  const winValStr = typeof setback.windowSetbackM === 'number' && Number.isFinite(setback.windowSetbackM)
    ? `${setback.windowSetbackM.toFixed(2).replace('.', ',')} m`
    : 'N/D';
  const winSubStr = setback.windowPolarOrLowSun
    ? `αₛ ${setback.windowElevationDeg.toFixed(1).replace('.', ',')}° (sol baixo)`
    : `αₛ ${setback.windowElevationDeg.toFixed(1).replace('.', ',')}° (ω = ±45°)`;

  const warnHtml = setback.noonWarning
    ? `<div class="map-popup-obstacle-shadow-alert is-warn" role="status">⚠️ ${escapeHtml(setback.noonWarning)}</div>`
    : (setback.windowWarning
      ? `<div class="map-popup-obstacle-shadow-alert is-warn" role="status">⚠️ ${escapeHtml(setback.windowWarning)}</div>`
      : '');

  const riskClass = setback.equatorialRisk ? '' : ' is-ok';
  const riskHtml = `<div class="map-popup-obstacle-shadow-alert${riskClass}" role="status">${escapeHtml(setback.riskLabel)}</div>`;

  const canDraw = (
    (typeof setback.noonSetbackM === 'number' && Number.isFinite(setback.noonSetbackM) && setback.noonSetbackM > 0 && setback.noonSetbackM <= OBSTACLE_SHADOW_MAX_DRAW_RADIUS_M) ||
    (typeof setback.windowSetbackM === 'number' && Number.isFinite(setback.windowSetbackM) && setback.windowSetbackM > 0 && setback.windowSetbackM <= OBSTACLE_SHADOW_MAX_DRAW_RADIUS_M)
  );
  const toggleBtnHtml = canDraw
    ? `<button type="button" class="map-popup-obstacle-shadow-toggle${obstacleShadowOverlayActive ? ' is-active' : ''}" data-obstacle-shadow-toggle aria-pressed="${obstacleShadowOverlayActive ? 'true' : 'false'}">${obstacleShadowOverlayActive ? '✕ Remover recuo' : '📐 Desenhar recuo no mapa'}</button>`
    : `<button type="button" class="map-popup-obstacle-shadow-toggle" data-obstacle-shadow-toggle disabled aria-pressed="false">📐 Recuo indisponível no mapa (alta latitude)</button>`;

  return `
      <div class="map-popup-obstacle-shadow-metrics">
        <div class="map-popup-obstacle-shadow-card">
          <div class="map-popup-obstacle-shadow-card-label">Meio-dia solar</div>
          <div class="map-popup-obstacle-shadow-card-val">${escapeHtml(noonValStr)}</div>
          <div class="map-popup-obstacle-shadow-card-sub">${escapeHtml(noonSubStr)}</div>
        </div>
        <div class="map-popup-obstacle-shadow-card">
          <div class="map-popup-obstacle-shadow-card-label">Janela 09h–15h</div>
          <div class="map-popup-obstacle-shadow-card-val">${escapeHtml(winValStr)}</div>
          <div class="map-popup-obstacle-shadow-card-sub">${escapeHtml(winSubStr)}</div>
        </div>
      </div>
      ${warnHtml}
      ${riskHtml}
      ${toggleBtnHtml}
      <div class="map-popup-obstacle-shadow-ref">${escapeHtml(setback.solsticeDateLabel)} • ${escapeHtml(setback.referenceLabel)}</div>
  `;
}

function renderObstacleShadowPopupInnerHtml(setback) {
  if (!setback || !setback.available) return '';
  const pillText = getObstacleShadowPillText(setback);
  const optionsHtml = OBSTACLE_SHADOW_QUADRANTS.map((q) => {
    const selectedAttr = q.code === setback.quadrant ? ' selected' : '';
    return `<option value="${escapeHtml(q.code)}"${selectedAttr}>${escapeHtml(q.code)} — ${escapeHtml(q.name)}</option>`;
  }).join('');

  return `
    <summary class="map-popup-obstacle-shadow-summary">
      <span class="map-popup-obstacle-shadow-title">🧱 Recuo de Sombra de Obstáculo (Solstício)</span>
      <span class="map-popup-obstacle-shadow-pill" data-obstacle-shadow-pill>${escapeHtml(pillText)}</span>
    </summary>
    <div class="map-popup-obstacle-shadow-body">
      <div class="map-popup-obstacle-shadow-ctrls" role="group" aria-label="Parâmetros do obstáculo local">
        <div class="map-popup-obstacle-shadow-field">
          <label for="obstacle-shadow-height-input">Altura Δh (m)</label>
          <input id="obstacle-shadow-height-input" type="number" class="map-popup-obstacle-shadow-num" min="0.1" max="200" step="0.5" value="${escapeHtml(String(setback.deltaHM))}" data-obstacle-height-input aria-label="Altura do obstáculo acima dos painéis em metros (0,1 a 200)" />
        </div>
        <div class="map-popup-obstacle-shadow-field">
          <label for="obstacle-shadow-quadrant-select">Quadrante</label>
          <select id="obstacle-shadow-quadrant-select" class="map-popup-obstacle-shadow-select" data-obstacle-quadrant-select aria-label="Quadrante do obstáculo local">${optionsHtml}</select>
        </div>
      </div>
      <div class="map-popup-obstacle-shadow-output" data-obstacle-shadow-output>${renderObstacleShadowOutputHtml(setback)}</div>
    </div>
  `;
}

function renderObstacleShadowPopupHtml(setback) {
  if (!setback || !setback.available) return '';
  const openAttr = obstacleShadowDetailsOpen ? ' open' : '';
  return `<details class="map-popup-obstacle-shadow" data-obstacle-shadow-block${openAttr} aria-label="Recuo de sombra de obstáculo local no solstício de inverno">${renderObstacleShadowPopupInnerHtml(setback)}</details>`;
}

function handleObstacleShadowInputEvent(targetEl, isCommit) {
  if (!targetEl) return;
  if (targetEl.hasAttribute('data-obstacle-height-input')) {
    const raw = String(targetEl.value ?? '').trim();
    if (raw === '') {
      if (!isCommit) return;
      obstacleShadowHeightM = OBSTACLE_SHADOW_DEFAULT_HEIGHT_M;
    } else {
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) {
        if (!isCommit) return;
        obstacleShadowHeightM = OBSTACLE_SHADOW_DEFAULT_HEIGHT_M;
      } else {
        obstacleShadowHeightM = Math.round(
          Math.min(OBSTACLE_SHADOW_MAX_HEIGHT_M, Math.max(OBSTACLE_SHADOW_MIN_HEIGHT_M, parsed)) * 100
        ) / 100;
      }
    }
  } else if (targetEl.hasAttribute('data-obstacle-quadrant-select')) {
    const rawQ = String(targetEl.value ?? '').trim().toUpperCase();
    if (OBSTACLE_SHADOW_QUADRANT_CODES.includes(rawQ)) {
      obstacleShadowQuadrant = rawQ;
    }
  }

  const nextSetback = computeCurrentObstacleShadowSetback(obstacleShadowHeightM, obstacleShadowQuadrant);
  currentMetrics.obstacleShadow = nextSetback && nextSetback.available ? nextSetback : null;

  if (obstacleShadowOverlayActive) {
    renderObstacleShadowOverlay(currentMetrics.obstacleShadow);
  }

  const block = targetEl.closest ? targetEl.closest('[data-obstacle-shadow-block]') : null;
  if (block && currentMetrics.obstacleShadow) {
    obstacleShadowDetailsOpen = true;
    block.open = true;
    const pillEl = block.querySelector('[data-obstacle-shadow-pill]');
    if (pillEl) {
      pillEl.textContent = getObstacleShadowPillText(currentMetrics.obstacleShadow);
    }
    const outputEl = block.querySelector('[data-obstacle-shadow-output]');
    if (outputEl) {
      outputEl.innerHTML = renderObstacleShadowOutputHtml(currentMetrics.obstacleShadow);
    }
    if (isCommit && targetEl.hasAttribute('data-obstacle-height-input')) {
      targetEl.value = String(currentMetrics.obstacleShadow.deltaHM);
    }
  }

  emitRenewHubUpdate('renewhub:updated');
}

function toggleObstacleShadowOverlay(btnEl) {
  const setback = currentMetrics.obstacleShadow || computeCurrentObstacleShadowSetback();
  if (!setback || !setback.available) {
    obstacleShadowOverlayActive = false;
    clearObstacleShadowOverlay();
    return;
  }
  currentMetrics.obstacleShadow = setback;

  if (obstacleShadowOverlayActive) {
    obstacleShadowOverlayActive = false;
    clearObstacleShadowOverlay();
  } else {
    obstacleShadowOverlayActive = true;
    const drawn = renderObstacleShadowOverlay(setback);
    if (!drawn) {
      obstacleShadowOverlayActive = false;
    }
  }

  const block = btnEl && btnEl.closest ? btnEl.closest('[data-obstacle-shadow-block]') : null;
  if (block) {
    const outputEl = block.querySelector('[data-obstacle-shadow-output]');
    if (outputEl) {
      outputEl.innerHTML = renderObstacleShadowOutputHtml(setback);
    }
  }
  emitRenewHubUpdate('renewhub:updated');
}

const OFFGRID_DEFAULT_DAILY_LOAD_KWH = 10;
const OFFGRID_MIN_DAILY_LOAD_KWH = 0.2;
const OFFGRID_MAX_DAILY_LOAD_KWH = 5000;
const OFFGRID_DEFAULT_AUTONOMY_DAYS = 2;
const OFFGRID_MIN_AUTONOMY_DAYS = 1;
const OFFGRID_MAX_AUTONOMY_DAYS = 5;
const OFFGRID_PR = 0.78;
const OFFGRID_SEASONALITY_ALERT_RATIO = 1.6;
const OFFGRID_WINTER_TILT_MIN_DEG = 0;
const OFFGRID_WINTER_TILT_MAX_DEG = 75;
const OFFGRID_SENTINEL_THRESHOLD = -900;

const OFFGRID_BATTERY_CHEMISTRIES = Object.freeze({
  lfp: Object.freeze({
    code: 'lfp',
    label: 'LFP (LiFePO₄)',
    shortLabel: 'LFP',
    dod: 0.85,
    efficiency: 0.92
  }),
  lead_acid: Object.freeze({
    code: 'lead_acid',
    label: 'Chumbo-Ácido',
    shortLabel: 'Chumbo-Ácido',
    dod: 0.50,
    efficiency: 0.82
  })
});

let offGridDailyLoadKwh = OFFGRID_DEFAULT_DAILY_LOAD_KWH;
let offGridAutonomyDays = OFFGRID_DEFAULT_AUTONOMY_DAYS;
let offGridBatteryType = 'lfp';
let offGridDetailsOpen = false;

function sanitizeOffGridDailyLoad(raw) {
  if (raw === null || raw === undefined) return OFFGRID_DEFAULT_DAILY_LOAD_KWH;
  const str = String(raw).trim();
  if (str === '') return OFFGRID_DEFAULT_DAILY_LOAD_KWH;
  const num = Number(str);
  if (!Number.isFinite(num)) return OFFGRID_DEFAULT_DAILY_LOAD_KWH;
  return Math.round(
    Math.min(OFFGRID_MAX_DAILY_LOAD_KWH, Math.max(OFFGRID_MIN_DAILY_LOAD_KWH, num)) * 100
  ) / 100;
}

function sanitizeOffGridAutonomyDays(raw) {
  if (raw === null || raw === undefined) return OFFGRID_DEFAULT_AUTONOMY_DAYS;
  const str = String(raw).trim();
  if (str === '') return OFFGRID_DEFAULT_AUTONOMY_DAYS;
  const num = Number(str);
  if (!Number.isFinite(num)) return OFFGRID_DEFAULT_AUTONOMY_DAYS;
  return Math.round(
    Math.min(OFFGRID_MAX_AUTONOMY_DAYS, Math.max(OFFGRID_MIN_AUTONOMY_DAYS, num)) * 10
  ) / 10;
}

function sanitizeOffGridBatteryType(raw) {
  const code = String(raw ?? '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(OFFGRID_BATTERY_CHEMISTRIES, code) ? code : 'lfp';
}

function computeOffGridWorstMonthSizing(params = {}) {
  const input = (params && typeof params === 'object') ? params : {};
  const dailyLoadKwh = sanitizeOffGridDailyLoad(input.dailyLoadKwh);
  const autonomyDays = sanitizeOffGridAutonomyDays(input.autonomyDays);
  const batteryType = sanitizeOffGridBatteryType(input.batteryType);
  const chem = OFFGRID_BATTERY_CHEMISTRIES[batteryType];

  let winterTiltDeg = null;
  if (input.lat !== null && input.lat !== undefined && String(input.lat).trim() !== '') {
    const parsedLat = Number(input.lat);
    if (Number.isFinite(parsedLat) && parsedLat >= -90 && parsedLat <= 90) {
      winterTiltDeg = Math.round(
        Math.min(OFFGRID_WINTER_TILT_MAX_DEG, Math.max(OFFGRID_WINTER_TILT_MIN_DEG, Math.abs(parsedLat) + 15)) * 10
      ) / 10;
    }
  }

  const rawMonthly = input.monthlyGhi;
  if (!Array.isArray(rawMonthly) || rawMonthly.length === 0) {
    return {
      available: false,
      reason: 'waiting_nasa_power',
      dailyLoadKwh,
      autonomyDays,
      batteryType: chem.code,
      batteryLabel: chem.label,
      dod: chem.dod,
      batteryEfficiency: chem.efficiency,
      pr: OFFGRID_PR,
      winterTiltDeg,
      validMonthCount: 0,
      reference: 'IEEE 1562 · NASA POWER 12m'
    };
  }

  const validMonths = [];
  const limit = Math.min(12, rawMonthly.length);
  for (let i = 0; i < limit; i++) {
    const cell = rawMonthly[i];
    if (cell === null || cell === undefined || String(cell).trim() === '') continue;
    const val = Number(cell);
    if (!Number.isFinite(val) || val <= OFFGRID_SENTINEL_THRESHOLD || val <= 0) continue;
    validMonths.push({
      index: i,
      label: MONTHLY_LABELS_UPPER_PT[i] || `M${i + 1}`,
      value: val
    });
  }

  if (validMonths.length === 0) {
    return {
      available: false,
      reason: 'invalid_data',
      dailyLoadKwh,
      autonomyDays,
      batteryType: chem.code,
      batteryLabel: chem.label,
      dod: chem.dod,
      batteryEfficiency: chem.efficiency,
      pr: OFFGRID_PR,
      winterTiltDeg,
      validMonthCount: 0,
      reference: 'IEEE 1562 · NASA POWER 12m'
    };
  }

  let worst = validMonths[0];
  let best = validMonths[0];
  for (let i = 1; i < validMonths.length; i++) {
    if (validMonths[i].value < worst.value) worst = validMonths[i];
    if (validMonths[i].value > best.value) best = validMonths[i];
  }

  if (!Number.isFinite(worst.value) || worst.value <= 0 || !Number.isFinite(best.value) || best.value <= 0) {
    return {
      available: false,
      reason: 'invalid_data',
      dailyLoadKwh,
      autonomyDays,
      batteryType: chem.code,
      batteryLabel: chem.label,
      dod: chem.dod,
      batteryEfficiency: chem.efficiency,
      pr: OFFGRID_PR,
      winterTiltDeg,
      validMonthCount: 0,
      reference: 'IEEE 1562 · NASA POWER 12m'
    };
  }

  const hspMin = Math.round(worst.value * 100) / 100;
  const hspMax = Math.round(best.value * 100) / 100;
  const seasonalityRatio = Math.round((best.value / worst.value) * 100) / 100;
  const highSeasonalityAlert = seasonalityRatio > OFFGRID_SEASONALITY_ALERT_RATIO;
  const seasonalityBadge = highSeasonalityAlert
    ? '⚠️ Alta Sazonalidade (>1,6×): priorize inclinação de inverno e/ou gerador backup'
    : '✓ Sazonalidade equilibrada (≤1,6×)';

  const rawPvKwp = dailyLoadKwh / (worst.value * OFFGRID_PR);
  const pvKwp = Math.round(rawPvKwp * 100) / 100;
  const usableBankKwh = Math.round((dailyLoadKwh * autonomyDays) * 100) / 100;
  const rawBankKwh = (dailyLoadKwh * autonomyDays) / (chem.dod * chem.efficiency);
  const batteryBankKwh = Math.round(rawBankKwh * 100) / 100;

  if (!Number.isFinite(pvKwp) || pvKwp <= 0 || !Number.isFinite(batteryBankKwh) || batteryBankKwh <= 0) {
    return {
      available: false,
      reason: 'invalid_data',
      dailyLoadKwh,
      autonomyDays,
      batteryType: chem.code,
      batteryLabel: chem.label,
      dod: chem.dod,
      batteryEfficiency: chem.efficiency,
      pr: OFFGRID_PR,
      winterTiltDeg,
      validMonthCount: validMonths.length,
      reference: 'IEEE 1562 · NASA POWER 12m'
    };
  }

  const simulatorUrl = `simulador.html?kwp=${encodeURIComponent(pvKwp.toFixed(2))}&mode=offgrid`;

  return {
    available: true,
    reason: 'ok',
    worstMonthIndex: worst.index,
    worstMonthLabel: worst.label,
    hspMin,
    bestMonthIndex: best.index,
    bestMonthLabel: best.label,
    hspMax,
    seasonalityRatio,
    highSeasonalityAlert,
    seasonalityBadge,
    winterTiltDeg,
    dailyLoadKwh,
    autonomyDays,
    batteryType: chem.code,
    batteryLabel: chem.label,
    dod: chem.dod,
    batteryEfficiency: chem.efficiency,
    pr: OFFGRID_PR,
    pvKwp,
    usableBankKwh,
    batteryBankKwh,
    validMonthCount: validMonths.length,
    simulatorUrl,
    reference: 'IEEE 1562 · NASA POWER 12m'
  };
}

function computeCurrentOffGridSizing(
  dailyLoad = offGridDailyLoadKwh,
  autonomy = offGridAutonomyDays,
  battery = offGridBatteryType
) {
  return computeOffGridWorstMonthSizing({
    monthlyGhi: currentMetrics.monthlyGhi,
    lat: currentLat,
    dailyLoadKwh: dailyLoad,
    autonomyDays: autonomy,
    batteryType: battery
  });
}

function formatOffGridPtNum(value, decimals = 2) {
  if (!Number.isFinite(value)) return '—';
  return value.toFixed(decimals).replace('.', ',');
}

function getOffGridPillText(data) {
  if (!data || !data.available) return 'Aguardando 12m';
  return `${formatOffGridPtNum(data.pvKwp, 2)} kWp · ${formatOffGridPtNum(data.batteryBankKwh, 1)} kWh`;
}

function renderOffGridOutputHtml(data) {
  if (!data || !data.available) {
    const msg = (data && data.reason === 'invalid_data')
      ? 'Dados mensais de GHI indisponíveis ou inválidos para dimensionamento off-grid neste ponto.'
      : 'Aguardando climatologia mensal NASA POWER (12m) para dimensionamento off-grid.';
    return `<div class="map-popup-offgrid-empty">${escapeHtml(msg)}</div>`;
  }

  const tiltText = Number.isFinite(data.winterTiltDeg)
    ? `${formatOffGridPtNum(data.winterTiltDeg, 1)}°`
    : '—';
  const alertClass = data.highSeasonalityAlert ? 'is-warn' : 'is-ok';
  const dodPct = Math.round(data.dod * 100);
  const effPct = Math.round(data.batteryEfficiency * 100);

  return `
    <div class="map-popup-offgrid-metrics">
      <div class="map-popup-offgrid-card">
        <div class="map-popup-offgrid-card-label">Pior Mês (HSP mín.)</div>
        <div class="map-popup-offgrid-card-val">${escapeHtml(data.worstMonthLabel)} · ${escapeHtml(formatOffGridPtNum(data.hspMin, 2))} h/d</div>
        <div class="map-popup-offgrid-card-sub">Melhor: ${escapeHtml(data.bestMonthLabel)} (${escapeHtml(formatOffGridPtNum(data.hspMax, 2))} kWh/m²/d)</div>
      </div>
      <div class="map-popup-offgrid-card">
        <div class="map-popup-offgrid-card-label">Razão Verão/Inverno</div>
        <div class="map-popup-offgrid-card-val">${escapeHtml(formatOffGridPtNum(data.seasonalityRatio, 2))}×</div>
        <div class="map-popup-offgrid-card-sub">Inclinação inverno: ${escapeHtml(tiltText)} (|lat|+15°)</div>
      </div>
      <div class="map-popup-offgrid-card">
        <div class="map-popup-offgrid-card-label">Potência FV (Pior Mês)</div>
        <div class="map-popup-offgrid-card-val">${escapeHtml(formatOffGridPtNum(data.pvKwp, 2))} kWp</div>
        <div class="map-popup-offgrid-card-sub">PR ${escapeHtml(formatOffGridPtNum(data.pr, 2))} · ${escapeHtml(formatOffGridPtNum(data.dailyLoadKwh, 1))} kWh/dia</div>
      </div>
      <div class="map-popup-offgrid-card">
        <div class="map-popup-offgrid-card-label">Banco de Baterias (${escapeHtml(data.batteryLabel)})</div>
        <div class="map-popup-offgrid-card-val">${escapeHtml(formatOffGridPtNum(data.batteryBankKwh, 1))} kWh nom.</div>
        <div class="map-popup-offgrid-card-sub">${escapeHtml(formatOffGridPtNum(data.usableBankKwh, 1))} kWh útil · DoD ${escapeHtml(String(dodPct))}% · η ${escapeHtml(String(effPct))}%</div>
      </div>
    </div>
    <div class="map-popup-offgrid-alert ${alertClass}" role="status">${escapeHtml(data.seasonalityBadge)}</div>
    <a class="map-popup-offgrid-sim-link" href="${escapeHtml(data.simulatorUrl)}">⚡ Simular Off-Grid (${escapeHtml(formatOffGridPtNum(data.pvKwp, 2))} kWp)</a>
    <div class="map-popup-offgrid-ref">Ref.: ${escapeHtml(data.reference)} · 0 requisições extras</div>
  `;
}

function renderOffGridPopupHtml(data) {
  const openAttr = offGridDetailsOpen ? ' open' : '';
  const pillText = getOffGridPillText(data);

  if (!data || !data.available) {
    return `
      <details class="map-popup-offgrid" data-offgrid-block${openAttr}>
        <summary class="map-popup-offgrid-summary">
          <span class="map-popup-offgrid-title">🔋 Dimensionamento Off-Grid (Pior Mês · IEEE 1562)</span>
          <span class="map-popup-offgrid-pill" data-offgrid-pill>${escapeHtml(pillText)}</span>
        </summary>
        <div class="map-popup-offgrid-body">
          <div data-offgrid-output>${renderOffGridOutputHtml(data)}</div>
        </div>
      </details>
    `;
  }

  const lfpSelected = data.batteryType === 'lfp' ? ' selected' : '';
  const leadSelected = data.batteryType === 'lead_acid' ? ' selected' : '';

  return `
    <details class="map-popup-offgrid" data-offgrid-block${openAttr}>
      <summary class="map-popup-offgrid-summary">
        <span class="map-popup-offgrid-title">🔋 Dimensionamento Off-Grid (Pior Mês · IEEE 1562)</span>
        <span class="map-popup-offgrid-pill" data-offgrid-pill>${escapeHtml(pillText)}</span>
      </summary>
      <div class="map-popup-offgrid-body">
        <div class="map-popup-offgrid-controls" role="group" aria-label="Parâmetros Off-Grid">
          <div class="map-popup-offgrid-field">
            <label for="rh-offgrid-load">Carga (kWh/dia)</label>
            <input id="rh-offgrid-load" type="number" class="map-popup-offgrid-num" data-offgrid-load-input min="0.2" max="5000" step="0.5" value="${escapeHtml(String(data.dailyLoadKwh))}" aria-label="Carga diária em kWh por dia">
          </div>
          <div class="map-popup-offgrid-field">
            <label for="rh-offgrid-autonomy">Autonomia (dias)</label>
            <input id="rh-offgrid-autonomy" type="number" class="map-popup-offgrid-num" data-offgrid-autonomy-input min="1" max="5" step="0.5" value="${escapeHtml(String(data.autonomyDays))}" aria-label="Dias de autonomia sem sol">
          </div>
          <div class="map-popup-offgrid-field">
            <label for="rh-offgrid-battery">Bateria</label>
            <select id="rh-offgrid-battery" class="map-popup-offgrid-select" data-offgrid-battery-select aria-label="Química da bateria">
              <option value="lfp"${lfpSelected}>LFP (DoD 85%)</option>
              <option value="lead_acid"${leadSelected}>Chumbo-Ácido (DoD 50%)</option>
            </select>
          </div>
        </div>
        <div data-offgrid-output>${renderOffGridOutputHtml(data)}</div>
      </div>
    </details>
  `;
}

function handleOffGridInputEvent(targetEl, isCommit) {
  if (!targetEl) return;

  if (targetEl.hasAttribute('data-offgrid-load-input')) {
    const raw = String(targetEl.value ?? '').trim();
    if (raw === '') {
      if (!isCommit) return;
      offGridDailyLoadKwh = OFFGRID_DEFAULT_DAILY_LOAD_KWH;
    } else {
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) {
        if (!isCommit) return;
        offGridDailyLoadKwh = OFFGRID_DEFAULT_DAILY_LOAD_KWH;
      } else {
        offGridDailyLoadKwh = sanitizeOffGridDailyLoad(parsed);
      }
    }
  } else if (targetEl.hasAttribute('data-offgrid-autonomy-input')) {
    const raw = String(targetEl.value ?? '').trim();
    if (raw === '') {
      if (!isCommit) return;
      offGridAutonomyDays = OFFGRID_DEFAULT_AUTONOMY_DAYS;
    } else {
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) {
        if (!isCommit) return;
        offGridAutonomyDays = OFFGRID_DEFAULT_AUTONOMY_DAYS;
      } else {
        offGridAutonomyDays = sanitizeOffGridAutonomyDays(parsed);
      }
    }
  } else if (targetEl.hasAttribute('data-offgrid-battery-select')) {
    offGridBatteryType = sanitizeOffGridBatteryType(targetEl.value);
  }

  const nextOffGrid = computeCurrentOffGridSizing(offGridDailyLoadKwh, offGridAutonomyDays, offGridBatteryType);
  currentMetrics.offGrid = nextOffGrid && nextOffGrid.available ? nextOffGrid : null;

  const block = targetEl.closest ? targetEl.closest('[data-offgrid-block]') : null;
  if (block) {
    offGridDetailsOpen = true;
    block.open = true;
    const pillEl = block.querySelector('[data-offgrid-pill]');
    if (pillEl) {
      pillEl.textContent = getOffGridPillText(nextOffGrid);
    }
    const outputEl = block.querySelector('[data-offgrid-output]');
    if (outputEl) {
      outputEl.innerHTML = renderOffGridOutputHtml(nextOffGrid);
    }
    if (isCommit && nextOffGrid && nextOffGrid.available) {
      if (targetEl.hasAttribute('data-offgrid-load-input')) {
        targetEl.value = String(nextOffGrid.dailyLoadKwh);
      } else if (targetEl.hasAttribute('data-offgrid-autonomy-input')) {
        targetEl.value = String(nextOffGrid.autonomyDays);
      }
    }
  }

  emitRenewHubUpdate('renewhub:updated');
}

function buildFloatingPvSimulatorUrl(rawKwp, points = null, customLoc = '') {
  const safeKwp = sanitizeSimulatorKwp(rawKwp);
  if (!safeKwp) return null;
  const parts = [
    `kwp=${encodeURIComponent(safeKwp)}`,
    'mode=fpv'
  ];
  const centroid = computePolygonCentroid(points);
  const linkLat = centroid ? centroid.lat : currentLat;
  const linkLon = centroid ? centroid.lon : currentLon;
  if (typeof linkLat === 'number' && Number.isFinite(linkLat) && typeof linkLon === 'number' && Number.isFinite(linkLon)) {
    parts.push(`lat=${encodeURIComponent(clampNumber(linkLat, -90, 90).toFixed(4))}`);
    parts.push(`lon=${encodeURIComponent(clampNumber(normalizeLon180(linkLon), -180, 180).toFixed(4))}`);
  }
  const locSource = (typeof customLoc === 'string' && customLoc.trim())
    ? customLoc
    : (typeof currentLocationLabel === 'string' ? currentLocationLabel : '');
  const cleanLoc = locSource.trim().slice(0, 100);
  if (cleanLoc) {
    parts.push(`loc=${encodeURIComponent(cleanLoc)}`);
  }
  return `simulador.html?${parts.join('&')}`;
}

function computeFloatingPvMetrics(params = {}) {
  const input = (params && typeof params === 'object') ? params : {};

  let waterAreaM2 = null;
  if (input.waterAreaM2 !== undefined && input.waterAreaM2 !== null && input.waterAreaM2 !== '') {
    waterAreaM2 = convertReservoirAreaToM2(input.waterAreaM2, 'm2');
  } else if (input.waterAreaHa !== undefined && input.waterAreaHa !== null && input.waterAreaHa !== '') {
    waterAreaM2 = convertReservoirAreaToM2(input.waterAreaHa, 'ha');
  } else if (input.areaValue !== undefined && input.areaValue !== null && input.areaValue !== '') {
    waterAreaM2 = convertReservoirAreaToM2(input.areaValue, input.areaUnit === 'ha' ? 'ha' : 'm2');
  }

  const rawCoverage = (input.coveragePct !== undefined && input.coveragePct !== null && input.coveragePct !== '')
    ? Number(input.coveragePct)
    : FPV_COVERAGE_DEFAULT_PCT;
  const safeRawCoverage = Number.isFinite(rawCoverage) ? rawCoverage : FPV_COVERAGE_DEFAULT_PCT;
  const coverageCapped = safeRawCoverage > FPV_COVERAGE_MAX_PCT;
  const coveragePct = parseFloat(clampNumber(safeRawCoverage, FPV_COVERAGE_MIN_PCT, FPV_COVERAGE_MAX_PCT).toFixed(2));

  const rawEvap = (input.evaporationMmYear !== undefined && input.evaporationMmYear !== null && input.evaporationMmYear !== '')
    ? Number(input.evaporationMmYear)
    : FPV_EVAP_DEFAULT_MM_YEAR;
  const safeRawEvap = Number.isFinite(rawEvap) ? rawEvap : FPV_EVAP_DEFAULT_MM_YEAR;
  const evaporationMmYear = parseFloat(clampNumber(safeRawEvap, FPV_EVAP_MIN_MM_YEAR, FPV_EVAP_MAX_MM_YEAR).toFixed(1));

  let rawSupp = FPV_SUPPRESSION_DEFAULT;
  if (input.suppressionFactor !== undefined && input.suppressionFactor !== null && input.suppressionFactor !== '') {
    const parsed = Number(input.suppressionFactor);
    if (Number.isFinite(parsed)) rawSupp = parsed;
  } else if (input.suppressionPct !== undefined && input.suppressionPct !== null && input.suppressionPct !== '') {
    const parsed = Number(input.suppressionPct);
    if (Number.isFinite(parsed)) rawSupp = parsed / 100;
  }
  const suppressionFactor = parseFloat(clampNumber(rawSupp, FPV_SUPPRESSION_MIN, FPV_SUPPRESSION_MAX).toFixed(4));
  const suppressionPct = Math.round(suppressionFactor * 100);

  const rawCooling = (input.coolingGainPct !== undefined && input.coolingGainPct !== null && input.coolingGainPct !== '')
    ? Number(input.coolingGainPct)
    : FPV_COOLING_GAIN_DEFAULT_PCT;
  const safeRawCooling = Number.isFinite(rawCooling) ? rawCooling : FPV_COOLING_GAIN_DEFAULT_PCT;
  const coolingGainPct = parseFloat(clampNumber(safeRawCooling, FPV_COOLING_GAIN_MIN_PCT, FPV_COOLING_GAIN_MAX_PCT).toFixed(2));

  const rawDensity = Number(input.moduleDensityWpM2);
  const moduleDensityWpM2 = (Number.isFinite(rawDensity) && rawDensity > 0) ? rawDensity : FPV_MODULE_DENSITY_WP_M2;
  const rawGcr = Number(input.fpvGcr);
  const fpvGcr = (Number.isFinite(rawGcr) && rawGcr > 0 && rawGcr <= 1) ? rawGcr : FPV_GCR;
  const fpvKwpPerM2 = (moduleDensityWpM2 * fpvGcr) / 1000;

  if (waterAreaM2 === null || !Number.isFinite(waterAreaM2) || waterAreaM2 <= 0) {
    return {
      available: false,
      waterAreaM2: null,
      waterAreaHa: null,
      coveredAreaM2: null,
      coveredAreaHa: null,
      coveragePct,
      coverageCapped,
      evaporationMmYear,
      suppressionFactor,
      suppressionPct,
      coolingGainPct,
      fpvKwpPerM2,
      kwp: null,
      mwp: null,
      annualKwh: null,
      waterSavedM3Year: null,
      waterSavedLitersYear: null,
      simulatorKwp: null,
      simulatorUrl: null
    };
  }

  const coveredAreaM2 = parseFloat((waterAreaM2 * (coveragePct / 100)).toFixed(2));
  const coveredAreaHa = parseFloat((coveredAreaM2 / 10000).toFixed(4));
  const waterAreaHa = parseFloat((waterAreaM2 / 10000).toFixed(4));
  const kwp = parseFloat(Math.max(0, coveredAreaM2 * fpvKwpPerM2).toFixed(2));
  const mwp = parseFloat((kwp / 1000).toFixed(4));
  const waterSavedM3Year = parseFloat(Math.max(0, coveredAreaM2 * (evaporationMmYear / 1000) * suppressionFactor).toFixed(2));
  const waterSavedLitersYear = Math.round(waterSavedM3Year * 1000);

  const ghiVal = Number(input.ghiKwhM2Day);
  const annualKwh = (Number.isFinite(ghiVal) && ghiVal > 0 && kwp > 0)
    ? Math.round(kwp * ghiVal * 365 * FPV_PERFORMANCE_RATIO * (1 + coolingGainPct / 100))
    : null;

  const simulatorKwp = kwp > 0 ? sanitizeSimulatorKwp(kwp) : null;
  const simulatorUrl = (kwp > 0 && simulatorKwp)
    ? buildFloatingPvSimulatorUrl(kwp, input.points || null, input.customLoc || '')
    : null;

  return {
    available: true,
    waterAreaM2: parseFloat(waterAreaM2.toFixed(2)),
    waterAreaHa,
    coveredAreaM2,
    coveredAreaHa,
    coveragePct,
    coverageCapped,
    evaporationMmYear,
    suppressionFactor,
    suppressionPct,
    coolingGainPct,
    fpvKwpPerM2,
    kwp,
    mwp,
    annualKwh,
    waterSavedM3Year,
    waterSavedLitersYear,
    simulatorKwp,
    simulatorUrl
  };
}

function getCurrentPinWindSpeed80m() {
  if (
    currentMetrics.windProfile &&
    currentMetrics.windProfile.available &&
    currentMetrics.windProfile.hubHeightM === 80 &&
    typeof currentMetrics.windProfile.vHub === 'number' &&
    Number.isFinite(currentMetrics.windProfile.vHub) &&
    currentMetrics.windProfile.vHub > 0
  ) {
    return parseFloat(currentMetrics.windProfile.vHub.toFixed(2));
  }
  if (
    typeof currentMetrics.windSpeed80mAvg === 'number' &&
    Number.isFinite(currentMetrics.windSpeed80mAvg) &&
    currentMetrics.windSpeed80mAvg > 0
  ) {
    return parseFloat(currentMetrics.windSpeed80mAvg.toFixed(2));
  }
  if (
    window.renewHubWindData &&
    typeof window.renewHubWindData.avg === 'number' &&
    Number.isFinite(window.renewHubWindData.avg) &&
    window.renewHubWindData.avg > 0
  ) {
    return parseFloat(window.renewHubWindData.avg.toFixed(2));
  }
  if (
    typeof currentMetrics.ws50m === 'number' &&
    Number.isFinite(currentMetrics.ws50m) &&
    currentMetrics.ws50m > 0
  ) {
    const extrapolated = currentMetrics.ws50m * Math.pow(80 / 50, WIND_SHEAR_ALPHA_FALLBACK);
    if (Number.isFinite(extrapolated) && extrapolated > 0) {
      return parseFloat(extrapolated.toFixed(2));
    }
  }
  return null;
}

function computeWindFarmGrossCapacityFactor(windSpeed80m) {
  if (typeof windSpeed80m !== 'number' || !Number.isFinite(windSpeed80m) || windSpeed80m < 3.0) {
    return 0;
  }
  if (windSpeed80m >= 12.0) {
    return WIND_FARM_MAX_GROSS_CF;
  }
  const t = (windSpeed80m - 3.0) / 9.0;
  const cf = WIND_FARM_MAX_GROSS_CF * Math.pow(t, 0.85);
  return Number.isFinite(cf) ? clampNumber(cf, 0, WIND_FARM_MAX_GROSS_CF) : 0;
}

function computeWindFarmMetrics(params = {}) {
  const input = (params && typeof params === 'object') ? params : {};

  const parseOptionalFinite = (val) => {
    if (val === undefined || val === null) return null;
    const raw = String(val).trim();
    if (raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  };

  let areaM2 = null;
  if (input.areaM2 !== undefined && input.areaM2 !== null && String(input.areaM2).trim() !== '') {
    const v = Number(String(input.areaM2).trim());
    if (Number.isFinite(v) && v > 0) areaM2 = v;
  } else if (input.areaHa !== undefined && input.areaHa !== null && String(input.areaHa).trim() !== '') {
    const v = Number(String(input.areaHa).trim());
    if (Number.isFinite(v) && v > 0) areaM2 = v * 10000;
  } else if (input.areaValue !== undefined && input.areaValue !== null && String(input.areaValue).trim() !== '') {
    const v = convertReservoirAreaToM2(input.areaValue, input.areaUnit === 'ha' ? 'ha' : 'm2');
    if (v !== null && Number.isFinite(v) && v > 0) areaM2 = v;
  }

  const rawRotor = parseOptionalFinite(input.rotorDiameterM);
  const rotorDiameterM = parseFloat(
    clampNumber(rawRotor !== null ? rawRotor : WIND_FARM_ROTOR_DEFAULT_M, WIND_FARM_ROTOR_MIN_M, WIND_FARM_ROTOR_MAX_M).toFixed(2)
  );

  const rawDownwind = parseOptionalFinite(input.downwindSpacingD);
  const downwindSpacingD = parseFloat(
    clampNumber(rawDownwind !== null ? rawDownwind : WIND_FARM_DOWNWIND_DEFAULT_D, WIND_FARM_SPACING_MIN_D, WIND_FARM_SPACING_MAX_D).toFixed(2)
  );

  const rawCrosswind = parseOptionalFinite(input.crosswindSpacingD);
  const crosswindSpacingD = parseFloat(
    clampNumber(rawCrosswind !== null ? rawCrosswind : WIND_FARM_CROSSWIND_DEFAULT_D, WIND_FARM_SPACING_MIN_D, WIND_FARM_SPACING_MAX_D).toFixed(2)
  );

  const rawWindSpeed = parseOptionalFinite(input.windSpeed80m);
  const windSpeed80m = parseFloat(
    clampNumber(rawWindSpeed !== null ? rawWindSpeed : WIND_FARM_SPEED_FALLBACK_MS, WIND_FARM_SPEED_MIN_MS, WIND_FARM_SPEED_MAX_MS).toFixed(2)
  );
  const windSpeedSource = typeof input.windSpeedSource === 'string' && input.windSpeedSource
    ? input.windSpeedSource
    : (rawWindSpeed !== null ? 'input' : 'fallback');

  const rawCo2 = parseOptionalFinite(input.co2FactorKgPerKwh);
  const co2FactorKgPerKwh = (rawCo2 !== null && rawCo2 > 0) ? rawCo2 : getCo2FactorKgPerKwh();

  const footprintPerTurbineM2 = parseFloat(((downwindSpacingD * rotorDiameterM) * (crosswindSpacingD * rotorDiameterM)).toFixed(2));
  const minAreaHa = parseFloat((footprintPerTurbineM2 / 10000).toFixed(4));
  const sweptAreaM2 = Math.PI * Math.pow(rotorDiameterM / 2, 2);
  const unitRatedKw = Math.max(1, Math.round((sweptAreaM2 * WIND_FARM_SPECIFIC_POWER_W_M2) / 1000));
  const iecClass = classifyIecWindClass(windSpeed80m);
  const grossCapacityFactor = parseFloat(computeWindFarmGrossCapacityFactor(windSpeed80m).toFixed(4));

  if (areaM2 === null || !Number.isFinite(areaM2) || areaM2 <= 0) {
    return {
      available: false,
      insufficientArea: false,
      areaM2: 0,
      areaHa: 0,
      areaKm2: 0,
      rotorDiameterM,
      downwindSpacingD,
      crosswindSpacingD,
      windSpeed80m,
      windSpeedSource,
      iecClass,
      footprintPerTurbineM2,
      minAreaHa,
      turbineCount: 0,
      unitRatedKw,
      totalCapacityKw: 0,
      totalCapacityMw: 0,
      powerDensityMwKm2: 0,
      wakeLossPct: 0,
      grossCapacityFactor,
      netAnnualMwh: 0,
      avoidedCo2TonsYear: 0,
      co2FactorKgPerKwh
    };
  }

  const areaHa = parseFloat((areaM2 / 10000).toFixed(4));
  const areaKm2 = parseFloat((areaM2 / 1e6).toFixed(6));
  const turbineCount = Math.floor(areaM2 / footprintPerTurbineM2);

  if (turbineCount <= 0) {
    return {
      available: true,
      insufficientArea: true,
      areaM2: parseFloat(areaM2.toFixed(2)),
      areaHa,
      areaKm2,
      rotorDiameterM,
      downwindSpacingD,
      crosswindSpacingD,
      windSpeed80m,
      windSpeedSource,
      iecClass,
      footprintPerTurbineM2,
      minAreaHa,
      turbineCount: 0,
      unitRatedKw,
      totalCapacityKw: 0,
      totalCapacityMw: 0,
      powerDensityMwKm2: 0,
      wakeLossPct: 0,
      grossCapacityFactor,
      netAnnualMwh: 0,
      avoidedCo2TonsYear: 0,
      co2FactorKgPerKwh
    };
  }

  const totalCapacityKw = turbineCount * unitRatedKw;
  const totalCapacityMw = parseFloat((totalCapacityKw / 1000).toFixed(3));
  const powerDensityMwKm2 = areaKm2 > 0 ? parseFloat((totalCapacityMw / areaKm2).toFixed(2)) : 0;

  // Trava do Crítico: perda por efeito esteira = 0% para <= 1 turbina; [5%, 12%] para >= 2 turbinas
  let wakeLossPct = 0;
  if (turbineCount >= 2) {
    const avgSpacingD = (downwindSpacingD + crosswindSpacingD) / 2;
    const tightness = clampNumber(
      (WIND_FARM_SPACING_MAX_D - avgSpacingD) / (WIND_FARM_SPACING_MAX_D - WIND_FARM_SPACING_MIN_D),
      0,
      1
    );
    const arrayFactor = clampNumber(Math.log2(turbineCount) / Math.log2(32), 0, 1);
    const rawWake = WIND_FARM_WAKE_LOSS_MIN_PCT + 4.8 * tightness + 2.2 * arrayFactor;
    wakeLossPct = parseFloat(clampNumber(rawWake, WIND_FARM_WAKE_LOSS_MIN_PCT, WIND_FARM_WAKE_LOSS_MAX_PCT).toFixed(1));
  }

  const netAnnualMwh = parseFloat(
    (totalCapacityMw * HOURS_PER_YEAR * grossCapacityFactor * (1 - wakeLossPct / 100) * WIND_FARM_AVAILABILITY).toFixed(1)
  );
  const avoidedCo2TonsYear = parseFloat((netAnnualMwh * co2FactorKgPerKwh).toFixed(1));

  return {
    available: true,
    insufficientArea: false,
    areaM2: parseFloat(areaM2.toFixed(2)),
    areaHa,
    areaKm2,
    rotorDiameterM,
    downwindSpacingD,
    crosswindSpacingD,
    windSpeed80m,
    windSpeedSource,
    iecClass,
    footprintPerTurbineM2,
    minAreaHa,
    turbineCount,
    unitRatedKw,
    totalCapacityKw,
    totalCapacityMw,
    powerDensityMwKm2,
    wakeLossPct,
    grossCapacityFactor,
    netAnnualMwh,
    avoidedCo2TonsYear,
    co2FactorKgPerKwh
  };
}


const areaElevationCache = new Map();
const routeElevationCache = new Map();
const horizonElevationCache = new Map();
const horizonState = {
  status: 'idle',
  lat: null,
  lon: null,
  data: null,
  errorMessage: '',
  abortController: null,
  requestSeq: 0
};

function haversineDistanceM(lat1, lon1, lat2, lon2) {
  const a1 = Number(lat1);
  const o1 = Number(lon1);
  const a2 = Number(lat2);
  const o2 = Number(lon2);
  if (!Number.isFinite(a1) || !Number.isFinite(o1) || !Number.isFinite(a2) || !Number.isFinite(o2)) {
    return 0;
  }
  const RAD = Math.PI / 180;
  const dLat = (a2 - a1) * RAD;
  const dLon = normalizeLon180(o2 - o1) * RAD;
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = Math.min(1, Math.max(0, sinLat * sinLat + Math.cos(a1 * RAD) * Math.cos(a2 * RAD) * sinLon * sinLon));
  const dist = 2 * EARTH_MEAN_RADIUS_M * Math.asin(Math.sqrt(h));
  return Number.isFinite(dist) && dist >= 0 ? dist : 0;
}

function samplePolygonElevationPoints(points, maxVertices = AREA_ELEVATION_MAX_VERTICES) {
  if (!Array.isArray(points) || points.length < 3) return [];
  const valid = [];
  for (const p of points) {
    if (p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon))) {
      valid.push({
        lat: clampNumber(Number(p.lat), -90, 90),
        lon: clampNumber(normalizeLon180(Number(p.lon)), -180, 180),
        isCentroid: false
      });
    }
  }
  if (valid.length < 3) return [];

  const maxVertexLimit = Math.max(1, AREA_ELEVATION_MAX_TOTAL_POINTS - 1);
  const requested = Math.floor(Number(maxVertices) || AREA_ELEVATION_MAX_VERTICES);
  const limit = Math.min(maxVertexLimit, Math.max(3, requested));
  const sampled = [];
  if (valid.length <= limit) {
    for (const pt of valid) sampled.push(pt);
  } else {
    for (let i = 0; i < limit; i++) {
      const idx = Math.floor((i * valid.length) / limit);
      sampled.push(valid[idx]);
    }
  }

  const centroid = computePolygonCentroid(valid);
  if (centroid && sampled.length < AREA_ELEVATION_MAX_TOTAL_POINTS) {
    sampled.push({ lat: centroid.lat, lon: centroid.lon, isCentroid: true });
  }
  return sampled.slice(0, AREA_ELEVATION_MAX_TOTAL_POINTS);
}

function computeTerrainSlopeScreening(samplePoints, elevations) {
  if (!Array.isArray(samplePoints) || !Array.isArray(elevations) || samplePoints.length < 2) {
    return null;
  }
  const len = Math.min(samplePoints.length, elevations.length);
  const paired = [];
  for (let i = 0; i < len; i++) {
    const pt = samplePoints[i];
    const elev = Number(elevations[i]);
    if (
      pt &&
      Number.isFinite(Number(pt.lat)) &&
      Number.isFinite(Number(pt.lon)) &&
      typeof elevations[i] === 'number' &&
      Number.isFinite(elev) &&
      elev > -500 &&
      elev < 9000
    ) {
      paired.push({
        lat: clampNumber(Number(pt.lat), -90, 90),
        lon: clampNumber(normalizeLon180(Number(pt.lon)), -180, 180),
        isCentroid: Boolean(pt.isCentroid),
        elev
      });
    }
  }
  if (paired.length < 2) return null;

  let minPoint = paired[0];
  let maxPoint = paired[0];
  for (let i = 1; i < paired.length; i++) {
    if (paired[i].elev < minPoint.elev) minPoint = paired[i];
    if (paired[i].elev > maxPoint.elev) maxPoint = paired[i];
  }

  const deltaH = Math.max(0, maxPoint.elev - minPoint.elev);
  const globalDistM = haversineDistanceM(minPoint.lat, minPoint.lon, maxPoint.lat, maxPoint.lon);
  const globalSlopePct = globalDistM >= AREA_SLOPE_MIN_DIST_M ? (deltaH / globalDistM) * 100 : 0;

  const centroid = paired.find((p) => p.isCentroid) || null;
  const vertices = paired.filter((p) => !p.isCentroid);

  const radialSlopes = [];
  if (centroid) {
    for (const v of vertices) {
      const distM = haversineDistanceM(v.lat, v.lon, centroid.lat, centroid.lon);
      if (distM >= AREA_SLOPE_MIN_DIST_M) {
        radialSlopes.push((Math.abs(v.elev - centroid.elev) / distM) * 100);
      }
    }
  }

  const edgeSlopes = [];
  if (vertices.length >= 2) {
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i];
      const b = vertices[(i + 1) % vertices.length];
      const distM = haversineDistanceM(a.lat, a.lon, b.lat, b.lon);
      if (distM >= AREA_SLOPE_MIN_DIST_M) {
        edgeSlopes.push((Math.abs(b.elev - a.elev) / distM) * 100);
      }
    }
  }

  let meanSlopePct = globalSlopePct;
  if (radialSlopes.length > 0) {
    const sum = radialSlopes.reduce((acc, v) => acc + v, 0);
    meanSlopePct = sum / radialSlopes.length;
  } else if (edgeSlopes.length > 0) {
    const sum = edgeSlopes.reduce((acc, v) => acc + v, 0);
    meanSlopePct = sum / edgeSlopes.length;
  }

  const safeMinElev = Number.isFinite(minPoint.elev) ? Number(minPoint.elev.toFixed(1)) : 0;
  const safeMaxElev = Number.isFinite(maxPoint.elev) ? Number(maxPoint.elev.toFixed(1)) : 0;
  const safeDeltaH = Number.isFinite(deltaH) ? Number(deltaH.toFixed(1)) : 0;
  const safeSlopePct = Number.isFinite(meanSlopePct) ? Number(meanSlopePct.toFixed(1)) : 0;
  const safeGlobalSlopePct = Number.isFinite(globalSlopePct) ? Number(globalSlopePct.toFixed(1)) : 0;

  return {
    minElevM: safeMinElev,
    maxElevM: safeMaxElev,
    deltaHM: safeDeltaH,
    slopePct: safeSlopePct,
    globalSlopePct: safeGlobalSlopePct,
    sampleCount: paired.length,
    highSlopeAlert: safeSlopePct > AREA_SLOPE_ALERT_PCT
  };
}

function buildAreaElevationCacheKey(samplePoints) {
  return samplePoints.map((p) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join(';');
}

function getCachedAreaElevation(key) {
  const entry = areaElevationCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > AREA_ELEVATION_CACHE_TTL_MS) {
    areaElevationCache.delete(key);
    return null;
  }
  areaElevationCache.delete(key);
  areaElevationCache.set(key, entry);
  return entry.data;
}

function setCachedAreaElevation(key, data) {
  if (!data) return;
  if (areaElevationCache.has(key)) {
    areaElevationCache.delete(key);
  } else if (areaElevationCache.size >= AREA_ELEVATION_CACHE_MAX_ENTRIES) {
    const oldestKey = areaElevationCache.keys().next().value;
    if (oldestKey !== undefined) areaElevationCache.delete(oldestKey);
  }
  areaElevationCache.set(key, { ts: Date.now(), data });
}

function cancelAreaTerrainWork() {
  if (areaMeasureState.terrainDebounceTimer !== null) {
    clearTimeout(areaMeasureState.terrainDebounceTimer);
    areaMeasureState.terrainDebounceTimer = null;
  }
  if (areaMeasureState.terrainAbortController) {
    try {
      areaMeasureState.terrainAbortController.abort();
    } catch (_) {}
    areaMeasureState.terrainAbortController = null;
  }
  areaMeasureState.terrainRequestSeq += 1;
}

function refreshCurrentSiteViabilitySync() {
  const computed = buildCurrentSiteViabilityScore();
  currentMetrics.viabilityScore = computed && computed.available ? computed : null;
  if (typeof updateMarkerPopup === 'function' && marker) {
    updateMarkerPopup();
  }
  emitRenewHubUpdate('renewhub:data-updated');
}

function resetAreaTerrainState() {
  const hadTerrain = areaMeasureState.terrainData !== null;
  cancelAreaTerrainWork();
  areaMeasureState.terrainStatus = 'idle';
  areaMeasureState.terrainData = null;
  if (hadTerrain) {
    refreshCurrentSiteViabilitySync();
  }
}

function scheduleAreaTerrainFetch() {
  cancelAreaTerrainWork();
  if (!areaMeasureState.active || areaMeasureState.points.length < 3) {
    areaMeasureState.terrainStatus = 'idle';
    areaMeasureState.terrainData = null;
    return;
  }

  const samplePoints = samplePolygonElevationPoints(areaMeasureState.points, AREA_ELEVATION_MAX_VERTICES);
  if (samplePoints.length < 2) {
    areaMeasureState.terrainStatus = 'idle';
    areaMeasureState.terrainData = null;
    return;
  }

  const cacheKey = buildAreaElevationCacheKey(samplePoints);
  const cached = getCachedAreaElevation(cacheKey);
  if (cached) {
    areaMeasureState.terrainStatus = 'ready';
    areaMeasureState.terrainData = cached;
    refreshCurrentSiteViabilitySync();
    return;
  }

  areaMeasureState.terrainStatus = 'loading';
  areaMeasureState.terrainData = null;
  refreshCurrentSiteViabilitySync();

  const scheduledSeq = areaMeasureState.terrainRequestSeq;
  areaMeasureState.terrainDebounceTimer = setTimeout(async () => {
    areaMeasureState.terrainDebounceTimer = null;
    if (scheduledSeq !== areaMeasureState.terrainRequestSeq || !areaMeasureState.active) {
      return;
    }

    const controller = new AbortController();
    areaMeasureState.terrainAbortController = controller;

    const latParam = samplePoints.map((p) => p.lat.toFixed(5)).join(',');
    const lonParam = samplePoints.map((p) => p.lon.toFixed(5)).join(',');
    const url = `${OPEN_METEO_ELEVATION_ENDPOINT}?latitude=${latParam}&longitude=${lonParam}`;

    try {
      const data = await fetchJsonWithTimeout(
        url,
        controller.signal,
        AREA_ELEVATION_TIMEOUT_MS,
        'Open-Meteo Elevation'
      );
      if (scheduledSeq !== areaMeasureState.terrainRequestSeq || !areaMeasureState.active) {
        return;
      }
      const elevations = Array.isArray(data && data.elevation) ? data.elevation : null;
      const screening = computeTerrainSlopeScreening(samplePoints, elevations);
      if (screening) {
        setCachedAreaElevation(cacheKey, screening);
        areaMeasureState.terrainStatus = 'ready';
        areaMeasureState.terrainData = screening;
        refreshCurrentSiteViabilitySync();
      } else {
        areaMeasureState.terrainStatus = 'unavailable';
        areaMeasureState.terrainData = null;
        refreshCurrentSiteViabilitySync();
      }
      renderAreaMeasurePanel();
    } catch (err) {
      if (scheduledSeq !== areaMeasureState.terrainRequestSeq || !areaMeasureState.active) {
        return;
      }
      if (err && (err.isSuperseded || (err.name === 'AbortError' && controller.signal.aborted))) {
        return;
      }
      areaMeasureState.terrainStatus = 'unavailable';
      areaMeasureState.terrainData = null;
      refreshCurrentSiteViabilitySync();
      renderAreaMeasurePanel();
    } finally {
      if (areaMeasureState.terrainAbortController === controller) {
        areaMeasureState.terrainAbortController = null;
      }
    }
  }, AREA_ELEVATION_DEBOUNCE_MS);
}

function formatAreaM2Display(areaM2) {
  if (!Number.isFinite(areaM2) || areaM2 <= 0) return '0 m²';
  if (areaM2 >= 10000) {
    const ha = areaM2 / 10000;
    return `${ha.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ha (${Math.round(areaM2).toLocaleString('pt-BR')} m²)`;
  }
  const digits = areaM2 < 100 ? 1 : 0;
  return `${areaM2.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })} m²`;
}

function formatPerimeterMDisplay(perimeterM) {
  if (!Number.isFinite(perimeterM) || perimeterM <= 0) return '0 m';
  if (perimeterM >= 1000) {
    const km = perimeterM / 1000;
    return `${km.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km (${Math.round(perimeterM).toLocaleString('pt-BR')} m)`;
  }
  const digits = perimeterM < 100 ? 1 : 0;
  return `${perimeterM.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })} m`;
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function validatePolygonImportFileSize(byteLength) {
  if (typeof byteLength !== 'number' || !Number.isFinite(byteLength) || byteLength < 0) {
    return { ok: false, error: 'Tamanho de arquivo inválido.' };
  }
  if (byteLength > POLYGON_IMPORT_MAX_BYTES) {
    return { ok: false, error: 'Arquivo muito grande: o limite máximo é 2 MB.' };
  }
  return { ok: true };
}

function normalizePolygonRingVertices(rawPairs) {
  if (!Array.isArray(rawPairs) || rawPairs.length === 0) {
    return { ok: false, error: 'Nenhuma coordenada válida encontrada no polígono.' };
  }
  const cleaned = [];
  for (let i = 0; i < rawPairs.length; i++) {
    const item = rawPairs[i];
    const lon = Array.isArray(item) ? item[0] : (item ? item.lon : NaN);
    const lat = Array.isArray(item) ? item[1] : (item ? item.lat : NaN);
    if (
      typeof lon !== 'number' ||
      typeof lat !== 'number' ||
      !Number.isFinite(lon) ||
      !Number.isFinite(lat)
    ) {
      return { ok: false, error: 'Coordenadas inválidas no polígono (valores não numéricos).' };
    }
    if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
      return { ok: false, error: 'Coordenadas fora dos limites geográficos (lon [-180, 180], lat [-90, 90]).' };
    }
    cleaned.push({ lat, lon });
  }

  if (cleaned.length >= 2) {
    const first = cleaned[0];
    const last = cleaned[cleaned.length - 1];
    if (Math.abs(first.lat - last.lat) <= 1e-9 && Math.abs(first.lon - last.lon) <= 1e-9) {
      cleaned.pop();
    }
  }

  if (cleaned.length < 3) {
    return { ok: false, error: 'O polígono precisa ter pelo menos 3 vértices distintos.' };
  }
  if (cleaned.length > POLYGON_MAX_VERTICES) {
    return {
      ok: false,
      error: `Polígono excede o limite de ${POLYGON_MAX_VERTICES} vértices (${cleaned.length} encontrados). Simplifique o traçado antes de importar.`
    };
  }
  return { ok: true, vertices: cleaned };
}

function getXmlElementsByLocalName(root, localName) {
  if (!root) return [];
  if (typeof root.getElementsByTagNameNS === 'function') {
    const nsNodes = root.getElementsByTagNameNS('*', localName);
    if (nsNodes && nsNodes.length > 0) {
      return Array.from(nsNodes);
    }
  }
  if (typeof root.getElementsByTagName === 'function') {
    const plainNodes = root.getElementsByTagName(localName);
    if (plainNodes && plainNodes.length > 0) {
      return Array.from(plainNodes);
    }
  }
  return [];
}

function parseKmlPolygon(xmlText, domParser = null) {
  if (typeof xmlText !== 'string' || !xmlText.trim()) {
    return { ok: false, error: 'Arquivo KML vazio.' };
  }
  const parser = domParser || (typeof DOMParser !== 'undefined' ? new DOMParser() : null);
  if (!parser || typeof parser.parseFromString !== 'function') {
    return { ok: false, error: 'Parser XML indisponível neste navegador.' };
  }

  let doc;
  try {
    doc = parser.parseFromString(xmlText, 'application/xml');
  } catch (_) {
    return { ok: false, error: 'Não foi possível interpretar o arquivo KML.' };
  }
  if (!doc) {
    return { ok: false, error: 'Documento KML inválido.' };
  }

  const parserErrors = getXmlElementsByLocalName(doc, 'parsererror');
  if (parserErrors.length > 0) {
    return { ok: false, error: 'Arquivo KML malformado (erro de sintaxe XML).' };
  }

  const polygons = getXmlElementsByLocalName(doc, 'Polygon');
  if (polygons.length === 0) {
    return { ok: false, error: 'Nenhum elemento <Polygon> encontrado no arquivo KML.' };
  }

  const polyEl = polygons[0];
  const outerBoundaries = getXmlElementsByLocalName(polyEl, 'outerBoundaryIs');
  const ringScope = outerBoundaries.length > 0 ? outerBoundaries[0] : polyEl;
  const linearRings = getXmlElementsByLocalName(ringScope, 'LinearRing');
  const coordScope = linearRings.length > 0 ? linearRings[0] : ringScope;
  const coordNodes = getXmlElementsByLocalName(coordScope, 'coordinates');
  if (coordNodes.length === 0) {
    return { ok: false, error: 'Elemento <coordinates> não encontrado no <Polygon> do KML.' };
  }

  const rawCoordText = String(coordNodes[0].textContent || '').trim();
  if (!rawCoordText) {
    return { ok: false, error: 'Lista de coordenadas vazia no KML.' };
  }

  const tokens = rawCoordText.split(/\s+/).filter(Boolean);
  const rawPairs = [];
  for (let i = 0; i < tokens.length; i++) {
    const parts = tokens[i].split(',');
    if (parts.length < 2 || parts.length > 3) {
      return { ok: false, error: 'Formato de coordenada KML inválido (esperado lon,lat[,alt]).' };
    }
    const lonStr = parts[0].trim();
    const latStr = parts[1].trim();
    if (!lonStr || !latStr) {
      return { ok: false, error: 'Coordenada KML incompleta (esperado lon,lat[,alt]).' };
    }
    const lon = Number(lonStr);
    const lat = Number(latStr);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      return { ok: false, error: 'Coordenada KML não numérica.' };
    }
    if (parts.length === 3 && parts[2].trim() !== '' && !Number.isFinite(Number(parts[2].trim()))) {
      return { ok: false, error: 'Altitude inválida na coordenada KML.' };
    }
    rawPairs.push({ lon, lat });
  }

  const ringResult = normalizePolygonRingVertices(rawPairs);
  if (!ringResult.ok) {
    return ringResult;
  }

  let polygonName = '';
  let ancestor = polyEl.parentNode;
  while (ancestor) {
    const local = ancestor.localName || ancestor.nodeName || '';
    if (String(local).toLowerCase().endsWith('placemark')) {
      const names = getXmlElementsByLocalName(ancestor, 'name');
      if (names.length > 0 && names[0].textContent) {
        polygonName = String(names[0].textContent).trim().slice(0, 120);
      }
      break;
    }
    ancestor = ancestor.parentNode;
  }

  return {
    ok: true,
    vertices: ringResult.vertices,
    name: polygonName,
    format: 'kml'
  };
}

function parseGeoJsonPolygon(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    return { ok: false, error: 'Arquivo GeoJSON vazio.' };
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (_) {
    return { ok: false, error: 'Arquivo GeoJSON inválido (JSON malformado).' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Estrutura GeoJSON inválida.' };
  }

  let geometry = null;
  let props = null;
  if (parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)) {
    for (const feat of parsed.features) {
      if (
        feat &&
        feat.type === 'Feature' &&
        feat.geometry &&
        (feat.geometry.type === 'Polygon' || feat.geometry.type === 'MultiPolygon')
      ) {
        geometry = feat.geometry;
        props = feat.properties && typeof feat.properties === 'object' ? feat.properties : null;
        break;
      }
    }
  } else if (parsed.type === 'Feature' && parsed.geometry) {
    if (parsed.geometry.type === 'Polygon' || parsed.geometry.type === 'MultiPolygon') {
      geometry = parsed.geometry;
      props = parsed.properties && typeof parsed.properties === 'object' ? parsed.properties : null;
    }
  } else if (parsed.type === 'Polygon' || parsed.type === 'MultiPolygon') {
    geometry = parsed;
  }

  if (!geometry || !Array.isArray(geometry.coordinates)) {
    return { ok: false, error: 'Nenhum Polygon ou MultiPolygon encontrado no GeoJSON.' };
  }

  let outerRing = null;
  if (geometry.type === 'Polygon') {
    outerRing = Array.isArray(geometry.coordinates[0]) ? geometry.coordinates[0] : null;
  } else if (geometry.type === 'MultiPolygon') {
    const firstPoly = Array.isArray(geometry.coordinates[0]) ? geometry.coordinates[0] : null;
    outerRing = firstPoly && Array.isArray(firstPoly[0]) ? firstPoly[0] : null;
  }

  if (!Array.isArray(outerRing) || outerRing.length === 0) {
    return { ok: false, error: 'Anel externo de coordenadas ausente no GeoJSON.' };
  }

  const rawPairs = [];
  for (let i = 0; i < outerRing.length; i++) {
    const coord = outerRing[i];
    if (!Array.isArray(coord) || coord.length < 2) {
      return { ok: false, error: 'Par de coordenadas GeoJSON inválido (esperado [lon, lat]).' };
    }
    rawPairs.push([coord[0], coord[1]]);
  }

  const ringResult = normalizePolygonRingVertices(rawPairs);
  if (!ringResult.ok) {
    return ringResult;
  }

  const rawName = (props && (props.name || props.title || props.label)) || parsed.name || '';
  const polygonName = typeof rawName === 'string' ? rawName.trim().slice(0, 120) : '';

  return {
    ok: true,
    vertices: ringResult.vertices,
    name: polygonName,
    format: 'geojson'
  };
}

function buildClosedPolygonRing(vertices) {
  if (!Array.isArray(vertices) || vertices.length < 3) return [];
  const ring = [];
  for (const p of vertices) {
    if (p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon))) {
      ring.push({
        lat: clampNumber(Number(p.lat), -90, 90),
        lon: clampNumber(normalizeLon180(Number(p.lon)), -180, 180)
      });
    }
  }
  if (ring.length < 3) return [];
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (Math.abs(first.lat - last.lat) > 1e-9 || Math.abs(first.lon - last.lon) > 1e-9) {
    ring.push({ lat: first.lat, lon: first.lon });
  }
  return ring;
}

function buildPolygonGeoJson(vertices, meta = {}) {
  const closedRing = buildClosedPolygonRing(vertices);
  if (closedRing.length < 4) return null;
  const coordinates = [closedRing.map((p) => [Number(p.lon.toFixed(6)), Number(p.lat.toFixed(6))])];
  const safeName = typeof meta.name === 'string' && meta.name.trim()
    ? meta.name.trim().slice(0, 120)
    : 'Polígono RenewHub';
  const toOptNum = (v, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(d)) : null);

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {
          name: safeName,
          area_m2: toOptNum(meta.area_m2, 2),
          perimeter_m: toOptNum(meta.perimeter_m, 2),
          gcr: toOptNum(meta.gcr, 2),
          kwp_max: toOptNum(meta.kwp_max, 2),
          slope_pct: toOptNum(meta.slope_pct, 1),
          exported_at: new Date().toISOString()
        },
        geometry: {
          type: 'Polygon',
          coordinates
        }
      }
    ]
  };
}

function buildPolygonKml(vertices, meta = {}) {
  const closedRing = buildClosedPolygonRing(vertices);
  if (closedRing.length < 4) return null;
  const safeName = typeof meta.name === 'string' && meta.name.trim()
    ? meta.name.trim().slice(0, 120)
    : 'Polígono RenewHub';
  const fmt = (v, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : '');
  const coordsStr = closedRing
    .map((p) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)},0`)
    .join(' ');

  const descParts = [];
  if (typeof meta.area_m2 === 'number' && Number.isFinite(meta.area_m2)) descParts.push(`Área: ${meta.area_m2.toFixed(1)} m²`);
  if (typeof meta.perimeter_m === 'number' && Number.isFinite(meta.perimeter_m)) descParts.push(`Perímetro: ${meta.perimeter_m.toFixed(1)} m`);
  if (typeof meta.gcr === 'number' && Number.isFinite(meta.gcr)) descParts.push(`GCR: ${meta.gcr.toFixed(2)}`);
  if (typeof meta.kwp_max === 'number' && Number.isFinite(meta.kwp_max)) descParts.push(`kWp máximo: ${meta.kwp_max.toFixed(2)} kWp`);
  if (typeof meta.slope_pct === 'number' && Number.isFinite(meta.slope_pct)) descParts.push(`Declividade média: ${meta.slope_pct.toFixed(1)}%`);

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<kml xmlns="http://www.opengis.net/kml/2.2">',
    '  <Document>',
    `    <name>${escapeXml(safeName)}</name>`,
    '    <Placemark>',
    `      <name>${escapeXml(safeName)}</name>`,
    `      <description>${escapeXml(descParts.join(' | '))}</description>`,
    '      <ExtendedData>',
    `        <Data name="area_m2"><value>${escapeXml(fmt(meta.area_m2, 2))}</value></Data>`,
    `        <Data name="perimeter_m"><value>${escapeXml(fmt(meta.perimeter_m, 2))}</value></Data>`,
    `        <Data name="gcr"><value>${escapeXml(fmt(meta.gcr, 2))}</value></Data>`,
    `        <Data name="kwp_max"><value>${escapeXml(fmt(meta.kwp_max, 2))}</value></Data>`,
    `        <Data name="slope_pct"><value>${escapeXml(fmt(meta.slope_pct, 1))}</value></Data>`,
    '      </ExtendedData>',
    '      <Polygon>',
    '        <outerBoundaryIs>',
    '          <LinearRing>',
    `            <coordinates>${coordsStr}</coordinates>`,
    '          </LinearRing>',
    '        </outerBoundaryIs>',
    '      </Polygon>',
    '    </Placemark>',
    '  </Document>',
    '</kml>'
  ].join('\n');
}

function updateAreaMeasureButtonState() {
  if (areaMeasureState.controlBtn) {
    areaMeasureState.controlBtn.classList.toggle('is-active', areaMeasureState.active);
    areaMeasureState.controlBtn.setAttribute('aria-pressed', areaMeasureState.active ? 'true' : 'false');
  }
  if (map && map.getContainer()) {
    map.getContainer().classList.toggle('is-area-measuring', areaMeasureState.active);
  }
}

function renderAreaMeasureGeometry() {
  if (!areaMeasureState.layerGroup) return;
  areaMeasureState.layerGroup.clearLayers();
  const pts = areaMeasureState.points;
  if (!pts.length) return;

  const latLngs = pts.map((p) => [p.lat, p.lon]);
  if (pts.length >= 3) {
    L.polygon(latLngs, {
      color: '#00d4ff',
      weight: 2.5,
      fillColor: '#34d399',
      fillOpacity: 0.24,
      interactive: false
    }).addTo(areaMeasureState.layerGroup);
  } else if (pts.length === 2) {
    L.polyline(latLngs, {
      color: '#00d4ff',
      weight: 2,
      dashArray: '6 5',
      interactive: false
    }).addTo(areaMeasureState.layerGroup);
  }

  if (pts.length <= AREA_VERTEX_MARKER_MAX) {
    pts.forEach((p, idx) => {
      L.marker([p.lat, p.lon], {
        icon: L.divIcon({
          className: 'map-area-vertex-icon',
          html: `<span class="map-area-vertex-dot">${idx + 1}</span>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11]
        }),
        interactive: false,
        keyboard: false
      }).addTo(areaMeasureState.layerGroup);
    });
  }
}

function renderAreaMeasurePanel() {
  const panel = areaMeasureState.panelEl;
  if (!panel) return;
  if (!areaMeasureState.active) {
    panel.classList.add('is-hidden');
    panel.innerHTML = '';
    return;
  }

  panel.classList.remove('is-hidden');
  const count = areaMeasureState.points.length;
  const hasPolygon = count >= 3;
  const est = computeAreaPvEstimate(
    areaMeasureState.points,
    areaMeasureState.gcrProfile,
    areaMeasureState.polygonName
  );

  const isFpvMode = areaMeasureState.mode === 'fpv';
  const isWindMode = areaMeasureState.mode === 'wind';
  const gcrButtonsHtml = Object.values(AREA_GCR_PROFILES).map((prof) => {
    const selected = !isFpvMode && !isWindMode && prof.id === est.profile.id;
    return `<button type="button" class="map-area-gcr-btn ${selected ? 'is-selected' : ''}" data-area-gcr="${prof.id}" aria-pressed="${selected ? 'true' : 'false'}">${escapeHtml(prof.label)}<span class="map-area-gcr-sub">GCR ${prof.gcr.toFixed(2)}</span></button>`;
  }).join('')
    + `<button type="button" class="map-area-gcr-btn is-fpv ${isFpvMode ? 'is-selected' : ''}" data-area-mode="fpv" aria-pressed="${isFpvMode ? 'true' : 'false'}">Flutuante (FPV)<span class="map-area-gcr-sub">Reservatório • ≤60%</span></button>`
    + `<button type="button" class="map-area-gcr-btn is-wind ${isWindMode ? 'is-selected' : ''}" data-area-mode="wind" aria-pressed="${isWindMode ? 'true' : 'false'}">Parque Eólico<span class="map-area-gcr-sub">IEC 61400-1 • 3D–8D • Esteira</span></button>`;

  const metricsHtml = hasPolygon
    ? `
      <div class="map-area-metrics">
        <div class="map-area-metric">
          <span class="map-area-metric-label">Área total</span>
          <span class="map-area-metric-value">${escapeHtml(formatAreaM2Display(est.totalAreaM2))}</span>
        </div>
        <div class="map-area-metric">
          <span class="map-area-metric-label">Perímetro</span>
          <span class="map-area-metric-value">${escapeHtml(formatPerimeterMDisplay(est.perimeterM))}</span>
        </div>
        <div class="map-area-metric">
          <span class="map-area-metric-label">Área útil (GCR ${est.profile.gcr.toFixed(2)})</span>
          <span class="map-area-metric-value">${escapeHtml(formatAreaM2Display(est.usableAreaM2))}</span>
        </div>
        <div class="map-area-metric">
          <span class="map-area-metric-label">Módulos (${AREA_MODULE_WP} Wp • 2,58 m²)</span>
          <span class="map-area-metric-value">${est.modules.toLocaleString('pt-BR')} un.</span>
        </div>
        <div class="map-area-metric">
          <span class="map-area-metric-label">Potência máxima (kWp)</span>
          <span class="map-area-metric-value is-accent">${est.kwp.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kWp</span>
        </div>
      </div>
    `
    : `<p class="map-area-hint">Clique no mapa para marcar vértices ou importe um arquivo <strong>.kml</strong> / <strong>.geojson</strong>. Mínimo de <strong>3 vértices</strong> (faltam ${Math.max(0, 3 - count)}).</p>`;

  let terrainHtml = '';
  if (hasPolygon) {
    if (areaMeasureState.terrainStatus === 'loading') {
      terrainHtml = `
        <div class="map-area-terrain">
          <div class="map-area-terrain-header">
            <span class="map-area-terrain-title">Triagem de terreno</span>
            <span class="map-area-terrain-note">Open-Meteo • preliminar</span>
          </div>
          <p class="map-area-terrain-status">Amostrando elevação e declividade…</p>
        </div>
      `;
    } else if (areaMeasureState.terrainStatus === 'ready' && areaMeasureState.terrainData) {
      const td = areaMeasureState.terrainData;
      const alertHtml = td.highSlopeAlert
        ? '<div class="map-area-slope-alert" role="status">⚠️ Declividade &gt; 15% — impacto em tracker 1-eixo / terraplanagem</div>'
        : '';
      terrainHtml = `
        <div class="map-area-terrain">
          <div class="map-area-terrain-header">
            <span class="map-area-terrain-title">Triagem de terreno</span>
            <span class="map-area-terrain-note">Preliminar (${td.sampleCount} pts)</span>
          </div>
          <div class="map-area-terrain-grid">
            <div>
              <span class="map-area-metric-label">Desnível</span>
              <span class="map-area-terrain-val">${td.deltaHM.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m</span>
              <span class="map-area-terrain-sub">Elev. ${td.minElevM.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 })}–${td.maxElevM.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 })} m</span>
            </div>
            <div>
              <span class="map-area-metric-label">Declividade média est.</span>
              <span class="map-area-terrain-val ${td.highSlopeAlert ? 'is-warn' : ''}">${td.slopePct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</span>
              <span class="map-area-terrain-sub">Global máx–mín: ${td.globalSlopePct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</span>
            </div>
          </div>
          ${alertHtml}
        </div>
      `;
    } else if (areaMeasureState.terrainStatus === 'unavailable') {
      terrainHtml = `
        <div class="map-area-terrain">
          <div class="map-area-terrain-header">
            <span class="map-area-terrain-title">Triagem de terreno</span>
            <span class="map-area-terrain-note">Preliminar</span>
          </div>
          <p class="map-area-terrain-status">Indisponível</p>
        </div>
      `;
    }
  }

  let fpvBodyHtml = '';
  let fpvMetrics = null;
  if (isFpvMode) {
    fpvMetrics = computeCurrentFpvMetrics(est.totalAreaM2, hasPolygon);
    areaMeasureState.fpvLastMetrics = fpvMetrics;
    const usingPolygon = hasPolygon && !(typeof areaMeasureState.fpvManualArea === 'string' && areaMeasureState.fpvManualArea.trim() !== '');
    const sourceLabel = usingPolygon
      ? `Polígono desenhado (${formatAreaM2Display(est.totalAreaM2)})`
      : 'Entrada manual de reservatório/açude';
    fpvBodyHtml = `
      <div class="map-area-fpv-box" data-fpv-container>
        <p class="map-area-fpv-source">Fonte da área: <strong data-fpv-source>${escapeHtml(sourceLabel)}</strong></p>
        <div class="map-area-fpv-grid">
          <div class="map-area-fpv-field is-full">
            <label class="map-area-fpv-label" for="fpv-manual-area">Área do espelho d'água (manual opcional se houver polígono)</label>
            <div class="map-area-fpv-row">
              <input id="fpv-manual-area" class="map-area-fpv-input" type="number" min="0" step="any" placeholder="${hasPolygon ? 'Usando polígono do mapa' : 'Ex.: 10000 ou 1'}" value="${escapeHtml(String(areaMeasureState.fpvManualArea || ''))}" data-fpv-input="manualArea">
              <select class="map-area-fpv-select" aria-label="Unidade de área do reservatório" data-fpv-input="areaUnit">
                <option value="m2" ${areaMeasureState.fpvAreaUnit === 'm2' ? 'selected' : ''}>m²</option>
                <option value="ha" ${areaMeasureState.fpvAreaUnit === 'ha' ? 'selected' : ''}>ha</option>
              </select>
            </div>
          </div>
          <div class="map-area-fpv-field">
            <label class="map-area-fpv-label" for="fpv-coverage-pct">Cobertura (%)</label>
            <input id="fpv-coverage-pct" class="map-area-fpv-input" type="number" min="1" max="60" step="1" value="${escapeHtml(String(areaMeasureState.fpvCoveragePct))}" data-fpv-input="coveragePct">
            <span class="map-area-fpv-helper">Limite ambiental ≤ 60%</span>
          </div>
          <div class="map-area-fpv-field">
            <label class="map-area-fpv-label" for="fpv-evap-mm">Evaporação (mm/ano)</label>
            <input id="fpv-evap-mm" class="map-area-fpv-input" type="number" min="${FPV_EVAP_UI_MIN_MM_YEAR}" max="${FPV_EVAP_UI_MAX_MM_YEAR}" step="50" value="${escapeHtml(String(areaMeasureState.fpvEvaporationMmYear))}" data-fpv-input="evaporationMmYear">
            <span class="map-area-fpv-helper">Faixa típica 1.200–2.400</span>
          </div>
          <div class="map-area-fpv-field">
            <label class="map-area-fpv-label" for="fpv-suppression-pct">Supressão evap. (%)</label>
            <input id="fpv-suppression-pct" class="map-area-fpv-input" type="number" min="70" max="85" step="1" value="${escapeHtml(String(areaMeasureState.fpvSuppressionPct))}" data-fpv-input="suppressionPct">
            <span class="map-area-fpv-helper">Realista 70%–85%</span>
          </div>
          <div class="map-area-fpv-field">
            <label class="map-area-fpv-label" for="fpv-cooling-pct">Ganho térmico (%)</label>
            <input id="fpv-cooling-pct" class="map-area-fpv-input" type="number" min="0" max="12" step="0.5" value="${escapeHtml(String(areaMeasureState.fpvCoolingGainPct))}" data-fpv-input="coolingGainPct">
            <span class="map-area-fpv-helper">Resfriamento 0%–12%</span>
          </div>
        </div>
        <p class="map-area-fpv-warn ${fpvMetrics && fpvMetrics.coverageCapped ? '' : 'is-hidden'}" data-fpv-cap-warning role="status">⚠️ Cobertura limitada ao teto ambiental de 60% do espelho d'água (ESMAP).</p>
        <div data-fpv-results></div>
      </div>
    `;
  } else {
    areaMeasureState.fpvLastMetrics = null;
  }

  let windBodyHtml = '';
  let windMetrics = null;
  if (isWindMode) {
    windMetrics = computeCurrentWindFarmMetrics(est.totalAreaM2, hasPolygon);
    areaMeasureState.windFarmLastMetrics = windMetrics;
    const usingPolygon = hasPolygon && !(typeof areaMeasureState.windManualArea === 'string' && areaMeasureState.windManualArea.trim() !== '');
    const sourceLabel = usingPolygon
      ? `Polígono desenhado (${formatAreaM2Display(est.totalAreaM2)})`
      : 'Entrada manual de terreno';
    const pinWind = getCurrentPinWindSpeed80m();
    const effectiveWindPlaceholder = pinWind !== null ? String(pinWind) : String(WIND_FARM_SPEED_FALLBACK_MS);
    const windHelper = pinWind !== null
      ? `Pin atual: ${pinWind.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m/s`
      : `Ref. padrão: ${WIND_FARM_SPEED_FALLBACK_MS.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m/s`;
    windBodyHtml = `
      <div class="map-area-wind-box" data-wind-container>
        <p class="map-area-wind-source">Fonte da área: <strong data-wind-source>${escapeHtml(sourceLabel)}</strong></p>
        <div class="map-area-fpv-grid">
          <div class="map-area-fpv-field is-full">
            <label class="map-area-fpv-label" for="wind-manual-area">Área do parque (manual opcional se houver polígono)</label>
            <div class="map-area-fpv-row">
              <input id="wind-manual-area" class="map-area-fpv-input" type="number" min="0" step="any" placeholder="${hasPolygon ? 'Usando polígono do mapa' : 'Ex.: 100 ha ou 1000000 m²'}" value="${escapeHtml(String(areaMeasureState.windManualArea || ''))}" data-wind-input="manualArea">
              <select class="map-area-fpv-select" aria-label="Unidade de área do parque eólico" data-wind-input="areaUnit">
                <option value="ha" ${areaMeasureState.windAreaUnit === 'ha' ? 'selected' : ''}>ha</option>
                <option value="m2" ${areaMeasureState.windAreaUnit === 'm2' ? 'selected' : ''}>m²</option>
              </select>
            </div>
          </div>
          <div class="map-area-fpv-field">
            <label class="map-area-fpv-label" for="wind-rotor-d">Rotor D (m)</label>
            <input id="wind-rotor-d" class="map-area-fpv-input" type="number" min="${WIND_FARM_ROTOR_MIN_M}" max="${WIND_FARM_ROTOR_MAX_M}" step="1" value="${escapeHtml(String(areaMeasureState.windRotorDiameterM))}" data-wind-input="rotorDiameterM">
            <span class="map-area-fpv-helper">Faixa IEC 5–200 m</span>
          </div>
          <div class="map-area-fpv-field">
            <label class="map-area-fpv-label" for="wind-speed-80m">Vento 80 m (m/s)</label>
            <input id="wind-speed-80m" class="map-area-fpv-input" type="number" min="${WIND_FARM_SPEED_MIN_MS}" max="${WIND_FARM_SPEED_MAX_MS}" step="0.1" placeholder="${escapeHtml(effectiveWindPlaceholder)}" value="${escapeHtml(String(areaMeasureState.windSpeed80mManual || (pinWind !== null ? pinWind : WIND_FARM_SPEED_FALLBACK_MS)))}" data-wind-input="windSpeed80m">
            <span class="map-area-fpv-helper">${escapeHtml(windHelper)}</span>
          </div>
          <div class="map-area-fpv-field">
            <label class="map-area-fpv-label" for="wind-downwind-d">Espaç. Downwind (D)</label>
            <input id="wind-downwind-d" class="map-area-fpv-input" type="number" min="${WIND_FARM_SPACING_MIN_D}" max="${WIND_FARM_SPACING_MAX_D}" step="0.5" value="${escapeHtml(String(areaMeasureState.windDownwindSpacingD))}" data-wind-input="downwindSpacingD">
            <span class="map-area-fpv-helper">Longitudinal 3D–8D</span>
          </div>
          <div class="map-area-fpv-field">
            <label class="map-area-fpv-label" for="wind-crosswind-d">Espaç. Crosswind (D)</label>
            <input id="wind-crosswind-d" class="map-area-fpv-input" type="number" min="${WIND_FARM_SPACING_MIN_D}" max="${WIND_FARM_SPACING_MAX_D}" step="0.5" value="${escapeHtml(String(areaMeasureState.windCrosswindSpacingD))}" data-wind-input="crosswindSpacingD">
            <span class="map-area-fpv-helper">Transversal 3D–8D</span>
          </div>
        </div>
        <div data-wind-results></div>
      </div>
    `;
  } else {
    areaMeasureState.windFarmLastMetrics = null;
  }

  const disabledSimLabel = isFpvMode
    ? 'Abrir no Simulador (informe área ou desenhe polígono)'
    : (isWindMode
      ? 'Simulador FV (use modo Solar/FPV)'
      : (hasPolygon
        ? 'Abrir no Simulador (área < 1 módulo)'
        : 'Abrir no Simulador (mín. 3 vértices)'));
  const simActionHtml = isFpvMode
    ? ((fpvMetrics && fpvMetrics.available && fpvMetrics.simulatorUrl)
      ? `<a class="map-area-sim-link" data-fpv-sim-link href="${escapeHtml(fpvMetrics.simulatorUrl)}">Abrir no Simulador (${escapeHtml(fpvMetrics.simulatorKwp)} kWp)</a>`
      : `<span class="map-area-sim-link is-disabled" data-fpv-sim-link aria-disabled="true">${escapeHtml(disabledSimLabel)}</span>`)
    : (isWindMode
      ? `<span class="map-area-sim-link is-disabled" aria-disabled="true">${escapeHtml(disabledSimLabel)}</span>`
      : ((hasPolygon && est.simulatorUrl && est.modules >= 1 && est.kwp > 0)
        ? `<a class="map-area-sim-link" href="${escapeHtml(est.simulatorUrl)}">Abrir no Simulador (${escapeHtml(est.simulatorKwp)} kWp)</a>`
        : `<span class="map-area-sim-link is-disabled" aria-disabled="true">${escapeHtml(disabledSimLabel)}</span>`));

  const panelTitle = isFpvMode
    ? 'Solar Flutuante (FPV)'
    : (isWindMode ? 'Parque Eólico (Polígono)' : 'Medidor de Área PV');

  panel.innerHTML = `
    <div class="map-area-header">
      <h3 class="map-area-title">${panelTitle}</h3>
      <span class="map-area-badge">Vértices: ${count}</span>
    </div>
    <p class="map-area-polygon-name is-hidden" data-area-polygon-name></p>
    <div class="map-area-import-notice is-hidden" data-area-import-notice role="status"></div>
    <div class="map-area-io-actions" role="group" aria-label="Importar e exportar polígono">
      <button type="button" class="map-area-io-btn" data-area-action="import-file">Importar KML/GeoJSON</button>
      <button type="button" class="map-area-io-btn" data-area-action="export-kml" ${!hasPolygon ? 'disabled' : ''}>Exportar KML</button>
      <button type="button" class="map-area-io-btn" data-area-action="export-geojson" ${!hasPolygon ? 'disabled' : ''}>Exportar GeoJSON</button>
    </div>
    <div class="map-area-gcr-group" role="group" aria-label="Modo de dimensionamento em área">${gcrButtonsHtml}</div>
    ${isFpvMode ? fpvBodyHtml : (isWindMode ? windBodyHtml : metricsHtml)}
    ${(isFpvMode || isWindMode) ? '' : terrainHtml}
    ${(isFpvMode || isWindMode) ? '' : `
      <details class="map-area-fvt" ${(est.profile.id === 'ground' || est.profile.id === 'tracker') ? 'open' : ''}>
        <summary class="map-area-fvt-summary">
          <span>Fixo vs. Tracker 1-Eixo (HSAT)</span>
          <span class="map-area-fvt-sub">LCOE • PVWatts</span>
        </summary>
        <div class="map-area-fvt-controls">
          <div class="map-area-fvt-field">
            <label for="fvt-gcr-fixed">GCR Fixo</label>
            <input id="fvt-gcr-fixed" type="number" min="0.25" max="0.65" step="0.01" value="${escapeHtml(String(areaMeasureState.fvtGcrFixed))}" data-fvt-input="gcrFixed" aria-label="GCR da estrutura fixa (0,25 a 0,65)">
          </div>
          <div class="map-area-fvt-field">
            <label for="fvt-gcr-tracker">GCR Tracker</label>
            <input id="fvt-gcr-tracker" type="number" min="0.25" max="0.65" step="0.01" value="${escapeHtml(String(areaMeasureState.fvtGcrTracker))}" data-fvt-input="gcrTracker" aria-label="GCR do tracker 1-eixo (0,25 a 0,65)">
          </div>
          <div class="map-area-fvt-field">
            <label for="fvt-om-delta">Δ O&amp;M (%/ano)</label>
            <input id="fvt-om-delta" type="number" min="0" max="3" step="0.1" value="${escapeHtml(String(areaMeasureState.fvtOmDeltaPct))}" data-fvt-input="omDeltaPct" aria-label="Delta de O&amp;M anual do tracker em % do CAPEX">
          </div>
        </div>
        <div class="map-area-fvt-results" data-fvt-results></div>
      </details>
    `}
    <div class="map-area-actions">
      <button type="button" class="map-area-action-btn" data-area-action="undo" ${count === 0 ? 'disabled' : ''}>Desfazer</button>
      <button type="button" class="map-area-action-btn" data-area-action="clear" ${count === 0 && !areaMeasureState.fpvManualArea && !areaMeasureState.windManualArea ? 'disabled' : ''}>Limpar</button>
      <button type="button" class="map-area-action-btn" data-area-action="close">Fechar</button>
      <span class="map-area-sim-slot" data-fpv-sim-slot>${simActionHtml}</span>
    </div>
  `;

  if (isFpvMode) {
    renderFpvResultsIntoPanel(panel, fpvMetrics, est.totalAreaM2, hasPolygon);
  } else if (isWindMode) {
    renderWindFarmResultsIntoPanel(panel, windMetrics, est.totalAreaM2, hasPolygon);
  } else {
    const fvtMetrics = computeCurrentFixedVsTracker(hasPolygon ? est.totalAreaM2 : null);
    areaMeasureState.fvtLastMetrics = fvtMetrics && fvtMetrics.available ? fvtMetrics : null;
    currentMetrics.fixedVsTracker = areaMeasureState.fvtLastMetrics;
    renderFixedVsTrackerResultsIntoPanel(panel, fvtMetrics);
  }

  // Render external KML/GeoJSON metadata and status strictly via textContent (zero innerHTML)
  const nameEl = panel.querySelector('[data-area-polygon-name]');
  if (nameEl && areaMeasureState.polygonName) {
    nameEl.textContent = `Polígono: ${areaMeasureState.polygonName}`;
    nameEl.title = areaMeasureState.polygonName;
    nameEl.classList.remove('is-hidden');
  }
  const noticeEl = panel.querySelector('[data-area-import-notice]');
  if (noticeEl && areaMeasureState.importNotice) {
    noticeEl.textContent = areaMeasureState.importNotice;
    noticeEl.classList.remove('is-hidden', 'is-success', 'is-error', 'is-info');
    const kind = areaMeasureState.importNoticeType === 'error'
      ? 'is-error'
      : (areaMeasureState.importNoticeType === 'success' ? 'is-success' : 'is-info');
    noticeEl.classList.add(kind);
  }
}

function addAreaMeasureVertex(lat, lon) {
  const safeLat = Number(lat);
  const safeLon = normalizeLon180(lon);
  if (!Number.isFinite(safeLat) || !Number.isFinite(safeLon)) return;
  areaMeasureState.points.push({ lat: safeLat, lon: safeLon });
  renderAreaMeasureGeometry();
  scheduleAreaTerrainFetch();
  renderAreaMeasurePanel();
}

function setAreaImportNotice(message, type = 'info') {
  areaMeasureState.importNotice = typeof message === 'string' ? message.slice(0, 240) : '';
  areaMeasureState.importNoticeType = type;
}

function getCurrentAreaExportMeta() {
  const est = computeAreaPvEstimate(
    areaMeasureState.points,
    areaMeasureState.gcrProfile,
    areaMeasureState.polygonName
  );
  const slopePct = (areaMeasureState.terrainStatus === 'ready' && areaMeasureState.terrainData)
    ? areaMeasureState.terrainData.slopePct
    : null;
  return {
    name: areaMeasureState.polygonName || currentLocationLabel || 'Polígono RenewHub',
    area_m2: est.totalAreaM2,
    perimeter_m: est.perimeterM,
    gcr: est.profile.gcr,
    kwp_max: est.kwp,
    slope_pct: slopePct
  };
}

function exportAreaMeasureGeoJson() {
  if (areaMeasureState.points.length < 3) return;
  const geojson = buildPolygonGeoJson(areaMeasureState.points, getCurrentAreaExportMeta());
  if (!geojson) return;
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerFileDownload(
    JSON.stringify(geojson, null, 2),
    'application/geo+json;charset=utf-8',
    `renewhub-poligono_${dateStamp}.geojson`
  );
  setAreaImportNotice('Polígono exportado em GeoJSON.', 'success');
  renderAreaMeasurePanel();
}

function exportAreaMeasureKml() {
  if (areaMeasureState.points.length < 3) return;
  const kml = buildPolygonKml(areaMeasureState.points, getCurrentAreaExportMeta());
  if (!kml) return;
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerFileDownload(
    kml,
    'application/vnd.google-earth.kml+xml;charset=utf-8',
    `renewhub-poligono_${dateStamp}.kml`
  );
  setAreaImportNotice('Polígono exportado em KML.', 'success');
  renderAreaMeasurePanel();
}

function applyImportedPolygon(parsed, fallbackFileName = '') {
  if (!parsed || !parsed.ok || !Array.isArray(parsed.vertices) || parsed.vertices.length < 3) {
    setAreaImportNotice((parsed && parsed.error) || 'Não foi possível importar o polígono.', 'error');
    renderAreaMeasurePanel();
    return;
  }
  const cleanFallback = typeof fallbackFileName === 'string'
    ? fallbackFileName.replace(/\.(kml|geojson|json)$/i, '').trim().slice(0, 120)
    : '';
  areaMeasureState.points = parsed.vertices.map((p) => ({ lat: p.lat, lon: p.lon }));
  areaMeasureState.polygonName = parsed.name || cleanFallback || 'Polígono importado';
  setAreaImportNotice(
    `Polígono importado (${parsed.format ? parsed.format.toUpperCase() : 'arquivo'} · ${areaMeasureState.points.length} vértices).`,
    'success'
  );
  if (!areaMeasureState.active) {
    if (compareState.active) clearCompareMode();
    if (distanceMeasureState.active) exitDistanceMeasureMode();
    areaMeasureState.active = true;
    updateAreaMeasureButtonState();
  }
  renderAreaMeasureGeometry();
  scheduleAreaTerrainFetch();
  renderAreaMeasurePanel();

  if (map && typeof L !== 'undefined' && typeof L.latLngBounds === 'function') {
    const bounds = L.latLngBounds(areaMeasureState.points.map((p) => [p.lat, p.lon]));
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 18 });
    }
  }
}

function handleAreaImportFileChange(ev) {
  const input = ev && ev.target ? ev.target : areaMeasureState.fileInputEl;
  const file = input && input.files && input.files[0] ? input.files[0] : null;
  if (input) input.value = '';
  if (!file) return;

  const sizeCheck = validatePolygonImportFileSize(file.size);
  if (!sizeCheck.ok) {
    setAreaImportNotice(sizeCheck.error, 'error');
    renderAreaMeasurePanel();
    return;
  }

  const fileName = typeof file.name === 'string' ? file.name : '';
  const reader = new FileReader();
  reader.onload = () => {
    const text = typeof reader.result === 'string' ? reader.result : '';
    const lower = fileName.toLowerCase();
    const trimmed = text.trim();
    const isKml = lower.endsWith('.kml') || (!lower.endsWith('.geojson') && !lower.endsWith('.json') && trimmed.startsWith('<'));
    const result = isKml ? parseKmlPolygon(text) : parseGeoJsonPolygon(text);
    applyImportedPolygon(result, fileName);
  };
  reader.onerror = () => {
    setAreaImportNotice('Erro ao ler o arquivo selecionado.', 'error');
    renderAreaMeasurePanel();
  };
  reader.readAsText(file, 'UTF-8');
}

function computeCurrentFpvMetrics(polygonAreaM2, hasPolygon) {
  const manualRaw = typeof areaMeasureState.fpvManualArea === 'string'
    ? areaMeasureState.fpvManualArea.trim()
    : '';
  const manualM2 = manualRaw !== ''
    ? convertReservoirAreaToM2(manualRaw, areaMeasureState.fpvAreaUnit)
    : null;
  const effectiveAreaM2 = manualM2 !== null
    ? manualM2
    : (hasPolygon && Number.isFinite(polygonAreaM2) && polygonAreaM2 > 0 ? polygonAreaM2 : null);

  const ghiVal = (typeof currentMetrics.climatologyGhi === 'number' && Number.isFinite(currentMetrics.climatologyGhi) && currentMetrics.climatologyGhi > 0)
    ? currentMetrics.climatologyGhi
    : null;

  return computeFloatingPvMetrics({
    waterAreaM2: effectiveAreaM2,
    coveragePct: areaMeasureState.fpvCoveragePct,
    evaporationMmYear: areaMeasureState.fpvEvaporationMmYear,
    suppressionPct: areaMeasureState.fpvSuppressionPct,
    coolingGainPct: areaMeasureState.fpvCoolingGainPct,
    ghiKwhM2Day: ghiVal,
    points: hasPolygon ? areaMeasureState.points : null,
    customLoc: areaMeasureState.polygonName
  });
}

function renderFpvResultsIntoPanel(panel, fpv, polygonAreaM2, hasPolygon) {
  if (!panel) return;
  const resultsEl = panel.querySelector('[data-fpv-results]');
  const sourceEl = panel.querySelector('[data-fpv-source]');
  const warnEl = panel.querySelector('[data-fpv-cap-warning]');
  const simSlotEl = panel.querySelector('[data-fpv-sim-slot]');

  if (sourceEl) {
    const manualRaw = typeof areaMeasureState.fpvManualArea === 'string' ? areaMeasureState.fpvManualArea.trim() : '';
    const usingPolygon = hasPolygon && manualRaw === '';
    sourceEl.textContent = usingPolygon
      ? `Polígono desenhado (${formatAreaM2Display(polygonAreaM2)})`
      : 'Entrada manual de reservatório/açude';
  }

  if (warnEl) {
    if (fpv && fpv.coverageCapped) {
      warnEl.classList.remove('is-hidden');
    } else {
      warnEl.classList.add('is-hidden');
    }
  }

  if (resultsEl) {
    resultsEl.textContent = '';
    if (!fpv || !fpv.available) {
      const p = document.createElement('p');
      p.className = 'map-area-hint';
      p.textContent = 'Desenhe um polígono sobre o reservatório (mín. 3 vértices) ou informe a área manual acima (m² ou ha).';
      resultsEl.appendChild(p);
    } else {
      const waterCard = document.createElement('div');
      waterCard.className = 'map-area-fpv-water-card';
      const wLabel = document.createElement('span');
      wLabel.className = 'map-area-fpv-water-label';
      wLabel.textContent = '💧 Água salva da evaporação (supressão ' + fpv.suppressionPct + '%)';
      const wVal = document.createElement('span');
      wVal.className = 'map-area-fpv-water-val';
      wVal.textContent = fpv.waterSavedM3Year.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' m³/ano';
      const wSub = document.createElement('span');
      wSub.className = 'map-area-fpv-water-sub';
      wSub.textContent = 'Evaporação ' + fpv.evaporationMmYear.toLocaleString('pt-BR') + ' mm/ano • Cobertura ' + fpv.coveragePct.toLocaleString('pt-BR') + '%';
      waterCard.appendChild(wLabel);
      waterCard.appendChild(wVal);
      waterCard.appendChild(wSub);
      resultsEl.appendChild(waterCard);

      const grid = document.createElement('div');
      grid.className = 'map-area-metrics';

      const kwpText = fpv.kwp >= 1000
        ? fpv.mwp.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' MWp (' + fpv.kwp.toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' kWp)'
        : fpv.kwp.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' kWp';

      const items = [
        { label: 'Potência FPV est.', value: kwpText, accent: true },
        { label: 'Área coberta (' + fpv.coveragePct + '%)', value: formatAreaM2Display(fpv.coveredAreaM2), accent: false },
        { label: 'Ganho térmico água', value: '+' + fpv.coolingGainPct.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%', accent: false },
        {
          label: fpv.annualKwh !== null ? 'Geração est. c/ ganho' : 'Espelho total',
          value: fpv.annualKwh !== null
            ? (fpv.annualKwh >= 1000000
              ? (fpv.annualKwh / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' MWh/ano'
              : fpv.annualKwh.toLocaleString('pt-BR') + ' kWh/ano')
            : formatAreaM2Display(fpv.waterAreaM2),
          accent: false
        }
      ];

      for (const item of items) {
        const box = document.createElement('div');
        box.className = 'map-area-metric';
        const lbl = document.createElement('span');
        lbl.className = 'map-area-metric-label';
        lbl.textContent = item.label;
        const val = document.createElement('span');
        val.className = 'map-area-metric-value' + (item.accent ? ' is-accent' : '');
        val.textContent = item.value;
        box.appendChild(lbl);
        box.appendChild(val);
        grid.appendChild(box);
      }
      resultsEl.appendChild(grid);
    }
  }

  const clearBtn = panel.querySelector('[data-area-action="clear"]');
  if (clearBtn) {
    const hasManual = typeof areaMeasureState.fpvManualArea === 'string' && areaMeasureState.fpvManualArea.trim() !== '';
    clearBtn.disabled = areaMeasureState.points.length === 0 && !hasManual;
  }

  if (simSlotEl) {
    simSlotEl.textContent = '';
    if (fpv && fpv.available && fpv.simulatorUrl && fpv.simulatorKwp) {
      const a = document.createElement('a');
      a.className = 'map-area-sim-link';
      a.href = fpv.simulatorUrl;
      a.textContent = `Abrir no Simulador (${fpv.simulatorKwp} kWp)`;
      simSlotEl.appendChild(a);
    } else {
      const span = document.createElement('span');
      span.className = 'map-area-sim-link is-disabled';
      span.setAttribute('aria-disabled', 'true');
      span.textContent = 'Abrir no Simulador (informe área ou desenhe polígono)';
      simSlotEl.appendChild(span);
    }
  }
}

function computeCurrentWindFarmMetrics(polygonAreaM2, hasPolygon) {
  const manualRaw = typeof areaMeasureState.windManualArea === 'string'
    ? areaMeasureState.windManualArea.trim()
    : '';
  const manualM2 = manualRaw !== ''
    ? convertReservoirAreaToM2(manualRaw, areaMeasureState.windAreaUnit)
    : null;
  const effectiveAreaM2 = manualM2 !== null
    ? manualM2
    : (hasPolygon && Number.isFinite(polygonAreaM2) && polygonAreaM2 > 0 ? polygonAreaM2 : null);

  const manualSpeedRaw = typeof areaMeasureState.windSpeed80mManual === 'string'
    ? areaMeasureState.windSpeed80mManual.trim()
    : '';
  const manualSpeedVal = manualSpeedRaw !== '' ? Number(manualSpeedRaw) : NaN;
  const pinWind = getCurrentPinWindSpeed80m();
  let effectiveSpeed = WIND_FARM_SPEED_FALLBACK_MS;
  let speedSource = 'fallback';
  if (Number.isFinite(manualSpeedVal) && manualSpeedVal > 0) {
    effectiveSpeed = manualSpeedVal;
    speedSource = 'manual';
  } else if (pinWind !== null) {
    effectiveSpeed = pinWind;
    speedSource = 'pin';
  }

  return computeWindFarmMetrics({
    areaM2: effectiveAreaM2,
    rotorDiameterM: areaMeasureState.windRotorDiameterM,
    downwindSpacingD: areaMeasureState.windDownwindSpacingD,
    crosswindSpacingD: areaMeasureState.windCrosswindSpacingD,
    windSpeed80m: effectiveSpeed,
    windSpeedSource: speedSource
  });
}

function renderWindFarmResultsIntoPanel(panel, wf, polygonAreaM2, hasPolygon) {
  if (!panel) return;
  const resultsEl = panel.querySelector('[data-wind-results]');
  const sourceEl = panel.querySelector('[data-wind-source]');

  if (sourceEl) {
    const manualRaw = typeof areaMeasureState.windManualArea === 'string' ? areaMeasureState.windManualArea.trim() : '';
    const usingPolygon = hasPolygon && manualRaw === '';
    sourceEl.textContent = usingPolygon
      ? `Polígono desenhado (${formatAreaM2Display(polygonAreaM2)})`
      : 'Entrada manual de terreno';
  }

  if (resultsEl) {
    resultsEl.textContent = '';
    if (!wf || !wf.available) {
      const p = document.createElement('p');
      p.className = 'map-area-hint';
      p.textContent = 'Desenhe um polígono (mín. 3 vértices) ou informe a área manual acima (ha ou m²).';
      resultsEl.appendChild(p);
    } else if (wf.insufficientArea || wf.turbineCount <= 0) {
      const warn = document.createElement('div');
      warn.className = 'map-area-wind-warn';
      warn.setAttribute('role', 'status');
      const minHaFmt = wf.minAreaHa.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      warn.textContent = `⚠️ Área insuficiente para 1 aerogerador — mínimo necessário: ${minHaFmt} ha (D = ${wf.rotorDiameterM} m, ${wf.downwindSpacingD}D×${wf.crosswindSpacingD}D).`;
      resultsEl.appendChild(warn);
    } else {
      const hero = document.createElement('div');
      hero.className = 'map-area-wind-hero';
      const hLabel = document.createElement('span');
      hLabel.className = 'map-area-wind-hero-label';
      hLabel.textContent = `🌬️ Parque Eólico • ${wf.iecClass && wf.iecClass.label ? wf.iecClass.label : 'IEC 61400-1'}`;
      const capText = wf.totalCapacityKw >= 1000
        ? `${wf.totalCapacityMw.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MW`
        : `${wf.totalCapacityKw.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} kW`;
      const unitText = wf.unitRatedKw >= 1000
        ? `${(wf.unitRatedKw / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MW`
        : `${wf.unitRatedKw.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} kW`;
      const hVal = document.createElement('span');
      hVal.className = 'map-area-wind-hero-val';
      hVal.textContent = `${wf.turbineCount} ${wf.turbineCount === 1 ? 'aerogerador' : 'aerogeradores'} • ${capText}`;
      const hSub = document.createElement('span');
      hSub.className = 'map-area-wind-hero-sub';
      hSub.textContent = `Unitário ~${unitText} (D = ${wf.rotorDiameterM} m) • Malha ${wf.downwindSpacingD}D×${wf.crosswindSpacingD}D • Vento ${wf.windSpeed80m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m/s`;
      hero.appendChild(hLabel);
      hero.appendChild(hVal);
      hero.appendChild(hSub);
      resultsEl.appendChild(hero);

      const grid = document.createElement('div');
      grid.className = 'map-area-metrics';

      const wakeText = wf.turbineCount <= 1
        ? '0% (turbina isolada)'
        : `-${wf.wakeLossPct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

      const items = [
        { label: 'Densidade potência', value: `${wf.powerDensityMwKm2.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MW/km²`, accent: false },
        { label: 'Perda por esteira', value: wakeText, accent: false },
        { label: 'Geração líq. est.', value: `${wf.netAnnualMwh.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MWh/ano`, accent: true },
        { label: 'CO₂ evitado (SIN)', value: `${wf.avoidedCo2TonsYear.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} tCO₂/ano`, accent: false }
      ];

      for (const item of items) {
        const box = document.createElement('div');
        box.className = 'map-area-metric';
        const lbl = document.createElement('span');
        lbl.className = 'map-area-metric-label';
        lbl.textContent = item.label;
        const val = document.createElement('span');
        val.className = 'map-area-metric-value' + (item.accent ? ' is-accent' : '');
        val.textContent = item.value;
        box.appendChild(lbl);
        box.appendChild(val);
        grid.appendChild(box);
      }
      resultsEl.appendChild(grid);
    }
  }

  const clearBtn = panel.querySelector('[data-area-action="clear"]');
  if (clearBtn) {
    const hasManual = typeof areaMeasureState.windManualArea === 'string' && areaMeasureState.windManualArea.trim() !== '';
    clearBtn.disabled = areaMeasureState.points.length === 0 && !hasManual;
  }
}

function renderFixedVsTrackerResultsIntoPanel(panel, fvt) {
  if (!panel) return;
  const box = panel.querySelector('[data-fvt-results]');
  if (!box) return;
  box.textContent = '';

  if (!fvt || !fvt.available) {
    const p = document.createElement('p');
    p.className = 'map-area-hint';
    p.textContent = 'Selecione um ponto no mapa com GHI carregado para comparar Fixo vs. Tracker 1-Eixo.';
    box.appendChild(p);
    return;
  }

  const table = document.createElement('div');
  table.className = 'map-popup-fvt-table';
  table.setAttribute('role', 'table');
  table.setAttribute('aria-label', 'Comparativo Estrutura Fixa versus Tracker 1-Eixo');

  const addRow = (c1, c2, c3, isHead = false, accentCol3 = false) => {
    const row = document.createElement('div');
    row.className = 'map-popup-fvt-row' + (isHead ? ' is-head' : '');
    row.setAttribute('role', 'row');
    const el1 = document.createElement('span');
    el1.textContent = c1;
    if (isHead) el1.setAttribute('role', 'columnheader');
    const el2 = document.createElement(isHead ? 'span' : 'b');
    el2.textContent = c2;
    if (isHead) el2.setAttribute('role', 'columnheader');
    const el3 = document.createElement(isHead ? 'span' : 'b');
    el3.textContent = c3;
    if (isHead) el3.setAttribute('role', 'columnheader');
    if (accentCol3) el3.className = 'is-accent';
    row.appendChild(el1);
    row.appendChild(el2);
    row.appendChild(el3);
    table.appendChild(row);
  };

  addRow(
    'Métrica',
    `Fixo (${fvt.gcrFixed.toFixed(2).replace('.', ',')})`,
    `Tracker (${fvt.gcrTracker.toFixed(2).replace('.', ',')})`,
    true
  );
  addRow(
    'kWh/kWp·ano',
    fvt.specificYieldFixed.toLocaleString('pt-BR'),
    `${fvt.specificYieldTracker.toLocaleString('pt-BR')} (+${fvt.trackerGainPct.toFixed(1).replace('.', ',')}%)`,
    false,
    true
  );
  addRow(
    'MWp/ha (GCR)',
    fvt.densityFixedMwpHa.toFixed(2).replace('.', ','),
    fvt.densityTrackerMwpHa.toFixed(2).replace('.', ',')
  );

  if (fvt.hasArea && fvt.kwpFixed !== null && fvt.kwpTracker !== null && fvt.annualMwhFixed !== null && fvt.annualMwhTracker !== null) {
    addRow(
      'Capacidade (kWp)',
      `${fvt.kwpFixed.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kWp`,
      `${fvt.kwpTracker.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kWp`
    );
    addRow(
      'Geração anual',
      `${fvt.annualMwhFixed.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MWh`,
      `${fvt.annualMwhTracker.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MWh`,
      false,
      true
    );
  }
  box.appendChild(table);

  const premValid = typeof fvt.maxCapexPremiumPct === 'number' && Number.isFinite(fvt.maxCapexPremiumPct);
  const capexBar = document.createElement('div');
  capexBar.className = 'map-popup-fvt-capex' + (premValid ? (fvt.maxCapexPremiumPct >= 0 ? ' is-pos' : ' is-neg') : '');
  const capexLbl = document.createElement('span');
  capexLbl.textContent = `Sobrepreço máx. CAPEX (LCOE igual • Δ O&M +${fvt.omDeltaPctCapexYear.toFixed(1).replace('.', ',')}%/ano)`;
  const capexVal = document.createElement('b');
  capexVal.textContent = premValid
    ? `${fvt.maxCapexPremiumPct >= 0 ? '+' : ''}${fvt.maxCapexPremiumPct.toFixed(1).replace('.', ',')}%`
    : 'N/D';
  capexBar.appendChild(capexLbl);
  capexBar.appendChild(capexVal);
  box.appendChild(capexBar);

  const footer = document.createElement('div');
  footer.className = 'map-area-fvt-sim-row';
  const refSpan = document.createElement('span');
  refSpan.className = 'map-area-fvt-ref';
  refSpan.textContent = fvt.referenceLabel;
  footer.appendChild(refSpan);

  if (fvt.simulatorUrlTracker) {
    const simA = document.createElement('a');
    simA.className = 'map-area-fvt-sim-btn';
    simA.href = fvt.simulatorUrlTracker;
    simA.textContent = `Simular Tracker (${fvt.simulatorKwpTracker || '100'} kWp)`;
    footer.appendChild(simA);
  }
  box.appendChild(footer);
}

function handleAreaPanelInput(ev) {
  const target = ev.target;
  if (!target || !target.getAttribute) return;

  if (areaMeasureState.mode === 'fpv') {
    const field = target.getAttribute('data-fpv-input');
    if (!field) return;

    const raw = String(target.value ?? '').trim();
    if (field === 'manualArea') {
      areaMeasureState.fpvManualArea = String(target.value || '');
    } else if (field === 'areaUnit') {
      areaMeasureState.fpvAreaUnit = target.value === 'ha' ? 'ha' : 'm2';
    } else if (field === 'coveragePct') {
      const val = raw !== '' ? Number(raw) : NaN;
      areaMeasureState.fpvCoveragePct = Number.isFinite(val) ? val : FPV_COVERAGE_DEFAULT_PCT;
    } else if (field === 'evaporationMmYear') {
      const val = raw !== '' ? Number(raw) : NaN;
      areaMeasureState.fpvEvaporationMmYear = Number.isFinite(val) ? val : FPV_EVAP_DEFAULT_MM_YEAR;
    } else if (field === 'suppressionPct') {
      const val = raw !== '' ? Number(raw) : NaN;
      areaMeasureState.fpvSuppressionPct = Number.isFinite(val) ? val : Math.round(FPV_SUPPRESSION_DEFAULT * 100);
    } else if (field === 'coolingGainPct') {
      const val = raw !== '' ? Number(raw) : NaN;
      areaMeasureState.fpvCoolingGainPct = Number.isFinite(val) ? val : FPV_COOLING_GAIN_DEFAULT_PCT;
    }

    const hasPolygon = areaMeasureState.points.length >= 3;
    const polygonAreaM2 = hasPolygon ? computeGeodesicPolygonAreaM2(areaMeasureState.points) : 0;
    const fpvMetrics = computeCurrentFpvMetrics(polygonAreaM2, hasPolygon);
    areaMeasureState.fpvLastMetrics = fpvMetrics;
    renderFpvResultsIntoPanel(areaMeasureState.panelEl, fpvMetrics, polygonAreaM2, hasPolygon);
    return;
  }

  if (areaMeasureState.mode === 'wind') {
    const field = target.getAttribute('data-wind-input');
    if (!field) return;

    const raw = String(target.value ?? '').trim();
    if (field === 'manualArea') {
      areaMeasureState.windManualArea = String(target.value || '');
    } else if (field === 'areaUnit') {
      areaMeasureState.windAreaUnit = target.value === 'm2' ? 'm2' : 'ha';
    } else if (field === 'rotorDiameterM') {
      const val = raw !== '' ? Number(raw) : NaN;
      areaMeasureState.windRotorDiameterM = Number.isFinite(val) ? val : WIND_FARM_ROTOR_DEFAULT_M;
    } else if (field === 'downwindSpacingD') {
      const val = raw !== '' ? Number(raw) : NaN;
      areaMeasureState.windDownwindSpacingD = Number.isFinite(val) ? val : WIND_FARM_DOWNWIND_DEFAULT_D;
    } else if (field === 'crosswindSpacingD') {
      const val = raw !== '' ? Number(raw) : NaN;
      areaMeasureState.windCrosswindSpacingD = Number.isFinite(val) ? val : WIND_FARM_CROSSWIND_DEFAULT_D;
    } else if (field === 'windSpeed80m') {
      areaMeasureState.windSpeed80mManual = raw;
    }

    const hasPolygon = areaMeasureState.points.length >= 3;
    const polygonAreaM2 = hasPolygon ? computeGeodesicPolygonAreaM2(areaMeasureState.points) : 0;
    const windMetrics = computeCurrentWindFarmMetrics(polygonAreaM2, hasPolygon);
    areaMeasureState.windFarmLastMetrics = windMetrics;
    renderWindFarmResultsIntoPanel(areaMeasureState.panelEl, windMetrics, polygonAreaM2, hasPolygon);
    return;
  }

  const fvtField = target.getAttribute('data-fvt-input');
  if (fvtField) {
    const raw = String(target.value ?? '').trim().replace(',', '.');
    const val = raw !== '' ? Number(raw) : NaN;
    if (fvtField === 'gcrFixed') {
      areaMeasureState.fvtGcrFixed = Number.isFinite(val) ? clampNumber(val, FVT_GCR_MIN, FVT_GCR_MAX) : FVT_GCR_FIXED_DEFAULT;
    } else if (fvtField === 'gcrTracker') {
      areaMeasureState.fvtGcrTracker = Number.isFinite(val) ? clampNumber(val, FVT_GCR_MIN, FVT_GCR_MAX) : FVT_GCR_TRACKER_DEFAULT;
    } else if (fvtField === 'omDeltaPct') {
      areaMeasureState.fvtOmDeltaPct = Number.isFinite(val) ? clampNumber(val, FVT_OM_DELTA_MIN_PCT, FVT_OM_DELTA_MAX_PCT) : FVT_OM_DELTA_DEFAULT_PCT;
    }
    const hasPolygon = areaMeasureState.points.length >= 3;
    const polygonAreaM2 = hasPolygon ? computeGeodesicPolygonAreaM2(areaMeasureState.points) : null;
    const fvtMetrics = computeCurrentFixedVsTracker(polygonAreaM2);
    areaMeasureState.fvtLastMetrics = fvtMetrics && fvtMetrics.available ? fvtMetrics : null;
    currentMetrics.fixedVsTracker = areaMeasureState.fvtLastMetrics;
    renderFixedVsTrackerResultsIntoPanel(areaMeasureState.panelEl, fvtMetrics);
    if (marker) updateMarkerPopup();
  }
}

function clearAreaMeasurePolygon() {
  areaMeasureState.points = [];
  areaMeasureState.polygonName = '';
  areaMeasureState.fpvManualArea = '';
  areaMeasureState.fpvLastMetrics = null;
  areaMeasureState.windManualArea = '';
  areaMeasureState.windFarmLastMetrics = null;
  areaMeasureState.fvtLastMetrics = null;
  setAreaImportNotice('', 'info');
  resetAreaTerrainState();
  if (areaMeasureState.layerGroup) {
    areaMeasureState.layerGroup.clearLayers();
  }
  renderAreaMeasurePanel();
}

function enterAreaMeasureMode() {
  if (compareState.active) {
    clearCompareMode();
  }
  if (distanceMeasureState.active) {
    exitDistanceMeasureMode();
  }
  if (savedLocationsState.open) {
    closeSavedLocationsPanel();
  }
  if (siteRankingState.open) {
    closeSiteRankingPanel();
  }
  areaMeasureState.active = true;
  updateAreaMeasureButtonState();
  renderAreaMeasureGeometry();
  renderAreaMeasurePanel();
}

function exitAreaMeasureMode() {
  areaMeasureState.active = false;
  areaMeasureState.mode = 'standard';
  areaMeasureState.points = [];
  areaMeasureState.polygonName = '';
  areaMeasureState.fpvManualArea = '';
  areaMeasureState.fpvLastMetrics = null;
  areaMeasureState.windManualArea = '';
  areaMeasureState.windSpeed80mManual = '';
  areaMeasureState.windFarmLastMetrics = null;
  areaMeasureState.fvtGcrFixed = FVT_GCR_FIXED_DEFAULT;
  areaMeasureState.fvtGcrTracker = FVT_GCR_TRACKER_DEFAULT;
  areaMeasureState.fvtOmDeltaPct = FVT_OM_DELTA_DEFAULT_PCT;
  areaMeasureState.fvtLastMetrics = null;
  setAreaImportNotice('', 'info');
  resetAreaTerrainState();
  if (areaMeasureState.layerGroup) {
    areaMeasureState.layerGroup.clearLayers();
  }
  if (currentLat !== null && currentLon !== null) {
    const refreshedFvt = computeCurrentFixedVsTracker(null);
    currentMetrics.fixedVsTracker = refreshedFvt && refreshedFvt.available ? refreshedFvt : null;
  } else {
    currentMetrics.fixedVsTracker = null;
  }
  if (marker) {
    updateMarkerPopup();
  }
  updateAreaMeasureButtonState();
  renderAreaMeasurePanel();
  emitRenewHubUpdate('renewhub:updated');
}

function toggleAreaMeasureMode() {
  if (areaMeasureState.active) {
    exitAreaMeasureMode();
  } else {
    enterAreaMeasureMode();
  }
}

function handleAreaPanelClick(ev) {
  const modeBtn = ev.target && ev.target.closest ? ev.target.closest('[data-area-mode]') : null;
  if (modeBtn) {
    const modeId = modeBtn.getAttribute('data-area-mode');
    if (modeId === 'fpv' || modeId === 'wind') {
      areaMeasureState.mode = modeId;
      renderAreaMeasurePanel();
    }
    return;
  }
  const gcrBtn = ev.target && ev.target.closest ? ev.target.closest('[data-area-gcr]') : null;
  if (gcrBtn) {
    const profileId = gcrBtn.getAttribute('data-area-gcr');
    if (profileId && AREA_GCR_PROFILES[profileId]) {
      areaMeasureState.mode = 'standard';
      areaMeasureState.gcrProfile = profileId;
      areaMeasureState.fpvLastMetrics = null;
      areaMeasureState.windFarmLastMetrics = null;
      renderAreaMeasurePanel();
    }
    return;
  }
  const actionBtn = ev.target && ev.target.closest ? ev.target.closest('[data-area-action]') : null;
  if (!actionBtn) return;
  const action = actionBtn.getAttribute('data-area-action');
  if (action === 'import-file') {
    if (areaMeasureState.fileInputEl) {
      areaMeasureState.fileInputEl.click();
    }
  } else if (action === 'export-kml') {
    exportAreaMeasureKml();
  } else if (action === 'export-geojson') {
    exportAreaMeasureGeoJson();
  } else if (action === 'undo') {
    if (areaMeasureState.points.length > 0) {
      areaMeasureState.points.pop();
      renderAreaMeasureGeometry();
      scheduleAreaTerrainFetch();
      renderAreaMeasurePanel();
    }
  } else if (action === 'clear') {
    if (areaMeasureState.points.length > 0) {
      showRenewHubConfirm({
        title: 'Limpar medição de área?',
        message: `Isso removerá os ${areaMeasureState.points.length} vértices desenhados no mapa.`,
        confirmLabel: 'Limpar área',
        cancelLabel: 'Manter',
        tone: 'danger'
      }).then((ok) => {
        if (ok) clearAreaMeasurePolygon();
      });
    } else {
      clearAreaMeasurePolygon();
    }
  } else if (action === 'close') {
    exitAreaMeasureMode();
    if (areaMeasureState.controlBtn) areaMeasureState.controlBtn.focus();
  }
}

function handleAreaMeasureGlobalKeydown(ev) {
  if (ev.key !== 'Escape') return;
  const aiDrawer = document.getElementById('ai-assistant');
  if (aiDrawer && (aiDrawer.classList.contains('open') || aiDrawer.getAttribute('aria-hidden') === 'false')) {
    return;
  }
  const resultsPanel = document.getElementById('results-panel');
  if (
    resultsPanel &&
    !resultsPanel.classList.contains('hidden') &&
    !resultsPanel.classList.contains('is-hidden') &&
    resultsPanel.getAttribute('aria-hidden') !== 'true'
  ) {
    return;
  }
  if (siteRankingState.open) {
    ev.preventDefault();
    closeSiteRankingPanel();
    if (siteRankingState.controlBtn) siteRankingState.controlBtn.focus();
    return;
  }
  if (savedLocationsState.open) {
    ev.preventDefault();
    closeSavedLocationsPanel();
    if (savedLocationsState.controlBtn) savedLocationsState.controlBtn.focus();
    return;
  }
  if (areaMeasureState.active) {
    ev.preventDefault();
    exitAreaMeasureMode();
    if (areaMeasureState.controlBtn) areaMeasureState.controlBtn.focus();
    return;
  }
  if (distanceMeasureState.active) {
    ev.preventDefault();
    exitDistanceMeasureMode();
    if (distanceMeasureState.controlBtn) distanceMeasureState.controlBtn.focus();
  }
}

function computeInitialBearingDeg(lat1, lon1, lat2, lon2) {
  const a1 = Number(lat1);
  const o1 = Number(lon1);
  const a2 = Number(lat2);
  const o2 = Number(lon2);
  if (
    !Number.isFinite(a1) || !Number.isFinite(o1) ||
    !Number.isFinite(a2) || !Number.isFinite(o2) ||
    a1 < -90 || a1 > 90 || a2 < -90 || a2 > 90 ||
    o1 < -180 || o1 > 180 || o2 < -180 || o2 > 180
  ) {
    return null;
  }
  const distM = haversineDistanceM(a1, o1, a2, o2);
  if (!Number.isFinite(distM) || distM <= 0) {
    return null;
  }
  const RAD = Math.PI / 180;
  const phi1 = a1 * RAD;
  const phi2 = a2 * RAD;
  const dLon = normalizeLon180(o2 - o1) * RAD;
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  if (!Number.isFinite(x) || !Number.isFinite(y) || (Math.abs(x) < 1e-15 && Math.abs(y) < 1e-15)) {
    return null;
  }
  const rawDeg = (Math.atan2(y, x) * 180) / Math.PI;
  const normalized = ((rawDeg % 360) + 360) % 360;
  if (!Number.isFinite(normalized)) return null;
  return normalized >= 360 ? 0 : normalized;
}

function classifyFeederDistance(distanceM) {
  const d = Number(distanceM);
  if (!Number.isFinite(d) || d <= 0) {
    return { level: 'none', label: 'Aguardando 2+ pontos' };
  }
  if (d <= 2000) {
    return { level: 'low', label: 'Conexão próxima (<= 2 km) · baixa perda de ramal' };
  }
  if (d <= 10000) {
    return { level: 'medium', label: 'Ramal MT viável (2–10 km) · avaliar queda de tensão' };
  }
  return { level: 'high', label: 'Ramal extenso (> 10 km) · buscar subestação mais próxima' };
}

function computeGeodesicPathMetrics(points) {
  const valid = [];
  if (Array.isArray(points)) {
    for (const pt of points) {
      if (!pt || typeof pt !== 'object') continue;
      const lat = Number(pt.lat);
      const lon = Number(pt.lon);
      if (
        Number.isFinite(lat) && Number.isFinite(lon) &&
        lat >= -90 && lat <= 90 &&
        lon >= -180 && lon <= 180
      ) {
        valid.push({ lat, lon });
      }
    }
  }
  const count = valid.length;
  const segments = count >= 2 ? count - 1 : 0;
  let totalDistanceM = 0;
  let lastSegmentM = 0;
  for (let i = 1; i < count; i++) {
    const segM = haversineDistanceM(valid[i - 1].lat, valid[i - 1].lon, valid[i].lat, valid[i].lon);
    const safeSeg = Number.isFinite(segM) && segM >= 0 ? segM : 0;
    totalDistanceM += safeSeg;
    lastSegmentM = safeSeg;
  }
  const straightDistanceM = count >= 2
    ? haversineDistanceM(valid[0].lat, valid[0].lon, valid[count - 1].lat, valid[count - 1].lon)
    : 0;
  const safeStraightM = Number.isFinite(straightDistanceM) && straightDistanceM >= 0 ? straightDistanceM : 0;
  const overallBearingDeg = count >= 2
    ? computeInitialBearingDeg(valid[0].lat, valid[0].lon, valid[count - 1].lat, valid[count - 1].lon)
    : null;
  const overallCardinal = overallBearingDeg !== null ? degToCardinal(overallBearingDeg) : null;
  const lastBearingDeg = count >= 2
    ? computeInitialBearingDeg(valid[count - 2].lat, valid[count - 2].lon, valid[count - 1].lat, valid[count - 1].lon)
    : null;
  const lastCardinal = lastBearingDeg !== null ? degToCardinal(lastBearingDeg) : null;
  const feeder = classifyFeederDistance(totalDistanceM);
  return {
    pointCount: count,
    segments,
    totalDistanceM,
    straightDistanceM: safeStraightM,
    lastSegmentM,
    overallBearingDeg,
    overallCardinal,
    lastBearingDeg,
    lastCardinal,
    feeder
  };
}

function formatGeodesicDistance(distanceM) {
  const d = Number(distanceM);
  if (!Number.isFinite(d) || d <= 0) return '0 m';
  if (d < 1000) {
    return Math.round(d).toLocaleString('pt-BR') + ' m';
  }
  const km = d / 1000;
  const digits = km < 10 ? 2 : 1;
  return km.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + ' km';
}

function formatBearingText(deg, cardinal) {
  if (typeof deg !== 'number' || !Number.isFinite(deg)) return '—';
  const degStr = deg.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return cardinal ? (degStr + '° ' + cardinal) : (degStr + '°');
}

function updateDistanceMeasureButtonState() {
  if (distanceMeasureState.controlBtn) {
    distanceMeasureState.controlBtn.classList.toggle('is-active', distanceMeasureState.active);
    distanceMeasureState.controlBtn.setAttribute('aria-pressed', distanceMeasureState.active ? 'true' : 'false');
  }
  if (map && map.getContainer()) {
    map.getContainer().classList.toggle('is-distance-measuring', distanceMeasureState.active);
  }
}

function renderDistanceMeasureGeometry() {
  if (!distanceMeasureState.layerGroup) return;
  distanceMeasureState.layerGroup.clearLayers();
  const pts = distanceMeasureState.points;
  if (!pts.length) return;

  const latLngs = pts.map((p) => [p.lat, p.lon]);
  if (pts.length >= 2) {
    L.polyline(latLngs, {
      color: '#00d4ff',
      weight: 3,
      dashArray: '8 5',
      interactive: false
    }).addTo(distanceMeasureState.layerGroup);
  }

  const indicesToRender = pts.length <= DISTANCE_VERTEX_MARKER_MAX
    ? pts.map((_, idx) => idx)
    : [0, pts.length - 1];

  indicesToRender.forEach((idx) => {
    const p = pts[idx];
    L.marker([p.lat, p.lon], {
      icon: L.divIcon({
        className: 'map-distance-vertex-icon',
        html: '<span class="map-distance-vertex-dot">' + (idx + 1) + '</span>',
        iconSize: [22, 22],
        iconAnchor: [11, 11]
      }),
      interactive: false,
      keyboard: false
    }).addTo(distanceMeasureState.layerGroup);
  });
}

function sanitizeRoutePoints(points) {
  const valid = [];
  if (!Array.isArray(points)) return valid;
  for (const pt of points) {
    if (!pt || typeof pt !== 'object') continue;
    const lat = Number(pt.lat);
    const lon = Number(pt.lon);
    if (
      Number.isFinite(lat) && Number.isFinite(lon) &&
      lat >= -90 && lat <= 90 &&
      lon >= -180 && lon <= 180
    ) {
      valid.push({
        lat,
        lon
      });
    }
  }
  return valid;
}

function samplePolylinePoints(points, maxSamples = ROUTE_ELEVATION_MAX_POINTS) {
  const valid = sanitizeRoutePoints(points);
  if (valid.length < 2) return [];

  const requested = Math.floor(Number(maxSamples));
  const targetCount = Math.min(
    ROUTE_ELEVATION_MAX_POINTS,
    Math.max(2, Number.isFinite(requested) ? requested : ROUTE_ELEVATION_MAX_POINTS)
  );

  const cumDist = [0];
  let totalDist = 0;
  for (let i = 1; i < valid.length; i++) {
    const seg = haversineDistanceM(valid[i - 1].lat, valid[i - 1].lon, valid[i].lat, valid[i].lon);
    const safeSeg = Number.isFinite(seg) && seg >= 0 ? seg : 0;
    totalDist += safeSeg;
    cumDist.push(totalDist);
  }

  if (totalDist <= 0) {
    return [
      { lat: valid[0].lat, lon: valid[0].lon, distM: 0 },
      { lat: valid[valid.length - 1].lat, lon: valid[valid.length - 1].lon, distM: 0 }
    ];
  }

  const samples = [];
  let segIdx = 0;
  for (let i = 0; i < targetCount; i++) {
    if (i === 0) {
      samples.push({ lat: valid[0].lat, lon: valid[0].lon, distM: 0 });
      continue;
    }
    if (i === targetCount - 1) {
      samples.push({
        lat: valid[valid.length - 1].lat,
        lon: valid[valid.length - 1].lon,
        distM: Number(totalDist.toFixed(2))
      });
      continue;
    }

    const targetDist = (totalDist * i) / (targetCount - 1);
    while (segIdx < valid.length - 2 && cumDist[segIdx + 1] < targetDist) {
      segIdx += 1;
    }

    const d0 = cumDist[segIdx];
    const d1 = cumDist[segIdx + 1];
    const segLen = d1 - d0;
    const t = segLen > 0 ? clampNumber((targetDist - d0) / segLen, 0, 1) : 0;

    const p0 = valid[segIdx];
    const p1 = valid[segIdx + 1];
    const dLon = normalizeLon180(p1.lon - p0.lon);
    const lat = clampNumber(p0.lat + (p1.lat - p0.lat) * t, -90, 90);
    const lon = clampNumber(normalizeLon180(p0.lon + dLon * t), -180, 180);

    samples.push({
      lat: Number.isFinite(lat) ? lat : p0.lat,
      lon: Number.isFinite(lon) ? lon : p0.lon,
      distM: Number(targetDist.toFixed(2))
    });
  }

  return samples;
}

function computeRouteElevationMetrics(samples, elevations) {
  if (!Array.isArray(samples) || !Array.isArray(elevations) || samples.length < 2) {
    return null;
  }
  const len = Math.min(samples.length, elevations.length);
  const profile = [];
  for (let i = 0; i < len; i++) {
    const s = samples[i];
    const elev = elevations[i];
    const distM = s && typeof s === 'object' ? Number(s.distM) : NaN;
    if (
      Number.isFinite(distM) &&
      distM >= 0 &&
      typeof elev === 'number' &&
      Number.isFinite(elev) &&
      elev > -500 &&
      elev < 9000
    ) {
      profile.push({
        distM: Number(distM.toFixed(1)),
        elevM: Number(elev.toFixed(1)),
        _rawDistM: distM,
        _rawElevM: elev
      });
    }
  }
  if (profile.length < 2) return null;

  let minElev = profile[0]._rawElevM;
  let maxElev = profile[0]._rawElevM;
  let ascent = 0;
  let descent = 0;
  let maxSlopePct = 0;
  let validHorizontalM = 0;
  let weightedAbsDzM = 0;
  let steepSegmentCount = 0;
  const segmentSlopesPct = [];

  for (let i = 1; i < profile.length; i++) {
    const prev = profile[i - 1];
    const curr = profile[i];
    if (curr._rawElevM < minElev) minElev = curr._rawElevM;
    if (curr._rawElevM > maxElev) maxElev = curr._rawElevM;

    const dz = curr._rawElevM - prev._rawElevM;
    if (dz > 0) {
      ascent += dz;
    } else if (dz < 0) {
      descent += Math.abs(dz);
    }

    const segDistM = curr._rawDistM - prev._rawDistM;
    if (Number.isFinite(segDistM) && segDistM > ROUTE_SLOPE_MIN_SEG_DIST_M) {
      const slope = (Math.abs(dz) / segDistM) * 100;
      if (Number.isFinite(slope) && slope >= 0) {
        validHorizontalM += segDistM;
        weightedAbsDzM += Math.abs(dz);
        const roundedSlope = Number(slope.toFixed(1));
        segmentSlopesPct.push(roundedSlope);
        if (slope > maxSlopePct) {
          maxSlopePct = slope;
        }
        if (roundedSlope > ROUTE_SLOPE_STEEP_ALERT_PCT) {
          steepSegmentCount += 1;
        }
      } else {
        segmentSlopesPct.push(0);
      }
    } else {
      segmentSlopesPct.push(0);
    }
  }

  const cleanProfile = profile.map((p) => ({ distM: p.distM, elevM: p.elevM }));
  const totalDistanceM = Math.max(0, profile[profile.length - 1]._rawDistM - profile[0]._rawDistM);
  const netDeltaM = profile[profile.length - 1]._rawElevM - profile[0]._rawElevM;
  const elevationSpanM = Math.max(0, maxElev - minElev);
  const rawAvgSlopePct = validHorizontalM > 0 ? (weightedAbsDzM / validHorizontalM) * 100 : 0;
  const safeAvgSlopePct = Number.isFinite(rawAvgSlopePct) && rawAvgSlopePct >= 0
    ? Number(rawAvgSlopePct.toFixed(1))
    : 0;
  const safeMaxSlopePct = Number.isFinite(maxSlopePct) && maxSlopePct >= 0
    ? Number(maxSlopePct.toFixed(1))
    : 0;
  const steepAlert = safeMaxSlopePct > ROUTE_SLOPE_STEEP_ALERT_PCT;
  const slopeLevel = steepAlert
    ? 'steep'
    : (safeMaxSlopePct > ROUTE_SLOPE_MODERATE_PCT ? 'moderate' : 'gentle');
  const slopeAlertLabel = steepAlert
    ? '⚠️ Terreno íngreme (>15%): atenção para acesso/ramal'
    : (safeMaxSlopePct > ROUTE_SLOPE_MODERATE_PCT
      ? '〰️ Declividade moderada (8–15%)'
      : '✓ Relevo suave (≤ 8%)');

  const safeAscentM = Number(ascent.toFixed(1));
  const safeDescentM = Number(descent.toFixed(1));

  return {
    minElevM: Number(minElev.toFixed(1)),
    maxElevM: Number(maxElev.toFixed(1)),
    netDeltaM: Number(netDeltaM.toFixed(1)),
    totalAscentM: safeAscentM,
    totalDescentM: safeDescentM,
    ascentM: safeAscentM,
    descentM: safeDescentM,
    elevationSpanM: Number(elevationSpanM.toFixed(1)),
    avgSlopePct: safeAvgSlopePct,
    maxSlopePct: safeMaxSlopePct,
    segmentSlopesPct,
    steepAlert,
    steepSegmentCount,
    slopeLevel,
    slopeAlertLabel,
    totalDistanceM: Number(totalDistanceM.toFixed(1)),
    sampleCount: cleanProfile.length,
    profile: cleanProfile
  };
}

function buildRouteElevationSvg(metrics) {
  if (!metrics || !Array.isArray(metrics.profile) || metrics.profile.length < 2) {
    return '';
  }
  const pts = metrics.profile.filter(
    (p) => p && Number.isFinite(Number(p.distM)) && Number.isFinite(Number(p.elevM))
  );
  if (pts.length < 2) return '';

  const width = 240;
  const height = 72;
  const padLeft = 8;
  const padRight = 8;
  const padTop = 13;
  const padBottom = 13;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const minDist = pts[0].distM;
  const maxDist = pts[pts.length - 1].distM;
  const distSpan = maxDist - minDist;

  let minE = Number.isFinite(Number(metrics.minElevM)) ? Number(metrics.minElevM) : pts[0].elevM;
  let maxE = Number.isFinite(Number(metrics.maxElevM)) ? Number(metrics.maxElevM) : pts[0].elevM;
  for (const p of pts) {
    if (p.elevM < minE) minE = p.elevM;
    if (p.elevM > maxE) maxE = p.elevM;
  }
  const elevSpan = maxE - minE;
  const isFlat = elevSpan < 1e-6;

  const coords = pts.map((p, idx) => {
    const xRatio = distSpan > 1e-6
      ? clampNumber((p.distM - minDist) / distSpan, 0, 1)
      : idx / (pts.length - 1);
    const yRatio = isFlat
      ? 0.5
      : clampNumber((p.elevM - minE) / elevSpan, 0, 1);
    const x = padLeft + xRatio * plotW;
    const y = padTop + (1 - yRatio) * plotH;
    return {
      x: Number(x.toFixed(1)),
      y: Number(y.toFixed(1))
    };
  });

  const baseY = Number((padTop + plotH).toFixed(1));
  const linePoints = coords.map((c) => c.x + ',' + c.y).join(' ');
  const areaPath = [
    'M ' + coords[0].x + ' ' + baseY,
    ...coords.map((c) => 'L ' + c.x + ' ' + c.y),
    'L ' + coords[coords.length - 1].x + ' ' + baseY,
    'Z'
  ].join(' ');

  const segSlopes = Array.isArray(metrics.segmentSlopesPct) ? metrics.segmentSlopesPct : [];
  const steepSegLines = [];
  for (let i = 0; i < coords.length - 1; i++) {
    const segSlope = Number(segSlopes[i]);
    if (Number.isFinite(segSlope) && segSlope > ROUTE_SLOPE_STEEP_ALERT_PCT) {
      steepSegLines.push(
        '  <line class="rh-elev-steep-seg" x1="' + coords[i].x + '" y1="' + coords[i].y +
        '" x2="' + coords[i + 1].x + '" y2="' + coords[i + 1].y +
        '" stroke="#fb7185" stroke-width="2.6" stroke-linecap="round"/>'
      );
    }
  }

  const minLabel = Math.round(minE).toLocaleString('pt-BR') + ' m';
  const maxLabel = Math.round(maxE).toLocaleString('pt-BR') + ' m';
  const ascVal = Number.isFinite(Number(metrics.totalAscentM))
    ? Number(metrics.totalAscentM)
    : (Number.isFinite(Number(metrics.ascentM)) ? Number(metrics.ascentM) : 0);
  const descVal = Number.isFinite(Number(metrics.totalDescentM))
    ? Number(metrics.totalDescentM)
    : (Number.isFinite(Number(metrics.descentM)) ? Number(metrics.descentM) : 0);
  const avgSlopeVal = Number.isFinite(Number(metrics.avgSlopePct)) ? Number(metrics.avgSlopePct) : 0;
  const maxSlopeVal = Number.isFinite(Number(metrics.maxSlopePct)) ? Number(metrics.maxSlopePct) : 0;
  const ascLabel = Math.round(ascVal).toLocaleString('pt-BR');
  const descLabel = Math.round(descVal).toLocaleString('pt-BR');
  const avgSlopeLabel = avgSlopeVal.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const maxSlopeLabel = maxSlopeVal.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const steepText = metrics.steepAlert ? ' Alerta de terreno íngreme (>15%).' : '';
  const ariaLabel = 'Perfil de elevação da rota: altitude mínima ' + minLabel +
    ', máxima ' + maxLabel +
    ', subida +' + ascLabel + ' m, descida -' + descLabel +
    ' m, declividade média ' + avgSlopeLabel + '%, declividade máxima ' + maxSlopeLabel + '%.' + steepText;

  return [
    '<svg class="map-distance-elevation-svg" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + escapeHtml(ariaLabel) + '" xmlns="http://www.w3.org/2000/svg">',
    '  <title>' + escapeHtml(ariaLabel) + '</title>',
    '  <defs>',
    '    <linearGradient id="rh-route-elev-grad" x1="0" y1="0" x2="0" y2="1">',
    '      <stop offset="0%" stop-color="#00d4ff" stop-opacity="0.38"/>',
    '      <stop offset="100%" stop-color="#34d399" stop-opacity="0.06"/>',
    '    </linearGradient>',
    '  </defs>',
    '  <line x1="' + padLeft + '" y1="' + padTop + '" x2="' + (width - padRight) + '" y2="' + padTop + '" stroke="rgba(148,163,184,0.2)" stroke-dasharray="2 3" stroke-width="1"/>',
    '  <line x1="' + padLeft + '" y1="' + baseY + '" x2="' + (width - padRight) + '" y2="' + baseY + '" stroke="rgba(148,163,184,0.3)" stroke-width="1"/>',
    '  <path d="' + areaPath + '" fill="url(#rh-route-elev-grad)"/>',
    '  <polyline points="' + linePoints + '" fill="none" stroke="#34d399" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>',
    ...steepSegLines,
    '  <circle cx="' + coords[0].x + '" cy="' + coords[0].y + '" r="2.5" fill="#00d4ff"/>',
    '  <circle cx="' + coords[coords.length - 1].x + '" cy="' + coords[coords.length - 1].y + '" r="2.5" fill="' + (metrics.steepAlert ? '#fbbf24' : '#34d399') + '"/>',
    '  <text x="' + padLeft + '" y="9.5" fill="#cbd5e1" font-size="8.5" font-family="system-ui,-apple-system,sans-serif">Máx ' + escapeHtml(maxLabel) + '</text>',
    '  <text x="' + (width - padRight) + '" y="' + (height - 2.5) + '" text-anchor="end" fill="#cbd5e1" font-size="8.5" font-family="system-ui,-apple-system,sans-serif">Mín ' + escapeHtml(minLabel) + '</text>',
    '</svg>'
  ].join('');
}

function buildElevationProfileSvg(metrics) {
  return buildRouteElevationSvg(metrics);
}

function extractRouteElevationProps(metrics) {
  if (!metrics || typeof metrics !== 'object') return null;
  const src = metrics.elevation && typeof metrics.elevation === 'object' ? metrics.elevation : metrics;
  const minVal = Number(src.minElevM !== undefined ? src.minElevM : src.elevation_min_m);
  const maxVal = Number(src.maxElevM !== undefined ? src.maxElevM : src.elevation_max_m);
  const ascVal = Number(src.ascentM !== undefined ? src.ascentM : src.ascent_m);
  const descVal = Number(src.descentM !== undefined ? src.descentM : src.descent_m);
  const slopeVal = Number(src.maxSlopePct !== undefined ? src.maxSlopePct : src.max_slope_pct);
  if (
    !Number.isFinite(minVal) || !Number.isFinite(maxVal) ||
    !Number.isFinite(ascVal) || !Number.isFinite(descVal) || !Number.isFinite(slopeVal)
  ) {
    return null;
  }
  return {
    elevation_min_m: Number(minVal.toFixed(1)),
    elevation_max_m: Number(maxVal.toFixed(1)),
    ascent_m: Number(ascVal.toFixed(1)),
    descent_m: Number(descVal.toFixed(1)),
    max_slope_pct: Number(slopeVal.toFixed(1))
  };
}

function buildRouteGeoJson(points, metrics) {
  const valid = sanitizeRoutePoints(points);
  if (valid.length < 2) return null;
  const computed = metrics && typeof metrics === 'object' && Number.isFinite(Number(metrics.totalDistanceM))
    ? metrics
    : computeGeodesicPathMetrics(valid);

  const feeder = computed.feeder && typeof computed.feeder === 'object'
    ? computed.feeder
    : classifyFeederDistance(computed.totalDistanceM);

  const safeName = metrics && typeof metrics.name === 'string' && metrics.name.trim()
    ? metrics.name.trim().slice(0, 120)
    : 'Rota de Ramal RenewHub';

  const properties = {
    name: safeName,
    total_distance_m: Number((Number(computed.totalDistanceM) || 0).toFixed(1)),
    straight_distance_m: Number((Number(computed.straightDistanceM) || 0).toFixed(1)),
    overall_bearing_deg: typeof computed.overallBearingDeg === 'number' && Number.isFinite(computed.overallBearingDeg)
      ? Number(computed.overallBearingDeg.toFixed(1))
      : null,
    feeder_level: String(feeder.level || 'none'),
    feeder_label: String(feeder.label || '')
  };

  const elevProps = extractRouteElevationProps(metrics);
  if (elevProps) {
    properties.elevation_min_m = elevProps.elevation_min_m;
    properties.elevation_max_m = elevProps.elevation_max_m;
    properties.ascent_m = elevProps.ascent_m;
    properties.descent_m = elevProps.descent_m;
    properties.max_slope_pct = elevProps.max_slope_pct;
  }
  properties.exported_at = new Date().toISOString();

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties,
        geometry: {
          type: 'LineString',
          coordinates: valid.map((p) => [Number(p.lon.toFixed(6)), Number(p.lat.toFixed(6))])
        }
      }
    ]
  };
}

function buildRouteKml(points, metrics) {
  const valid = sanitizeRoutePoints(points);
  if (valid.length < 2) return null;
  const computed = metrics && typeof metrics === 'object' && Number.isFinite(Number(metrics.totalDistanceM))
    ? metrics
    : computeGeodesicPathMetrics(valid);

  const feeder = computed.feeder && typeof computed.feeder === 'object'
    ? computed.feeder
    : classifyFeederDistance(computed.totalDistanceM);

  const safeName = metrics && typeof metrics.name === 'string' && metrics.name.trim()
    ? metrics.name.trim().slice(0, 120)
    : 'Rota de Ramal RenewHub';

  const totalM = Number((Number(computed.totalDistanceM) || 0).toFixed(1));
  const straightM = Number((Number(computed.straightDistanceM) || 0).toFixed(1));
  const bearingDeg = typeof computed.overallBearingDeg === 'number' && Number.isFinite(computed.overallBearingDeg)
    ? Number(computed.overallBearingDeg.toFixed(1))
    : null;
  const elevProps = extractRouteElevationProps(metrics);

  const descParts = [
    'Distância total: ' + totalM + ' m',
    'Linha reta: ' + straightM + ' m'
  ];
  if (bearingDeg !== null) {
    descParts.push('Rumo geral: ' + bearingDeg + '°');
  }
  if (feeder.label) {
    descParts.push('Triagem: ' + feeder.label);
  }
  if (elevProps) {
    descParts.push(
      'Elevação: ' + elevProps.elevation_min_m + '–' + elevProps.elevation_max_m + ' m (+' +
      elevProps.ascent_m + ' / -' + elevProps.descent_m + ' m, decliv. máx. ' + elevProps.max_slope_pct + '%)'
    );
  }

  const extData = [
    '        <Data name="total_distance_m"><value>' + escapeXml(totalM) + '</value></Data>',
    '        <Data name="straight_distance_m"><value>' + escapeXml(straightM) + '</value></Data>',
    '        <Data name="overall_bearing_deg"><value>' + escapeXml(bearingDeg !== null ? bearingDeg : '') + '</value></Data>',
    '        <Data name="feeder_level"><value>' + escapeXml(feeder.level || 'none') + '</value></Data>',
    '        <Data name="feeder_label"><value>' + escapeXml(feeder.label || '') + '</value></Data>'
  ];
  if (elevProps) {
    extData.push('        <Data name="elevation_min_m"><value>' + escapeXml(elevProps.elevation_min_m) + '</value></Data>');
    extData.push('        <Data name="elevation_max_m"><value>' + escapeXml(elevProps.elevation_max_m) + '</value></Data>');
    extData.push('        <Data name="ascent_m"><value>' + escapeXml(elevProps.ascent_m) + '</value></Data>');
    extData.push('        <Data name="descent_m"><value>' + escapeXml(elevProps.descent_m) + '</value></Data>');
    extData.push('        <Data name="max_slope_pct"><value>' + escapeXml(elevProps.max_slope_pct) + '</value></Data>');
  }

  const coordsStr = valid
    .map((p) => p.lon.toFixed(6) + ',' + p.lat.toFixed(6) + ',0')
    .join(' ');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<kml xmlns="http://www.opengis.net/kml/2.2">',
    '  <Document>',
    '    <name>' + escapeXml(safeName) + '</name>',
    '    <Placemark>',
    '      <name>' + escapeXml(safeName) + '</name>',
    '      <description>' + escapeXml(descParts.join(' | ')) + '</description>',
    '      <ExtendedData>',
    ...extData,
    '      </ExtendedData>',
    '      <LineString>',
    '        <tessellate>1</tessellate>',
    '        <coordinates>' + coordsStr + '</coordinates>',
    '      </LineString>',
    '    </Placemark>',
    '  </Document>',
    '</kml>'
  ].join('\n');
}

function buildRouteElevationCacheKey(samples) {
  return samples.map((p) => p.lat.toFixed(4) + ',' + p.lon.toFixed(4)).join(';');
}

function getCachedRouteElevation(key) {
  const entry = routeElevationCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > ROUTE_ELEVATION_CACHE_TTL_MS) {
    routeElevationCache.delete(key);
    return null;
  }
  routeElevationCache.delete(key);
  routeElevationCache.set(key, entry);
  return entry.data;
}

function setCachedRouteElevation(key, data) {
  if (!data) return;
  if (routeElevationCache.has(key)) {
    routeElevationCache.delete(key);
  } else if (routeElevationCache.size >= ROUTE_ELEVATION_CACHE_MAX_ENTRIES) {
    const oldestKey = routeElevationCache.keys().next().value;
    if (oldestKey !== undefined) routeElevationCache.delete(oldestKey);
  }
  routeElevationCache.set(key, { ts: Date.now(), data });
}

function cancelRouteElevationWork(resetState = false) {
  if (distanceMeasureState.elevationAbortController) {
    try {
      distanceMeasureState.elevationAbortController.abort();
    } catch (_) {}
    distanceMeasureState.elevationAbortController = null;
  }
  distanceMeasureState.elevationRequestSeq += 1;
  if (resetState) {
    distanceMeasureState.elevationStatus = 'idle';
    distanceMeasureState.elevationData = null;
  }
}

async function fetchRouteElevationProfile() {
  if (!distanceMeasureState.active || distanceMeasureState.points.length < 2) {
    return;
  }
  cancelRouteElevationWork(false);

  const samples = samplePolylinePoints(distanceMeasureState.points, ROUTE_ELEVATION_MAX_POINTS);
  if (samples.length < 2) {
    distanceMeasureState.elevationStatus = 'unavailable';
    distanceMeasureState.elevationData = null;
    renderDistanceMeasurePanel();
    return;
  }

  const cacheKey = buildRouteElevationCacheKey(samples);
  const cached = getCachedRouteElevation(cacheKey);
  if (cached) {
    distanceMeasureState.elevationStatus = 'ready';
    distanceMeasureState.elevationData = cached;
    renderDistanceMeasurePanel();
    return;
  }

  distanceMeasureState.elevationStatus = 'loading';
  distanceMeasureState.elevationData = null;
  renderDistanceMeasurePanel();

  const reqSeq = distanceMeasureState.elevationRequestSeq;
  const controller = new AbortController();
  distanceMeasureState.elevationAbortController = controller;

  const latParam = samples.map((p) => p.lat.toFixed(5)).join(',');
  const lonParam = samples.map((p) => p.lon.toFixed(5)).join(',');
  const openMeteoUrl = OPEN_METEO_ELEVATION_ENDPOINT + '?latitude=' + latParam + '&longitude=' + lonParam;
  const openElevLocations = samples.map((p) => p.lat.toFixed(5) + ',' + p.lon.toFixed(5)).join('|');
  const openElevUrl = OPEN_ELEVATION_ENDPOINT + '?locations=' + encodeURIComponent(openElevLocations);

  let metrics = null;
  let source = '';

  try {
    try {
      const data = await fetchJsonWithTimeout(
        openMeteoUrl,
        controller.signal,
        ROUTE_ELEVATION_TIMEOUT_MS,
        'Open-Meteo Elevation'
      );
      if (reqSeq !== distanceMeasureState.elevationRequestSeq || !distanceMeasureState.active) {
        return;
      }
      const elevations = Array.isArray(data && data.elevation) ? data.elevation : null;
      const computed = computeRouteElevationMetrics(samples, elevations);
      if (computed) {
        metrics = computed;
        source = 'Open-Meteo';
      }
    } catch (primaryErr) {
      if (reqSeq !== distanceMeasureState.elevationRequestSeq || !distanceMeasureState.active) {
        return;
      }
      if (primaryErr && (primaryErr.isSuperseded || (primaryErr.name === 'AbortError' && controller.signal.aborted))) {
        return;
      }
    }

    if (!metrics && !controller.signal.aborted && reqSeq === distanceMeasureState.elevationRequestSeq && distanceMeasureState.active) {
      try {
        const fbData = await fetchJsonWithTimeout(
          openElevUrl,
          controller.signal,
          ROUTE_ELEVATION_TIMEOUT_MS,
          'Open-Elevation'
        );
        if (reqSeq !== distanceMeasureState.elevationRequestSeq || !distanceMeasureState.active) {
          return;
        }
        const fbElevations = Array.isArray(fbData && fbData.results)
          ? fbData.results.map((r) => (r && typeof r.elevation === 'number' ? r.elevation : NaN))
          : null;
        const computedFb = computeRouteElevationMetrics(samples, fbElevations);
        if (computedFb) {
          metrics = computedFb;
          source = 'Open-Elevation';
        }
      } catch (fbErr) {
        if (reqSeq !== distanceMeasureState.elevationRequestSeq || !distanceMeasureState.active) {
          return;
        }
        if (fbErr && (fbErr.isSuperseded || (fbErr.name === 'AbortError' && controller.signal.aborted))) {
          return;
        }
      }
    }

    if (reqSeq !== distanceMeasureState.elevationRequestSeq || !distanceMeasureState.active) {
      return;
    }

    if (metrics) {
      metrics.source = source || 'Open-Meteo';
      setCachedRouteElevation(cacheKey, metrics);
      distanceMeasureState.elevationStatus = 'ready';
      distanceMeasureState.elevationData = metrics;
    } else {
      distanceMeasureState.elevationStatus = 'unavailable';
      distanceMeasureState.elevationData = null;
    }
    renderDistanceMeasurePanel();
  } finally {
    if (distanceMeasureState.elevationAbortController === controller) {
      distanceMeasureState.elevationAbortController = null;
    }
  }
}

function requestRouteElevationProfile() {
  return fetchRouteElevationProfile();
}

function renderDistanceElevationSection() {
  const status = distanceMeasureState.elevationStatus;
  const data = distanceMeasureState.elevationData;
  if (status === 'loading') {
    return '<p class="map-distance-elevation-status" role="status" aria-live="polite">Consultando perfil de elevação (até ' + ROUTE_ELEVATION_MAX_POINTS + ' pts)...</p>';
  }
  if (status === 'unavailable') {
    return '<p class="map-distance-elevation-status is-error" role="status" aria-live="polite">Perfil de elevação indisponível no momento (offline ou limite da API).</p>';
  }
  if (status === 'ready' && data) {
    const svgHtml = buildRouteElevationSvg(data);
    const minStr = Math.round(data.minElevM).toLocaleString('pt-BR') + ' m';
    const maxStr = Math.round(data.maxElevM).toLocaleString('pt-BR') + ' m';
    const ascVal = Number.isFinite(Number(data.totalAscentM)) ? Number(data.totalAscentM) : Number(data.ascentM || 0);
    const descVal = Number.isFinite(Number(data.totalDescentM)) ? Number(data.totalDescentM) : Number(data.descentM || 0);
    const spanVal = Number.isFinite(Number(data.elevationSpanM)) ? Number(data.elevationSpanM) : Math.max(0, data.maxElevM - data.minElevM);
    const avgSlopeVal = Number.isFinite(Number(data.avgSlopePct)) ? Number(data.avgSlopePct) : 0;
    const maxSlopeVal = Number.isFinite(Number(data.maxSlopePct)) ? Number(data.maxSlopePct) : 0;
    const ascStr = '+' + Math.round(ascVal).toLocaleString('pt-BR') + ' m';
    const descStr = '-' + Math.round(descVal).toLocaleString('pt-BR') + ' m';
    const spanStr = Math.round(spanVal).toLocaleString('pt-BR') + ' m';
    const avgSlopeStr = avgSlopeVal.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
    const maxSlopeStr = maxSlopeVal.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
    const slopeTone = data.slopeLevel === 'steep'
      ? 'is-steep'
      : (data.slopeLevel === 'moderate' ? 'is-moderate' : 'is-gentle');
    const alertLabel = typeof data.slopeAlertLabel === 'string' && data.slopeAlertLabel
      ? data.slopeAlertLabel
      : (data.steepAlert
        ? '⚠️ Terreno íngreme (>15%): atenção para acesso/ramal'
        : '✓ Relevo suave (≤ 8%)');
    const srcTag = data.source ? ' · ' + escapeHtml(String(data.source)) : '';

    return [
      '<div class="map-distance-elevation">',
      '  <div class="map-distance-elevation-head">',
      '    <span>Perfil de Elevação (' + data.sampleCount + ' pts' + srcTag + ')</span>',
      '    <span>Mín ' + escapeHtml(minStr) + ' · Máx ' + escapeHtml(maxStr) + '</span>',
      '  </div>',
      svgHtml,
      '  <div class="map-distance-elevation-summary">',
      '    <span>Desnível: <strong>' + escapeHtml(ascStr + ' / ' + descStr) + '</strong> (Δ ' + escapeHtml(spanStr) + ')</span>',
      '    <span>Decliv. média: <strong>' + escapeHtml(avgSlopeStr) + '</strong></span>',
      '    <span>Decliv. máx.: <strong>' + escapeHtml(maxSlopeStr) + '</strong></span>',
      '  </div>',
      '  <div class="map-distance-slope-badge ' + slopeTone + '" role="status">' + escapeHtml(alertLabel) + '</div>',
      '</div>'
    ].join('');
  }
  return '';
}

function renderDistanceMeasurePanel() {
  const panel = distanceMeasureState.panelEl;
  if (!panel) return;
  if (!distanceMeasureState.active) {
    panel.classList.add('is-hidden');
    panel.innerHTML = '';
    return;
  }

  panel.classList.remove('is-hidden');
  const metrics = computeGeodesicPathMetrics(distanceMeasureState.points);
  const count = metrics.pointCount;
  const hasPin = typeof currentLat === 'number' && Number.isFinite(currentLat) &&
    typeof currentLon === 'number' && Number.isFinite(currentLon);
  const totalStr = count >= 2 ? formatGeodesicDistance(metrics.totalDistanceM) : '—';
  const straightStr = count >= 2 ? formatGeodesicDistance(metrics.straightDistanceM) : '—';
  const bearingStr = formatBearingText(metrics.overallBearingDeg, metrics.overallCardinal);
  const lastSegStr = count >= 2
    ? (formatGeodesicDistance(metrics.lastSegmentM) + ' (' + formatBearingText(metrics.lastBearingDeg, metrics.lastCardinal) + ')')
    : '—';

  const statusText = count === 0
    ? 'Clique no mapa para marcar o ponto inicial ou use "Partir do pin atual" para medir até uma subestação/linha.'
    : count === 1
      ? '1 ponto marcado. Clique no próximo ponto (ex.: subestação ou linha da Rede Elétrica) para medir o ramal.'
      : ('Traçado com ' + count + ' pontos (' + metrics.segments + ' ' + (metrics.segments === 1 ? 'trecho' : 'trechos') + '): ' + totalStr + ' total · linha reta ' + straightStr + ' · rumo ' + bearingStr + '.');

  const feederToneClass = 'is-' + metrics.feeder.level;
  const nearestSub = currentMetrics.nearestSubstation;
  const hasSubstationTarget = Boolean(
    hasPin &&
    nearestSub &&
    nearestSub.available &&
    typeof nearestSub.lat === 'number' && Number.isFinite(nearestSub.lat) &&
    typeof nearestSub.lon === 'number' && Number.isFinite(nearestSub.lon)
  );
  const pinBtnHtml = hasPin
    ? '<button type="button" class="map-distance-action-btn is-pin" data-distance-action="start-from-pin">Partir do pin atual</button>'
    : '';
  const subBtnHtml = hasSubstationTarget
    ? '<button type="button" class="map-distance-action-btn is-substation" data-distance-action="route-to-substation" aria-label="Traçar rota do pin atual até a subestação OSM mais próxima">⚡ Traçar até Subestação</button>'
    : '';
  const elevDisabled = count < 2 || distanceMeasureState.elevationStatus === 'loading';
  const elevLabel = distanceMeasureState.elevationStatus === 'loading' ? 'Carregando relevo...' : 'Perfil de Elevação';
  const elevSectionHtml = count >= 2 ? renderDistanceElevationSection() : '';

  panel.innerHTML = [
    '<div class="map-distance-header">',
    '  <span class="map-distance-title">Régua Geodésica &amp; Ramal</span>',
    '  <span class="map-distance-pts">' + count + ' ' + (count === 1 ? 'ponto' : 'pontos') + '</span>',
    '</div>',
    '<p class="map-distance-hint" role="status" aria-live="polite">' + escapeHtml(statusText) + '</p>',
    '<div class="map-distance-grid">',
    '  <div class="map-distance-stat"><span>Distância total</span><strong>' + escapeHtml(totalStr) + '</strong></div>',
    '  <div class="map-distance-stat"><span>Linha reta</span><strong>' + escapeHtml(straightStr) + '</strong></div>',
    '  <div class="map-distance-stat"><span>Rumo geral</span><strong>' + escapeHtml(bearingStr) + '</strong></div>',
    '  <div class="map-distance-stat"><span>Último trecho</span><strong>' + escapeHtml(lastSegStr) + '</strong></div>',
    '</div>',
    '<div class="map-distance-feeder ' + feederToneClass + '"><span>' + escapeHtml(metrics.feeder.label) + '</span></div>',
    elevSectionHtml,
    '<div class="map-distance-actions">',
    pinBtnHtml,
    subBtnHtml,
    '  <button type="button" class="map-distance-action-btn is-elev" data-distance-action="elevation-profile" aria-label="Consultar perfil de elevação da rota"' + (elevDisabled ? ' disabled' : '') + '>' + elevLabel + '</button>',
    '  <button type="button" class="map-distance-action-btn" data-distance-action="export-kml" aria-label="Exportar rota do ramal em KML"' + (count < 2 ? ' disabled' : '') + '>Exportar KML</button>',
    '  <button type="button" class="map-distance-action-btn" data-distance-action="export-geojson" aria-label="Exportar rota do ramal em GeoJSON"' + (count < 2 ? ' disabled' : '') + '>Exportar GeoJSON</button>',
    '  <button type="button" class="map-distance-action-btn" data-distance-action="undo"' + (count === 0 ? ' disabled' : '') + '>Desfazer</button>',
    '  <button type="button" class="map-distance-action-btn" data-distance-action="clear"' + (count === 0 ? ' disabled' : '') + '>Limpar</button>',
    '  <button type="button" class="map-distance-action-btn is-close" data-distance-action="close">Fechar</button>',
    '</div>'
  ].join('');
}

function addDistanceMeasurePoint(lat, lon) {
  const coords = normalizeCoords(lat, lon);
  cancelRouteElevationWork(true);
  distanceMeasureState.points.push({ lat: coords.lat, lon: coords.lon });
  renderDistanceMeasureGeometry();
  renderDistanceMeasurePanel();
  refreshCurrentSiteViabilitySync();
}

function clearDistanceMeasurePath() {
  const hadPoints = distanceMeasureState.points.length > 0;
  cancelRouteElevationWork(true);
  distanceMeasureState.points = [];
  if (distanceMeasureState.layerGroup) {
    distanceMeasureState.layerGroup.clearLayers();
  }
  renderDistanceMeasurePanel();
  if (hadPoints) {
    refreshCurrentSiteViabilitySync();
  }
}

function enterDistanceMeasureMode() {
  if (compareState.active) {
    clearCompareMode();
  }
  if (areaMeasureState.active) {
    exitAreaMeasureMode();
  }
  if (savedLocationsState.open) {
    closeSavedLocationsPanel();
  }
  if (siteRankingState.open) {
    closeSiteRankingPanel();
  }
  distanceMeasureState.active = true;
  updateDistanceMeasureButtonState();
  renderDistanceMeasureGeometry();
  renderDistanceMeasurePanel();
}

function exitDistanceMeasureMode() {
  const hadPoints = distanceMeasureState.points.length > 0;
  cancelRouteElevationWork(true);
  distanceMeasureState.active = false;
  distanceMeasureState.points = [];
  if (distanceMeasureState.layerGroup) {
    distanceMeasureState.layerGroup.clearLayers();
  }
  updateDistanceMeasureButtonState();
  renderDistanceMeasurePanel();
  if (hadPoints) {
    refreshCurrentSiteViabilitySync();
  }
}

function toggleDistanceMeasureMode() {
  if (distanceMeasureState.active) {
    exitDistanceMeasureMode();
  } else {
    enterDistanceMeasureMode();
  }
}

function handleDistancePanelClick(ev) {
  const actionBtn = ev.target && ev.target.closest ? ev.target.closest('[data-distance-action]') : null;
  if (!actionBtn) return;
  const action = actionBtn.getAttribute('data-distance-action');
  if (action === 'start-from-pin') {
    if (typeof currentLat === 'number' && Number.isFinite(currentLat) &&
        typeof currentLon === 'number' && Number.isFinite(currentLon)) {
      cancelRouteElevationWork(true);
      const coords = normalizeCoords(currentLat, currentLon);
      distanceMeasureState.points = [{ lat: coords.lat, lon: coords.lon }];
      renderDistanceMeasureGeometry();
      renderDistanceMeasurePanel();
      refreshCurrentSiteViabilitySync();
    }
  } else if (action === 'route-to-substation') {
    const sub = currentMetrics.nearestSubstation;
    if (
      typeof currentLat === 'number' && Number.isFinite(currentLat) &&
      typeof currentLon === 'number' && Number.isFinite(currentLon) &&
      sub && sub.available &&
      typeof sub.lat === 'number' && Number.isFinite(sub.lat) &&
      typeof sub.lon === 'number' && Number.isFinite(sub.lon)
    ) {
      cancelRouteElevationWork(true);
      const startCoords = normalizeCoords(currentLat, currentLon);
      const endCoords = normalizeCoords(sub.lat, sub.lon);
      distanceMeasureState.points = [
        { lat: startCoords.lat, lon: startCoords.lon },
        { lat: endCoords.lat, lon: endCoords.lon }
      ];
      renderDistanceMeasureGeometry();
      renderDistanceMeasurePanel();
      refreshCurrentSiteViabilitySync();
    }
  } else if (action === 'elevation-profile') {
    requestRouteElevationProfile();
  } else if (action === 'export-kml') {
    if (distanceMeasureState.points.length >= 2) {
      const metrics = computeGeodesicPathMetrics(distanceMeasureState.points);
      if (distanceMeasureState.elevationStatus === 'ready' && distanceMeasureState.elevationData) {
        metrics.elevation = distanceMeasureState.elevationData;
      }
      const kml = buildRouteKml(distanceMeasureState.points, metrics);
      if (kml) {
        triggerFileDownload(kml, 'application/vnd.google-earth.kml+xml;charset=utf-8', 'renewhub-rota-ramal.kml');
      }
    }
  } else if (action === 'export-geojson') {
    if (distanceMeasureState.points.length >= 2) {
      const metrics = computeGeodesicPathMetrics(distanceMeasureState.points);
      if (distanceMeasureState.elevationStatus === 'ready' && distanceMeasureState.elevationData) {
        metrics.elevation = distanceMeasureState.elevationData;
      }
      const geojson = buildRouteGeoJson(distanceMeasureState.points, metrics);
      if (geojson) {
        triggerFileDownload(JSON.stringify(geojson, null, 2), 'application/geo+json;charset=utf-8', 'renewhub-rota-ramal.geojson');
      }
    }
  } else if (action === 'undo') {
    if (distanceMeasureState.points.length > 0) {
      cancelRouteElevationWork(true);
      distanceMeasureState.points.pop();
      renderDistanceMeasureGeometry();
      renderDistanceMeasurePanel();
      refreshCurrentSiteViabilitySync();
    }
  } else if (action === 'clear') {
    if (distanceMeasureState.points.length > 0) {
      showRenewHubConfirm({
        title: 'Limpar rota de distância?',
        message: `Isso removerá os ${distanceMeasureState.points.length} pontos da rota traçada no mapa.`,
        confirmLabel: 'Limpar rota',
        cancelLabel: 'Manter',
        tone: 'danger'
      }).then((ok) => {
        if (ok) clearDistanceMeasurePath();
      });
    } else {
      clearDistanceMeasurePath();
    }
  } else if (action === 'close') {
    exitDistanceMeasureMode();
    if (distanceMeasureState.controlBtn) distanceMeasureState.controlBtn.focus();
  }
}

function sanitizeSavedLocationItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const lat = Number(raw.lat);
  const lon = Number(raw.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return null;
  }
  const cleanLat = Number(lat.toFixed(4));
  const cleanLon = Number(normalizeLon180(lon).toFixed(4));
  const rawName = typeof raw.name === 'string' ? raw.name.trim().slice(0, 100) : '';
  const name = rawName || `${cleanLat.toFixed(4)}, ${cleanLon.toFixed(4)}`;
  const rawGhi = raw.ghi !== null && raw.ghi !== undefined && raw.ghi !== '' ? Number(raw.ghi) : null;
  const rawWind = raw.wind !== null && raw.wind !== undefined && raw.wind !== '' ? Number(raw.wind) : null;
  const ghi = (rawGhi !== null && Number.isFinite(rawGhi) && rawGhi >= 0 && rawGhi <= 20) ? Number(rawGhi.toFixed(2)) : null;
  const wind = (rawWind !== null && Number.isFinite(rawWind) && rawWind >= 0 && rawWind <= 100) ? Number(rawWind.toFixed(2)) : null;
  const savedAt = typeof raw.savedAt === 'string' && raw.savedAt.length <= 40 ? raw.savedAt : new Date().toISOString();
  const id = typeof raw.id === 'string' && raw.id.length > 0 && raw.id.length <= 64
    ? raw.id
    : `fav_${cleanLat.toFixed(4)}_${cleanLon.toFixed(4)}`;
  return { id, name, lat: cleanLat, lon: cleanLon, ghi, wind, savedAt };
}

function loadSavedLocations() {
  try {
    const raw = localStorage.getItem(SAVED_LOCATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = [];
    for (const item of parsed) {
      const clean = sanitizeSavedLocationItem(item);
      if (clean) valid.push(clean);
      if (valid.length >= SAVED_LOCATIONS_MAX) break;
    }
    return valid;
  } catch (_) {
    return [];
  }
}

function persistSavedLocations() {
  try {
    localStorage.setItem(SAVED_LOCATIONS_STORAGE_KEY, JSON.stringify(savedLocationsState.items.slice(0, SAVED_LOCATIONS_MAX)));
    return true;
  } catch (_) {
    return false;
  }
}

function updateSavedLocationsControlState() {
  const count = savedLocationsState.items.length;
  if (savedLocationsState.controlBtn) {
    savedLocationsState.controlBtn.classList.toggle('is-active', savedLocationsState.open);
    savedLocationsState.controlBtn.setAttribute('aria-expanded', savedLocationsState.open ? 'true' : 'false');
    const countSpan = savedLocationsState.controlBtn.querySelector('[data-favs-count]');
    if (countSpan) {
      countSpan.textContent = `Favoritos (${count})`;
    }
  }
  if (savedLocationsState.saveBtn) {
    const hasPoint = currentLat !== null && currentLon !== null;
    savedLocationsState.saveBtn.title = hasPoint
      ? 'Salvar local atualmente selecionado nos favoritos'
      : 'Selecione um ponto no mapa para salvar';
  }
}

function closeSavedLocationsPanel() {
  savedLocationsState.open = false;
  savedLocationsState.notice = '';
  updateSavedLocationsControlState();
  if (savedLocationsState.panelEl) {
    savedLocationsState.panelEl.classList.add('is-hidden');
    savedLocationsState.panelEl.innerHTML = '';
  }
}

function openSavedLocationsPanel() {
  if (compareState.active) {
    clearCompareMode();
  }
  if (areaMeasureState.active) {
    exitAreaMeasureMode();
  }
  if (distanceMeasureState.active) {
    exitDistanceMeasureMode();
  }
  if (siteRankingState.open) {
    closeSiteRankingPanel();
  }
  savedLocationsState.open = true;
  updateSavedLocationsControlState();
  renderSavedLocationsPanel();
  if (savedLocationsState.panelEl) {
    savedLocationsState.panelEl.focus({ preventScroll: true });
  }
}

function toggleSavedLocationsPanel() {
  if (savedLocationsState.open) {
    closeSavedLocationsPanel();
  } else {
    openSavedLocationsPanel();
  }
}

function saveCurrentLocationToFavorites() {
  if (currentLat === null || currentLon === null || !Number.isFinite(currentLat) || !Number.isFinite(currentLon)) {
    savedLocationsState.notice = 'Clique ou busque um local no mapa antes de salvar.';
    openSavedLocationsPanel();
    return;
  }
  const ghiVal = currentMetrics.climatologyGhi !== null ? currentMetrics.climatologyGhi : currentMetrics.ghi;
  const windVal = currentMetrics.ws50m !== null ? currentMetrics.ws50m : currentMetrics.wind;
  const candidate = sanitizeSavedLocationItem({
    name: currentLocationLabel || `${currentLat.toFixed(4)}, ${currentLon.toFixed(4)}`,
    lat: currentLat,
    lon: currentLon,
    ghi: ghiVal,
    wind: windVal,
    savedAt: new Date().toISOString()
  });
  if (!candidate) return;

  const existingIdx = savedLocationsState.items.findIndex(
    (item) => Math.abs(item.lat - candidate.lat) <= SAVED_LOCATIONS_DEDUP_DEG && Math.abs(item.lon - candidate.lon) <= SAVED_LOCATIONS_DEDUP_DEG
  );

  let notice = '';
  if (existingIdx !== -1) {
    savedLocationsState.items.splice(existingIdx, 1);
    savedLocationsState.items.unshift(candidate);
    notice = 'Local atualizado nos favoritos.';
  } else if (savedLocationsState.items.length >= SAVED_LOCATIONS_MAX) {
    savedLocationsState.items.pop();
    savedLocationsState.items.unshift(candidate);
    notice = `Limite de ${SAVED_LOCATIONS_MAX} favoritos atingido — o local mais antigo foi substituído.`;
  } else {
    savedLocationsState.items.unshift(candidate);
    notice = 'Local salvo nos favoritos.';
  }

  const savedOk = persistSavedLocations();
  if (!savedOk) {
    notice = 'Salvo nesta sessão (localStorage indisponível no navegador).';
  }
  savedLocationsState.notice = notice;
  updateSavedLocationsControlState();
  openSavedLocationsPanel();
}

function removeSavedLocationByIndex(index) {
  if (index < 0 || index >= savedLocationsState.items.length) return;
  savedLocationsState.items.splice(index, 1);
  persistSavedLocations();
  savedLocationsState.notice = 'Favorito removido.';
  updateSavedLocationsControlState();
  renderSavedLocationsPanel();
}

function loadFavoriteIntoCompare(item, slot) {
  if (!item) return;
  if (areaMeasureState.active) {
    exitAreaMeasureMode();
  }
  if (distanceMeasureState.active) {
    exitDistanceMeasureMode();
  }
  const snap = {
    lat: item.lat,
    lon: item.lon,
    label: item.name,
    ghiAnnual: item.ghi,
    ws50m: item.wind,
    windDir50m: null,
    windDir50mCardinal: null,
    clearnessIndex: null,
    tempAnnual: null,
    dustAvg24h: null,
    dustMax24h: null,
    aodAvg24h: null,
    aodMax24h: null,
    soilingRisk: null,
    score: null,
    solarPotential: item.ghi !== null ? Math.round(item.ghi * 365 * 0.85) : null
  };
  compareState.active = true;
  if (slot === 'A') {
    compareState.locationA = snap;
    compareState.waitingForA = false;
    compareState.waitingForB = !compareState.locationB;
    setCompareAMarker(snap);
  } else {
    if (!compareState.locationA) {
      const currentSnap = captureCurrentLocationSnapshot();
      if (currentSnap) {
        compareState.locationA = currentSnap;
        setCompareAMarker(currentSnap);
      }
    }
    compareState.locationB = snap;
    compareState.waitingForA = false;
    compareState.waitingForB = false;
  }
  updateCompareButtonState();
  closeSavedLocationsPanel();
  renderComparePanel();
  setLocation(item.lat, item.lon, item.name, { fly: true });
}

function renderSavedLocationsPanel() {
  const panel = savedLocationsState.panelEl;
  if (!panel) return;
  if (!savedLocationsState.open) {
    panel.classList.add('is-hidden');
    panel.innerHTML = '';
    return;
  }
  panel.classList.remove('is-hidden');
  const items = savedLocationsState.items;
  const noticeHtml = savedLocationsState.notice
    ? `<p class="map-favs-notice" role="status">${escapeHtml(savedLocationsState.notice)}</p>`
    : '';

  const listHtml = items.length === 0
    ? '<p class="map-favs-empty">Nenhum local salvo ainda. Selecione um ponto no mapa e clique em <strong>+ Salvar</strong> (até 10 locais).</p>'
    : `<ul class="map-favs-list">${items.map((item, idx) => {
        const ghiTxt = item.ghi !== null ? `GHI ${item.ghi.toFixed(2)} kWh/m²/d` : 'GHI —';
        const windTxt = item.wind !== null ? `Vento ${item.wind.toFixed(1)} m/s` : 'Vento —';
        const coordsTxt = `${item.lat.toFixed(4)}, ${item.lon.toFixed(4)}`;
        return `
          <li class="map-favs-item">
            <button type="button" class="map-favs-item-main" data-fav-action="fly" data-fav-idx="${idx}" aria-label="Voar para ${escapeHtml(item.name)}">
              <span class="map-favs-item-name">${escapeHtml(item.name)}</span>
              <span class="map-favs-item-meta">${escapeHtml(coordsTxt)} • ${escapeHtml(ghiTxt)} • ${escapeHtml(windTxt)}</span>
            </button>
            <div class="map-favs-item-actions">
              <button type="button" class="map-favs-mini-btn is-pin-a" data-fav-action="pin-a" data-fav-idx="${idx}" aria-label="Carregar ${escapeHtml(item.name)} como Pin A">Pin A</button>
              <button type="button" class="map-favs-mini-btn is-pin-b" data-fav-action="pin-b" data-fav-idx="${idx}" aria-label="Carregar ${escapeHtml(item.name)} como Pin B">Pin B</button>
              <button type="button" class="map-favs-mini-btn is-remove" data-fav-action="remove" data-fav-idx="${idx}" aria-label="Remover favorito ${escapeHtml(item.name)}">Remover</button>
            </div>
          </li>
        `;
      }).join('')}</ul>`;

  const exportDisabled = items.length === 0 ? 'disabled' : '';
  panel.innerHTML = `
    <div class="map-favs-header">
      <h3 class="map-favs-title">Favoritos (${items.length}/${SAVED_LOCATIONS_MAX})</h3>
      <div class="map-favs-header-actions">
        <button type="button" class="map-favs-mini-btn is-pin-a" data-fav-action="save-current">+ Salvar atual</button>
        <button type="button" class="map-favs-mini-btn" data-fav-action="close" aria-label="Fechar painel de favoritos">Fechar</button>
      </div>
    </div>
    ${noticeHtml}
    ${listHtml}
    <div class="map-favs-footer" role="group" aria-label="Exportar locais favoritos">
      <button type="button" class="map-favs-mini-btn is-export" data-fav-action="export-geojson" aria-label="Exportar favoritos em GeoJSON" ${exportDisabled}>Exportar GeoJSON</button>
      <button type="button" class="map-favs-mini-btn is-export" data-fav-action="export-csv" aria-label="Exportar favoritos em CSV" ${exportDisabled}>Exportar CSV</button>
    </div>
  `;
}

function exportSavedLocationsGeoJson() {
  const items = savedLocationsState.items;
  if (!items || items.length === 0) return;
  const geojson = {
    type: 'FeatureCollection',
    metadata: {
      source: 'RenewHub',
      exportedAt: new Date().toISOString(),
      count: items.length
    },
    features: items.map((item) => ({
      type: 'Feature',
      id: item.id,
      geometry: {
        type: 'Point',
        coordinates: [Number(item.lon), Number(item.lat)]
      },
      properties: {
        name: item.name,
        latitude: Number(item.lat),
        longitude: Number(item.lon),
        ghi_annual_kwh_m2_day: item.ghi !== null ? Number(item.ghi) : null,
        wind_50m_ms: item.wind !== null ? Number(item.wind) : null,
        saved_at: item.savedAt
      }
    }))
  };
  triggerFileDownload(
    JSON.stringify(geojson, null, 2),
    'application/geo+json;charset=utf-8',
    'renewhub-favoritos.geojson'
  );
  savedLocationsState.notice = 'GeoJSON dos favoritos exportado.';
  renderSavedLocationsPanel();
}

function exportSavedLocationsCsv() {
  const items = savedLocationsState.items;
  if (!items || items.length === 0) return;
  const rows = [
    ['Nome', 'Latitude', 'Longitude', 'GHI Anual (kWh/m²/dia)', 'Vento 50 m (m/s)', 'Salvo em (UTC)'],
    ...items.map((item) => [
      item.name,
      Number(item.lat).toFixed(6),
      Number(item.lon).toFixed(6),
      item.ghi !== null ? Number(item.ghi).toFixed(2) : '',
      item.wind !== null ? Number(item.wind).toFixed(2) : '',
      item.savedAt || ''
    ])
  ];
  const csvContent = rows.map((row) => row.map(escapeCsvField).join(',')).join('\r\n');
  triggerFileDownload(
    '\uFEFF' + csvContent,
    'text/csv;charset=utf-8;',
    'renewhub-favoritos.csv'
  );
  savedLocationsState.notice = 'CSV dos favoritos exportado.';
  renderSavedLocationsPanel();
}

function handleSavedLocationsPanelClick(ev) {
  const btn = ev.target && ev.target.closest ? ev.target.closest('[data-fav-action]') : null;
  if (!btn) return;
  const action = btn.getAttribute('data-fav-action');
  if (action === 'close') {
    closeSavedLocationsPanel();
    if (savedLocationsState.controlBtn) savedLocationsState.controlBtn.focus();
    return;
  }
  if (action === 'save-current') {
    saveCurrentLocationToFavorites();
    return;
  }
  if (action === 'export-geojson') {
    exportSavedLocationsGeoJson();
    return;
  }
  if (action === 'export-csv') {
    exportSavedLocationsCsv();
    return;
  }
  const idx = Number(btn.getAttribute('data-fav-idx'));
  if (!Number.isInteger(idx) || idx < 0 || idx >= savedLocationsState.items.length) return;
  const item = savedLocationsState.items[idx];
  if (action === 'fly') {
    closeSavedLocationsPanel();
    setLocation(item.lat, item.lon, item.name, { fly: true });
  } else if (action === 'pin-a') {
    loadFavoriteIntoCompare(item, 'A');
  } else if (action === 'pin-b') {
    loadFavoriteIntoCompare(item, 'B');
  } else if (action === 'remove') {
    showRenewHubConfirm({
      title: 'Remover local favorito?',
      message: `Deseja remover "${item.name}" da sua lista de favoritos?`,
      confirmLabel: 'Remover',
      cancelLabel: 'Cancelar',
      tone: 'danger'
    }).then((ok) => {
      if (ok) removeSavedLocationByIndex(idx);
    });
  }
}


function sanitizeSiteRankingNumber(value, min = -Infinity, max = Infinity) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function normalizeSiteRankingEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const lat = sanitizeSiteRankingNumber(raw.lat, -90, 90);
  const lon = sanitizeSiteRankingNumber(raw.lon, -180, 180);
  if (lat === null || lon === null) return null;

  const cleanLat = Math.round(lat * 100000) / 100000;
  const cleanLon = Math.round(normalizeLon180(lon) * 100000) / 100000;
  const rawName = typeof raw.name === 'string' ? raw.name.trim().slice(0, 120) : '';
  const name = rawName || `${cleanLat.toFixed(4)}, ${cleanLon.toFixed(4)}`;

  const ghi = sanitizeSiteRankingNumber(raw.ghi, 0, 25);
  const wind80m = sanitizeSiteRankingNumber(raw.wind80m, 0, 120);
  const slopePct = sanitizeSiteRankingNumber(raw.slopePct, 0, 500);
  const viabilityScore = sanitizeSiteRankingNumber(raw.viabilityScore, 0, 100);
  const co2Factor = sanitizeSiteRankingNumber(raw.co2FactorKgPerKwh, 0.0001, 10) ?? getCo2FactorKgPerKwh();
  let co2Avoided = sanitizeSiteRankingNumber(raw.co2AvoidedTPerKwpYear, 0, 1000);
  if (co2Avoided === null && ghi !== null) {
    co2Avoided = Math.round(((ghi * 365 * SITE_RANKING_SOLAR_PR * co2Factor) / 1000) * 1000) / 1000;
  }

  const updatedAt = typeof raw.updatedAt === 'string' && raw.updatedAt.length > 0 && raw.updatedAt.length <= 40
    ? raw.updatedAt
    : new Date().toISOString();
  const id = typeof raw.id === 'string' && raw.id.length > 0 && raw.id.length <= 64
    ? raw.id
    : `rank_${cleanLat.toFixed(4)}_${cleanLon.toFixed(4)}`;

  return {
    id,
    name,
    lat: cleanLat,
    lon: cleanLon,
    ghi: ghi !== null ? Math.round(ghi * 100) / 100 : null,
    wind80m: wind80m !== null ? Math.round(wind80m * 100) / 100 : null,
    slopePct: slopePct !== null ? Math.round(slopePct * 10) / 10 : null,
    viabilityScore: viabilityScore !== null ? Math.round(viabilityScore) : null,
    co2FactorKgPerKwh: Math.round(co2Factor * 10000) / 10000,
    co2AvoidedTPerKwpYear: co2Avoided !== null ? Math.round(co2Avoided * 1000) / 1000 : null,
    updatedAt
  };
}

function findSiteRankingIndexByCoords(list, lat, lon) {
  if (!Array.isArray(list) || !Number.isFinite(lat) || !Number.isFinite(lon)) return -1;
  return list.findIndex(
    (item) =>
      item &&
      Number.isFinite(item.lat) &&
      Number.isFinite(item.lon) &&
      Math.abs(item.lat - lat) < SITE_RANKING_DEDUP_DEG &&
      Math.abs(item.lon - lon) < SITE_RANKING_DEDUP_DEG
  );
}

function loadSiteRanking() {
  try {
    const raw = localStorage.getItem(SITE_RANKING_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const list = [];
    for (const item of parsed) {
      const normalized = normalizeSiteRankingEntry(item);
      if (!normalized) continue;
      if (findSiteRankingIndexByCoords(list, normalized.lat, normalized.lon) !== -1) continue;
      list.push(normalized);
      if (list.length >= SITE_RANKING_MAX_ITEMS) break;
    }
    return list;
  } catch (_) {
    return [];
  }
}

function saveSiteRanking(list) {
  const safe = [];
  if (Array.isArray(list)) {
    for (const item of list) {
      const normalized = normalizeSiteRankingEntry(item);
      if (!normalized) continue;
      if (findSiteRankingIndexByCoords(safe, normalized.lat, normalized.lon) !== -1) continue;
      safe.push(normalized);
      if (safe.length >= SITE_RANKING_MAX_ITEMS) break;
    }
  }
  try {
    localStorage.setItem(SITE_RANKING_STORAGE_KEY, JSON.stringify(safe));
    return { ok: true, count: safe.length };
  } catch (err) {
    return { ok: false, count: safe.length, error: err };
  }
}

function upsertSiteRankingEntry(list, entry) {
  const next = [];
  if (Array.isArray(list)) {
    for (const item of list) {
      const norm = normalizeSiteRankingEntry(item);
      if (!norm) continue;
      if (findSiteRankingIndexByCoords(next, norm.lat, norm.lon) !== -1) continue;
      next.push(norm);
      if (next.length >= SITE_RANKING_MAX_ITEMS) break;
    }
  }

  const candidate = normalizeSiteRankingEntry(entry);
  if (!candidate) {
    return {
      ok: false,
      action: 'invalid',
      limitReached: false,
      items: next,
      message: 'Selecione um local válido no mapa antes de adicionar ao ranking.'
    };
  }

  const existingIdx = findSiteRankingIndexByCoords(next, candidate.lat, candidate.lon);
  if (existingIdx !== -1) {
    const updated = { ...candidate, id: next[existingIdx].id };
    next[existingIdx] = updated;
    return {
      ok: true,
      action: 'updated',
      index: existingIdx,
      limitReached: false,
      items: next,
      entry: updated,
      message: 'Local já presente no ranking — dados atualizados.'
    };
  }

  if (next.length >= SITE_RANKING_MAX_ITEMS) {
    return {
      ok: false,
      action: 'limit',
      limitReached: true,
      items: next,
      message: `Limite de ${SITE_RANKING_MAX_ITEMS} locais no ranking atingido. Remova um sítio antes de adicionar outro.`
    };
  }

  next.push(candidate);
  return {
    ok: true,
    action: 'added',
    index: next.length - 1,
    limitReached: false,
    items: next,
    entry: candidate,
    message: `Local adicionado ao ranking (${next.length}/${SITE_RANKING_MAX_ITEMS}).`
  };
}

function sortSiteRankingEntries(entries, sortKey = 'viabilityScore', sortDir = 'desc') {
  if (!Array.isArray(entries)) return [];
  const allowedKeys = new Set(['viabilityScore', 'ghi', 'wind80m', 'slopePct', 'co2AvoidedTPerKwpYear', 'name']);
  const key = allowedKeys.has(sortKey) ? sortKey : 'viabilityScore';
  const dir = sortDir === 'asc' ? 1 : -1;

  const indexed = entries.map((item, idx) => ({ item, idx }));
  indexed.sort((a, b) => {
    if (key === 'name') {
      const aStr = typeof a.item?.name === 'string' ? a.item.name.trim() : '';
      const bStr = typeof b.item?.name === 'string' ? b.item.name.trim() : '';
      if (!aStr && !bStr) return a.idx - b.idx;
      if (!aStr) return 1;
      if (!bStr) return -1;
      const cmp = aStr.localeCompare(bStr, 'pt-BR', { sensitivity: 'base' });
      return cmp !== 0 ? cmp * dir : a.idx - b.idx;
    }

    const aRaw = a.item ? a.item[key] : null;
    const bRaw = b.item ? b.item[key] : null;
    const aValid = typeof aRaw === 'number' && Number.isFinite(aRaw);
    const bValid = typeof bRaw === 'number' && Number.isFinite(bRaw);
    if (!aValid && !bValid) return a.idx - b.idx;
    if (!aValid) return 1;
    if (!bValid) return -1;

    const diff = (aRaw - bRaw) * dir;
    if (diff !== 0) return diff;
    return a.idx - b.idx;
  });

  return indexed.map((entry) => entry.item);
}

function sanitizeCsvCellForFormulaInjection(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  let str = String(value);
  if (/^[\s\u0000-\u001f]*[=+\-@\t\r]/.test(str) || /^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  if (/[",\n\r]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function buildSiteRankingCsv(entries, sortKey = 'viabilityScore', sortDir = 'desc') {
  const sorted = sortSiteRankingEntries(entries, sortKey, sortDir);
  const rows = [
    [
      'Posicao',
      'Local',
      'Latitude',
      'Longitude',
      'Score_Viabilidade_0_100',
      'GHI_kWh_m2_dia',
      'Vento_80m_m_s',
      'Declividade_pct',
      'Fator_CO2_kg_kWh',
      'CO2_Evitado_t_kWp_ano',
      'Atualizado_UTC'
    ],
    ...sorted.map((item, idx) => [
      idx + 1,
      String(item.name || ''),
      item.lat,
      item.lon,
      item.viabilityScore !== null ? item.viabilityScore : '',
      item.ghi !== null ? item.ghi : '',
      item.wind80m !== null ? item.wind80m : '',
      item.slopePct !== null ? item.slopePct : '',
      item.co2FactorKgPerKwh !== null ? item.co2FactorKgPerKwh : '',
      item.co2AvoidedTPerKwpYear !== null ? item.co2AvoidedTPerKwpYear : '',
      String(item.updatedAt || '')
    ])
  ];
  const body = rows
    .map((row) => row.map((cell) => sanitizeCsvCellForFormulaInjection(cell)).join(','))
    .join('\r\n');
  return '\uFEFF' + body;
}

function buildSiteRankingJson(entries, sortKey = 'viabilityScore', sortDir = 'desc') {
  const sorted = sortSiteRankingEntries(entries, sortKey, sortDir);
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      count: sorted.length,
      maxItems: SITE_RANKING_MAX_ITEMS,
      sortKey,
      sortDir,
      items: sorted
    },
    null,
    2
  );
}

function buildCurrentSiteRankingEntry() {
  if (
    currentLat === null ||
    currentLon === null ||
    !Number.isFinite(currentLat) ||
    !Number.isFinite(currentLon)
  ) {
    return null;
  }

  const ghi = sanitizeSiteRankingNumber(currentMetrics.climatologyGhi, 0, 25)
    ?? sanitizeSiteRankingNumber(currentMetrics.ghi, 0, 25);
  const wind80m = sanitizeSiteRankingNumber(currentMetrics.windSpeed80mAvg, 0, 120)
    ?? sanitizeSiteRankingNumber(currentMetrics.ws50m, 0, 120)
    ?? sanitizeSiteRankingNumber(currentMetrics.wind, 0, 120);
  const slopePct = (
    areaMeasureState &&
    areaMeasureState.terrainStatus === 'ready' &&
    areaMeasureState.terrainData
  ) ? sanitizeSiteRankingNumber(areaMeasureState.terrainData.slopePct, 0, 500) : null;

  const viabilityObj = currentMetrics.viabilityScore && currentMetrics.viabilityScore.available
    ? currentMetrics.viabilityScore
    : buildCurrentSiteViabilityScore();
  const viabilityScore = viabilityObj && viabilityObj.available
    ? sanitizeSiteRankingNumber(viabilityObj.score, 0, 100)
    : null;

  const co2Factor = getCo2FactorKgPerKwh();
  const co2Avoided = ghi !== null
    ? Math.round(((ghi * 365 * SITE_RANKING_SOLAR_PR * co2Factor) / 1000) * 1000) / 1000
    : null;

  return normalizeSiteRankingEntry({
    name: currentLocationLabel || `${currentLat.toFixed(4)}, ${currentLon.toFixed(4)}`,
    lat: currentLat,
    lon: currentLon,
    ghi,
    wind80m,
    slopePct,
    viabilityScore,
    co2FactorKgPerKwh: co2Factor,
    co2AvoidedTPerKwpYear: co2Avoided,
    updatedAt: new Date().toISOString()
  });
}

function getPopupRankingButtonLabel() {
  const count = siteRankingState.items.length;
  const exists = currentLat !== null && currentLon !== null &&
    findSiteRankingIndexByCoords(siteRankingState.items, currentLat, currentLon) !== -1;
  if (exists) {
    return `Atualizar no Ranking (${count}/${SITE_RANKING_MAX_ITEMS})`;
  }
  return `+ Adicionar ao Ranking (máx. ${SITE_RANKING_MAX_ITEMS})`;
}

function syncOpenPopupRankingButton() {
  if (typeof document === 'undefined' || !document.querySelectorAll) return;
  const label = getPopupRankingButtonLabel();
  const btns = document.querySelectorAll('[data-add-site-ranking]');
  for (let i = 0; i < btns.length; i++) {
    btns[i].textContent = label;
  }
}

function updateSiteRankingControlState() {
  if (!siteRankingState.controlBtn) return;
  const count = siteRankingState.items.length;
  siteRankingState.controlBtn.textContent = `Ranking (${count}/${SITE_RANKING_MAX_ITEMS})`;
  siteRankingState.controlBtn.classList.toggle('is-active', siteRankingState.open);
  siteRankingState.controlBtn.setAttribute('aria-pressed', siteRankingState.open ? 'true' : 'false');
  siteRankingState.controlBtn.setAttribute('aria-expanded', siteRankingState.open ? 'true' : 'false');
}

function closeSiteRankingPanel() {
  siteRankingState.open = false;
  siteRankingState.notice = '';
  siteRankingState.noticeTone = 'info';
  updateSiteRankingControlState();
  if (siteRankingState.panelEl) {
    siteRankingState.panelEl.classList.add('is-hidden');
    siteRankingState.panelEl.textContent = '';
  }
}

function openSiteRankingPanel() {
  if (compareState.active) {
    clearCompareMode();
  }
  if (areaMeasureState.active) {
    exitAreaMeasureMode();
  }
  if (distanceMeasureState.active) {
    exitDistanceMeasureMode();
  }
  if (savedLocationsState.open) {
    closeSavedLocationsPanel();
  }
  siteRankingState.open = true;
  updateSiteRankingControlState();
  renderSiteRankingPanel();
  if (siteRankingState.panelEl) {
    siteRankingState.panelEl.focus({ preventScroll: true });
  }
}

function toggleSiteRankingPanel() {
  if (siteRankingState.open) {
    closeSiteRankingPanel();
  } else {
    openSiteRankingPanel();
  }
}

function addCurrentLocationToSiteRanking(triggerBtn) {
  const entry = buildCurrentSiteRankingEntry();
  const res = upsertSiteRankingEntry(siteRankingState.items, entry);
  let msg = res.message;
  let isWarn = !res.ok;

  if (res.ok) {
    siteRankingState.items = res.items;
    const saved = saveSiteRanking(siteRankingState.items);
    if (!saved.ok) {
      msg = `${res.message} (salvo apenas nesta sessão — localStorage indisponível).`;
    }
  }

  siteRankingState.notice = msg;
  siteRankingState.noticeTone = isWarn ? 'warn' : 'info';
  updateSiteRankingControlState();

  syncOpenPopupRankingButton();
  if (triggerBtn) {
    triggerBtn.textContent = getPopupRankingButtonLabel();
    const popupRoot = triggerBtn.closest ? triggerBtn.closest('.map-popup') : null;
    const statusEl = popupRoot ? popupRoot.querySelector('[data-ranking-popup-status]') : null;
    if (statusEl) {
      statusEl.textContent = msg;
      statusEl.classList.toggle('is-warn', isWarn);
    }
  }

  if (siteRankingState.open) {
    renderSiteRankingPanel();
  }
}

function renderSiteRankingPanel() {
  const panel = siteRankingState.panelEl;
  if (!panel) return;
  if (!siteRankingState.open) {
    panel.classList.add('is-hidden');
    panel.textContent = '';
    return;
  }

  panel.classList.remove('is-hidden');
  panel.textContent = '';

  const header = document.createElement('div');
  header.className = 'map-ranking-header';
  const title = document.createElement('h3');
  title.className = 'map-ranking-title';
  title.textContent = `Ranking Comparativo Multi-Sítios (${siteRankingState.items.length}/${SITE_RANKING_MAX_ITEMS})`;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'map-ranking-close-btn';
  closeBtn.setAttribute('data-ranking-action', 'close');
  closeBtn.setAttribute('aria-label', 'Fechar ranking comparativo');
  closeBtn.textContent = 'Fechar';
  header.appendChild(title);
  header.appendChild(closeBtn);
  panel.appendChild(header);

  const toolbar = document.createElement('div');
  toolbar.className = 'map-ranking-toolbar';

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'map-ranking-action-btn is-primary';
  addBtn.setAttribute('data-ranking-action', 'add-current');
  addBtn.textContent = '+ Adicionar pin atual';
  toolbar.appendChild(addBtn);

  const hasItems = siteRankingState.items.length > 0;

  const csvBtn = document.createElement('button');
  csvBtn.type = 'button';
  csvBtn.className = 'map-ranking-action-btn';
  csvBtn.setAttribute('data-ranking-action', 'export-csv');
  csvBtn.disabled = !hasItems;
  csvBtn.textContent = 'Exportar CSV';
  toolbar.appendChild(csvBtn);

  const jsonBtn = document.createElement('button');
  jsonBtn.type = 'button';
  jsonBtn.className = 'map-ranking-action-btn';
  jsonBtn.setAttribute('data-ranking-action', 'export-json');
  jsonBtn.disabled = !hasItems;
  jsonBtn.textContent = 'Exportar JSON';
  toolbar.appendChild(jsonBtn);

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'map-ranking-action-btn is-danger';
  clearBtn.setAttribute('data-ranking-action', 'clear');
  clearBtn.disabled = !hasItems;
  clearBtn.textContent = 'Limpar';
  toolbar.appendChild(clearBtn);

  panel.appendChild(toolbar);

  if (siteRankingState.notice) {
    const noticeEl = document.createElement('div');
    noticeEl.className = siteRankingState.noticeTone === 'warn'
      ? 'map-ranking-notice is-warn'
      : 'map-ranking-notice';
    noticeEl.setAttribute('role', 'status');
    noticeEl.setAttribute('aria-live', 'polite');
    noticeEl.textContent = siteRankingState.notice;
    panel.appendChild(noticeEl);
  }

  if (!hasItems) {
    const emptyEl = document.createElement('div');
    emptyEl.className = 'map-ranking-empty';
    emptyEl.textContent = 'Nenhum sítio adicionado ainda. Selecione locais no mapa e clique em "+ Adicionar ao Ranking (máx. 5)" para comparar.';
    panel.appendChild(emptyEl);
    return;
  }

  const sorted = sortSiteRankingEntries(
    siteRankingState.items,
    siteRankingState.sortKey,
    siteRankingState.sortDir
  );

  const tableWrap = document.createElement('div');
  tableWrap.className = 'map-ranking-table-wrap';
  const table = document.createElement('table');
  table.className = 'map-ranking-table';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  const columns = [
    { key: null, label: '#' },
    { key: 'name', label: 'Local' },
    { key: 'viabilityScore', label: 'Score' },
    { key: 'ghi', label: 'GHI' },
    { key: 'wind80m', label: 'Vento 80m' },
    { key: 'slopePct', label: 'Decliv.' },
    { key: 'co2AvoidedTPerKwpYear', label: 'CO₂' },
    { key: null, label: 'Ações' }
  ];

  for (const col of columns) {
    const th = document.createElement('th');
    th.scope = 'col';
    if (col.key) {
      const isActive = siteRankingState.sortKey === col.key;
      th.setAttribute('aria-sort', isActive ? (siteRankingState.sortDir === 'asc' ? 'ascending' : 'descending') : 'none');
      const sortBtn = document.createElement('button');
      sortBtn.type = 'button';
      sortBtn.className = isActive ? 'map-ranking-sort-btn is-active' : 'map-ranking-sort-btn';
      sortBtn.setAttribute('data-ranking-sort', col.key);
      const arrow = isActive ? (siteRankingState.sortDir === 'asc' ? ' ↑' : ' ↓') : '';
      sortBtn.textContent = col.label + arrow;
      th.appendChild(sortBtn);
    } else {
      th.textContent = col.label;
    }
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  sorted.forEach((item, idx) => {
    const tr = document.createElement('tr');
    if (idx === 0) {
      tr.className = 'is-top-rank';
    }

    const tdRank = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = idx === 0 ? 'map-ranking-rank-badge is-top' : 'map-ranking-rank-badge';
    badge.textContent = `#${idx + 1}`;
    tdRank.appendChild(badge);
    tr.appendChild(tdRank);

    const tdName = document.createElement('td');
    const siteBtn = document.createElement('button');
    siteBtn.type = 'button';
    siteBtn.className = 'map-ranking-site-btn';
    siteBtn.setAttribute('data-ranking-action', 'fly');
    siteBtn.setAttribute('data-ranking-id', item.id);
    siteBtn.title = item.name;
    siteBtn.textContent = item.name;
    tdName.appendChild(siteBtn);
    tr.appendChild(tdName);

    const tdScore = document.createElement('td');
    tdScore.textContent = item.viabilityScore !== null ? `${item.viabilityScore}/100` : '—';
    tr.appendChild(tdScore);

    const tdGhi = document.createElement('td');
    tdGhi.textContent = item.ghi !== null ? `${item.ghi.toFixed(2)} kWh/m²` : '—';
    tr.appendChild(tdGhi);

    const tdWind = document.createElement('td');
    tdWind.textContent = item.wind80m !== null ? `${item.wind80m.toFixed(1)} m/s` : '—';
    tr.appendChild(tdWind);

    const tdSlope = document.createElement('td');
    tdSlope.textContent = item.slopePct !== null ? `${item.slopePct.toFixed(1)}%` : '—';
    tr.appendChild(tdSlope);

    const tdCo2 = document.createElement('td');
    tdCo2.textContent = item.co2AvoidedTPerKwpYear !== null ? `${item.co2AvoidedTPerKwpYear.toFixed(2)} t/kWp` : '—';
    tr.appendChild(tdCo2);

    const tdAct = document.createElement('td');
    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'map-ranking-remove-btn';
    rmBtn.setAttribute('data-ranking-action', 'remove');
    rmBtn.setAttribute('data-ranking-id', item.id);
    rmBtn.setAttribute('aria-label', `Remover ${item.name} do ranking`);
    rmBtn.textContent = 'Remover';
    tdAct.appendChild(rmBtn);
    tr.appendChild(tdAct);

    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  tableWrap.appendChild(table);
  panel.appendChild(tableWrap);
}

function handleSiteRankingPanelClick(ev) {
  const sortBtn = ev.target && ev.target.closest ? ev.target.closest('[data-ranking-sort]') : null;
  if (sortBtn) {
    const key = sortBtn.getAttribute('data-ranking-sort');
    if (key) {
      if (siteRankingState.sortKey === key) {
        siteRankingState.sortDir = siteRankingState.sortDir === 'desc' ? 'asc' : 'desc';
      } else {
        siteRankingState.sortKey = key;
        siteRankingState.sortDir = key === 'name' || key === 'slopePct' ? 'asc' : 'desc';
      }
      renderSiteRankingPanel();
    }
    return;
  }

  const actionBtn = ev.target && ev.target.closest ? ev.target.closest('[data-ranking-action]') : null;
  if (!actionBtn) return;
  const action = actionBtn.getAttribute('data-ranking-action');

  if (action === 'close') {
    closeSiteRankingPanel();
    if (siteRankingState.controlBtn) siteRankingState.controlBtn.focus();
    return;
  }
  if (action === 'add-current') {
    addCurrentLocationToSiteRanking(null);
    return;
  }
  if (action === 'export-csv') {
    if (siteRankingState.items.length === 0) return;
    const csv = buildSiteRankingCsv(siteRankingState.items, siteRankingState.sortKey, siteRankingState.sortDir);
    triggerFileDownload(csv, 'text/csv;charset=utf-8;', 'renewhub-ranking-sitios.csv');
    siteRankingState.notice = 'CSV do ranking exportado.';
    siteRankingState.noticeTone = 'info';
    renderSiteRankingPanel();
    return;
  }
  if (action === 'export-json') {
    if (siteRankingState.items.length === 0) return;
    const json = buildSiteRankingJson(siteRankingState.items, siteRankingState.sortKey, siteRankingState.sortDir);
    triggerFileDownload(json, 'application/json;charset=utf-8;', 'renewhub-ranking-sitios.json');
    siteRankingState.notice = 'JSON do ranking exportado.';
    siteRankingState.noticeTone = 'info';
    renderSiteRankingPanel();
    return;
  }
  if (action === 'clear') {
    if (siteRankingState.items.length === 0) return;
    showRenewHubConfirm({
      title: 'Limpar ranking comparativo?',
      message: `Deseja remover todos os ${siteRankingState.items.length} locais do ranking comparativo?`,
      confirmLabel: 'Limpar tudo',
      cancelLabel: 'Cancelar',
      tone: 'danger'
    }).then((ok) => {
      if (!ok) return;
      siteRankingState.items = [];
      saveSiteRanking([]);
      siteRankingState.notice = 'Ranking limpo.';
      siteRankingState.noticeTone = 'info';
      updateSiteRankingControlState();
      syncOpenPopupRankingButton();
      renderSiteRankingPanel();
    });
    return;
  }

  const itemId = actionBtn.getAttribute('data-ranking-id');
  if (!itemId) return;
  const idx = siteRankingState.items.findIndex((item) => item.id === itemId);
  if (idx === -1) return;
  const item = siteRankingState.items[idx];

  if (action === 'fly') {
    closeSiteRankingPanel();
    setLocation(item.lat, item.lon, item.name, { fly: true });
  } else if (action === 'remove') {
    showRenewHubConfirm({
      title: 'Remover local do ranking?',
      message: `Deseja remover "${item.name}" do ranking comparativo?`,
      confirmLabel: 'Remover',
      cancelLabel: 'Cancelar',
      tone: 'danger'
    }).then((ok) => {
      if (!ok) return;
      const currentIdx = siteRankingState.items.findIndex((entry) => entry.id === itemId);
      if (currentIdx === -1) return;
      siteRankingState.items.splice(currentIdx, 1);
      saveSiteRanking(siteRankingState.items);
      siteRankingState.notice = 'Local removido do ranking.';
      siteRankingState.noticeTone = 'info';
      updateSiteRankingControlState();
      syncOpenPopupRankingButton();
      renderSiteRankingPanel();
    });
  }
}

function getRenewHubState() {
  return {
    lat: currentLat,
    lon: currentLon,
    locationLabel: currentLocationLabel,
    climatologyGhi: currentMetrics.climatologyGhi,
    ws10m: currentMetrics.ws10m,
    ws50m: currentMetrics.ws50m,
    windProfile: currentMetrics.windProfile,
    monthlyGhi: currentMetrics.monthlyGhi,
    monthlyWind: currentMetrics.monthlyWind,
    monthlyPrecip: currentMetrics.monthlyPrecip,
    monthlyT2mMax: currentMetrics.monthlyT2mMax,
    seasonality: currentMetrics.seasonality,
    pvMaintenance: currentMetrics.pvMaintenance,
    monthlyLabels: MONTHLY_LABELS_PT.slice(),
    astronomy: currentMetrics.astronomy,
    horizon: currentMetrics.horizon,
    nearestSubstation: currentMetrics.nearestSubstation,
    viabilityScore: currentMetrics.viabilityScore,
    fixedVsTracker: currentMetrics.fixedVsTracker || areaMeasureState.fvtLastMetrics || null,
    roofOrientation: currentMetrics.roofOrientation || null,
    obstacleShadow: currentMetrics.obstacleShadow || null,
    offGrid: currentMetrics.offGrid || null,
    fpv: (areaMeasureState.active && areaMeasureState.mode === 'fpv') ? areaMeasureState.fpvLastMetrics : null,
    windFarm: (areaMeasureState.active && areaMeasureState.mode === 'wind') ? areaMeasureState.windFarmLastMetrics : null,
    routeElevation: (distanceMeasureState.active && distanceMeasureState.elevationStatus === 'ready' && distanceMeasureState.elevationData) ? distanceMeasureState.elevationData : null,
    metrics: { ...currentMetrics },
    calc: currentCalc ? { ...currentCalc } : null
  };
}

function emitRenewHubUpdate(eventName) {
  const state = getRenewHubState();
  window.renewHubLatestData = {
    ...state,
    elevation: currentMetrics.elevation,
    tilt: currentMetrics.tiltAngle,
    azimuth: currentMetrics.azimuthAngle,
    gti24h: currentMetrics.forecastGti24h,
    wind80m: window.renewHubWindData || null,
    windProfile: currentMetrics.windProfile,
    seasonality: currentMetrics.seasonality,
    pvMaintenance: currentMetrics.pvMaintenance,
    horizon: currentMetrics.horizon,
    nearestSubstation: currentMetrics.nearestSubstation,
    viabilityScore: currentMetrics.viabilityScore,
    fixedVsTracker: currentMetrics.fixedVsTracker || areaMeasureState.fvtLastMetrics || null,
    roofOrientation: currentMetrics.roofOrientation || null,
    obstacleShadow: currentMetrics.obstacleShadow || null,
    offGrid: currentMetrics.offGrid || null,
    hourly: latestOpenMeteoHourly
  };
  window.dispatchEvent(new CustomEvent(eventName, { detail: state }));
}

window.RenewHubContext = Object.defineProperties(window.RenewHubContext || {}, {
  climatologyGhi: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.climatologyGhi; }
  },
  ws10m: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.ws10m; }
  },
  ws50m: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.ws50m; }
  },
  windProfile: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.windProfile; }
  },
  monthlyGhi: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.monthlyGhi; }
  },
  monthlyWind: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.monthlyWind; }
  },
  seasonality: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.seasonality; }
  },
  monthlyLabels: {
    enumerable: true,
    configurable: true,
    value: MONTHLY_LABELS_PT.slice()
  },
  global_tilted_irradiance: {
    enumerable: true,
    configurable: true,
    get() { return latestOpenMeteoHourly ? latestOpenMeteoHourly.global_tilted_irradiance : null; }
  },
  forecastGti24h: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.forecastGti24h; }
  },
  wind_speed_80m: {
    enumerable: true,
    configurable: true,
    get() { return latestOpenMeteoHourly ? latestOpenMeteoHourly.wind_speed_80m : null; }
  },
  wind_direction_80m: {
    enumerable: true,
    configurable: true,
    get() { return latestOpenMeteoHourly ? latestOpenMeteoHourly.wind_direction_80m : null; }
  },
  clearnessIndex: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.clearnessIndex; }
  },
  tempAnnual: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.tempAnnual; }
  },
  windDir50m: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.windDir50m; }
  },
  windDir50mCardinal: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.windDir50mCardinal; }
  },
  dustAvg24h: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.dustAvg24h; }
  },
  aodAvg24h: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.aodAvg24h; }
  },
  soilingRisk: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.soilingRisk; }
  },
  elevation: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.elevation; }
  },
  wind80m: {
    enumerable: true,
    configurable: true,
    get() { return window.renewHubWindData || null; }
  },
  astronomy: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.astronomy || null; }
  },
  horizon: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.horizon || null; }
  },
  monthlyPrecip: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.monthlyPrecip; }
  },
  monthlyT2mMax: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.monthlyT2mMax; }
  },
  pvMaintenance: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.pvMaintenance || null; }
  },
  nearestSubstation: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.nearestSubstation || null; }
  },
  viabilityScore: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.viabilityScore || null; }
  },
  fixedVsTracker: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.fixedVsTracker || areaMeasureState.fvtLastMetrics || null; }
  },
  roofOrientation: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.roofOrientation || null; }
  },
  obstacleShadow: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.obstacleShadow || null; }
  },
  offGrid: {
    enumerable: true,
    configurable: true,
    get() { return currentMetrics.offGrid || null; }
  },
  fpv: {
    enumerable: true,
    configurable: true,
    get() { return (areaMeasureState.active && areaMeasureState.mode === 'fpv') ? (areaMeasureState.fpvLastMetrics || null) : null; }
  },
  windFarm: {
    enumerable: true,
    configurable: true,
    get() { return (areaMeasureState.active && areaMeasureState.mode === 'wind') ? (areaMeasureState.windFarmLastMetrics || null) : null; }
  },
  routeElevation: {
    enumerable: true,
    configurable: true,
    get() {
      return (distanceMeasureState.active && distanceMeasureState.elevationStatus === 'ready' && distanceMeasureState.elevationData)
        ? distanceMeasureState.elevationData
        : null;
    }
  },
  getState: {
    enumerable: true,
    configurable: true,
    value: getRenewHubState
  },
  applySystemSize: {
    enumerable: true,
    configurable: true,
    value(kwp) {
      const input = document.getElementById('system-size');
      if (!input || !Number.isFinite(kwp) || kwp <= 0) return false;
      input.value = String(kwp);
      calculateEconomy();
      return true;
    }
  }
});
