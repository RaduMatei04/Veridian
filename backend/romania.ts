import { and, eq, gte, max, sql } from "drizzle-orm";
import { db } from "@/database/db";
import { roDaily, roStations } from "@/database/schema";
import { RO_CITIES, RO_PARAMETERS, RO_PERIODS, type RoParameter, type RoPeriod } from "@/backend/romania-parameters";

const PARAMETER_ORDER = Object.keys(RO_PARAMETERS);

// Lista stațiilor românești (pentru listele oraș → stație → parametru)
// și informațiile pentru nota de sub carduri (data importului, ultima zi cu date).
export async function listRoStations() {
  const rows = await db
    .select({
      id: roStations.id,
      name: roStations.name,
      city: roStations.city,
      type: roStations.type,
      lat: roStations.lat, // pentru markerele de pe pagina Map
      lon: roStations.lon,
      parameters: sql<string[]>`array_agg(distinct ${roDaily.parameter})`,
    })
    .from(roStations)
    .innerJoin(roDaily, eq(roDaily.stationId, roStations.id))
    .groupBy(roStations.id);

  const [info] = await db
    .select({
      importedAt: max(roStations.importedAt),
      lastDay: sql<string | null>`(SELECT max(${roDaily.day})::text FROM ${roDaily})`,
    })
    .from(roStations);

  // Ordinea: orașele ca în RO_CITIES, apoi stațiile după nume ("B-2" înaintea lui "B-10")
  const stations = rows
    .map((s) => ({
      ...s,
      parameters: [...s.parameters].sort(
        (a, b) => PARAMETER_ORDER.indexOf(a) - PARAMETER_ORDER.indexOf(b),
      ) as RoParameter[],
    }))
    .sort(
      (a, b) =>
        RO_CITIES.indexOf(a.city as (typeof RO_CITIES)[number]) -
          RO_CITIES.indexOf(b.city as (typeof RO_CITIES)[number]) ||
        a.name.localeCompare(b.name, "ro", { numeric: true }),
    );

  // importedAt e un Date; îl trimitem ca text ISO (așa ajunge oricum prin JSON)
  return { stations, importedAt: info?.importedAt?.toISOString() ?? null, lastDay: info?.lastDay ?? null };
}

// Mediile zilnice ale unui parametru la o stație (graficul linie pe 12 luni)
export async function getRoDaily(stationId: number, parameter: RoParameter) {
  const points = await db
    .select({
      day: sql<string>`${roDaily.day}::text`, // "2026-02-24", ca text ca să nu fie mutată de fusul orar
      value: sql<number>`round(${roDaily.value}::numeric, 2)::float8`,
    })
    .from(roDaily)
    .where(and(eq(roDaily.stationId, stationId), eq(roDaily.parameter, parameter)))
    .orderBy(roDaily.day);

  return { points };
}

// Media unui parametru în fiecare oraș, pe ultimele 30 / 90 / 365 de zile.
// Perioada se numără înapoi de la ultima zi cu date (nu de la azi), ca rezultatul să nu se
// schimbe doar pentru că importul e mai vechi. Media orașului = media tuturor mediilor zilnice
// ale stațiilor lui din perioadă.
export async function compareCities(parameter: RoParameter, period: RoPeriod) {
  const days = RO_PERIODS[period];

  const [{ to }] = await db
    .select({ to: sql<string | null>`max(${roDaily.day})::text` })
    .from(roDaily)
    .where(eq(roDaily.parameter, parameter));
  if (!to) return { from: null, to: null, cities: RO_CITIES.map((city) => ({ city, value: null, stations: 0 })) };

  // Prima zi a perioadei: ex. 30 de zile = ultima zi și cele 29 dinainte (calcul în UTC, fără fus orar)
  const start = new Date(`${to}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  const from = start.toISOString().slice(0, 10);

  const rows = await db
    .select({
      city: roStations.city,
      value: sql<number>`round(avg(${roDaily.value})::numeric, 2)::float8`,
      stations: sql<number>`count(distinct ${roStations.id})::int`,
    })
    .from(roDaily)
    .innerJoin(roStations, eq(roStations.id, roDaily.stationId))
    .where(and(eq(roDaily.parameter, parameter), gte(roDaily.day, from)))
    .groupBy(roStations.city);

  // Toate cele 6 orașe apar în răspuns; cele fără date au value: null ("fără date" pe pagină).
  // Sortare: valoarea cea mai mare primul, orașele fără date la final.
  const cities = RO_CITIES.map((city) => {
    const row = rows.find((r) => r.city === city);
    return { city, value: row?.value ?? null, stations: row?.stations ?? 0 };
  }).sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));

  return { from, to, cities };
}

export type RoStationsResponse = Awaited<ReturnType<typeof listRoStations>>;
export type RoDailyResponse = Awaited<ReturnType<typeof getRoDaily>>;
export type RoCompareResponse = Awaited<ReturnType<typeof compareCities>>;
