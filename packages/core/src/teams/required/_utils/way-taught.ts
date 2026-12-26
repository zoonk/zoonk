import { z } from "zod";
import { WAYS_TAUGHT, getWayTaught } from "../../../requirements/course-hours";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type LawReader } from "../../../requirements/where";
import { type OurTraining } from "../our-trainings";

export const wayHereSchema = z.enum([...WAYS_TAUGHT, "soon"]);
export type WayHere = z.output<typeof wayHereSchema>;

/** `soon`: a course we haven't finished writing, which no company is offered. */
export function getWayHere(
  card: LawCard,
  { ours, reader }: { ours: ReadonlyMap<string, OurTraining>; reader: LawReader },
): WayHere {
  const way = getWayTaught(card, reader);
  return way === "here" && !ours.has(card.id) ? "soon" : way;
}
