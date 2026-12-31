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
const ENV_SCREENING_DISCLAIMER = 'Triagem preliminar (OSM) — não substitui licenciamento ambiental oficial (CAR/IBAMA/I