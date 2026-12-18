import { type ChapterCase } from "../steps/contract/chapter-case-content";

export const CASE_METER_MAX = 100;

/** A case plays in one turn, with no facts, records or rules: only its meters and beats. */
function toSituation(value: ChapterCase) {
  return {
    beats: value.beats.map((beat) => ({
      ...beat,
      moves: beat.moves.map((move) => ({ ...move, inputs: [] })),
      turn: 0,
    })),
    eachTurn: { end: [], start: [] },
    facts: [],
    outcomes: value.outcomes,
    quantities: value.meters.map((meter) => ({
      id: meter.id,
      label: meter.label,
      max: CASE_METER_MAX,
      min: 0,
      start: meter.start,
      unit: { kind: "count" as const },
    })),
    records: [],
    ruleSlots: [],
    turns: [{ label: value.setting, name: value.setting }],
  };
}

export type CaseSituation = ReturnType<typeof toSituation>;

const derived = new WeakMap<ChapterCase, CaseSituation>();

/** The case as the reducer reads it; every platform derives it the same way. */
export function caseSituation(value: ChapterCase): CaseSituation {
  const cached = derived.get(value);

  if (cached) {
    return cached;
  }

  const situation = toSituation(value);
  derived.set(value, situation);
  return situation;
}
