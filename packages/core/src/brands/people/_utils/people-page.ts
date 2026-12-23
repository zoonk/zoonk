import { type BrandPersonWhereInput, prisma } from "@zoonk/db";
import { LIST_PAGE_SIZE, getPageOffset } from "../../_utils/list-page";
import { goalsSeenBy } from "../../_utils/team-only";
import { countFinishedLessons } from "./finished-lessons";
import {
  PEOPLE_VIEWS,
  PLAN_NAME_SELECT,
  type PeopleView,
  type PlanName,
  namedPeople,
  sharedGoals,
  toPlanName,
  toSharedAccount,
} from "./named-people";

export type ListedPerson = {
  email: string;
  id: string;
  image: string | null;
  /** What they're learning now. */
  learning: PlanName | null;
  lessons: number;
  name: string;
};

export async function countUnnamed(organizationId: string): Promise<number> {
  const [row] = await prisma.$queryRaw<{ people: number }[]>`
    SELECT count(*)::int AS people FROM (
      SELECT user_id FROM goals WHERE organization_id = ${organizationId}::uuid
      UNION
      SELECT user_id FROM brand_people
      WHERE organization_id = ${organizationId}::uuid AND followed_at IS NOT NULL
      EXCEPT
      SELECT user_id FROM brand_people
      WHERE organization_id = ${organizationId}::uuid
        AND (consented_at IS NOT NULL OR (follow_agreed_at IS NOT NULL AND followed_at IS NOT NULL))
    ) unnamed
  `;

  return row?.people ?? 0;
}

export async function countViews(organizationId: string): Promise<Record<PeopleView, number>> {
  const [everyone, following, team, jobs] = await Promise.all(
    PEOPLE_VIEWS.map((view) => countNamedPeople({ organizationId, view })),
  );

  return { everyone: everyone ?? 0, following: following ?? 0, jobs: jobs ?? 0, team: team ?? 0 };
}

type Search = {
  openingId?: string;
  organizationId: string;
  /** Part of a name or an email. */
  search?: string;
  view: PeopleView;
};

function foundPeople({ search, ...people }: Search): BrandPersonWhereInput {
  const contains = { contains: search, mode: "insensitive" as const };
  const found = search ? { user: { OR: [{ name: contains }, { email: contains }] } } : {};
  return { AND: [namedPeople(people), found] };
}

export function countNamedPeople(search: Search): Promise<number> {
  return prisma.brandPerson.count({ where: foundPeople(search) });
}

export async function listPeople({
  openingId,
  organizationId,
  page,
  search,
  seesTeam = true,
  view,
}: Search & { page: number; seesTeam?: boolean }): Promise<ListedPerson[]> {
  const rows = await prisma.brandPerson.findMany({
    include: {
      user: {
        select: {
          email: true,
          goals: {
            orderBy: { updatedAt: "desc" },
            select: PLAN_NAME_SELECT,
            take: 1,
            where: {
              ...sharedGoals(organizationId),
              ...goalsSeenBy({ seesTeam }),
              brandOpeningId: openingId,
            },
          },
          image: true,
          name: true,
        },
      },
    },
    orderBy: [
      { consentedAt: { nulls: "last", sort: "desc" } },
      { followAgreedAt: { nulls: "last", sort: "desc" } },
      { userId: "asc" },
    ],
    skip: getPageOffset(page),
    take: LIST_PAGE_SIZE,
    where: foundPeople({ openingId, organizationId, search, view }),
  });

  const lessons = await countFinishedLessons({
    openingId,
    organizationId,
    seesTeam,
    userIds: rows.map((row) => row.userId),
  });

  return rows.map(({ consentedAt, user, userId }) => {
    const { email, image, name } = toSharedAccount({ consentedAt, user });
    const [goal] = user.goals;

    return {
      email,
      id: userId,
      image,
      learning: goal ? toPlanName(goal) : null,
      lessons: lessons.get(userId) ?? 0,
      name,
    };
  });
}
