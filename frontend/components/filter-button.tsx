import { cn } from "@/frontend/lib/utils";

// Butoanele de filtru folosite în Analytics și în Romanian Stations.

// Un rând de filtre: eticheta sus, butoanele dedesubt (se rup pe mai multe rânduri pe telefon)
export function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

// Buton de filtru: ales = fundal în accent; dezactivat = estompat
export function FilterButton({
  selected,
  className,
  ...props
}: React.ComponentProps<"button"> & { selected: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card hover:bg-muted",
        className
      )}
      {...props}
    />
  );
}
