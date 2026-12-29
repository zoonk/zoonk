import { type BrandSummary } from "@zoonk/core/brands/directory/contract";
import { CompanyMark } from "@zoonk/ui/components/company-mark";

export function BrandMark({
  brand,
  className,
}: {
  brand: Pick<BrandSummary, "color" | "logo" | "name">;
  className?: string;
}) {
  return (
    <CompanyMark className={className} color={brand.color} logo={brand.logo} name={brand.name} />
  );
}
