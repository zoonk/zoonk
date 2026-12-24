import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";

/** Made up, and from several countries: no real school appears. */
export const SCHOOLS = {
  acacias: { color: "#b45309", name: "Colegio Las Acacias" },
  adinkra: { color: "#7f1d3a", name: "Adinkra Hill School" },
  aguas: { color: "#15803d", name: "Escola Jardim das Águas" },
  cedar: { color: "#0f766e", name: "Cedar Valley Schools" },
  maple: { color: "#5b21b6", name: "Maple Street School" },
  riverbend: { color: "#1d4ed8", name: "Riverbend School" },
} as const;

export type SchoolId = keyof typeof SCHOOLS;

export function Crest({ className, school }: { className?: string; school: SchoolId }) {
  return <CompanyMark className={cn("size-7", className)} {...SCHOOLS[school]} />;
}
