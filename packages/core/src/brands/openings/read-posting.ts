import "server-only";
import { createHash } from "node:crypto";
import { type TransactionClient, prisma } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { decodePage } from "../../library/sources/decode-page";
import { PermanentDocumentError, fetchDocument } from "../../library/sources/fetch-document";
import { sitePageTags } from "../sites/get-site";
import { type JobPosting, readJobPosting } from "./_utils/job-posting";
import { MAX_JOBS_PAGE_BYTES, isCompanyJobsAddress } from "./_utils/posting-links";

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

type Posting = { language: string; organizationId: string; posting: JobPosting; url: string };

function saveSource(tx: TransactionClient, { language, organizationId, posting, url }: Posting) {
  const identityKey = `brand-opening:${organizationId}:${hash(url)}`;

  const read = {
    contentHash: hash(posting.text),
    extractedText: posting.text,
    fetchedAt: new Date(),
    readState: "read" as const,
    title: posting.title,
  };

  return tx.source.upsert({
    create: { ...read, identityKey, kind: "official", language, url },
    update: read,
    where: { languageIdentity: { identityKey, language } },
  });
}

async function createOpening(
  tx: TransactionClient,
  { organizationId, posting, sourceId, url }: Posting & { sourceId: string },
) {
  const taken = await tx.brandOpening.findMany({
    select: { slug: true },
    where: { organizationId },
  });

  await tx.brandOpening.create({
    data: {
      applyUrl: url,
      organizationId,
      place: posting.place,
      postingUrl: url,
      slug: pickAvailableSlug({
        base: toSlug(posting.title) || "job",
        taken: taken.map((opening) => opening.slug),
      }),
      sourceHash: hash(posting.text),
      sourceId,
      title: posting.title,
    },
  });
}

/**
 * Saves what a posting says now. The company's own edit keeps its words and its closing; the
 * posting's text is still read, since lessons are written from it. Words that changed drop what was
 * read from the old ones.
 */
async function savePosting(input: Posting): Promise<"closed" | "saved" | "unchanged"> {
  const { organizationId, posting, url } = input;

  return prisma.$transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const opening = await tx.brandOpening.findFirst({ where: { organizationId, postingUrl: url } });

    if (posting.isExpired) {
      if (opening?.status === "open") {
        await tx.brandOpening.update({ data: { status: "closed" }, where: { id: opening.id } });
      }

      return "closed";
    }

    const source = await saveSource(tx, input);

    if (!opening) {
      await createOpening(tx, { ...input, sourceId: source.id });
      return "saved";
    }

    const sourceHash = hash(posting.text);
    const isSame = opening.sourceHash === sourceHash;

    await tx.brandOpening.update({
      data: {
        sourceHash,
        sourceId: source.id,
        ...(!isSame && { asks: [] }),
        ...(!opening.editedAt && {
          place: posting.place,
          status: "open" as const,
          title: posting.title,
        }),
      },
      where: { id: opening.id },
    });

    return isSame && opening.status === "open" ? "unchanged" : "saved";
  });
}

export type PostingReading = { status: "closed" | "notAJob" | "saved" | "unchanged" };

/** One link of a company's jobs page: saved when its page says it's a job, closed when it's gone. */
export async function readPosting({
  organizationId,
  url,
}: {
  organizationId: string;
  url: string;
}): Promise<PostingReading> {
  const site = await prisma.brandSite.findFirst({
    include: { organization: { select: { domain: true } } },
    where: { claimedAt: { not: null }, organizationId, removedAt: null },
  });

  const domain = site?.organization.domain;

  if (!site || !domain) {
    return { status: "notAJob" };
  }

  const document = await fetchDocument(url, {
    allowRedirect: (target) => isCompanyJobsAddress({ domain, url: target.toString() }),
    maxBytes: MAX_JOBS_PAGE_BYTES,
  }).catch((error: unknown) => {
    if (error instanceof PermanentDocumentError) {
      return null;
    }

    throw error;
  });

  if (!document) {
    const { count } = await prisma.brandOpening.updateMany({
      data: { status: "closed" },
      where: { organizationId, postingUrl: url, status: "open" },
    });

    if (count > 0) {
      revalidateCourseContent(sitePageTags(organizationId));
    }

    return { status: count > 0 ? "closed" : "notAJob" };
  }

  const posting = readJobPosting({
    html: decodePage({ bytes: document.bytes, charset: document.charset, isHtml: true }),
    now: new Date(),
  });

  if (!posting) {
    return { status: "notAJob" };
  }

  const status = await savePosting({
    language: site.languages[0] ?? "en",
    organizationId,
    posting,
    url,
  });

  if (status !== "unchanged") {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return { status };
}
