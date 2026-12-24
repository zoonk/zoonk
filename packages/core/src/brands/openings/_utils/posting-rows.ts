import "server-only";
import { createHash } from "node:crypto";
import {
  type BrandOpening,
  type Source,
  type TransactionClient,
  and,
  likePattern,
} from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { lockBrandProducts } from "../../../library/products/brand-lock";

/** What every posting of one company is saved under. */
export function getPostingKeys(organizationId: string): string {
  return `brand-opening:${organizationId}:`;
}

/** One company's posting at one address, whatever words it has. */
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
  const taken = await tx.orm.public.BrandOpening.where({ organizationId }).select("slug").all();

  return tx.orm.public.BrandOpening.create({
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
  });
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
    data: Partial<Pick<BrandOpening, "applicantsKnow" | "place" | "status" | "title">>;
    id: string;
  },
): Promise<void> {
  await tx.orm.public.BrandOpening.where({ editedAt: null, id }).updateAndCount(data);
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

  await tx.orm.public.Source.where((source) =>
    and(
      source.identityKey.like(likePattern.startsWith(getPostingKeys(organizationId))),
      typeof url === "string" ? source.url.eq(url) : source.url.notIn(url.notIn),
    ),
  ).updateAndCount({ readState: null });

  return tx.orm.public.BrandOpening.where({ organizationId, status: "open" })
    .where((opening) =>
      and(
        opening.postingUrl.isNotNull(),
        typeof url === "string" ? opening.postingUrl.eq(url) : opening.postingUrl.notIn(url.notIn),
      ),
    )
    .updateAndCount({ status: "closed" });
}
