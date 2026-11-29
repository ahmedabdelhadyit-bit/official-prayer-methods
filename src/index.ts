/**
 * official-prayer-methods
 *
 * Prayer-time formulas fitted to the timetables that three ministries publish (they publish tables, not formulas):
 *   - OmanAwqaf     Ministry of Awqaf and Religious Affairs, Oman       (mara.gov.om)
 *   - MoroccoHabous Ministry of Habous and Islamic Affairs, Morocco     (habous.gov.ma)
 *   - UAEAwqaf      General Authority of Islamic Affairs, Endowments and Zakat, UAE (awqaf.gov.ae)
 *
 * Built on top of adhan (https://github.com/batoulapps/adhan-js). Used in production by https://mysalattime.com
 */
import { CalculationParameters, Coordinates, Madhab, PrayerTimes, Rounding } from 'adhan';

export const PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type Prayer = (typeof PRAYERS)[number];
export type Times = Record<Prayer, Date>;
export type OfficialMethod = 'OmanAwqaf' | 'MoroccoHabous' | 'UAEAwqaf';
export const OFFICIAL_METHODS: readonly OfficialMethod[] = ['OmanAwqaf', 'MoroccoHabous', 'UAEAwqaf'];

export interface Place {
  lat: number;
  lng: number;
  /** Metres above sea level. Only MoroccoHabous uses it (lowered horizon of high towns). */
  elev?: number;
}
export interface Day {
  y: number;
  m: number; // 1-12
  d: number;
}
export interface Options {
  /** 'shafi' (default: Shafi, Maliki, Hanbali) or 'hanafi' (later Asr). Only Asr changes. */
  madhab?: 'shafi' | 'hanafi';
}

type Rnd = 'up' | 'near' | 'down';
interface Model {
  fajr: number;
  isha: number;
  /** Sunrise and Maghrib with the sun `base + perSqrtM * sqrt(elevation)` degrees below the horizon. */
  horizon?: { sunrise: number; maghrib: number; perSqrtM: number; defaultElev: number };
  /** Asr from the sun's declination at the moment of transit (adhan uses the one at 0h UT). */
  asrNoonDecl?: boolean;
  rules: Record<Prayer, { margin: number; round: Rnd }>;
}

const MODELS: Record<OfficialMethod, Model> = {
  // Fitted to the Ministry's full-year 2026 and 2027 Muscat tables: never more than 1 minute away on those 730 days.
  OmanAwqaf: {
    fajr: 18,
    isha: 18,
    rules: {
      fajr: { margin: 0, round: 'up' },
      sunrise: { margin: 0, round: 'up' },
      dhuhr: { margin: 5, round: 'up' },
      asr: { margin: 5, round: 'up' },
      maghrib: { margin: 5, round: 'up' },
      isha: { margin: 0, round: 'up' },
    },
  },
  // Fitted to the October and November 2026 tables of 12 towns from the coast to the Atlas.
  MoroccoHabous: {
    fajr: 19,
    isha: 17,
    horizon: { sunrise: 1.4, maghrib: 1.45, perSqrtM: 0.0176, defaultElev: 150 },
    rules: {
      fajr: { margin: 0, round: 'down' },
      sunrise: { margin: 0, round: 'near' },
      dhuhr: { margin: 5, round: 'near' },
      asr: { margin: 0, round: 'up' },
      maghrib: { margin: 1, round: 'near' },
      isha: { margin: 0, round: 'near' },
    },
  },
  // Fitted to the Authority's official Abu Dhabi table, all 365 days of 2026.
  UAEAwqaf: {
    fajr: 18.25,
    isha: 18.05,
    horizon: { sunrise: 1.5, maghrib: 1.34, perSqrtM: 0, defaultElev: 0 },
    asrNoonDecl: true,
    rules: {
      fajr: { margin: 0, round: 'near' },
      sunrise: { margin: 0, round: 'down' },
      dhuhr: { margin: 2, round: 'up' },
      asr: { margin: 0, round: 'up' },
      maghrib: { margin: 0, round: 'up' },
      isha: { margin: 0, round: 'near' },
    },
  },
};

/** Sun's declination in degrees at an instant (Meeus, low-precision series, about 0.01 deg). */
function sunDeclination(at: Date): number {
  const n = at.getTime() / 86_400_000 + 2440587.5 - 2451545.0;
  const rad = Math.PI / 180;
  const L = 280.46 + 0.9856474 * n;
  const g = (357.528 + 0.9856003 * n) * rad;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const eps = (23.439 - 4e-7 * n) * rad;
  return (Math.asin(Math.sin(eps) * Math.sin(lambda)) * 180) / Math.PI;
}

function asrAtNoonDeclination(transit: Date, lat: number, shadow: number): Date {
  const rad = Math.PI / 180;
  const decl = sunDeclination(transit);
  const alt = Math.atan(1 / (shadow + Math.tan(Math.abs(lat - decl) * rad)));
  const cosH = (Math.sin(alt) - Math.sin(lat * rad) * Math.sin(decl * rad)) / (Math.cos(lat * rad) * Math.cos(decl * rad));
  const hours = (Math.acos(Math.max(-1, Math.min(1, cosH))) * 180) / Math.PI / 15;
  return new Date(transit.getTime() + hours * 3_600_000);
}

function roundMinute(d: Date, how: Rnd): Date {
  const m = d.getTime() / 60_000;
  const r = how === 'up' ? Math.ceil(m - 1e-6) : how === 'down' ? Math.floor(m + 1e-6) : Math.round(m);
  return new Date(r * 60_000);
}

/**
 * Prayer times of one calendar day at `place` with an official method.
 * The returned Dates are absolute instants: format them in the place's time zone.
 */
export function officialTimes(method: OfficialMethod, place: Place, day: Day, options: Options = {}): Times {
  const model = MODELS[method];
  if (!model) throw new Error(`Unknown method ${method}. Use one of ${OFFICIAL_METHODS.join(', ')}.`);
  const madhab = options.madhab ?? 'shafi';
  const coords = new Coordinates(place.lat, place.lng);
  // adhan reads year/month/day from the Date's local fields.
  const date = new Date(day.y, day.m - 1, day.d);
  const main = new CalculationParameters('Other', model.fajr, model.isha);
  main.rounding = Rounding.None;
  main.madhab = madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  const t = new PrayerTimes(coords, date, main);
  let sunrise = t.sunrise;
  let maghrib = t.maghrib;
  if (model.horizon) {
    // "Sun x degrees below the horizon before noon" is a sunrise and "after noon" a sunset, so a second adhan run
    // with those angles gives the lowered-horizon times.
    const dip = model.horizon.perSqrtM * Math.sqrt(Math.max(0, place.elev ?? model.horizon.defaultElev));
    const edge = new CalculationParameters('Other', model.horizon.sunrise + dip, model.horizon.maghrib + dip);
    edge.rounding = Rounding.None;
    const e = new PrayerTimes(coords, date, edge);
    sunrise = e.fajr;
    maghrib = e.isha;
  }
  const asr = model.asrNoonDecl ? asrAtNoonDeclination(t.dhuhr, place.lat, madhab === 'hanafi' ? 2 : 1) : t.asr;
  const raw: Times = { fajr: t.fajr, sunrise, dhuhr: t.dhuhr, asr, maghrib, isha: t.isha };
  const out = {} as Times;
  for (const p of PRAYERS) out[p] = roundMinute(new Date(raw[p].getTime() + model.rules[p].margin * 60_000), model.rules[p].round);
  return out;
}
