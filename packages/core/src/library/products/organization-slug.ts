import { type TransactionClient, likePattern } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";

/** An address a company's page had before stays its own, so no new brand gets it. */
export async function pickOrganizationSlug(
  tx: TransactionClient,
  brand: { domain: string; name: string },
): Promise<string> {
  const base = toSlug(brand.name) || toSlug(brand.domain);
  const pattern = likePattern.startsWith(base);

  const [current, past] = await Promise.all([
    tx.orm.public.Organization.where((organization) => organization.slug.like(pattern))
      .select("slug")
      .all(),
    tx.orm.public.BrandPastAddress.where((address) => address.slug.like(pattern))
      .select("slug")
      .all(),
  ]);

  return pickAvailableSlug({ base, taken: [...current, ...past].map(({ slug }) => slug) });
}
