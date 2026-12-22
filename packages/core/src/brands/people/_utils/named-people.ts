import { type BrandPersonWhereInput } from "@zoonk/db";

export const PEOPLE_VIEWS = ["everyone", "following", "team", "jobs"] as const;

export type PeopleView = (typeof PEOPLE_VIEWS)[number];

/** People who accepted that this company sees their name and email. Nobody else is ever named. */
export function namedPeople({
  organizationId,
  view,
}: {
  organizationId: string;
  view: PeopleView;
}): BrandPersonWhereInput {
  const views: Record<PeopleView, BrandPersonWhereInput> = {
    everyone: {},
    following: { followedAt: { not: null } },
    jobs: { user: { goals: { some: { brandOpeningId: { not: null }, organizationId } } } },
    team: { user: { members: { some: { organizationId } } } },
  };

  return { consentedAt: { not: null }, organizationId, ...views[view] };
}
