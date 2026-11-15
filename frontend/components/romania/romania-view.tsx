"use client";

import { Suspense } from "react";
import { Flag, LoaderCircle } from "lucide-react";
import { PageHeader } from "@/frontend/components/page-header";
import { CityCompare } from "@/frontend/components/romania/city-compare";
import { ChartLoading } from "@/frontend/components/romania/parts";
import { StationChart } from "@/frontend/components/romania/station-chart";
import { Card, CardContent } from "@/frontend/components/ui/card";
import { useRoStations } from "@/frontend/hooks/use-romania";
import { useTranslation } from "@/frontend/hooks/use-translation";
import { formatDateTime } from "@/frontend/lib/format";

// Pagina Romanian Stations: istoricul unei stații, comparația orașelor și sursa datelor (OpenAQ).
export function RomaniaView() {
  const { t, language } = useTranslation();
  const { data, isLoading, isError } = useRoStations();

  return (
    <div className="mx-auto flex w-full flex-col gap-6 md:w-4/5">
      <PageHeader icon={Flag} title={t.romania.title} />

      {isLoading && (
        <div className="flex items-center gap-2 text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" /> {t.common.loading}
        </div>
      )}
      {isError && <p className="text-destructive">{t.romania.loadError}</p>}

      {/* Stare goală: tabelele ro_* sunt goale (importul nu a fost rulat) */}
      {data && data.stations.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <Flag className="size-8 text-muted-foreground" />
            <p className="font-medium">{t.romania.empty}</p>
            <p className="text-sm text-muted-foreground">{t.romania.emptyHint}</p>
          </CardContent>
        </Card>
      )}

      {data && data.stations.length > 0 && (
        <>
          {/* StationChart citește ?station= din URL; useSearchParams cere un <Suspense> în jur
              (vezi ghidul Next use-search-params) */}
          <Suspense fallback={<ChartLoading text={t.common.loading} className="h-72" />}>
            <StationChart stations={data.stations} />
          </Suspense>
          <CityCompare />

          {/* Sursa datelor (OpenAQ cere atribuire) și data ultimului import */}
          <p className="text-xs text-muted-foreground">
            {t.romania.sourcePrefix}
            <a
              href="https://openaq.org"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              OpenAQ
            </a>
            {t.romania.sourceDetails}{" "}
            {data.importedAt && t.romania.lastImport(formatDateTime(data.importedAt, language))}
          </p>
        </>
      )}
    </div>
  );
}
