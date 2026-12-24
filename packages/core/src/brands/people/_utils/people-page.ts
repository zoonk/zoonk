import { type Filter, and, countRows, likePattern, or, prisma, queryRows, sql } from "@zoonk/db";
import { LIST_PAGE_SIZE, getPageOffset } from "../../_utils/list-page";
import { goalsSeenBy } from "../../_utils/team-only";
import { countFinishedLessons } from "./finished-lessons";
import {
  PEOPLE_VIEWS,
  PLAN_NAME_COLUMNS,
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
  const [row] = await queryRows(
    sql`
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
  `,
    { people: "pg/int4@1" },
  );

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

function foundPeople({ search, ...people }: Search): Filter<"BrandPerson"> {
  const isNamed = namedPeople(people);

  if (!search) {
    return isNamed;
  }

  const contains = likePattern.contains(search);

  return (person, tools) =>
    and(
      isNamed(person, tools),
      person.user.some((user) => or(user.name.ilike(contains), user.email.ilike(contains))),
    );
}

export function countNamedPeople(search: Search): Promise<number> {
  return countRows(prisma.orm.public.BrandPerson.where(foundPeople(search)));
}

export async function listPeople({
  openingId,
  organizationId,
  page,
  search,
  seesTeam = true,
  view,
}: Search & { page: number; seesTeam?: boolean }): Promise<ListedPerson[]> {
  const rows = await prisma.orm.public.BrandPerson.where(
    foundPeople({ openingId, organizationId, search, view }),
  )
    .include("user", (user) =>
      user.select("email", "image", "name").include("goals", (goals) =>
        goals
          .where(sharedGoals(organizationId))
          .where(goalsSeenBy({ seesTeam }))
          .with((plans) => openingId !== undefined && plans.where({ brandOpeningId: openingId }))
          .orderBy((goal) => goal.updatedAt.desc())
          .limit(1)
          .select(...PLAN_NAME_COLUMNS),
      ),
    )
    .orderBy([
      (person) => person.consentedAt.desc({ nulls: "last" }),
      (person) => person.followAgreedAt.desc({ nulls: "last" }),
      (person) => person.userId.asc(),
    ])
    .offset(getPageOffset(page))
    .limit(LIST_PAGE_SIZE)
    .all();

  const lessons = await countFinishedLessons({
    openingId,
    organizationId,
    seesTeam,
    userIds: rows.map((row) => row.userId),
  });

  return rows.map(({ consentedAt, user, userId }) => {
    const { email, image, name } = toSharedAccount({ consentedAt, user });
    const [goal] = user?.goals ?? [];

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
