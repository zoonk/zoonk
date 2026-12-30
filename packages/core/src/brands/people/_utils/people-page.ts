import { type Filter, db, matching, sql, tables } from "@zoonk/db";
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
  const followers = sql`
    SELECT follow.user_id FROM follows follow LEFT JOIN products product ON product.id = follow.product_id
    WHERE COALESCE(follow.organization_id, product.organization_id) = ${organizationId}::uuid
      AND follow.handover_id IS NULL
  `;

  const [row] = (
    await db.execute<{ people: number }>(sql`
    SELECT count(*)::int AS people FROM (
      SELECT user_id FROM goals WHERE organization_id = ${organizationId}::uuid
      UNION
      ${followers}
      EXCEPT
      SELECT user_id FROM brand_people
      WHERE organization_id = ${organizationId}::uuid
        AND (consented_at IS NOT NULL OR (follow_agreed_at IS NOT NULL AND user_id IN (${followers})))
    ) unnamed
  `)
  ).rows;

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

function foundPeople({ search, ...people }: Search): Filter<"brandPeople"> {
  const contains = { ilike: `%${search}%` };
  const found = search ? { user: { OR: [{ name: contains }, { email: contains }] } } : {};
  return { AND: [namedPeople(people), found] };
}

export function countNamedPeople(search: Search): Promise<number> {
  return db.$count(tables.brandPeople, matching.brandPeople(foundPeople(search)));
}

export async function listPeople({
  openingId,
  organizationId,
  page,
  search,
  seesTeam = true,
  view,
}: Search & { page: number; seesTeam?: boolean }): Promise<ListedPerson[]> {
  const rows = await db.query.brandPeople.findMany({
    limit: LIST_PAGE_SIZE,
    offset: getPageOffset(page),
    orderBy: (row, { asc, sql: order }) => [
      order`${row.consentedAt} desc nulls last`,
      order`${row.followAgreedAt} desc nulls last`,
      asc(row.userId),
    ],
    where: foundPeople({ openingId, organizationId, search, view }),
    with: {
      user: {
        columns: { email: true, image: true, name: true },
        with: {
          goals: {
            ...PLAN_NAME_SELECT,
            limit: 1,
            orderBy: { updatedAt: "desc" },
            where: {
              ...sharedGoals(organizationId),
              ...goalsSeenBy({ seesTeam }),
              ...(openingId && { brandOpeningId: openingId }),
            },
          },
        },
      },
    },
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
