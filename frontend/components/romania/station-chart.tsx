"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChartLine } from "lucide-react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import type { RoStationsResponse } from "@/backend/romania";
import { RO_CITIES, RO_PARAMETERS, type RoParameter } from "@/backend/romania-parameters";
import { ChartLoading, IconCardHeader, SelectField } from "@/frontend/components/romania/parts";
import { Card, CardContent } from "@/frontend/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/frontend/components/ui/chart";
import { useResizing } from "@/frontend/hooks/use-resizing";
import { useRoDaily } from "@/frontend/hooks/use-romania";
import { useTranslation } from "@/frontend/hooks/use-translation";
import { formatMonth, formatTime } from "@/frontend/lib/format";

type RoStation = RoStationsResponse["stations"][number];

// Cardul „Istoricul stației”: liste în lanț oraș → stație → parametru
// și graficul cu media zilnică pe ultimele 12 luni.
export function StationChart({ stations }: { stations: RoStation[] }) {
  const { t, language } = useTranslation();

  // Stația din URL (?station=12), pusă de linkul „View station history” din pagina Map.
  // Dacă lipsește sau nu există, folosim prima stație din listă (București, B-1).
  const searchParams = useSearchParams();
  const stationParam = searchParams.get("station");
  const stationFromUrl = (param: string | null) => stations.find((s) => String(s.id) === param)?.id;

  // Ținem minte doar stația și parametrul ales; orașul vine din stație.
  const [stationId, setStationId] = useState(() => stationFromUrl(stationParam) ?? stations[0].id);
  const [parameter, setParameter] = useState<RoParameter>(stations[0].parameters[0]);

  // Pagina rămâne montată când pleci de pe ea (React <Activity>), deci la o nouă vizită din Map
  // starea nu pornește de la zero. Când ?station= se schimbă, alegem noua stație
  // (modelul React „ajustarea stării când se schimbă o valoare”, fără useEffect).
  const [lastParam, setLastParam] = useState(stationParam);
  if (stationParam !== lastParam) {
    setLastParam(stationParam);
    const id = stationFromUrl(stationParam);
    if (id) setStationId(id);
  }

  const station = stations.find((s) => s.id === stationId) ?? stations[0];
  const cityStations = stations.filter((s) => s.city === station.city);
  // Dacă stația aleasă nu măsoară parametrul, arătăm primul parametru pe care îl are
  const activeParameter = station.parameters.includes(parameter) ? parameter : station.parameters[0];

  const { data, isLoading, isError, isFetching } = useRoDaily(station.id, activeParameter);
  const { ref: chartBoxRef, resizing } = useResizing();

  // La schimbarea orașului alegem prima lui stație
  function chooseCity(city: string) {
    const first = stations.find((s) => s.city === city);
    if (first) setStationId(first.id);
  }

  // Culoarea liniei: accentul (--chart-1); tooltip-ul ia de aici numele valorii (unitatea e în listă)
  const config = {
    value: { label: t.parameters[activeParameter] ?? activeParameter, color: "var(--chart-1)" },
  } satisfies ChartConfig;

  return (
    <Card>
      <IconCardHeader
        icon={ChartLine}
        title={t.romania.stationChartTitle}
        description={t.romania.dailyAverages}
        loading={isFetching && !isLoading}
      />
      <CardContent className="flex flex-col gap-4">
        {/* Pe telefon listele stau una sub alta, pe ecran mare pe trei coloane */}
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectField
            label={t.romania.city}
            value={station.city}
            onChange={chooseCity}
            options={RO_CITIES.filter((city) => stations.some((s) => s.city === city)).map((city) => ({
              value: city,
              label: city,
            }))}
          />

          <SelectField
            label={t.romania.station}
            value={String(station.id)}
            onChange={(id) => setStationId(Number(id))}
            options={cityStations.map((s) => ({
              value: String(s.id),
              label: `${s.name} · ${t.romania.types[s.type] ?? s.type}`,
            }))}
          />

          <SelectField
            label={t.romania.parameter}
            value={activeParameter}
            onChange={(p) => setParameter(p as RoParameter)}
            options={station.parameters.map((p) => ({
              value: p,
              label: `${t.parameters[p] ?? p} (${RO_PARAMETERS[p].unit})`,
            }))}
          />
        </div>

        {/* ref: urmărim lățimea acestei zone, ca să ascundem graficul cât timp se mișcă sidebar-ul */}
        <div ref={chartBoxRef}>
          {/* Încărcare: la prima cerere sau cât timp sidebar-ul se deschide / se închide */}
          {(isLoading || (resizing && data)) && <ChartLoading text={t.common.loading} className="h-72" />}
          {isError && <p className="text-destructive">{t.romania.loadError}</p>}

          {data && !resizing && (
            <ChartContainer config={config} className="aspect-auto h-72 w-full">
              <LineChart data={data.points} margin={{ left: 0, right: 8 }}>
                <CartesianGrid vertical={false} />
                {/* Pe axă: luna ("Feb 2026"); în tooltip: ziua completă ("24 Feb 2026") */}
                <XAxis
                  dataKey="day"
                  tickLine={false}
                  axisLine={false}
                  minTickGap={40}
                  tickFormatter={(day: string) => formatMonth(day, language)}
                />
                <YAxis tickLine={false} axisLine={false} width={44} />
                <ChartTooltip
                  isAnimationActive={false}
                  content={
                    <ChartTooltipContent
                      labelFormatter={(day) => formatTime(`${day}T00:00`, "day", language, true)}
                    />
                  }
                />
                <Line
                  dataKey="value"
                  type="monotone"
                  stroke="var(--color-value)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ChartContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
