import { z } from "zod";
import { RO_PARAMETERS, RO_PERIODS } from "@/backend/romania-parameters";

const parameterNames = Object.keys(RO_PARAMETERS) as [keyof typeof RO_PARAMETERS, ...(keyof typeof RO_PARAMETERS)[]];
const periodNames = Object.keys(RO_PERIODS) as [keyof typeof RO_PERIODS, ...(keyof typeof RO_PERIODS)[]];

// GET /api/romania/daily?station=12&parameter=PM2.5
// Parametrii din URL vin ca text: "12" → 12 (z.coerce), apoi verificăm că e un întreg pozitiv.
export const roDailyQuerySchema = z.object({
  station: z.coerce.number().int().positive(),
  parameter: z.enum(parameterNames),
});

// GET /api/romania/compare?parameter=PM2.5&period=30d
export const roCompareQuerySchema = z.object({
  parameter: z.enum(parameterNames),
  period: z.enum(periodNames),
});
