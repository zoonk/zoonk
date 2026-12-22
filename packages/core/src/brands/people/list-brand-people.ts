import "server-only";
import { prisma } from "@zoonk/db";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { LIST_PAGE_SIZE, countPages, getPageOffset, toListPage } from "../_utils/list-page";
import { countRecentLearners } from "../numbers/_utils/weekly-learners";
import { type AskedProblem, askedProblems } from "../problems/_utils/asked-problems";
import { countFinishedLessons } from "./_utils/finished-lessons";
import { PEOPLE_VIEWS, type PeopleView, namedPeople } from "./_utils/named-people";

export { PEOPLE_VIEWS, type PeopleView } from "./_utils/named-people";

/** What a company that doesn't subscribe reads about one need. */
export type NeededHelp = Pick<AskedProblem, "id" | "people" | "title">;

const COUNTED_PROBLEMS = 5;

export type ListedPerson = {
  email: string;
  id: string;
  image: string | null;
  /** What they're learning now. */
  learning: string | null;
  lessons: number;
  name: string;
};

export type PeopleList = {
  counts: Record<PeopleView, number>;
  page: number;
  pages: number;
  people: ListedPerson[];
  /** People who learn or follow but never accepted what the company sees, guests included. */
  unnamed: number;
  view: PeopleView;
};

async function countUnnamed(organizationId: string): Promise<number> {
  const [row] = await prisma.$queryRaw<{ people: number }[]>`
    SELECT count(*)::int AS people FROM (
      SELECT user_id FROM goals WHERE organization_id = ${organizationId}::uuid
      UNION
      SELECT user_id FROM brand_people
      WHERE organization_id = ${organizationId}::uuid AND followed_at IS NOT NULL
      EXCEPT
      SELECT user_id FROM brand_people
      WHERE organization_id = ${organizationId}::uuid AND consented_at IS NOT NULL
    ) unnamed
  `;

  return row?.people ?? 0;
}

async function countViews(organizationId: string): Promise<Record<PeopleView, number>> {
  const [everyone, following, team, jobs] = await Promise.all(
    PEOPLE_VIEWS.map((view) =>
      prisma.brandPerson.count({ where: namedPeople({ organizationId, view }) }),
    ),
  );

  return { everyone: everyone ?? 0, following: following ?? 0, jobs: jobs ?? 0, team: team ?? 0 };
}

async function listPeople({
  organizationId,
  page,
  view,
}: {
  organizationId: string;
  page: number;
  view: PeopleView;
}): Promise<ListedPerson[]> {
  const rows = await prisma.brandPerson.findMany({
    include: {
      user: {
        select: {
          email: true,
          goals: {
            orderBy: { updatedAt: "desc" },
            select: { displayName: true },
            take: 1,
            where: { organizationId },
          },
          image: true,
          name: true,
        },
      },
    },
    orderBy: [{ consentedAt: "desc" }, { userId: "asc" }],
    skip: getPageOffset(page),
    take: LIST_PAGE_SIZE,
    where: namedPeople({ organizationId, view }),
  });

  const lessons = await countFinishedLessons({
    organizationId,
    userIds: rows.map((row) => row.userId),
  });

  return rows.map(({ user, userId }) => ({
    email: user.email,
    id: userId,
    image: user.image,
    learning: user.goals[0]?.displayName ?? null,
    lessons: lessons.get(userId) ?? 0,
    name: user.name,
  }));
}

/**
 * Who learns with the company and follows it, the newest first. A company that doesn't subscribe
 * gets how many there are and what they need help with, never who they are.
 */
export async function listBrandPeople({
  organizationId,
  page: askedPage,
  view = "everyone",
}: { organizationId?: string; page?: number; view?: PeopleView } = {}): Promise<
  | BrandRefusal
  | (PeopleList & { status: "ready" })
  | {
      /** In the last seven days. */
      recentLearners: number;
      problems: NeededHelp[];
      status: "counted";
    }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const company = { organizationId: reader.organizationId };

  if (!reader.subscribed) {
    const now = await getRequestInstant();

    const [recentLearners, problems] = await Promise.all([
      countRecentLearners({ ...company, now }),
      prisma.$queryRaw<NeededHelp[]>`
        SELECT id, people, title FROM (${askedProblems(company.organizationId)}) asked
        WHERE people > 0
        ORDER BY people DESC, id
        LIMIT ${COUNTED_PROBLEMS}
      `,
    ]);

    return { problems, recentLearners, status: "counted" };
  }

  const page = toListPage(askedPage);

  const [counts, people, unnamed] = await Promise.all([
    countViews(company.organizationId),
    listPeople({ ...company, page, view }),
    countUnnamed(company.organizationId),
  ]);

  return { counts, page, pages: countPages(counts[view]), people, status: "ready", unnamed, view };
}
