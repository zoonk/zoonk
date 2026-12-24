import { type RequirementFacts, decideConditions } from "./applies-to";
import { type LawCard, type Requirement, type RequirementCondition } from "./requirement-contract";
import { hasLessons, requirements } from "./requirements";

/** What a lesson of ours really takes, with every reason read. */
export const LAW_LESSON_MINUTES = 3;

/** Its own lessons, and the questions on all of it at the end. */
export function countCourseMinutes({ lessons }: Requirement): number {
  return (lessons.length + 1) * LAW_LESSON_MINUTES;
}

/**
 * Whether hours a law sets may be for somebody at a company like this one, whoever they are. A company that didn't
 * say its city may be in the one that asks for more.
 */
function mayBind(who: RequirementCondition | undefined, facts: RequirementFacts): boolean {
  if (!who) {
    return true;
  }

  const { place } = facts;

  const cities =
    place.city === undefined
      ? (who.places ?? []).filter(({ region }) => !region || region === place.region)
      : [];

  const where = [place, ...cities.map(({ city }) => ({ ...place, ...(city && { city }) }))];

  return where.some(
    (one) => decideConditions([who], { ...facts, place: one, roles: undefined }).reaches !== "no",
  );
}

/** Where a law sets more hours than our lessons fill. Hours the company sets itself are the company's to fill. */
export function listLongerHours(card: Requirement) {
  const ours = countCourseMinutes(card);
  return card.time.minimum.filter(({ minutes }) => minutes !== "companySets" && minutes > ours);
}

/**
 * How people of a company like this one learn it. `elsewhere`: the law sets more hours than our course fills, so
 * we'd be giving them one that never counts. The company gives it another way and keeps the record here.
 */
export function getWayTaught(
  card: LawCard,
  facts: RequirementFacts,
): "elsewhere" | "here" | "inPerson" {
  if (!hasLessons(card)) {
    return "inPerson";
  }

  return listLongerHours(card).some((hours) => mayBind(hours.for, facts)) ? "elsewhere" : "here";
}

export function isTaughtHere(card: LawCard, facts: RequirementFacts): boolean {
  return getWayTaught(card, facts) === "here";
}

/** Whether any company of the places it's about can be given our course. One nobody can isn't worth writing. */
function isTaughtSomewhere(card: Requirement): boolean {
  // A place with a city of its own is one more place, and the rest of its region is another.
  return card.places.some((place) => isTaughtHere(card, { place: { city: "", ...place } }));
}

/** The laws we write a course on. */
export const lawCourses: readonly Requirement[] = requirements.filter((card) =>
  isTaughtSomewhere(card),
);

/** Our course on this law, or null when we have none for anybody. */
export function findLawCourse({ id }: Pick<LawCard, "id">): Requirement | null {
  return lawCourses.find((card) => card.id === id) ?? null;
}
