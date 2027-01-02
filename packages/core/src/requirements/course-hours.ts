import { listAnswers } from "./claims";
import { listGroups } from "./clocks";
import { type LawCard, type Requirement } from "./requirement-contract";
import { hasLessons, requirements } from "./requirements";
import { type LawReader } from "./where";

export const LAW_LESSON_MINUTES = 3;

export function countCourseMinutes({ lessons }: Requirement): number {
  return (lessons.length + 1) * LAW_LESSON_MINUTES;
}

export function listLongerHours(card: Requirement) {
  const ours = countCourseMinutes(card);

  return card.groups
    .flatMap(({ lasts }) => lasts)
    .filter((clause) => clause.kind === "says")
    .filter(({ minutes }) => typeof minutes === "number" && minutes > ours);
}

/**
 * `here`: by a course of ours, written or not: the first company that gives it has it written. `elsewhere`: the law
 * sets more hours than our course fills, so we'd be giving them one that never counts.
 */
export const WAYS_TAUGHT = ["elsewhere", "here", "inPerson", "noCourse"] as const;
export type WayTaught = (typeof WAYS_TAUGHT)[number];

/**
 * `noCourse`: a screen could teach it, and we have no course on it. One whose schedule nobody was asked for is `here`
 * when our course fills any of them. Once they were asked and don't know, it may be the one that takes longer.
 */
export function getWayTaught(card: LawCard, reader: LawReader): WayTaught {
  if (!hasLessons(card)) {
    return card.asks.some(({ by }) => by === "lesson") ? "noCourse" : "inPerson";
  }

  if (reader.schedule === undefined && card.schedules) {
    const isHere = card.schedules.some(({ id }) => isTaughtHere(card, { ...reader, schedule: id }));
    return isHere ? "here" : "elsewhere";
  }

  const longer = new Set<unknown>(listLongerHours(card));
  const hours = listGroups(card, reader).flatMap(({ lasts }) => listAnswers(lasts, reader));
  return hours.some((clause) => longer.has(clause)) ? "elsewhere" : "here";
}

export function isTaughtHere(card: LawCard, reader: LawReader): boolean {
  return getWayTaught(card, reader) === "here";
}

function isTaughtSomewhere(card: Requirement): boolean {
  return card.places.some((place) => isTaughtHere(card, { place }));
}

export const lawCourses: readonly Requirement[] = requirements.filter((card) =>
  isTaughtSomewhere(card),
);

export function findLawCourse({ id }: Pick<LawCard, "id">): Requirement | null {
  return lawCourses.find((card) => card.id === id) ?? null;
}
