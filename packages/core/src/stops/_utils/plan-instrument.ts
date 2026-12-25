import { type InstrumentId } from "../../library/instruments/play-contract";
import { type PathFacts } from "./path-facts";

export function getPlanInstrument({ graph }: Pick<PathFacts, "graph">): InstrumentId | null {
  return graph.courseOutline?.instrument ?? null;
}
