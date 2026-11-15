"use client";

import { useState } from "react";
import { ChartBar } from "lucide-react";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";
import { RO_PARAMETERS, RO_PERIODS, type RoParameter, type RoPeriod } from "@/backend/romania-parameters";
import { FilterButton, FilterGroup } from "@/frontend/components/filter-button";
import { ChartLoading, IconCardHeader } from "@/frontend/components/romania/parts";
import { Card, CardContent } from "@/frontend/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/frontend/components/ui/chart";
import { useResizing } from "@/frontend/hooks/use-resizing";
import { useRoCompare } from "@/frontend/hooks/use-romania";
import { useTranslation } from "@/frontend/hooks/use-translation";
import { formatTime } from "@/frontend/lib/format";

const PARAMETER_NAMES = Object.keys(RO_PARAMETERS) as RoParameter[];
const PERIOD_NAMES = Object.keys(RO_PERIODS) as RoPeriod[];
const BAR_HEIGHT = 44; // înălțimea unui rând din grafic (o bară + spațiul dintre bare)

// Cardul „Comparație între orașe”: câte o bară pe oraș cu media parametrului ales,
// pe ultimele 30 de zile / 3 luni / 12 luni. Barele sunt sortate de server (cea mai mare sus).
export function CityCompare() {
  const { t, language } = useTranslation();
  const [parameter, setParameter] = useState<RoParameter>("PM2.5");
  const [period, setPeriod] = useState<RoPeriod>("30d");
  const { data, isLoading, isError, isFetching } = useRoCompare(parameter, period);

  const unit = RO_PARAMETERS[parameter].unit;
  const withData = data?.cities.filter((c) => c.value !== null) ?? [];
  const missing = data?.cities.filter((c) => c.value === null).map((c) => c.city) ?? [];
  // Înălțimea graficului: un rând pe oraș (6 rânduri cât încă nu știm câte orașe au date)
  const chartHeight = (data ? withData.length : 6) * BAR_HEIGHT;
  const { ref: chartBoxRef, resizing } = useResizing();

  // Intervalul de zile, ex. „16 oct. 2026 – 14 nov. 2026”
  const description =
    data?.from && data.to
      ? t.romania.cityAverage(
          formatTime(`${data.from}T00:00`, "day", language, true),
          formatTime(`${data.to}T00:00`, "day", language, true),
        )
      : undefined;

  // O singură culoare pentru toate barele: accentul (--chart-1)
  const config = {
    value: { label: `${t.parameters[parameter] ?? parameter} (${unit})`, color: "var(--chart-1)" },
  } satisfies ChartConfig;

  return (
    <Card>
      <IconCardHeader
        icon={ChartBar}
        title={t.romania.compareTitle}
        description={description}
        loading={isFetching && !isLoading}
      />
      <CardContent className="flex flex-col gap-4">
        <FilterGroup label={t.romania.parameter}>
          {PARAMETER_NAMES.map((name) => (
            <FilterButton key={name} selected={name === parameter} onClick={() => setParameter(name)}>
              {t.parameters[name] ?? name}
            </FilterButton>
          ))}
        </FilterGroup>
        <FilterGroup label={t.romania.period}>
          {PERIOD_NAMES.map((p) => (
            <FilterButton key={p} selected={p === period} onClick={() => setPeriod(p)}>
              {t.romania.periods[p]}
            </FilterButton>
          ))}
        </FilterGroup>

        {/* ref: urmărim lățimea acestei zone, ca să ascundem graficul cât timp se mișcă sidebar-ul */}
        <div ref={chartBoxRef}>
          {/* Încărcare: la prima cerere sau cât timp sidebar-ul se deschide / se închide
              (aceeași înălțime ca graficul, ca pagina să nu sară) */}
          {(isLoading || (resizing && data)) && (
            <ChartLoading text={t.common.loading} style={{ height: chartHeight }} />
          )}
          {isError && <p className="text-destructive">{t.romania.loadError}</p>}

          {data && !resizing && withData.length > 0 && (
            <ChartContainer config={config} className="aspect-auto w-full" style={{ height: chartHeight }}>
              {/* layout="vertical": barele sunt orizontale, cu numele orașelor în stânga (se citește bine și pe telefon) */}
              <BarChart data={withData} layout="vertical" margin={{ left: 0, right: 48 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="city" tickLine={false} axisLine={false} width={96} />
                <ChartTooltip
                  cursor={false}
                  isAnimationActive={false}
                  content={<ChartTooltipContent />}
                />
                <Bar dataKey="value" fill="var(--color-value)" radius={6} isAnimationActive={false}>
                  {/* Valoarea scrisă la capătul barei, cu o zecimală */}
                  <LabelList
                    dataKey="value"
                    position="right"
                    className="fill-foreground"
                    fontSize={12}
                    formatter={(value: unknown) => Number(value).toFixed(1)}
                  />
                </Bar>
              </BarChart>
            </ChartContainer>
          )}
        </div>

        {/* Orașele fără date pentru parametrul ales (ex. Constanța la PM2.5) */}
        {missing.length > 0 && (
          <p className="text-sm text-muted-foreground">{t.romania.noDataFor(missing.join(", "))}</p>
        )}
      </CardContent>
    </Card>
  );
}
