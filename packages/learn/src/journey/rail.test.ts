import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import { describe, expect, it } from "vitest";
import { findPhaseEventPlace, findPlacePhase } from "./rail";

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

describe(findPhaseEventPlace, () => {
  const mocks = { count: 1, nextDate: "2026-12-12" } as PlanPhaseView["mocks"];
  const noMocks = { count: 0, nextDate: null } as PlanPhaseView["mocks"];
  const checkpoint = { state: "upcoming" } as PlanPhaseView["checkpoint"];

  it("holds the place at the lessons while some are left", () => {
    expect(findPhaseEventPlace({ checkpoint, lessonsDone: 3, lessonsTotal: 5, mocks })).toBe(
      "lessons",
    );
  });

  it("moves the place to the next mock once the lessons are done", () => {
    expect(findPhaseEventPlace({ checkpoint, lessonsDone: 5, lessonsTotal: 5, mocks })).toBe(
      "mock",
    );
  });

  it("moves the place to the Trickster when no mock is left", () => {
    expect(
      findPhaseEventPlace({ checkpoint, lessonsDone: 5, lessonsTotal: 5, mocks: noMocks }),
    ).toBe("checkpoint");
  });

  it("starts at the mock in a phase without lessons", () => {
    expect(findPhaseEventPlace({ checkpoint: null, lessonsDone: 0, lessonsTotal: 0, mocks })).toBe(
      "mock",
    );
  });

  it("has no place once everything in the phase is behind the learner", () => {
    expect(
      findPhaseEventPlace({
        checkpoint: { state: "done" } as PlanPhaseView["checkpoint"],
        lessonsDone: 5,
        lessonsTotal: 5,
        mocks: noMocks,
      }),
    ).toBeNull();
  });
});
