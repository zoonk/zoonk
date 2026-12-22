import "server-only";
import { createHash } from "node:crypto";
import { type Source, type TransactionClient } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";

/** One company's posting at one address, whatever words it has. */
export function getPostingKey({
  organizationId,
  url,
}: {
  organizationId: string;
  url: string;
}): string {
  return `brand-opening:${organizationId}:${createHash("sha256").update(url).digest("hex")}`;
}

/** Inside `lockBrandProducts`, so two readings of a new posting make one opening. */
export async function createOpening(
  tx: TransactionClient,
  {
    organizationId,
    posting: { place, title },
    source,
    url,
  }: {
    organizationId: string;
    posting: { place: string | null; title: string };
    source: Pick<Source, "contentHash" | "id">;
    url: string;
  },
) {
  const taken = await tx.brandOpening.findMany({
    select: { slug: true },
    where: { organizationId },
  });

  return tx.brandOpening.create({
    data: {
      applyUrl: url,
      organizationId,
      place,
      postingUrl: url,
      slug: pickAvailableSlug({
        base: toSlug(title) || "job",
        taken: taken.map((opening) => opening.slug),
      }),
      sourceHash: source.contentHash,
      sourceId: source.id,
      title,
    },
  });
}
