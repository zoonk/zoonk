import { type InstrumentId } from "../../library/instruments/play-contract";
import { type PathFacts } from "./path-facts";

/** The instrument the plan's course teaches; null for every other plan. */
export function getPlanInstrument({ graph }: Pick<PathFacts, "graph">): InstrumentId | null {
  return graph.courseOutline?.instrument ?? null;
}
