import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { RoCompareResponse, RoDailyResponse, RoStationsResponse } from "@/backend/romania";

// Datele paginii Romanian Stations. Se schimbă doar la un import nou (npm run seed:ro),
// deci nu le recitim automat în timpul vizitei (staleTime: Infinity).

// Lista stațiilor românești: GET /api/romania/stations
export function useRoStations() {
  return useQuery({
    queryKey: ["romania", "stations"],
    queryFn: async (): Promise<RoStationsResponse> => {
      const res = await fetch("/api/romania/stations");
      if (!res.ok) throw new Error("Could not load Romanian stations");
      return res.json();
    },
    staleTime: Infinity,
  });
}

// Mediile zilnice ale unei stații: GET /api/romania/daily?station=..&parameter=..
// keepPreviousData: la schimbarea stației, graficul vechi rămâne până vin datele noi.
export function useRoDaily(stationId: number | null, parameter: string) {
  return useQuery({
    queryKey: ["romania", "daily", stationId, parameter],
    queryFn: async (): Promise<RoDailyResponse> => {
      const query = new URLSearchParams({ station: String(stationId), parameter });
      const res = await fetch(`/api/romania/daily?${query}`);
      if (!res.ok) throw new Error("Could not load daily values");
      return res.json();
    },
    enabled: stationId !== null,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });
}

// Media pe orașe: GET /api/romania/compare?parameter=..&period=..
export function useRoCompare(parameter: string, period: string) {
  return useQuery({
    queryKey: ["romania", "compare", parameter, period],
    queryFn: async (): Promise<RoCompareResponse> => {
      const query = new URLSearchParams({ parameter, period });
      const res = await fetch(`/api/romania/compare?${query}`);
      if (!res.ok) throw new Error("Could not load city comparison");
      return res.json();
    },
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });
}
