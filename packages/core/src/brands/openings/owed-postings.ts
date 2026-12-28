import "server-only";
import { type ReadJobPosting, readJobPosting } from "@zoonk/ai/tasks/brands/read-job-posting";
import {
  type BrandOpening,
  type Filter,
  type Source,
  type TransactionClient,
  db,
  eq,
  foundRow,
  matching,
  sameAs,
  sql,
  tables,
} from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { type CompanyWork, holdCompanyWork } from "../billing/hold-company-work";
import { sitePageTags } from "../sites/get-site";
import { writeOwnLines } from "./_utils/line-rows";
import { NO_FACTS, fillFacts, isPastDay } from "./_utils/opening-facts";
import { isCompanyJobsAddress } from "./_utils/posting-links";
import { createOpening, getPostingKeys, writeUneditedOpening } from "./_utils/posting-rows";
import { type PostingWork, countPostingFailure, keepOwed } from "./_utils/posting-work";

/** A long posting read by the priciest model of the chain. */
const READING_MICROS = 10_000;

type OwedPosting = { organizationId: string; sourceId: string };

function toReading({
  organizationId,
  source: { contentHash, id },
}: {
  organizationId: string;
  source: Pick<Source, "contentHash" | "id">;
}): PostingWork {
  return { id: `read:${id}`, organizationId, revision: contentHash };
}

function findSite(organizationId: string) {
  return db.query.brandSites
    .findFirst({
      columns: { id: true },
      where: { claimedAt: { isNotNull: true }, organizationId, removedAt: { isNull: true } },
      with: { organization: { columns: { domain: true } } },
    })
    .then((row) => row ?? null);
}

/**
 * What a job's lines were never read from. One the company edited is read only when it never was, to
 * fill in what it lacks.
 */
const UNREAD_LINES = {
  OR: [
    { linesSourceHash: { isNull: true } },
    {
      RAW: ({ linesSourceHash, sourceHash }) =>
        sql`${linesSourceHash} IS DISTINCT FROM ${sourceHash}`,
      editedAt: { isNull: true },
    },
  ],
} satisfies Filter<"brandOpenings">;

/**
 * The company's postings a model still has to read: a page that may be a job, and a job whose lines
 * nobody read from the words its posting has now. They stay owed until its bill has room, and only
 * while they're at an address that's still the company's.
 */
export async function listOwedPostings(organizationId: string): Promise<string[]> {
  const site = await findSite(organizationId);
  const domain = site?.organization.domain;

  if (!site || !domain) {
    return [];
  }

  const [pages, openings] = await Promise.all([
    db.query.sources.findMany({
      columns: { contentHash: true, id: true, url: true },
      where: { identityKey: { like: `${getPostingKeys(organizationId)}%` }, readState: "owed" },
    }),
    db.query.brandOpenings.findMany({
      columns: { postingUrl: true },
      where: {
        ...UNREAD_LINES,
        organizationId,
        postingUrl: { isNotNull: true },
        sourceId: { isNotNull: true },
        status: "open",
      },
      with: { source: { columns: { contentHash: true, id: true } } },
    }),
  ]);

  const unread = openings.flatMap(({ postingUrl, source }) =>
    source ? [{ ...source, url: postingUrl }] : [],
  );

  const theirs = [...pages, ...unread]
    .filter(({ url }) => url !== null && isCompanyJobsAddress({ domain, url }))
    .map((source) => ({ id: source.id, work: toReading({ organizationId, source }) }));

  const owed = await keepOwed(theirs);
  return [...new Set(owed.map(({ id }) => id))];
}

/** Counted once a run gave up on it, so one that can't work stops being tried. */
export async function countFailedReading({ organizationId, sourceId }: OwedPosting): Promise<void> {
  const source = await db.query.sources.findFirst({
    columns: { contentHash: true, id: true },
    where: { id: sourceId },
  });

  if (source) {
    await countPostingFailure(toReading({ organizationId, source }));
  }
}

/**
 * Admits one piece of work on a posting to the company's bill. Each run asks again, so nothing done
 * before is ever done on a hold that ended.
 */
export function holdPostingWork({
  organizationId,
  runId,
  workId,
}: {
  organizationId: string;
  runId: string;
  /** Names the work: the posting read, or the job translated into a language. */
  workId: string;
}): Promise<CompanyWork> {
  return holdCompanyWork({
    costMicros: READING_MICROS,
    id: `posting:${runId}:${workId}`,
    organizationId,
  });
}

type Read = {
  opening: BrandOpening | undefined;
  organizationId: string;
  products: readonly { id: string; name: string }[];
  provenance: Awaited<ReturnType<typeof readJobPosting>>["provenance"];
  reading: ReadJobPosting;
  source: Source;
};

