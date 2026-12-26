import { z } from "zod";
import { type RequirementFacts } from "../../../requirements/applies-to";
import { WAYS_TAUGHT, getWayTaught, isTaughtHere } from "../../../requirements/course-hours";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type OurTraining } from "../our-trainings";

export const wayHereSchema = z.enum([...WAYS_TAUGHT, "soon"]);
export type WayHere = z.output<typeof wayHereSchema>;

/** `soon`: a course we haven't finished writing, which no company is offered. */
export function getWayHere(
  card: LawCard,
  { facts, ours }: { facts: RequirementFacts; ours: ReadonlyMap<string, OurTraining> },
): WayHere {
  const way = getWayTaught(card, facts);
  return way === "here" && !ours.has(card.id) ? "soon" : way;
}

/** Only some cities ask for more hours than our course has, and this company didn't say which is its own. */
export function isCityMissing(card: LawCard, facts: RequirementFacts): boolean {
  const { place } = facts;

  return (
    place.city === undefined &&
    getWayTaught(card, facts) === "elsewhere" &&
    isTaughtHere(card, { ...facts, place: { ...place, city: "" } })
  );
}
