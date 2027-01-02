import { describe, expect, it } from "vitest";
import { type ToldStep, listWhoKnows, planTelling } from "./plan-telling";

/** 7:50 in the morning, before the first class. */
const askedAt = new Date("2026-09-08T14:50:00Z");
const helperIds = ["ines", "dana", "omar"];

function at(minutes: number) {
  return new Date(askedAt.getTime() + minutes * 60_000);
}

function plan(minute: number, told: ToldStep[] = []) {
  return planTelling({ askedAt, helperIds, minutes: 10, now: at(minute), told });
}

const told = (personId: string, minute: number): ToldStep => ({
  at: at(minute),
  personId,
  step: "told",
});

describe(planTelling, () => {
  it("tells the first one at once and looks again when their minutes are up", () => {
    expect(plan(0)).toStrictEqual({ nextAt: at(10), tell: ["ines"] });
  });

  it("tells the next one when the first is away and says nothing", () => {
    expect(plan(10, [told("ines", 0)])).toStrictEqual({ nextAt: at(20), tell: ["dana"] });
  });

  it("tells everyone whose turn passed when we were late ourselves", () => {
    expect(plan(25, [told("ines", 0)]).tell).toStrictEqual(["dana", "omar"]);
  });

  it("stops telling others once someone goes, and asks everyone again if a day passes", () => {
    const going: ToldStep[] = [told("ines", 0), { at: at(4), personId: "ines", step: "goes" }];

    expect(plan(10, going).tell).toStrictEqual([]);
    expect(plan(4 + 24 * 60, going).tell).toStrictEqual(helperIds);
  });

  it("never goes quiet: everyone hears again every three hours while nobody has gone", () => {
    const all = [told("ines", 0), told("dana", 10), told("omar", 20)];

    expect(plan(60, all)).toStrictEqual({ nextAt: at(200), tell: [] });
    expect(plan(200, all).tell).toStrictEqual(helperIds);
  });

  it("starts with whom the student picked, then goes on in the school's order", () => {
    const picked: ToldStep = { at: at(0), personId: "omar", step: "asked" };
    const facts = { askedAt, helperIds, minutes: 10, now: at(10), told: [picked, told("omar", 0)] };

    expect(plan(0, [picked]).tell).toStrictEqual(["omar"]);
    expect(planTelling(facts)).toStrictEqual({ nextAt: at(20), tell: ["ines"] });
    expect(listWhoKnows(facts)).toStrictEqual(["omar", "ines"]);
  });

  it("works with the only two people of a small school", () => {
    const two = { askedAt, helperIds: ["teresa", "nurse"], minutes: 5, told: [told("teresa", 0)] };

    expect(planTelling({ ...two, now: at(5) }).tell).toStrictEqual(["nurse"]);
  });
});
