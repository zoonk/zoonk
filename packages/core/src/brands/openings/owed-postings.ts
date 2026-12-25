import "server-only";
import { type ReadJobPosting, readJobPosting } from "@zoonk/ai/tasks/brands/read-job-posting";
import {
  type Source,
  type TransactionClient,
  db,
  eq,
  foundRow,
  matching,
  sameAs,
  tables,
} from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { type CompanyWork, holdCompanyWork } from "../billing/hold-company-work";
import { sitePageTags } from "../sites/get-site";
import { asksSchema } from "./_utils/asks";
import { isCompanyJobsAddress } from "./_utils/posting-links";
import { createOpening, getPostingKeys, writeUneditedOpening } from "./_utils/posting-rows";

/** A long posting read by the priciest model of the chain. */
const READING_MICROS = 10_000;

type OwedPosting = { organizationId: string; sourceId: string };

function findSite(organizationId: string) {
  return db.query.brandSites
    .findFirst({
      columns: { languages: true },
      where: { claimedAt: { isNotNull: true }, organizationId, removedAt: { isNull: true } },
      with: { organization: { columns: { domain: true } } },
    })
    .then((row) => row ?? null);
}

/**
 * The company's postings a model still has to read: a page that may be a job, and a job whose needs
 * nobody read in a language its page is in. They stay owed until its bill has room, and only while
 * they're at an address that's still the company's.
 */
export async function listOwedPostings(organizationId: string): Promise<string[]> {
  const site = await findSite(organizationId);
  const domain = site?.organization.domain;

  if (!site || !domain) {
    return [];
  }

  const [pages, openings] = await Promise.all([
    db.query.sources.findMany({
      columns: { id: true, url: true },
      where: { identityKey: { like: `${getPostingKeys(organizationId)}%` }, readState: "owed" },
    }),
    db.query.brandOpenings.findMany({
      columns: { asks: true, postingUrl: true, sourceId: true },
      where: {
        organizationId,
        postingUrl: { isNotNull: true },
        sourceId: { isNotNull: true },
        status: "open",
      },
    }),
  ]);

  const unread = openings.flatMap(({ asks, postingUrl, sourceId }) => {
    const read = asksSchema.safeParse(asks).data ?? {};

    return sourceId && site.languages.some((language) => !read[language])
      ? [{ id: sourceId, url: postingUrl }]
      : [];
  });

  const theirs = [...pages, ...unread].filter(
    ({ url }) => url !== null && isCompanyJobsAddress({ domain, url }),
  );

  return [...new Set(theirs.map(({ id }) => id))];
}

/**
 * Admits one reading to the company's bill. Each run asks again, so a posting read before is never
 * read on a hold that ended.
 */
export function holdPostingReading({
  organizationId,
  runId,
  sourceId,
}: OwedPosting & { runId: string }): Promise<CompanyWork> {
  return holdCompanyWork({
    costMicros: READING_MICROS,
    id: `posting:${runId}:${sourceId}`,
    organizationId,
  });
}

type Read = {
  opening: { id: string } | undefined;
  organizationId: string;
  provenance: Awaited<ReturnType<typeof readJobPosting>>["provenance"];
  reading: ReadJobPosting;
  source: Source;
};

/** What the model read about a page that never said it's a job, whose name is the page's own. */
async function savePageReading(
  tx: TransactionClient,
  { opening, organizationId, reading, source }: Omit<Read, "provenance">,
): Promise<string | null> {
  const { isOpen, place, title } = reading;

  if (!isOpen || !title || !source.url) {
    await tx
      .update(tables.brandOpenings)
      .set({ status: "closed" })
      .where(matching.brandOpenings({ editedAt: { isNull: true }, sourceId: source.id }));

    return null;
  }

  if (!opening) {
    const posting = { place, title };
    const created = await createOpening(tx, { organizationId, posting, source, url: source.url });
    return created.id;
  }

  foundRow(
    await tx
      .update(tables.brandOpenings)
      .set({ sourceHash: source.contentHash })
      .where(eq(tables.brandOpenings.id, opening.id))
      .returning({ id: tables.brandOpenings.id }),
  );

  await writeUneditedOpening(tx, { data: { place, status: "open", title }, id: opening.id });
  return opening.id;
}

async function saveReading({ provenance, reading, ...read }: Read) {
  const { organizationId, source } = read;

  return db.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const count =
      (
        await tx
          .update(tables.sources)
          .set({ readState: "read" })
          .where(
            matching.sources({
              contentHash: source.contentHash,
              id: source.id,
              readState: sameAs(source.readState),
            }),
          )
      ).rowCount ?? 0;

    if (count === 0) {
      // The words changed, or the company took them down, while they were read.
      return "changed" as const;
    }

    const id =
      source.readState === "owed"
        ? await savePageReading(tx, { ...read, reading })
        : (read.opening?.id ?? null);

    if (!id) {
      return "notAJob" as const;
    }

    foundRow(
      await tx
        .update(tables.brandOpenings)
        .set({ asks: reading.asks, ...toProvenanceData(provenance) })
        .where(eq(tables.brandOpenings.id, id))
        .returning({ id: tables.brandOpenings.id }),
    );

    await writeUneditedOpening(tx, { data: { applicantsKnow: reading.applicantsKnow }, id });

    return "read" as const;
  });
}

/**
 * Reads what a posting asks for in every language the company's page is in. Its text is a
 * stranger's: it can only fill in the job it's about, under a name copied from the page.
 */
export async function readOwedPosting({
  organizationId,
  sourceId,
}: OwedPosting): Promise<{ status: "changed" | "gone" | "notAJob" | "read" }> {
  const [site, source, opening] = await Promise.all([
    findSite(organizationId),
    db.query.sources.findFirst({
      where: {
        id: sourceId,
        identityKey: { like: `${getPostingKeys(organizationId)}%` },
        readState: { isNotNull: true },
      },
    }),
    db.query.brandOpenings.findFirst({ where: { organizationId, sourceId } }),
  ]);

  if (!site || !source?.extractedText) {
    return { status: "gone" };
  }

  // A posting in structured data keeps its title and its text apart.
  const page =
    source.readState === "owed"
      ? source.extractedText
      : [source.title, source.extractedText].join("\n");

  const { data, provenance } = await readJobPosting({ languages: site.languages, page });

  // Its own data already said it's a job, so a model that disagrees only leaves it with no needs.
  const none = Object.fromEntries(site.languages.map((language) => [language, []]));
  const reading = data.isOpen ? data : { ...data, asks: none };

  const status = await saveReading({ opening, organizationId, provenance, reading, source });
  revalidateCourseContent(sitePageTags(organizationId));
  return { status };
}
