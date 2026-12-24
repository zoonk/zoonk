import "server-only";
import { createHash } from "node:crypto";
import { type TransactionClient, and, found, listOf, newSource, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { readHtmlText } from "../../library/products/page-tags";
import { decodePage } from "../../library/sources/decode-page";
import { PermanentDocumentError, fetchDocument } from "../../library/sources/fetch-document";
import { sitePageTags } from "../sites/get-site";
import { type JobPosting, MAX_POSTING_TEXT, readJobPosting } from "./_utils/job-posting";
import { MAX_JOBS_PAGE_BYTES, isCompanyJobsAddress } from "./_utils/posting-links";
import {
  createOpening,
  getPostingKey,
  withdrawPostings,
  writeUneditedOpening,
} from "./_utils/posting-rows";

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

type Posting = { language: string; organizationId: string; posting: JobPosting; url: string };

type Page = Omit<Posting, "posting"> & { readState: "owed" | "read"; text: string; title: string };

function saveSource(
  tx: TransactionClient,
  { language, organizationId, readState, text, title, url }: Page,
) {
  const identityKey = getPostingKey({ organizationId, url });
  const contentHash = hash(text);
  const read = { contentHash, extractedText: text, fetchedAt: new Date(), readState, title };

  return tx.orm.public.Source.upsert({
    conflictOn: ["language", "identityKey"],
    create: newSource({ ...read, identityKey, kind: "official", language, url }),
    update: read,
  });
}

/**
 * A page that doesn't say in its own data that it's a job waits for a model to read it. One whose
 * words are the same keeps what was read from them.
 */
async function savePage(page: Omit<Page, "readState">): Promise<"unchanged" | "unread"> {
  const { language, organizationId, text, url } = page;
  const identityKey = getPostingKey({ organizationId, url });

  const count = await prisma.orm.public.Source.where((row) =>
    and(
      row.contentHash.eq(hash(text)),
      row.identityKey.eq(identityKey),
      row.language.eq(language),
      row.readState.isNotNull(),
    ),
  ).updateAndCount({ fetchedAt: new Date() });

  if (count > 0) {
    return "unchanged";
  }

  await saveSource(prisma, { ...page, readState: "owed" });
  return "unread";
}

/**
 * Saves what a posting says now. The company's own edit keeps its words and its closing; the
 * posting's text is still read, since lessons are written from it. Words that changed drop what was
 * read from the old ones.
 */
async function savePosting(input: Posting): Promise<"closed" | "saved" | "unchanged"> {
  const { organizationId, posting, url } = input;

  return prisma.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const opening = await tx.orm.public.BrandOpening.where({
      organizationId,
      postingUrl: url,
    }).first();

    if (posting.isExpired) {
      await withdrawPostings(tx, { organizationId, url });
      return "closed";
    }

    const source = await saveSource(tx, {
      ...input,
      readState: "read",
      text: posting.text,
      title: posting.title,
    });

    if (!opening) {
      await createOpening(tx, { ...input, source });
      return "saved";
    }

    const sourceHash = hash(posting.text);
    const isSame = opening.sourceHash === sourceHash;

    await found(
      tx.orm.public.BrandOpening.where({ id: opening.id }).updateAll({
        sourceHash,
        sourceId: source.id,
        ...(!isSame && { asks: [] }),
      }),
    );

    await writeUneditedOpening(tx, {
      data: { place: posting.place, status: "open", title: posting.title },
      id: opening.id,
    });

    return isSame && opening.status === "open" ? "unchanged" : "saved";
  });
}

export type PostingReading = {
  /** `unread`: its words are saved, and a model says whether it's a job. */
  status: "closed" | "notAJob" | "saved" | "unchanged" | "unread";
};

/** One link of a company's jobs page: saved when it says it's a job, closed when it's gone. */
export async function readPosting({
  organizationId,
  url,
}: {
  organizationId: string;
  url: string;
}): Promise<PostingReading> {
  const site = await prisma.orm.public.BrandSite.where((row) =>
    and(row.claimedAt.isNotNull(), row.organizationId.eq(organizationId), row.removedAt.isNull()),
  )
    .include("organization", (organization) => organization.select("domain"))
    .first();

  const domain = site?.organization?.domain;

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

  // A list's feed or its Markdown copy names real jobs, so read as a page it'd list one twice.
  if (document?.contentType !== "text/html") {
    const count = await prisma.transaction((tx) => withdrawPostings(tx, { organizationId, url }));

    if (count > 0) {
      revalidateCourseContent(sitePageTags(organizationId));
    }

    return { status: count > 0 ? "closed" : "notAJob" };
  }

  const html = decodePage({ bytes: document.bytes, charset: document.charset, isHtml: true });
  const posting = readJobPosting({ html, now: new Date() });
  const address = { language: listOf(site.languages)[0] ?? "en", organizationId, url };

  if (!posting) {
    const text = readHtmlText({ html, limit: MAX_POSTING_TEXT });
    return { status: text ? await savePage({ ...address, text, title: url }) : "notAJob" };
  }

  const status = await savePosting({ ...address, posting });

  if (status !== "unchanged") {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return { status };
}
