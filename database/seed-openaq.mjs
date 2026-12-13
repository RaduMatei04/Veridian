// Încarcă stațiile românești din OpenAQ (API v3) în Neon: medii zilnice pe ultimele 12 luni.
// Două moduri (durează ~5 minute, din cauza limitei API de 60 de cereri pe minut):
//   npm run seed:ro   → import complet: golește tabelele ro_* și le umple cu ultimele 12 luni
//   npm run update:ro → actualizare: doar ultimele zile, peste datele existente (fără golire).
//                       O rulează automat GitHub Actions (.github/workflows/update-ro-data.yml).
//
// Pași: (1) lista locațiilor din România, (2) păstrăm stațiile active din cele 6 orașe,
// (3) cerem mediile zilnice pentru fiecare senzor, (4) salvăm în Neon.
// Scrierea în baza de date începe abia după ce avem toate datele, ca o eroare de rețea să nu lase tabelele goale.
import { existsSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

// Local, DATABASE_URL și OPENAQ_API_KEY vin din .env.local; în GitHub Actions vin din secretele repo-ului.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const UPDATE = process.argv.includes("--update"); // true = actualizare, false = import complet
const sql = neon(process.env.DATABASE_URL);
const API_KEY = process.env.OPENAQ_API_KEY;
if (!API_KEY) {
  console.error("Lipsește OPENAQ_API_KEY din .env.local");
  process.exit(1);
}

const API = "https://api.openaq.org/v3";
const PAUSE_MS = 1100; // pauza dintre cereri: sub 60 de cereri pe minut
const MIN_COVERAGE = 25; // ignorăm zilele cu mai puțin de 25% din ore (sub 6 ore)
const BATCH_SIZE = 20000;
const MAX_TRIES = 3; // la o eroare a serverului OpenAQ (500, 502, 503...) încercăm de cel mult 3 ori
const RETRY_PAUSE_MS = 10000; // pauza dintre încercări
const UPDATE_DAYS = 3;// la actualizare: cel puțin ultimele 3 zile (ziua de azi e parțială și se completează la rularea următoare)
const KEEP_DAYS = 365; // păstrăm 12 luni de date

// Orașele: centrul și raza (km). O stație aparține orașului dacă e în raza lui.
const CITIES = [
  { city: "București", lat: 44.4268, lon: 26.1025, radius: 18 },
  { city: "Cluj-Napoca", lat: 46.7712, lon: 23.6236, radius: 12 },
  { city: "Iași", lat: 47.1585, lon: 27.6014, radius: 12 },
  { city: "Timișoara", lat: 45.7489, lon: 21.2087, radius: 12 },
  { city: "Constanța", lat: 44.1598, lon: 28.6348, radius: 14 },
  { city: "Brașov", lat: 45.6427, lon: 25.5887, radius: 12 },
];

// Numele parametrilor în OpenAQ → numele folosite la noi (ca la QUANT).
// pm1 și um003 (doar la senzorii low-cost) nu se importă.
const PARAMETERS = {
  pm25: "PM2.5",
  pm10: "PM10",
  no2: "NO2",
  o3: "O3",
  so2: "SO2",
  co: "CO",
  temperature: "Temperature",
  relativehumidity: "RelHumidity",
};

// Limitele valorilor posibile fizic (gazele și PM în µg/m³). Ce e în afara lor e o eroare de senzor.
// O medie zilnică negativă nu are sens (în sursă apar zile cu exact -1, probabil marcaj pentru „lipsă”).
const LIMITS = {
  "PM2.5": [0, 1000],
  PM10: [0, 1000],
  NO2: [0, 2000],
  O3: [0, 2000],
  SO2: [0, 2000],
  CO: [0, 50000],
  Temperature: [-40, 60],
  RelHumidity: [0, 100],
};

// Senzori low-cost excluși: cea mai mică medie zilnică de peste iarnă e peste 12 °C, iar umiditatea
// medie ~36%, deci măsoară practic aer de interior (verificat la importul din 15.11.2026).
const EXCLUDED = [
  6233613, // "Magura Vulturui", București
  6115756, // "Bucharest Romania", București
];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// O cerere GET la OpenAQ. La 429 (prea multe cereri) așteptăm un minut și încercăm din nou.
// La o eroare a serverului (cod 500 sau mai mare) mai încercăm de câteva ori: de obicei e temporară.
async function get(path, attempt = 1) {
  await wait(PAUSE_MS);
  const res = await fetch(API + path, { headers: { "X-API-Key": API_KEY } });
  if (res.status === 429) {
    console.log("\n  Limita API atinsă, aștept 60 s...");
    await wait(60000);
    return get(path, attempt);
  }
  if (res.status >= 500 && attempt < MAX_TRIES) {
    console.log(`\n  OpenAQ ${res.status}, reîncerc în ${RETRY_PAUSE_MS / 1000} s (încercarea ${attempt + 1} din ${MAX_TRIES})...`);
    await wait(RETRY_PAUSE_MS);
    return get(path, attempt + 1);
  }
  if (!res.ok) throw new Error(`OpenAQ ${res.status} la ${path}`);
  return res.json();
}

// Distanța aproximativă în km între două puncte (suficient de precisă la câțiva km)
function distanceKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const x = (lon2 - lon1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
  const y = (lat2 - lat1) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
}

function findCity(coordinates) {
  if (!coordinates) return null;
  const match = CITIES.find(
    (c) => distanceKm(c.lat, c.lon, coordinates.latitude, coordinates.longitude) <= c.radius,
  );
  return match ? match.city : null;
}

// Data "YYYY-MM-DD" de acum `days` zile (negativ = în viitor)
const daysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

// Perioada: ultimele 12 luni (import complet), până azi.
// dateTo e mâine, ca să prindem și ziua de azi (ora României e înaintea UTC).
// Datele "YYYY-MM-DD" se pot compara direct ca text.
const today = new Date();
const dateTo = daysAgo(-1);
const keepFrom = daysAgo(KEEP_DAYS);

// La actualizare, fiecare senzor pornește de la ultima lui zi din baza de date (minus 2 zile, care pot fi
// fost parțiale), dar cel puțin cu UPDATE_DAYS în urmă. Așa se umple și o pauză mai lungă: de ex. stațiile
// oficiale nu mai au venit o vreme, iar senzorii low-cost da. Un senzor nou primește toate cele 12 luni.
const lastDay = {}; // "openaqId|parametru" → ultima zi salvată
if (UPDATE) {
  const rows = await sql`
    SELECT s.openaq_id, d.parameter, max(d.day)::text AS last
    FROM ro_daily d JOIN ro_stations s ON s.id = d.station_id
    GROUP BY s.openaq_id, d.parameter
  `;
  for (const r of rows) lastDay[`${r.openaq_id}|${r.parameter}`] = r.last;
}
function startDay(openaqId, parameter) {
  const last = lastDay[`${openaqId}|${parameter}`];
  if (!UPDATE || !last) return keepFrom;
  const fromLast = new Date(new Date(last).getTime() - 2 * 86400000).toISOString().slice(0, 10);
  const from = [fromLast, daysAgo(UPDATE_DAYS)].sort()[0]; // cea mai veche dintre cele două
  return from < keepFrom ? keepFrom : from;
}
console.log(UPDATE ? "Actualizare: doar zilele noi ale fiecărui senzor" : "Import complet: ultimele 12 luni");
const activeSince = new Date(today.getTime() - 30 * 86400000); // a trimis date în ultimele 30 de zile

// 1. Toate locațiile din România (pe pagini de câte 1000)
console.log("Citesc locațiile din România...");
const locations = [];
for (let page = 1; ; page++) {
  const data = await get(`/locations?iso=RO&limit=1000&page=${page}`);
  locations.push(...data.results);
  if (data.results.length < 1000) break;
}
console.log("Locații în România:", locations.length);

// 2. Stațiile active din cele 6 orașe
const stations = [];
for (const loc of locations) {
  const city = findCity(loc.coordinates);
  const active = loc.datetimeLast && new Date(loc.datetimeLast.utc) >= activeSince;
  if (!city || !active || loc.isMobile || EXCLUDED.includes(loc.id)) continue;

  // Câte un senzor pe parametru (dacă sunt doi pentru același parametru, îl păstrăm pe primul)
  const sensors = {};
  for (const s of loc.sensors) {
    const parameter = PARAMETERS[s.parameter.name];
    if (parameter && !sensors[parameter]) sensors[parameter] = s.id;
  }
  stations.push({
    openaqId: loc.id,
    name: (loc.name ?? "").trim() || `${loc.provider?.name ?? "Sensor"} ${loc.id}`,
    city,
    type: loc.isMonitor ? "official" : "lowcost",
    lat: loc.coordinates.latitude,
    lon: loc.coordinates.longitude,
    sensors,
  });
}
const requests = stations.reduce((n, s) => n + Object.keys(s.sensors).length, 0);
console.log(`Stații active în cele 6 orașe: ${stations.length} (${requests} senzori, ~${Math.ceil((requests * PAUSE_MS) / 60000)} min)`);

// Nicio stație activă înseamnă că OpenAQ a răspuns greșit (în mod normal sunt câteva zeci).
// Ne oprim cu eroare, fără să atingem baza de date, ca rularea să apară ca eșuată în GitHub.
if (stations.length === 0) {
  console.error("Eroare: OpenAQ nu a raportat nicio stație activă. Baza de date nu a fost modificată.");
  process.exit(1);
}

// 3. Mediile zilnice pentru fiecare senzor
let done = 0;
let skipped = 0;
const failed = []; // senzorii la care OpenAQ a dat eroare și după reîncercări
for (const station of stations) {
  station.days = []; // [zi, parametru, valoare]
  for (const [parameter, sensorId] of Object.entries(station.sensors)) {
    const dateFrom = startDay(station.openaqId, parameter);
    let data;
    try {
      data = await get(`/sensors/${sensorId}/days?date_from=${dateFrom}&date_to=${dateTo}&limit=1000`);
    } catch (error) {
      // Sărim senzorul și continuăm cu restul. La rularea următoare pornește tot de la ultima lui zi
      // salvată, deci zilele lipsă se recuperează singure.
      console.log(`\n  Senzor sărit (${station.city}, ${parameter}): ${error.message}`);
      failed.push(sensorId);
      done++;
      continue;
    }
    const [min, max] = LIMITS[parameter];
    const seenDays = new Set();
    for (const d of data.results) {
      // Ziua locală (ora României), ex. "2026-02-24"
      const day = d.period.datetimeFrom.local.slice(0, 10);
      if (d.value === null || seenDays.has(day)) continue;
      if (d.coverage.percentComplete < MIN_COVERAGE || d.value < min || d.value > max) {
        skipped++;
        continue;
      }
      seenDays.add(day);
      station.days.push([day, parameter, d.value]);
    }
    done++;
    process.stdout.write(`\r  Senzori citiți: ${done} / ${requests}`);
  }
}
process.stdout.write("\n");
console.log("Zile ignorate (acoperire mică sau valori imposibile):", skipped);
console.log("Senzori săriți din cauza erorilor OpenAQ:", failed.length);

// Dacă n-a mers niciun senzor, OpenAQ nu funcționează: ne oprim fără să atingem baza de date
if (failed.length === requests) {
  console.error("Eroare: OpenAQ a dat eroare la toți senzorii. Baza de date nu a fost modificată.");
  process.exit(1);
}

// Stațiile fără nicio zi validă nu le salvăm
const withData = stations.filter((s) => s.days.length > 0);

// 4. Salvăm în Neon
if (!UPDATE) {
  // Import complet: pornim de la tabele goale
  console.log("Golesc tabelele ro_daily și ro_stations...");
  await sql`TRUNCATE ro_daily, ro_stations RESTART IDENTITY`;
}

// Stațiile: cele noi se adaugă, cele existente își actualizează datele și momentul importului
// (pagina afișează „ultima actualizare” din imported_at).
const stationRows = await sql`
  INSERT INTO ro_stations (openaq_id, name, city, type, lat, lon)
  SELECT * FROM unnest(
    ${withData.map((s) => s.openaqId)}::int[], ${withData.map((s) => s.name.slice(0, 80))}::text[],
    ${withData.map((s) => s.city)}::text[], ${withData.map((s) => s.type)}::text[],
    ${withData.map((s) => s.lat)}::float8[], ${withData.map((s) => s.lon)}::float8[]
  )
  ON CONFLICT (openaq_id) DO UPDATE SET
    name = EXCLUDED.name, city = EXCLUDED.city, type = EXCLUDED.type,
    lat = EXCLUDED.lat, lon = EXCLUDED.lon, imported_at = now()
  RETURNING id, openaq_id
`;
const stationId = Object.fromEntries(stationRows.map((r) => [r.openaq_id, r.id])); // openaqId → id-ul nostru
console.log("Stații salvate:", stationRows.length);

// Mediile zilnice: o zi care există deja primește valoarea nouă (ziua de ieri, de exemplu,
// era parțială la rularea precedentă)
const rows = withData.flatMap((s) => s.days.map(([day, parameter, value]) => [stationId[s.openaqId], day, parameter, value]));
console.log("Salvez mediile zilnice:");
for (let i = 0; i < rows.length; i += BATCH_SIZE) {
  const batch = rows.slice(i, i + BATCH_SIZE);
  await sql`
    INSERT INTO ro_daily (station_id, day, parameter, value)
    SELECT * FROM unnest(
      ${batch.map((r) => r[0])}::int[], ${batch.map((r) => r[1])}::date[],
      ${batch.map((r) => r[2])}::text[], ${batch.map((r) => r[3])}::real[]
    )
    ON CONFLICT (station_id, parameter, day) DO UPDATE SET value = EXCLUDED.value
  `;
  process.stdout.write(`\r  ${Math.min(i + BATCH_SIZE, rows.length)} / ${rows.length}`);
}
process.stdout.write("\n");

// Păstrăm doar ultimele 12 luni
const removed = await sql`DELETE FROM ro_daily WHERE day < ${keepFrom}::date RETURNING id`;
console.log("Zile mai vechi de 12 luni șterse:", removed.length);

console.log("Gata.");
