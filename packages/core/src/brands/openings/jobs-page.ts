import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_WEEK } from "@zoonk/utils/date";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { readPageTags } from "../../library/products/page-tags";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { decodePage } from "../../library/sources/decode-page";
import { fetchDocument, toSourceUrl } from "../../library/sources/fetch-document";
import { getBrandEditor } from "../_utils/brand-actor";
import { sitePageTags } from "../sites/get-site";
import { findSubscribedBrands } from "../sites/subscription";
import {
  MAX_JOBS_PAGE_BYTES,
  findBoardLinks,
  findPostingLinks,
  isCompanyJobsAddress,
} from "./_utils/posting-links";
import { getPostingKey, withdrawPostings } from "./_utils/posting-rows";

const MAX_BOARDS = 3;
const MAX_POSTINGS = 60;

/**
 * Where the company lists its jobs: a page of the website it proved is its own. A job board counts
 * through that page's links, so nobody shows another company's jobs as theirs. Saving it reads it
 * right away; taking it out closes the jobs it brought, and leaves the ones added by hand.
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
      : jobsUrl.startsWith("https:") && domain !== null && toRegistrableDomain(jobsUrl) === domain;

  if (!isTheirs) {
    return { status: "invalid" as const };
  }

  await prisma.$transaction(async (tx) => {
    if (jobsUrl === null) {
      await withdrawPostings(tx, { organizationId: id, url: { notIn: [] } });
    }

    await tx.brandSite.update({
      data: { jobsHash: null, jobsReadAt: null, jobsUrl },
      where: { organizationId: id },
    });

    await oweFollowUps({
      db: tx,
      followUps:
        jobsUrl === null ? [] : [{ input: { organizationId: id }, kind: "readJobsPage" as const }],
      userId: actor.userId,
    });
  });

  revalidateCourseContent(sitePageTags(id));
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

/** The links of a page the company sends people to, followed only to its website or a job board. */
async function readLinks({ domain, url }: { domain: string; url: string }) {
  const document = await fetchDocument(url, {
    allowRedirect: (target) => isCompanyJobsAddress({ domain, url: target.toString() }),
    maxBytes: MAX_JOBS_PAGE_BYTES,
  });

  const { links } = readPageTags({
    html: decodePage({ bytes: document.bytes, charset: document.charset, isHtml: true }),
    url: document.url,
  });

  return { links, url: document.url };
}

/** The jobs on the company's page, or on the boards it links to when it lists none itself. */
async function listPostings({ domain, jobsUrl }: { domain: string; jobsUrl: string }) {
  const page = await readLinks({ domain, url: jobsUrl });

  const own = findPostingLinks({ jobsUrl: page.url, limit: MAX_POSTINGS, links: page.links });

  if (own.length > 0) {
    return own;
  }

  const boards = await Promise.all(
    findBoardLinks({ limit: MAX_BOARDS, links: page.links }).map((url) =>
      readLinks({ domain, url }),
    ),
  );

  return boards
    .flatMap(({ links, url }) => findPostingLinks({ jobsUrl: url, limit: MAX_POSTINGS, links }))
    .slice(0, MAX_POSTINGS);
}

/**
 * The postings to read now: every one when the page's list changed, else the ones nobody read for a
 * week. `listed` is null when the page couldn't be read as a list, so nothing is taken for closed.
 */
export async function readJobsPage(
  organizationId: string,
): Promise<{ due: string[]; listed: string[] | null }> {
  const site = await prisma.brandSite.findFirst({
    include: { organization: { select: { domain: true } } },
    where: { claimedAt: { not: null }, organizationId, removedAt: null },
  });

  const domain = site?.organization.domain;

  if (!site?.jobsUrl || !domain) {
    return { due: [], listed: null };
  }

  const listed = await listPostings({ domain, jobsUrl: site.jobsUrl });
  const jobsHash = createHash("sha256").update(listed.toSorted().join("\n")).digest("hex");
  const jobsReadAt = new Date();

  if (listed.length === 0) {
    await prisma.brandSite.update({ data: { jobsReadAt }, where: { organizationId } });
    return { due: [], listed: null };
  }

  const fresh = await prisma.source.findMany({
    select: { url: true },
    where: {
      fetchedAt: { gt: new Date(jobsReadAt.getTime() - MS_PER_WEEK) },
      identityKey: { in: listed.map((url) => getPostingKey({ organizationId, url })) },
    },
  });

  await prisma.brandSite.update({ data: { jobsHash, jobsReadAt }, where: { organizationId } });

  const known = new Set(jobsHash === site.jobsHash ? fresh.map((row) => row.url) : []);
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

  const count = await prisma.$transaction((tx) =>
    withdrawPostings(tx, { organizationId, url: { notIn: [...listed] } }),
  );

  if (count > 0) {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return count;
}
