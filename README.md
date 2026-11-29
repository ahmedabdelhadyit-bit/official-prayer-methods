# official-prayer-methods

Prayer-time formulas that match the **official timetables** of three ministries, **within 1 minute**:

| Method | Authority | Checked against |
|---|---|---|
| `OmanAwqaf` | Ministry of Awqaf and Religious Affairs, Oman | Muscat table, 2026 and 2027 |
| `MoroccoHabous` | Ministry of Habous and Islamic Affairs, Morocco | Tables of 12 towns, Oct–Nov 2026, coast to Atlas |
| `UAEAwqaf` | General Authority of Islamic Affairs, Endowments and Zakat, UAE | Abu Dhabi table, every day of 2026 + held-out 2027 days |

These authorities publish **tables, not formulas**, so general-purpose libraries are often a few minutes off
(Morocco and the UAE use a lowered horizon for sunrise and Maghrib, Oman adds fixed minutes and rounds up).
This package encodes the fitted parameters on top of [adhan](https://github.com/batoulapps/adhan-js).

It powers the Oman, Morocco and UAE pages of **[My Salat Time](https://mysalattime.com)** — free prayer times
for every city, monthly timetables, Qibla direction and a Ramadan timetable, in 11 languages.

## Install

```bash
npm install official-prayer-methods adhan
```

## Use

```ts
import { officialTimes } from 'official-prayer-methods';

// Muscat, 1 January 2027
const t = officialTimes('OmanAwqaf', { lat: 23.5841, lng: 58.4078 }, { y: 2027, m: 1, d: 1 });

const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Muscat', hour: '2-digit', minute: '2-digit' });
console.log(fmt.format(t.fajr), fmt.format(t.maghrib)); // 05:28 17:37 (Ministry table: 05:28 17:36)

// Morocco: pass the town's elevation (metres) for the best sunrise / Maghrib in high towns
officialTimes('MoroccoHabous', { lat: 30.9189, lng: -6.8934, elev: 1140 }, { y: 2026, m: 11, d: 8 });

// Hanafi Asr (only Asr changes)
officialTimes('UAEAwqaf', { lat: 24.4539, lng: 54.3773 }, { y: 2026, m: 11, d: 8 }, { madhab: 'hanafi' });
```

The returned values are `Date` instants; format them in the place's time zone.

## How each method works

- **OmanAwqaf** — Fajr 18°, Isha 18°, +5 min on Dhuhr, Asr and Maghrib, every time rounded **up** to the minute.
- **MoroccoHabous** — Fajr 19°, Isha 17°, Dhuhr = transit + 5 min. Sunrise and Maghrib are taken with the sun
  below the horizon by `1.4° / 1.45° + 0.0176° × √elevation`, the Ministry's allowance for high towns
  (Ouarzazate's sunrise is ~3.5 min earlier than Rabat's at the same longitude), Maghrib then +1 min.
  Without an elevation 150 m is assumed, which can be up to ~3 min off in the Atlas.
- **UAEAwqaf** — Fajr 18.25°, Isha 18.05°, sunrise/Maghrib at 1.5° / 1.34° below the horizon, Dhuhr +2 min,
  and Asr computed with the sun's declination **at noon** (not at 0h UT) — that alone fixes up to 2 minutes in autumn.

## Accuracy and limits

- Tested against the published tables in `test/fixtures/` (`npm test`).
- Outside the checked places and years the formulas should stay close, but always confirm with your local mosque
  or the authority. Moon-sighting and local mosque adjustments are not modelled.
- Timetable data in `test/fixtures/` is the authorities' published data, kept only to test the formulas.

## License

MIT. Contributions with other official tables (Jordan, Egypt, Kuwait, …) are welcome.
