import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { countPages, toListPage } from "../_utils/list-page";
import { type ListedPerson, countNamedPeople, listPeople } from "../people/_utils/people-page";

export type CompanyJobDetail = {
  applyUrl: string;
  id: string;
  isOpen: boolean;
  place: string | null;
  slug: string;
  team: string | null;
  title: string;
};

/** One of a company's jobs and who is preparing for it, whom only a company that pays reads. */
export async function getCompanyJob({
  jobId,
  organizationId,
  page: askedPage,
}: {
  jobId: string;
  organizationId?: string;
  page?: number;
}): Promise<
  | BrandRefusal
  | {
      job: CompanyJobDetail;
      page: number;
      pages: number;
      people: ListedPerson[];
      preparing: number;
      status: "ready";
      subscribed: boolean;
    }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  if (!isUuid(jobId)) {
    return { status: "notFound" };
  }

  cacheTag(siteTag(reader.organizationId));

  const opening = await prisma.brandOpening.findFirst({
    select: {
      applyUrl: true,
      id: true,
      place: true,
      slug: true,
      status: true,
      team: true,
      title: true,
    },
    where: { id: jobId, organizationId: reader.organizationId },
  });

  if (!opening) {
    return { status: "notFound" };
  }

  const page = toListPage(askedPage);

  const search = {
    openingId: opening.id,
    organizationId: reader.organizationId,
    view: "jobs" as const,
  };

  const [preparing, people] = await Promise.all([
    countNamedPeople(search),
    reader.subscribed ? listPeople({ ...search, page }) : [],
  ]);

  const { status, ...job } = opening;

  return {
    job: { ...job, isOpen: status === "open" },
    page,
    pages: countPages(preparing),
    people,
    preparing,
    status: "ready",
    subscribed: reader.subscribed,
  };
}
