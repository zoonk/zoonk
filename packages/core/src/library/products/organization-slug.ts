import { type TransactionClient } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";

/** An address a company's page had before stays its own, so no new brand gets it. */
export async function pickOrganizationSlug(
  tx: TransactionClient,
  brand: { domain: string; name: string },
): Promise<string> {
  const base = toSlug(brand.name) || toSlug(brand.domain);
  const named = { select: { slug: true }, where: { slug: { startsWith: base } } };

  const [current, past] = await Promise.all([
    tx.organization.findMany(named),
    tx.brandPastAddress.findMany(named),
  ]);

  return pickAvailableSlug({ base, taken: [...current, ...past].map(({ slug }) => slug) });
}
