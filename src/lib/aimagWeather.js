// 21 аймаг + нийслэлийн одоогийн цаг агаар (газрын зурагт зориулсан).
// Open-Meteo-д 22 цэгийн координатыг НЭГ хүсэлтээр дамжуулж, хариуг 30 минут кэшлэнэ.
import { useEffect, useState } from 'react';

// Аймгийн төвийн координат (нэр нь AIMAG_SHAPES, LOCATIONS-ийн нэртэй яг ижил)
export const AIMAG_CENTERS = {
  'Улаанбаатар': { center: 'Улаанбаатар', lat: 47.919, lon: 106.917 },
  'Архангай': { center: 'Цэцэрлэг', lat: 47.475, lon: 101.454 },
  'Баян-Өлгий': { center: 'Өлгий', lat: 48.968, lon: 89.962 },
  'Баянхонгор': { center: 'Баянхонгор', lat: 46.194, lon: 100.718 },
  'Булган': { center: 'Булган', lat: 48.812, lon: 103.534 },
  'Говь-Алтай': { center: 'Алтай', lat: 46.372, lon: 96.258 },
  'Говьсүмбэр': { center: 'Чойр', lat: 46.361, lon: 108.361 },
  'Дархан-Уул': { center: 'Дархан', lat: 49.486, lon: 105.923 },
  'Дорноговь': { center: 'Сайншанд', lat: 44.892, lon: 110.14 },
  'Дорнод': { center: 'Чойбалсан', lat: 48.067, lon: 114.536 },
  'Дундговь': { center: 'Мандалговь', lat: 45.763, lon: 106.271 },
  'Завхан': { center: 'Улиастай', lat: 47.742, lon: 96.844 },
  'Орхон': { center: 'Эрдэнэт', lat: 49.028, lon: 104.047 },
  'Өвөрхангай': { center: 'Арвайхээр', lat: 46.263, lon: 102.775 },
  'Өмнөговь': { center: 'Даланзадгад', lat: 43.571, lon: 104.425 },
  'Сүхбаатар': { center: 'Баруун-Урт', lat: 46.681, lon: 113.28 },
  'Сэлэнгэ': { center: 'Сүхбаатар', lat: 50.231, lon: 106.208 },
  'Төв': { center: 'Зуунмод', lat: 47.707, lon: 106.953 },
  'Увс': { center: 'Улаангом', lat: 49.981, lon: 92.067 },
  'Ховд': { center: 'Ховд', lat: 48.006, lon: 91.641 },
  'Хөвсгөл': { center: 'Мөрөн', lat: 49.638, lon: 100.162 },
  'Хэнтий': { center: 'Чингис хот', lat: 47.32, lon: 110.656 },
};

const NAMES = Object.keys(AIMAG_CENTERS);
const CACHE_KEY = 'pulse.aimagWeather.v1';
const TTL_MS = 30 * 60 * 1000;

function buildUrl() {
  const lat = NAMES.map((n) => AIMAG_CENTERS[n].lat).join(',');
  const lon = NAMES.map((n) => AIMAG_CENTERS[n].lon).join(',');
  return (
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    '&current=temperature_2m,apparent_temperature,wind_speed_10m,weather_code' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=3' +
    '&wind_speed_unit=ms&timezone=Asia%2FUlaanbaatar'
  );
}

// Олон цэгийн хариу нь массив (дараалал нь координатын дарааллаар) ирнэ
function parse(json) {
  const arr = Array.isArray(json) ? json : [json];
  const out = {};
  arr.forEach((loc, i) => {
    const name = NAMES[i];
    const c = loc?.current;
    if (!name || !c || typeof c.temperature_2m !== 'number') return;
    out[name] = {
      temp: c.temperature_2m,
      feels: c.apparent_temperature,
      wind: c.wind_speed_10m,
      code: c.weather_code,
      daily: (loc.daily?.time || []).map((t, k) => ({
        date: t,
        code: loc.daily.weather_code[k],
        max: loc.daily.temperature_2m_max[k],
        min: loc.daily.temperature_2m_min[k],
      })),
    };
  });
  if (!Object.keys(out).length) throw new Error('Хариуны бүтэц таарахгүй байна');
  return out;
}

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCache(entry) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(entry));
  } catch {
    /* хадгалах боломжгүй бол санах ойд л үлдэнэ */
  }
}

let memo = null; // { data, fetchedAt }
let inflight = null;

function load(force) {
  const cached = memo || readCache();
  if (!force && cached && Date.now() - cached.fetchedAt < TTL_MS) return Promise.resolve(cached);
  if (inflight) return inflight;
  inflight = fetch(buildUrl())
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((json) => {
      memo = { data: parse(json), fetchedAt: Date.now() };
      writeCache(memo);
      return memo;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Аймаг бүрийн цаг агаар. enabled=false үед хүсэлт явуулахгүй. */
export function useAimagWeather(enabled = true) {
  const [state, setState] = useState(() => {
    const c = memo || readCache();
    return { data: c?.data || null, fetchedAt: c?.fetchedAt || null, error: null, loading: false };
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    load(tick > 0)
      .then((r) => alive && setState({ data: r.data, fetchedAt: r.fetchedAt, error: null, loading: false }))
      .catch((e) => alive && setState((s) => ({ ...s, error: e.message || 'Холболтын алдаа', loading: false })));
    return () => {
      alive = false;
    };
  }, [enabled, tick]);

  return { ...state, reload: () => setTick((t) => t + 1) };
}

// Температурын өнгө: хүйтэн → цэнхэр, дулаан → улбар шар/улаан
const STOPS = [
  [-35, [30, 58, 138]],
  [-20, [59, 130, 246]],
  [-8, [147, 197, 253]],
  [0, [224, 242, 254]],
  [10, [253, 230, 138]],
  [22, [251, 146, 60]],
  [35, [185, 28, 28]],
];

export function tempColor(t) {
  if (typeof t !== 'number') return 'var(--map-0)';
  if (t <= STOPS[0][0]) return `rgb(${STOPS[0][1].join(',')})`;
  for (let i = 1; i < STOPS.length; i += 1) {
    const [t1, c1] = STOPS[i];
    if (t <= t1) {
      const [t0, c0] = STOPS[i - 1];
      const k = (t - t0) / (t1 - t0);
      const rgb = c0.map((v, j) => Math.round(v + (c1[j] - v) * k));
      return `rgb(${rgb.join(',')})`;
    }
  }
  return `rgb(${STOPS[STOPS.length - 1][1].join(',')})`;
}

export const TEMP_LEGEND = 'linear-gradient(90deg, rgb(30,58,138), rgb(59,130,246), rgb(147,197,253), rgb(224,242,254), rgb(253,230,138), rgb(251,146,60), rgb(185,28,28))';

export const fmtTemp = (t) => `${Math.round(t) > 0 ? '+' : ''}${Math.round(t)}°`.replace('-', '−');
