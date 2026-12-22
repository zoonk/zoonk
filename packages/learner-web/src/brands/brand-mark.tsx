import { type BrandSummary } from "@zoonk/core/brands/directory/contract";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";

/** A brand nobody claimed keeps quiet letters, so it never looks like the company's own mark. */
export function BrandMark({
  brand,
  className,
}: {
  brand: Pick<BrandSummary, "color" | "kind" | "logo" | "name">;
  className?: string;
}) {
  return (
    <CompanyMark
      className={cn(brand.kind === "zoonk" && "bg-muted text-foreground", className)}
      color={brand.color}
      logo={brand.logo}
      name={brand.name}
    />
  );
}
