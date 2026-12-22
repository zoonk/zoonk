import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { LIST_PAGE_SIZE, countPages, getPageOffset, toListPage } from "../_utils/list-page";
import { type BrandRole } from "../team/roles";
import { countPreparing } from "./_utils/count-preparing";
import { type JobsPageState, toJobsPageState } from "./_utils/jobs-page-state";

export type { JobsPageState } from "./_utils/jobs-page-state";

export type CompanyJob = {
  id: string;
  isOpen: boolean;
  place: string | null;
  preparing: number;
  title: string;
};

export type CompanyJobs = {
  /** The website the company proved is its own, which its jobs page must be on. */
  domain: string | null;
  jobs: CompanyJob[];
  jobsPage: { state: JobsPageState; url: string } | null;
  page: number;
  pages: number;
  /** The company pays for everyone who prepares for its jobs. */
  paysJobPrep: boolean;
  role: BrandRole;
  siteId: string;
  subscribed: boolean;
};

/** A company's jobs as its team keeps them: the open ones first, those most people prepare for on top. */
export async function listCompanyJobs({
  organizationId,
  page: askedPage,
}: { organizationId?: string; page?: number } = {}): Promise<
  BrandRefusal | (CompanyJobs & { status: "ready" })
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  cacheTag(siteTag(reader.organizationId));

  const [{ brandSite, domain }, openings, preparing, now] = await Promise.all([
    prisma.organization.findUniqueOrThrow({
      include: { brandSite: true },
      where: { id: reader.organizationId },
    }),
    prisma.brandOpening.findMany({
      orderBy: [{ title: "asc" }, { id: "asc" }],
      select: { id: true, place: true, postingUrl: true, status: true, title: true },
      where: { organizationId: reader.organizationId },
    }),
    countPreparing(reader.organizationId),
    getRequestInstant(),
  ]);

  if (!brandSite) {
    return { status: "notFound" };
  }

  const jobs = openings
    .map(({ id, place, status, title }) => ({
      id,
      isOpen: status === "open",
      place,
      preparing: preparing.get(id) ?? 0,
      title,
    }))
    .toSorted(
      (left, right) =>
        Number(right.isOpen) - Number(left.isOpen) || right.preparing - left.preparing,
    );

  const page = toListPage(askedPage);
  const start = getPageOffset(page);

  return {
    domain,
    jobs: jobs.slice(start, start + LIST_PAGE_SIZE),
    jobsPage: brandSite.jobsUrl
      ? {
          state: toJobsPageState({
            hasJobs: openings.some(({ postingUrl, status }) => postingUrl && status === "open"),
            now,
            site: brandSite,
          }),
          url: brandSite.jobsUrl,
        }
      : null,
    page,
    pages: countPages(jobs.length),
    paysJobPrep: brandSite.paysJobPrep,
    role: reader.role,
    siteId: brandSite.id,
    status: "ready",
    subscribed: reader.subscribed,
  };
}
