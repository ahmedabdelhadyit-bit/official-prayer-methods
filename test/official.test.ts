import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { officialTimes, PRAYERS, type Day } from '../src/index';

const hhmm = (d: Date, tz: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const fixture = (f: string) => readFileSync(resolve(import.meta.dirname, 'fixtures', f), 'utf8').trim().split('\n');

describe('UAEAwqaf vs the official Abu Dhabi table', () => {
  const abuDhabi = { lat: 24.4539, lng: 54.3773 };
  const pm = (s: string) => {
    const [h, m] = s.replace('p', '').split(':').map(Number) as [number, number];
    return (s.endsWith('p') && h < 12 ? h + 12 : h) * 60 + m;
  };
  for (const file of ['gaiae-masfah-2026.txt', 'gaiae-masfah-2027-sample.txt']) {
    it(`${file}: within 1 minute, every prayer, every day`, () => {
      for (const line of fixture(file)) {
        const [date, ...official] = line.split(' ');
        const [y, m, d] = date!.split('-').map(Number) as [number, number, number];
        const t = officialTimes('UAEAwqaf', abuDhabi, { y, m, d });
        PRAYERS.forEach((p, i) => expect(Math.abs(mins(hhmm(t[p], 'Asia/Dubai')) - pm(official[i]!)), `${date} ${p}`).toBeLessThanOrEqual(1));
      }
    });
  }
});

describe('MoroccoHabous vs the official tables of 12 towns (Oct-Nov 2026, GMT)', () => {
  const towns: Record<number, { lat: number; lng: number; elev: number }> = {
    1: { lat: 34.0209, lng: -6.8416, elev: 75 }, // Rabat
    58: { lat: 33.5731, lng: -7.5898, elev: 50 }, // Casablanca
    104: { lat: 31.6295, lng: -7.9811, elev: 466 }, // Marrakech
    81: { lat: 34.0331, lng: -5.0003, elev: 410 }, // Fes
    14: { lat: 35.7595, lng: -5.834, elev: 80 }, // Tangier
    117: { lat: 30.4278, lng: -9.5981, elev: 25 }, // Agadir
    31: { lat: 34.6867, lng: -1.9114, elev: 470 }, // Oujda
    156: { lat: 27.1253, lng: -13.1625, elev: 60 }, // Laayoune
    165: { lat: 23.6848, lng: -15.9579, elev: 10 }, // Dakhla
    138: { lat: 30.9189, lng: -6.8934, elev: 1140 }, // Ouarzazate
    128: { lat: 31.9314, lng: -4.4244, elev: 1050 }, // Errachidia
    39: { lat: 35.1681, lng: -2.9335, elev: 5 }, // Nador
  };
  it('within 1 minute for every prayer, town and day (elevation known)', () => {
    let n = 0;
    for (const line of fixture('habous-2026-10-11.txt')) {
      const [town, month, days] = line.split('|') as [string, string, string];
      days.split(',').forEach((day, i) => {
        const official = day.split(' ').map((v) => Number(v.slice(0, 2)) * 60 + Number(v.slice(2)));
        const t = officialTimes('MoroccoHabous', towns[Number(town)]!, { y: 2026, m: Number(month), d: i + 1 });
        PRAYERS.forEach((p, k) => expect(Math.abs(mins(hhmm(t[p], 'UTC')) - official[k]!), `${town} ${month}/${i + 1} ${p}`).toBeLessThanOrEqual(1));
        n++;
      });
    }
    expect(n).toBe(12 * 61);
  });
});

describe('OmanAwqaf vs rows of the official Muscat table', () => {
  const muscat = { lat: 23.58413, lng: 58.40778 };
  // Read from https://www.mara.gov.om/calendar_page2.asp (Muscat) on 2026-11-08.
  const rows: Array<[Day, string[]]> = [
    [{ y: 2026, m: 11, d: 5 }, ['04:58', '06:15', '11:55', '15:08', '17:31', '18:43']],
    [{ y: 2026, m: 11, d: 8 }, ['04:59', '06:16', '11:56', '15:07', '17:30', '18:42']],
    [{ y: 2026, m: 1, d: 1 }, ['05:29', '06:49', '12:15', '15:16', '17:36', '18:52']],
    [{ y: 2026, m: 6, d: 15 }, ['03:52', '05:20', '12:12', '15:30', '19:00', '20:22']],
    [{ y: 2027, m: 1, d: 1 }, ['05:28', '06:49', '12:15', '15:16', '17:36', '18:52']],
  ];
  it('within 1 minute', () => {
    for (const [day, exp] of rows) {
      const t = officialTimes('OmanAwqaf', muscat, day);
      PRAYERS.forEach((p, i) => expect(Math.abs(mins(hhmm(t[p], 'Asia/Muscat')) - mins(exp[i]!)), `${day.y}-${day.m}-${day.d} ${p}`).toBeLessThanOrEqual(1));
    }
  });
});

describe('options', () => {
  it('Hanafi changes only Asr', () => {
    const p = { lat: 34.0209, lng: -6.8416, elev: 75 };
    const a = officialTimes('MoroccoHabous', p, { y: 2026, m: 11, d: 8 });
    const b = officialTimes('MoroccoHabous', p, { y: 2026, m: 11, d: 8 }, { madhab: 'hanafi' });
    expect(b.asr.getTime()).toBeGreaterThan(a.asr.getTime());
    for (const k of ['fajr', 'sunrise', 'dhuhr', 'maghrib', 'isha'] as const) expect(b[k].getTime()).toBe(a[k].getTime());
  });
  it('rejects an unknown method', () => {
    // @ts-expect-error unknown method on purpose
    expect(() => officialTimes('Nope', { lat: 0, lng: 0 }, { y: 2026, m: 1, d: 1 })).toThrow();
  });
});
