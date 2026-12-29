import { type PublicPerson } from "@zoonk/core/people/public/contract";

export const PERSON_TABS = ["experience", "projects", "skills", "interests"] as const;

export type PersonTab = (typeof PERSON_TABS)[number];

/** Experience first, as people share themselves, and never an empty one: it would say what somebody lacks. */
export function listPersonTabs(person: Pick<PublicPerson, PersonTab>): PersonTab[] {
  return PERSON_TABS.filter((tab) => person[tab].length > 0);
}

/** The first tab is the page itself, so it has no address of its own. */
export function getPersonTabPath({
  tab,
  tabs,
}: {
  tab: PersonTab;
  tabs: readonly PersonTab[];
}): "" | `/${PersonTab}` {
  return tabs[0] === tab ? "" : `/${tab}`;
}
