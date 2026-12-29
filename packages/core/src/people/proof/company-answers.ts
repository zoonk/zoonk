import "server-only";
import { type Filter, type TransactionClient, asc, db, eq, matching, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { cacheTag } from "next/cache";
import { type BrandRefusal, getBrandActor } from "../../brands/_utils/brand-actor";
import { toListPage } from "../../brands/_utils/list-page";
import { getPublicBrandWhere } from "../../brands/directory/list-brands";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { brandTeamTag, getCompanyPeopleTag, siteTag } from "../../cache/tags";
import { getRoleDates } from "../_utils/experience";
import { IS_PUBLIC_PERSON, ROLE_COMPANY, linkedTo } from "../_utils/page-rows";
import { isUploadedPicture } from "../_utils/uploaded-picture";
import { worksAt } from "../public/_utils/listed-people";
import { type PersonSummary } from "../public/contract";
import { PEOPLE_PAGE_SIZE, listCompanyPeople } from "../public/list-people";
import { expirePage, owePageNotice } from "../publish/page-notice";
import { findHiddenIds } from "../safety/hidden-people";
import { type ClaimedJob, type ClaimedJobAnswer } from "./contract";

const LIST_LIMIT = 100;

/**
 * Jobs people show at this company on a public page, which its team hasn't confirmed. A hidden one,
 * or one on a private page, is never here: its owner told nobody.
 */
function waitingAt(organizationId: string) {
  return {
    confirmedAt: { isNull: true },
    isShown: true,
    kind: "work",
    ...linkedTo(organizationId),
    user: IS_PUBLIC_PERSON,
  } as const;
}

async function readClaimedJobs({
  hidden,
  organizationId,
}: {
  hidden: ReadonlySet<string>;
  organizationId: string;
}): Promise<ClaimedJob[]> {
  const roles = await db.query.profileRoles.findMany({
    limit: LIST_LIMIT,
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: waitingAt(organizationId),
    with: {
      organization: ROLE_COMPANY,
      user: {
        columns: { image: true, name: true, username: true },
        with: { profile: { columns: { showsPhoto: true } } },
      },
    },
  });

  return roles.flatMap((role) => {
    const { image, name, profile, username } = role.user;

    if (!username || hidden.has(role.userId)) {
      return [];
    }

    return [
      {
        ...getRoleDates(role),
        id: role.id,
        isCurrent: role.isCurrent,
        name,
        photoUrl: profile?.showsPhoto && isUploadedPicture(image, role.userId) ? image : null,
        title: role.title,
        username,
      },
    ];
  });
}

function countPeople(where: Filter<"users">[]): Promise<number> {
  return db.$count(tables.users, matching.users({ AND: [IS_PUBLIC_PERSON, { OR: where }] }));
}

type PeopleAtWork = {
  /** Everyone in either list, once. */
  count: number;
  /** Still to be answered, the oldest first. */
  jobs: ClaimedJob[];
  /** One page of those the company's own page lists. */
  onPage: PersonSummary[];
  page: number;
  pages: number;
};

/** Who works at the company, or worked, by their own public pages. */
export async function listPeopleAtWork({
  organizationId: askedId,
  page: askedPage,
}: { organizationId?: string; page?: number } = {}): Promise<
  BrandRefusal | (PeopleAtWork & { status: "ready" })
> {
  "use cache: private";

  const actor = await getBrandActor({ organizationId: askedId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId, userId } = actor;

  cacheTag(
    brandTeamTag(organizationId),
    siteTag(organizationId),
    getCompanyPeopleTag(organizationId),
  );

  const [hidden, company] = await Promise.all([
    findHiddenIds(userId),
    db.query.organizations.findFirst({
      columns: { id: true, slug: true },
      where: { AND: [{ id: organizationId }, getPublicBrandWhere()] },
      with: { brandSite: { columns: { claimedAt: true } } },
    }),
  ]);

  const page = toListPage(askedPage);
  const listed = company ? { profileRoles: worksAt(company) } : null;
  const waiting = { id: { notIn: [...hidden] }, profileRoles: waitingAt(organizationId) };

  const [jobs, onPage, count, countOnPage] = await Promise.all([
    readClaimedJobs({ hidden, organizationId }),
    company ? listCompanyPeople({ brandSlug: company.slug, page }) : [],
    countPeople(listed ? [listed, waiting] : [waiting]),
    listed ? countPeople([listed]) : 0,
  ]);

  return {
    count,
    jobs,
    onPage,
    page,
    pages: Math.max(1, Math.ceil(countOnPage / PEOPLE_PAGE_SIZE)),
    status: "ready",
  };
}

type RoleRow = NonNullable<Awaited<ReturnType<typeof findWaiting>>>;

function findWaiting(
  client: TransactionClient,
  { id, organizationId }: { id: string; organizationId: string },
) {
  return client.query.profileRoles.findFirst({
    where: { ...waitingAt(organizationId), id },
    with: { organization: ROLE_COMPANY },
  });
}

function toJobKey({ ended, isCurrent, started, title }: Omit<ClaimedJobAnswer, "didIt">): string {
  return JSON.stringify([
    title,
    isCurrent,
    started?.year,
    started?.month ?? null,
    ended?.year,
    ended?.month ?? null,
  ]);
}

/** The team answers what it read, never what the person wrote over it meanwhile. */
function isWhatTheyRead({ answer, role }: { answer: ClaimedJobAnswer; role: RoleRow }): boolean {
  const { isCurrent, title } = role;
  return toJobKey({ ...getRoleDates(role), isCurrent, title }) === toJobKey(answer);
}

/**
 * Yes puts the company's check on that title and those dates. No takes the company off the job, so
 * nobody is asked again; the person's own words stay as they wrote them.
 */
export async function answerClaimedJob({
  answer,
  id,
  organizationId,
}: {
  answer: ClaimedJobAnswer;
  id: string;
  organizationId?: string;
}): Promise<BrandRefusal | { status: "changed" | "done" }> {
  const actor = await getBrandActor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  const waiting = await findWaiting(db, { id, organizationId: actor.organizationId });

  if (!waiting) {
    return { status: "notFound" };
  }

  const { userId } = waiting;

  const answered = await db.transaction(async (tx) => {
    await lockLearner(tx, { userId });
    const role = await findWaiting(tx, { id, organizationId: actor.organizationId });

    if (!role || !isWhatTheyRead({ answer, role })) {
      return false;
    }

    await tx
      .update(tables.profileRoles)
      .set(
        answer.didIt
          ? { confirmedAt: new Date(), confirmedById: actor.userId }
          : {
              emailProvedAt: null,
              lookupKey: null,
              refusedOrganizationIds: [...role.refusedOrganizationIds, actor.organizationId],
            },
      )
      .where(eq(tables.profileRoles.id, id));

    await owePageNotice(tx, { userId });
    return true;
  });

  if (!answered) {
    return { status: "changed" };
  }

  revalidateCacheTags([brandTeamTag(actor.organizationId)]);
  revalidateCourseContent([siteTag(actor.organizationId)]);
  await expirePage({ userId });
  return { status: "done" };
}
