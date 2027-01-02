/** What a person's page opens, each its own page. */
const PERSON_PARTS = [
  "ai",
  "can",
  "class",
  "contacts",
  "days",
  "details",
  "family",
  "health",
  "jobs",
  "notes",
  "records",
  "twin",
  "work",
] as const;

export type PersonPart = (typeof PERSON_PARTS)[number];

export const isPersonPart = (part: string): part is PersonPart =>
  PERSON_PARTS.some((one) => one === part);

/** `ask` opens the page with its question already asked, such as which class to move to. */
export function getPersonPartPath({
  ask,
  part,
  personId,
}: {
  ask?: string;
  part: PersonPart;
  personId: string;
}) {
  return ask
    ? (`/people/${personId}/${part}?ask=${ask}` as const)
    : (`/people/${personId}/${part}` as const);
}
