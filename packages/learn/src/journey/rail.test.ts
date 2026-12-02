import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import { describe, expect, it } from "vitest";
import { findPlacePhase } from "./rail";

function phase(
  index: number,
  state: PlanPhaseView["state"],
  chapters: PlanPhaseView["chapters"][number]["state"][] = [],
): PlanPhaseView {
  return {
    chapters: chapters.map((chapterState) => ({ state: chapterState })),
    index,
    state,
  } as PlanPhaseView;
}

describe(findPlacePhase, () => {
  it("holds the place at the phase being worked through when the next chapter is in a later one", () => {
    expect(
      findPlacePhase([
        phase(0, "current", ["done", "upcoming"]),
        phase(1, "upcoming", ["current", "upcoming"]),
      ]),
    ).toBe(0);
  });

  it("holds the place at the next chapter's phase once the phases before it are behind", () => {
    expect(
      findPlacePhase([
        phase(0, "done", ["done"]),
        phase(1, "current", ["done", "current"]),
        phase(2, "upcoming", ["upcoming"]),
      ]),
    ).toBe(1);
  });

  it("holds the place at the next chapter when no phase is current", () => {
    expect(
      findPlacePhase([phase(0, "unfinished", ["upcoming"]), phase(1, "upcoming", ["current"])]),
    ).toBe(1);
  });

  it("has no place on a plan with neither", () => {
    expect(findPlacePhase([phase(0, "done", ["done"])])).toBeNull();
  });
});
