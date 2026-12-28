import { type BrandSummary } from "@zoonk/core/brands/directory/contract";
import { CompanyMark, ProductMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";

/** A brand nobody claimed keeps a quiet letter, so it never looks like the company's own mark. */
export function BrandMark({
  brand,
  className,
}: {
  brand: Pick<BrandSummary, "color" | "isClaimed" | "logo" | "name">;
  className?: string;
}) {
  return brand.isClaimed ? (
    <CompanyMark className={className} color={brand.color} logo={brand.logo} name={brand.name} />
  ) : (
    <ProductMark
      className={cn("text-muted-foreground", className)}
      image={null}
      name={brand.name}
    />
  );
}
