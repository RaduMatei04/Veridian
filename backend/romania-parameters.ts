// Constantele paginii Romanian Stations (date OpenAQ).
// Fișier separat de romania.ts, ca frontend-ul să le poată importa fără conexiunea la baza de date.

// Parametrii importați și unitățile lor. În ro_daily, coloana `parameter` conține exact aceste nume.
// Spre deosebire de QUANT, gazele sunt în µg/m³ (așa le publică OpenAQ / ANPM).
export const RO_PARAMETERS = {
  "PM2.5": { unit: "µg/m³" },
  PM10: { unit: "µg/m³" },
  NO2: { unit: "µg/m³" },
  O3: { unit: "µg/m³" },
  SO2: { unit: "µg/m³" },
  CO: { unit: "µg/m³" },
  Temperature: { unit: "°C" },
  RelHumidity: { unit: "%" },
} as const;

export type RoParameter = keyof typeof RO_PARAMETERS;

// Perioadele pentru comparația orașelor și numărul lor de zile
export const RO_PERIODS = { "30d": 30, "3m": 90, "12m": 365 } as const;
export type RoPeriod = keyof typeof RO_PERIODS;

// Orașele, în ordinea afișării (aceleași nume ca în seed-openaq.mjs)
export const RO_CITIES = ["București", "Cluj-Napoca", "Iași", "Timișoara", "Constanța", "Brașov"] as const;
