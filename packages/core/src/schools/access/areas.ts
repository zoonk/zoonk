/**
 * What a role may see or change. A private one is never cached and every opening of it is in the history.
 * One with a second step asks for a passkey or a code every twelve hours.
 */
type AreaRules = { isPrivate?: true; secondStep?: "always" | "change" };

export const SCHOOL_AREAS = {
  /**
   * A student who asked for a person. No role gives it, not even the principal's: only the people the school
   * named to answer have it.
   */
  asks: { isPrivate: true },
  attendance: {},
  /** A student the team should talk about. */
  care: { isPrivate: true },
  classes: {},
  /** Families, phones and addresses. */
  contacts: {},
  /** Which adult may see, pick up and hear about a child. */
  custody: { isPrivate: true, secondStep: "always" },
  exports: { secondStep: "always" },
  health: { isPrivate: true, secondStep: "always" },
  history: {},
  /** How students get in: a class's code, their cards and their pictures. */
  keys: {},
  /** What a student does in a lesson, and what they know. */
  learning: {},
  marks: {},
  messages: {},
  money: { secondStep: "change" },
  notes: {},
  people: {},
  /** Changing it is taking the numbers out. */
  results: { secondStep: "change" },
  roles: { secondStep: "change" },
  /** A test many classes take at once, a town's or a school's own. */
  rounds: {},
  /** Which schools a town has: the ones it adds, asks for, invites a principal to and lets go of. */
  schools: { secondStep: "change" },
  settings: {},
  /** Plans and the class diary. */
  teaching: {},
  /** Given work, tests and writing. */
  work: {},
} as const satisfies Record<string, AreaRules>;

export type SchoolArea = keyof typeof SCHOOL_AREAS;

export const AREA_NAMES = Object.keys(SCHOOL_AREAS).filter(
  (area): area is SchoolArea => area in SCHOOL_AREAS,
);

export type PrivateArea = {
  [Area in SchoolArea]: (typeof SCHOOL_AREAS)[Area] extends { isPrivate: true } ? Area : never;
}[SchoolArea];

export type SchoolAction = "change" | "see";

const rules: Record<SchoolArea, AreaRules> = SCHOOL_AREAS;

export function isPrivateArea(area: SchoolArea): boolean {
  return rules[area].isPrivate ?? false;
}

export function asksSecondStep({
  action,
  area,
}: {
  action: SchoolAction;
  area: SchoolArea;
}): boolean {
  const { secondStep } = rules[area];
  return secondStep === "always" || (secondStep === "change" && action === "change");
}
