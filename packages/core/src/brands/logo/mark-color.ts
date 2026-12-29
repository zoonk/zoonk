import { type BrandSite, type Organization } from "@zoonk/db";

/** A quiet tile, in every app alike, for a company we know no color of. */
const NO_COLOR = "#ebebe9";

/** Null is the page's own ink, which only a company that runs its page chooses. */
export function getMarkColor({
  brandSite,
  logoColor,
}: Pick<Organization, "logoColor"> & { brandSite: Pick<BrandSite, "claimedAt" | "color"> | null }):
  | string
  | null {
  return brandSite?.color ?? logoColor ?? (brandSite?.claimedAt ? null : NO_COLOR);
}