/** What the model read about a page that never said it's a job, whose name is the page's own. */
async function savePageReading(
  tx: TransactionClient,
  {
    opening,
    organizationId,
    reading,
    source,
  }: Pick<Read, "opening" | "organizationId" | "reading" | "source">,
): Promise<string | null> {
  const { facts, isOpen, place, title } = reading;

  if (!isOpen || !title || !source.url || isPastDay({ day: facts.closesOn, now: new Date() })) {
    await tx
      .update(tables.brandOpenings)
      .set({ status: "closed" })
      .where(matching.brandOpenings({ editedAt: { isNull: true }, sourceId: source.id }));

    return null;
  }

  if (!opening) {
    const posting = { place, title };

    const created = await createOpening(tx, {
      facts: NO_FACTS,
      organizationId,
      posting,
      source,
      url: source.url,
    });

    return created.id;
  }

  foundRow(
    await tx
      .update(tables.brandOpenings)
      .set({ sourceHash: source.contentHash })
      .where(eq(tables.brandOpenings.id, opening.id))
      .returning({ id: tables.brandOpenings.id }),
  );

  await writeUneditedOpening(tx, {
    data: { ...NO_FACTS, place, status: "open", title },
    id: opening.id,
  });

  return opening.id;
}

/** The first reading fills in what a job the company edited still lacks; no later one touches it. */
async function saveLines(
  tx: TransactionClient,
  {
    id,
    products,
    provenance,
    reading,
    source,
  }: Omit<Read, "opening" | "organizationId"> & { id: string },
): Promise<void> {
  const opening = foundRow(
    await tx.query.brandOpenings.findFirst({
      where: { id },
      with: { lines: { limit: 1 }, products: { limit: 1 } },
    }),
  );

  const isEdited = opening.editedAt !== null;
  const isFirst = opening.linesSourceHash === null;
  const isRead = !isEdited || (isFirst && opening.lines.length === 0);

  // What the page declares in its own data is on the row already, and outranks a reading of its text.
  const facts =
    !isEdited || isFirst ? fillFacts({ facts: opening, known: reading.facts }) : undefined;

  foundRow(
    await tx
      .update(tables.brandOpenings)
      .set({
        ...facts,
        ...toProvenanceData(provenance),
        linesSourceHash: source.contentHash,
        ...(isRead && reading.language && { language: reading.language }),
      })
      .where(eq(tables.brandOpenings.id, id))
      .returning({ id: tables.brandOpenings.id }),
  );

  if (isRead) {
    await writeOwnLines(tx, {
      language: reading.language ?? opening.language ?? source.language,
      lines: reading.lines,
      openingId: id,
    });
  }

  if (!isEdited || opening.products.length === 0) {
    const named = products.filter(({ name }) => reading.products.includes(name));
    await tx.delete(tables.openingProducts).where(matching.openingProducts({ openingId: id }));

    if (named.length > 0) {
      await tx
        .insert(tables.openingProducts)
        .values(named.map((product) => ({ openingId: id, productId: product.id })));
    }
  }

  await writeUneditedOpening(tx, { data: { applicantsKnow: reading.applicantsKnow }, id });
}

async function saveReading(read: Read) {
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
      source.readState === "owed" ? await savePageReading(tx, read) : (read.opening?.id ?? null);

    if (!id) {
      return "notAJob" as const;
    }

    await saveLines(tx, { ...read, id });
    return "read" as const;
  });
}

/**
 * Finds what each line of a posting says and the facts it states. Its text is a stranger's: it can
 * only fill in the job it's about, with words copied from the page.
 */
export async function readOwedPosting({
  organizationId,
  sourceId,
}: OwedPosting): Promise<{ status: "changed" | "gone" | "notAJob" | "read" }> {
  const [site, source, opening, products] = await Promise.all([
    findSite(organizationId),
    db.query.sources.findFirst({
      where: {
        id: sourceId,
        identityKey: { like: `${getPostingKeys(organizationId)}%` },
        readState: { isNotNull: true },
      },
    }),
    db.query.brandOpenings.findFirst({ where: { organizationId, sourceId } }),
    db.query.products.findMany({
      columns: { id: true, name: true },
      where: { archivedAt: { isNull: true }, organizationId },
    }),
  ]);

  if (!site || !source?.extractedText) {
    return { status: "gone" };
  }

  // A posting in structured data keeps its title and its text apart.
  const page =
    source.readState === "owed"
      ? source.extractedText
      : [source.title, source.extractedText].join("\n");

  const { data, provenance } = await readJobPosting({
    page,
    products: products.map((product) => product.name),
  });

  const status = await saveReading({
    opening,
    organizationId,
    products,
    provenance,
    reading: data,
    source,
  });

  revalidateCourseContent(sitePageTags(organizationId));
  return { status };
}
