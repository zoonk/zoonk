import { matchInstrument } from "../../goals/match-instrument";
import { type InstrumentId } from "../../library/instruments/play-contract";

/** The instrument a course name is ("Piano", "Violão"), whose course is never found by title. */
export function findNamedInstrument({
  language,
  name,
}: {
  language: string;
  name: string;
}): InstrumentId | null {
  return matchInstrument({ language, text: name })?.id ?? null;
}
