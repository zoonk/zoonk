import fixtures from "@zoonk/core/fixtures/goal-next.json";
import { type GoalNext, goalNextSchema } from "@zoonk/core/stops/goal-next-contract";
import { describe, expect, it } from "vitest";
import { keepShownStops } from "./reveal-stops";

type StudyNext = Extract<GoalNext, { status: "study" }>;

function read(): StudyNext {
  const next = goalNextSchema.parse(fixtures["lesson-under-way"]);

  if (next.status !== "study") {
    throw new Error("The fixture has no block");
  }

  return next;
}

function withStops(next: StudyNext, stops: StudyNext["block"]["stops"]): StudyNext {
  return { ...next, block: { ...next.block, stops } };
}

describe(keepShownStops, () => {
  it("keeps the stops first shown and takes each one's latest state", () => {
    const full = read();
    const [first, second] = full.block.stops;

    if (!first || !second) {
      throw new Error("The fixture needs two stops");
    }

    const shown = withStops(full, [first, { ...second, wait: "writing" }]);
    const kept = keepShownStops(shown, full);

    expect(kept?.status === "study" && kept.block.stops).toStrictEqual([first, second]);
  });

  it("starts the latest next stop among the shown ones, and none once they're all done", () => {
    const full = read();
    const [first, second] = full.block.stops;

    if (!first || !second) {
      throw new Error("The fixture needs two stops");
    }

    const shown = { ...withStops(full, [first, second]), nextKey: first.key };
    const firstDone = { ...first, status: "done" as const };

    const moved = keepShownStops(shown, {
      ...withStops(full, [firstDone, second]),
      nextKey: second.key,
    });

    expect(moved).toMatchObject({ block: { stops: [firstDone, second] }, nextKey: second.key });

    const gone = keepShownStops(shown, { ...full, nextKey: null });

    expect(gone?.status === "study" && gone.block.stops.map(({ key }) => key)).toStrictEqual([
      first.key,
      second.key,
    ]);

    expect(gone).toMatchObject({ nextKey: null });
  });

  it("shows the first block once one arrives, and keeps it over a read without one", () => {
    const block = read();

    const preparing = {
      datedMock: null,
      mistakes: null,
      stage: null,
      status: "preparing" as const,
      writing: false,
    };

    expect(keepShownStops(preparing, block)).toBe(block);
    expect(keepShownStops(block, preparing)).toBe(block);
  });
});
