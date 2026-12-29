import "server-only";
import { createHash } from "node:crypto";
import {
  type BrandOpening,
  type Source,
  type TransactionClient,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { lockBrandProducts } from "../../../library/products/brand-lock";
import { type OpeningFacts } from "./opening-facts";

export function getPostingKeys(organizationId: string): string {
  return `brand-opening:${organizationId}:`;
}

export function getPostingKey({
  organizationId,
  url,
}: {
  organizationId: string;
  url: string;
}): string {
  return `${getPostingKeys(organizationId)}${createHash("sha256").update(url).digest("hex")}`;
}

/** Inside `lockBrandProducts`, so two readings of a new posting make one opening. */
export async function createOpening(
  tx: TransactionClient,
  {
    organizationId,
    facts,
    posting: { place, title },
    source,
    url,
  }: {
    facts: OpeningFacts;
    organizationId: string;
    posting: { place: string | null; title: string };
    source: Pick<Source, "contentHash" | "id">;
    url: string;
  },
) {
  const taken = await tx.query.brandOpenings.findMany({
    columns: { slug: true },
    where: { organizationId },
  });

  return tx
    .insert(tables.brandOpenings)
    .values({
      ...facts,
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
    })
    .returning()
    .then(foundRow);
}

/**
 * What a posting says of a job, unless a person edited it. The write itself decides, never a row read
 * before it: someone can edit or close the job while a model reads its posting.
 */
export async function writeUneditedOpening(
  tx: TransactionClient,
  {
    data,
    id,
  }: {
    data: Partial<
      OpeningFacts & Pick<BrandOpening, "applicantsKnow" | "place" | "status" | "title">
    >;
    id: string;
  },
): Promise<void> {
  await tx
    .update(tables.brandOpenings)
    .set(data)
    .where(matching.brandOpenings({ editedAt: { isNull: true }, id }));
}

/**
 * Postings the company took down: their jobs close, and one waiting to be read no longer is. If it
 * comes back it's read again, whatever was read before. Answers how many jobs closed.
 */
export async function withdrawPostings(
  tx: TransactionClient,
  { organizationId, url }: { organizationId: string; url: string | { notIn: string[] } },
): Promise<number> {
  await lockBrandProducts(tx, organizationId);

  await tx
    .update(tables.sources)
    .set({ readState: null })
    .where(matching.sources({ identityKey: { like: `${getPostingKeys(organizationId)}%` }, url }));

  const count =
    (
      await tx
        .update(tables.brandOpenings)
        .set({ status: "closed" })
        .where(
          matching.brandOpenings({
            AND: [{ postingUrl: { isNotNull: true } }, { postingUrl: url }],
            organizationId,
            status: "open",
          }),
        )
    ).rowCount ?? 0;

  return count;
}
