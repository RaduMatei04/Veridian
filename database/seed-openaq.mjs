// Încarcă stațiile românești din OpenAQ (API v3) în Neon: medii zilnice pe ultimele 12 luni.
// Rulare: npm run seed:ro (durează ~5 minute, din cauza limitei API de 60 de cereri pe minut)
//
// Pași: (1) lista locațiilor din România, (2) păstrăm stațiile active din cele 6 orașe,
// (3) cerem mediile zilnice pentru fiecare senzor, (4) golim tabelele ro_* și le umplem din nou.
// Tabelele se golesc abia după ce avem toate datele, ca o eroare de rețea să nu le lase goale.
import { neon } from "@neondatabase/serverless";

process.loadEnvFile(".env.local"); // citește DATABASE_URL și OPENAQ_API_KEY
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
async function get(path) {
  await wait(PAUSE_MS);
  const res = await fetch(API + path, { headers: { "X-API-Key": API_KEY } });
  if (res.status === 429) {
    console.log("\n  Limita API atinsă, aștept 60 s...");
    await wait(60000);
    return get(path);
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

// Perioada: ultimele 12 luni, până azi
const today = new Date();
const dateTo = today.toISOString().slice(0, 10);
const dateFrom = new Date(today.getTime() - 365 * 86400000).toISOString().slice(0, 10);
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

// 3. Mediile zilnice pentru fiecare senzor
let done = 0;
let skipped = 0;
for (const station of stations) {
  station.days = []; // [zi, parametru, valoare]
  for (const [parameter, sensorId] of Object.entries(station.sensors)) {
    const data = await get(`/sensors/${sensorId}/days?date_from=${dateFrom}&date_to=${dateTo}&limit=1000`);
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

// Stațiile fără nicio zi validă nu le salvăm
const withData = stations.filter((s) => s.days.length > 0);

// 4. Golim tabelele și le umplem din nou
console.log("Golesc tabelele ro_daily și ro_stations...");
await sql`TRUNCATE ro_daily, ro_stations RESTART IDENTITY`;

const stationRows = await sql`
  INSERT INTO ro_stations (openaq_id, name, city, type, lat, lon)
  SELECT * FROM unnest(
    ${withData.map((s) => s.openaqId)}::int[], ${withData.map((s) => s.name.slice(0, 80))}::text[],
    ${withData.map((s) => s.city)}::text[], ${withData.map((s) => s.type)}::text[],
    ${withData.map((s) => s.lat)}::float8[], ${withData.map((s) => s.lon)}::float8[]
  )
  RETURNING id, openaq_id
`;
const stationId = Object.fromEntries(stationRows.map((r) => [r.openaq_id, r.id])); // openaqId → id-ul nostru
console.log("Stații salvate:", stationRows.length);

const rows = withData.flatMap((s) => s.days.map(([day, parameter, value]) => [stationId[s.openaqId], day, parameter, value]));
console.log("Inserez mediile zilnice:");
for (let i = 0; i < rows.length; i += BATCH_SIZE) {
  const batch = rows.slice(i, i + BATCH_SIZE);
  await sql`
    INSERT INTO ro_daily (station_id, day, parameter, value)
    SELECT * FROM unnest(
      ${batch.map((r) => r[0])}::int[], ${batch.map((r) => r[1])}::date[],
      ${batch.map((r) => r[2])}::text[], ${batch.map((r) => r[3])}::real[]
    )
  `;
  process.stdout.write(`\r  ${Math.min(i + BATCH_SIZE, rows.length)} / ${rows.length}`);
}
process.stdout.write("\n");

console.log("Gata.");
