import { type Filter } from "@zoonk/db";
import { getPersonName } from "../../_utils/person-name";
import { followsOf } from "../../following/_utils/follows-of";

export const PEOPLE_VIEWS = ["everyone", "following", "team", "jobs"] as const;

export type PeopleView = (typeof PEOPLE_VIEWS)[number];

/** They accepted that this company sees who they are and what they learn with it. */
export function sharesLearning(organizationId: string): Filter<"brandPeople"> {
  return { consentedAt: { isNotNull: true }, organizationId };
}

/**
 * People who accepted that this company sees their name and email, by learning with it or by
 * following it or a product of its. Nobody else is ever named. A follower shared only those two: everything about what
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
}): Filter<"brandPeople"> {
  const isFollowing = { user: { follows: followsOf(organizationId) } };

  const isNamed = {
    OR: [sharesLearning(organizationId), { followAgreedAt: { isNotNull: true }, ...isFollowing }],
    organizationId,
  } satisfies Filter<"brandPeople">;

  const views: Record<PeopleView, Filter<"brandPeople">> = {
    everyone: {},
    following: isFollowing,
    // Being there says what someone learns.
    jobs: {
      ...sharesLearning(organizationId),
      user: { goals: { brandOpeningId: openingId ?? { isNotNull: true }, organizationId } },
    },
    team: { user: { members: { organizationId } } },
  };

  return { AND: [isNamed, views[view]] };
}

/** The plans someone lets this company see. */
export function sharedGoals(organizationId: string): Filter<"goals"> {
  return { organizationId, user: { brandPeople: sharesLearning(organizationId) } };
}

/** What someone asked, for the people who let this company see it. */
export function sharedRequests(organizationId: string): Filter<"onboardingDrafts"> {
  return { organizationId, user: { brandPeople: sharesLearning(organizationId) } };
}

export const PLAN_NAME_SELECT = {
  columns: { brandOpeningId: true, brandProblemId: true, onboardingDraftId: true, title: true },
} as const;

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
>({ consentedAt, user }: { consentedAt: Date | null; user: Account }) {
  const { email, image = null, username = null } = user;
  const name = getPersonName(user);

  return consentedAt
    ? { email, image, name, username }
    : { email, image: null, name, username: null };
}
