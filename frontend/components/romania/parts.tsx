import { LoaderCircle, type LucideIcon } from "lucide-react";
import { CardDescription, CardHeader, CardTitle } from "@/frontend/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/frontend/components/ui/select";

// Piese mici folosite de ambele carduri din pagina Romanian Stations.

// Antetul unui card: pictogramă pătrată în accent, titlu, descriere și (la reîncărcare) un indicator mic
export function IconCardHeader({
  icon: Icon,
  title,
  description,
  loading,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  loading?: boolean;
}) {
  return (
    <CardHeader className="flex flex-row items-start gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Icon className="size-5" />
      </span>
      <div className="flex flex-1 flex-col gap-1">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </div>
      {loading && <LoaderCircle className="size-4 animate-spin text-muted-foreground" />}
    </CardHeader>
  );
}

// Listă derulantă cu etichetă (componenta Select din shadcn).
// Valorile sunt text, deci id-urile stațiilor se trimit ca "12" și se transformă înapoi în număr la apelant.
// position="popper": lista se deschide sub buton, cu aceeași lățime ca el.
export function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label} className="h-9 w-full bg-card">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// Încărcare în interiorul unui card (aceeași înălțime ca graficul, ca pagina să nu sară)
// (înălțimea vine fie ca o clasă, ex. "h-72", fie ca stil, când e calculată)
export function ChartLoading({
  text,
  className = "",
  style,
}: {
  text: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`flex items-center justify-center gap-2 text-muted-foreground ${className}`} style={style}>
      <LoaderCircle className="size-4 animate-spin" /> {text}
    </div>
  );
}
