import { type Filter, and, or, related } from "@zoonk/db";
import { getPersonName } from "../../_utils/person-name";

export const PEOPLE_VIEWS = ["everyone", "following", "team", "jobs"] as const;

export type PeopleView = (typeof PEOPLE_VIEWS)[number];

/** They accepted that this company sees who they are and what they learn with it. */
function sharesLearning(organizationId: string): Filter<"BrandPerson"> {
  return (row) => and(row.consentedAt.isNotNull(), row.organizationId.eq(organizationId));
}

/**
 * People who accepted that this company sees their name and email, by learning with it or by
 * following it. Nobody else is ever named. A follower shared only those two: everything about what
 * someone learns is read through `sharedGoals` and `sharedRequests`, which leave followers out.
 */
export function namedPeople({
  openingId,
  organizationId,
  view,
}: {
  /** Only the people preparing for this job; `view` is `jobs`. */
  openingId?: string;
  organizationId: string;
  view: PeopleView;
}): Filter<"BrandPerson"> {
  const isNamed: Filter<"BrandPerson"> = (person, tools) =>
    and(
      person.organizationId.eq(organizationId),
      or(
        sharesLearning(organizationId)(person, tools),
        and(person.followAgreedAt.isNotNull(), person.followedAt.isNotNull()),
      ),
    );

  const views: Record<PeopleView, Filter<"BrandPerson">> = {
    everyone: () => and(),
    following: (person) => person.followedAt.isNotNull(),
    // Being there says what someone learns.
    jobs: (person, tools) =>
      and(
        sharesLearning(organizationId)(person, tools),
        person.user.some((user) =>
          user.goals.some((goal) =>
            and(
              openingId === undefined
                ? goal.brandOpeningId.isNotNull()
                : goal.brandOpeningId.eq(openingId),
              goal.organizationId.eq(organizationId),
            ),
          ),
        ),
      ),
    team: (person) => person.user.some((user) => user.members.some({ organizationId })),
  };

  return (person, tools) => and(isNamed(person, tools), views[view](person, tools));
}

/** The plans someone lets this company see. */
export function sharedGoals(organizationId: string): Filter<"Goal"> {
  return (row) =>
    and(
      row.organizationId.eq(organizationId),
      row.user.some((user) => user.brandPeople.some(sharesLearning(organizationId))),
    );
}

/** What someone asked, for the people who let this company see it. */
export function sharedRequests(organizationId: string): Filter<"OnboardingDraft"> {
  return (row) =>
    and(
      row.organizationId.eq(organizationId),
      row.user.some((user) => user.brandPeople.some(sharesLearning(organizationId))),
    );
}

export const PLAN_NAME_COLUMNS = [
  "brandOpeningId",
  "brandProblemId",
  "onboardingDraftId",
  "title",
] as const;

/** `title` is null for a plan about one person's own case, whose name can come from their file. */
export type PlanName = { title: string | null };

export function toPlanName({
  brandOpeningId,
  brandProblemId,
  onboardingDraftId,
  title,
}: {
  brandOpeningId: string | null;
  brandProblemId: string | null;
  onboardingDraftId: string | null;
  title: string;
}): PlanName {
  const isPersonal = onboardingDraftId !== null && !brandProblemId && !brandOpeningId;
  return { title: isPersonal ? null : title };
}

/** A name and an email are all a follower shared, so their picture and username stay out. */
export function toSharedAccount<
  Account extends { email: string; image?: string | null; name: string; username?: string | null },
>({ consentedAt, user }: { consentedAt: Date | null; user: Account | null }) {
  const account = related(user);
  const { email, image = null, username = null } = account;
  const name = getPersonName(account);

  return consentedAt
    ? { email, image, name, username }
    : { email, image: null, name, username: null };
}
