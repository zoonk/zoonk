import { describe, expect, it } from "vitest";
import { type PlannedTime, suggestPlans } from "./suggest-plans";

const ITEMS = ["one", "two", "three", "four"];
const mon = { day: "2026-09-07", slot: 1 };
const wed = { day: "2026-09-09", slot: 1 };
const fri = { day: "2026-09-11", slot: 1 };

function suggest(planned: PlannedTime[], taughtItemIds: string[] = [], times = [mon, wed, fri]) {
  return suggestPlans({ itemIds: ITEMS, planned, taughtItemIds, times }).map(({ day, itemId }) => [
    day,
    itemId,
  ]);
}

describe(suggestPlans, () => {
  it("fills the free times with what comes next in the curriculum", () => {
    expect(suggest([], ["one"])).toStrictEqual([
      [mon.day, "two"],
      [wed.day, "three"],
      [fri.day, "four"],
    ]);
  });

  it("works around what's already planned", () => {
    expect(suggest([{ ...wed, itemIds: ["one"], state: "planned" }])).toStrictEqual([
      [mon.day, "two"],
      [fri.day, "three"],
    ]);
  });

  it("gives back what a class missed, before anything new", () => {
    expect(
      suggest([{ ...mon, itemIds: ["two"], state: "skipped" }], ["one"], [mon, wed, fri]),
    ).toStrictEqual([
      [wed.day, "two"],
      [fri.day, "three"],
    ]);
  });

  it("stops when the curriculum is over", () => {
    expect(suggest([], ["one", "two", "three"])).toStrictEqual([[mon.day, "four"]]);
  });
});
