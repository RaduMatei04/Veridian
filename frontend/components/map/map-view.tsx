"use client";

import dynamic from "next/dynamic";
import { LoaderCircle, Map as MapIcon } from "lucide-react";
import { PageHeader } from "@/frontend/components/page-header";
import { Card } from "@/frontend/components/ui/card";
import { useRoStations } from "@/frontend/hooks/use-romania";
import { useStations } from "@/frontend/hooks/use-stations";
import { useTranslation } from "@/frontend/hooks/use-translation";

// Leaflet are nevoie de `window`, deci harta se încarcă doar în browser (fără SSR)
const StationsMap = dynamic(() => import("@/frontend/components/map/stations-map"), { ssr: false });

// Pagina Map: titlu, apoi harta cu stațiile într-un card mare.
// Pe hartă: stațiile QUANT (UK) și, pentru fiecare oraș din România, prima stație oficială
// din lista paginii Romanian Stations (B-1 la București, CJ-1 la Cluj-Napoca, CT-1 la Constanța etc.).
export function MapView() {
  const { t } = useTranslation();
  const { data, isLoading: ukLoading, isError } = useStations();
  const romania = useRoStations();
  // Așteptăm ambele liste: zoom-ul inițial al hărții se calculează o singură dată, din toate markerele
  const isLoading = ukLoading || romania.isLoading;

  // Pentru fiecare oraș: prima stație oficială din listă (lista vine ordonată pe orașe și nume);
  // dacă orașul nu are stații oficiale, prima stație low-cost.
  // Dacă datele românești nu se pot încărca, harta arată doar stațiile UK.
  const allRo = romania.data?.stations ?? [];
  const cities = [...new Set(allRo.map((s) => s.city))];
  const roStations = cities.map((city) => {
    const inCity = allRo.filter((s) => s.city === city);
    return inCity.find((s) => s.type === "official") ?? inCity[0];
  });

  return (
    <div className="mx-auto flex w-full flex-col gap-6 md:w-4/5">
      <PageHeader icon={MapIcon} title={t.map.title} />

      {/* isolate: z-index-urile Leaflet rămân în card și nu acoperă meniul de pe telefon */}
      <Card className="map-card isolate h-[70svh] p-0">
        {isLoading && (
          <div className="flex size-full items-center justify-center gap-2 text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" /> {t.common.loading}
          </div>
        )}
        {isError && (
          <div className="flex size-full items-center justify-center text-destructive">{t.stations.loadError}</div>
        )}
        {data && !isLoading && <StationsMap stations={data.stations} roStations={roStations} />}
      </Card>
    </div>
  );
}
