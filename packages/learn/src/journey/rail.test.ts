import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import { describe, expect, it } from "vitest";
import { findPhaseEventPlace, findPlacePhase, orderPhaseEvents } from "./rail";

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
  const checkpoint = { date: "2027-03-03", state: "upcoming" } as PlanPhaseView["checkpoint"];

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

  it("moves the place to the Trickster when it comes before the next mock", () => {
    const today = { date: "2026-12-04", state: "upcoming" } as PlanPhaseView["checkpoint"];

    expect(findPhaseEventPlace({ checkpoint: today, lessonsDone: 5, lessonsTotal: 5, mocks })).toBe(
      "checkpoint",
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

function trickster(state: "done" | "upcoming", date: string | null) {
  return { date, state } as PlanPhaseView["checkpoint"];
}

describe(orderPhaseEvents, () => {
  const mocks = { count: 1, nextDate: "2026-12-27" } as PlanPhaseView["mocks"];
  const noMocks = { count: 0, nextDate: null } as PlanPhaseView["mocks"];

  function order(checkpoint: PlanPhaseView["checkpoint"], phaseMocks = mocks) {
    return orderPhaseEvents({ checkpoint, lessonsDone: 0, lessonsTotal: 0, mocks: phaseMocks });
  }

  it("puts the mock first when it comes before the Trickster", () => {
    expect(order(trickster("upcoming", "2027-03-03"))).toStrictEqual(["mock", "checkpoint"]);
  });

  it("puts the Trickster first when it comes before the mock", () => {
    expect(order(trickster("upcoming", "2026-12-04"))).toStrictEqual(["checkpoint", "mock"]);
  });

  it("puts the mock first on the same day", () => {
    expect(order(trickster("upcoming", "2026-12-27"))).toStrictEqual(["mock", "checkpoint"]);
  });

  it("puts a won Trickster before the mock still ahead", () => {
    expect(order(trickster("done", "2026-11-20"))).toStrictEqual(["checkpoint", "mock"]);
  });

  it("puts an undated Trickster after the mock", () => {
    expect(order(trickster("upcoming", null))).toStrictEqual(["mock", "checkpoint"]);
  });

  it("lists only what the phase has", () => {
    expect(order(trickster("upcoming", null), noMocks)).toStrictEqual(["checkpoint"]);
    expect(order(null)).toStrictEqual(["mock"]);
    expect(order(null, noMocks)).toStrictEqual([]);
  });
});

describe("the place after a won Trickster", () => {
  it("moves to the mock still ahead", () => {
    const won = { date: "2026-11-20", state: "done" } as PlanPhaseView["checkpoint"];
    const mocks = { count: 1, nextDate: "2026-12-27" } as PlanPhaseView["mocks"];

    expect(findPhaseEventPlace({ checkpoint: won, lessonsDone: 5, lessonsTotal: 5, mocks })).toBe(
      "mock",
    );
  });
});
