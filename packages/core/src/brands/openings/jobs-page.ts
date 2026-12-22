import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_WEEK } from "@zoonk/utils/date";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { readPageTags } from "../../library/products/page-tags";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { decodePage } from "../../library/sources/decode-page";
import { fetchDocument, toSourceUrl } from "../../library/sources/fetch-document";
import { getBrandEditor } from "../_utils/brand-actor";
import { sitePageTags } from "../sites/get-site";
import { findSubscribedBrands } from "../sites/subscription";
import { MAX_JOBS_PAGE_BYTES, findPostingLinks, isJobBoard } from "./_utils/posting-links";

const MAX_POSTINGS = 60;

/**
 * Where the company lists its jobs: a page of its own website, or its page on a job board, so
 * nobody shows another company's jobs as theirs.
 */
export async function saveJobsPage({
  organizationId,
  url,
}: {
  organizationId?: string;
  url: string | null;
}) {
  const actor = await getBrandEditor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  const id = actor.organizationId;
  const jobsUrl = url === null ? null : toSourceUrl(url);

  const { domain } = await prisma.organization.findUniqueOrThrow({
    select: { domain: true },
    where: { id },
  });

  const isTheirs =
    jobsUrl === null
      ? url === null
      : jobsUrl.startsWith("https:") &&
        (isJobBoard(jobsUrl) || (domain !== null && toRegistrableDomain(jobsUrl) === domain));

  if (!isTheirs) {
    return { status: "invalid" as const };
  }

  await prisma.brandSite.update({
    data: { jobsHash: null, jobsReadAt: null, jobsUrl },
    where: { organizationId: id },
  });

  return { organizationId: id, status: "saved" as const };
}

/** Companies whose jobs page nobody read today. Reading is for companies that pay for their page. */
export async function listDueJobsPages(): Promise<string[]> {
  const due = new Date(Date.now() - MS_PER_DAY);

  const sites = await prisma.brandSite.findMany({
    select: { organizationId: true },
    where: {
      OR: [{ jobsReadAt: null }, { jobsReadAt: { lte: due } }],
      claimedAt: { not: null },
      jobsUrl: { not: null },
      removedAt: null,
    },
  });

  return [...(await findSubscribedBrands(sites.map((site) => site.organizationId)))];
}

/**
 * The postings to read now: every one when the page's list changed, else the ones nobody read for a
 * week. `listed` is null when the page couldn't be read as a list, so nothing is taken for closed.
 */
export async function readJobsPage(
  organizationId: string,
): Promise<{ due: string[]; listed: string[] | null }> {
  const site = await prisma.brandSite.findFirst({
    select: { jobsHash: true, jobsUrl: true },
    where: { claimedAt: { not: null }, organizationId, removedAt: null },
  });

  if (!site?.jobsUrl) {
    return { due: [], listed: null };
  }

  const document = await fetchDocument(site.jobsUrl, { maxBytes: MAX_JOBS_PAGE_BYTES });

  const { links } = readPageTags({
    html: decodePage({ bytes: document.bytes, charset: document.charset, isHtml: true }),
    url: document.url,
  });

  const listed = findPostingLinks({ jobsUrl: document.url, limit: MAX_POSTINGS, links });
  const jobsHash = createHash("sha256").update(listed.toSorted().join("\n")).digest("hex");
  const jobsReadAt = new Date();

  if (listed.length === 0) {
    await prisma.brandSite.update({ data: { jobsReadAt }, where: { organizationId } });
    return { due: [], listed: null };
  }

  const fresh = await prisma.brandOpening.findMany({
    select: { postingUrl: true },
    where: {
      organizationId,
      postingUrl: { in: listed },
      source: { fetchedAt: { gt: new Date(jobsReadAt.getTime() - MS_PER_WEEK) } },
    },
  });

  await prisma.brandSite.update({ data: { jobsHash, jobsReadAt }, where: { organizationId } });

  const known = new Set(jobsHash === site.jobsHash ? fresh.map((row) => row.postingUrl) : []);
  return { due: listed.filter((url) => !known.has(url)), listed };
}

/** A posting the page no longer lists is closed. One added by hand has no posting to miss. */
export async function closeMissingOpenings({
  listed,
  organizationId,
}: {
  listed: readonly string[];
  organizationId: string;
}): Promise<number> {
  if (listed.length === 0) {
    return 0;
  }

  const { count } = await prisma.brandOpening.updateMany({
    data: { status: "closed" },
    where: {
      AND: [{ postingUrl: { not: null } }, { postingUrl: { notIn: [...listed] } }],
      organizationId,
      status: "open",
    },
  });

  if (count > 0) {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return count;
}
