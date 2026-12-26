import { type RequirementFacts, mayHoldFor } from "./applies-to";
import { type LawCard, type Requirement } from "./requirement-contract";
import { hasLessons, requirements } from "./requirements";

export const LAW_LESSON_MINUTES = 3;

export function countCourseMinutes({ lessons }: Requirement): number {
  return (lessons.length + 1) * LAW_LESSON_MINUTES;
}

export function listLongerHours(card: Requirement) {
  const ours = countCourseMinutes(card);
  return card.time.minimum.filter(({ minutes }) => minutes !== "companySets" && minutes > ours);
}

/**
 * `elsewhere`: the law sets more hours than our course fills, so we'd be giving them one that never counts.
 * One that didn't say its city may be in the one that asks for more.
 */
export const WAYS_TAUGHT = ["elsewhere", "here", "inPerson", "noCourse"] as const;

/** `noCourse`: a screen could teach it, and we haven't written it. */
export function getWayTaught(card: LawCard, facts: RequirementFacts): (typeof WAYS_TAUGHT)[number] {
  if (!hasLessons(card)) {
    return card.asks.some(({ by }) => by === "lesson") ? "noCourse" : "inPerson";
  }

  return listLongerHours(card).some((hours) => mayHoldFor(hours.for, facts)) ? "elsewhere" : "here";
}

export function isTaughtHere(card: LawCard, facts: RequirementFacts): boolean {
  return getWayTaught(card, facts) === "here";
}

function isTaughtSomewhere(card: Requirement): boolean {
  // A place with a city of its own is one more place, and the rest of its region is another.
  return card.places.some((place) => isTaughtHere(card, { place: { city: "", ...place } }));
}

export const lawCourses: readonly Requirement[] = requirements.filter((card) =>
  isTaughtSomewhere(card),
);

export function findLawCourse({ id }: Pick<LawCard, "id">): Requirement | null {
  return lawCourses.find((card) => card.id === id) ?? null;
}
