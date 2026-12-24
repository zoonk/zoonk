import { describe, expect, it } from "vitest";
import { type PersonScores, findHardest, findSharedDay, findSteps } from "./same-without-anyone";

const scores = (refunds: number, products: number, lifting?: number): PersonScores =>
  new Map([
    ["Our products", products],
    ["Refunds", refunds],
    ...(lifting === undefined ? [] : [["Safe lifting", lifting] as const]),
  ]);

/** Refunds is hard for all of them. Lifting beats our products only because of the last person. */
const TEAM = [
  scores(0.1, 0.8, 0.8),
  scores(0.2, 0.9, 0.9),
  scores(0, 0.9, 0.9),
  scores(0.3, 0.8, 0.8),
  scores(0.1, 0.9, 0.9),
  scores(0.2, 0.9, 0),
];

const without = (left: number) => TEAM.filter((_, index) => index !== left);

const day = (date: number) => new Date(Date.UTC(2026, 3, date));

const finishes = (...days: readonly [date: number, people: string][]) =>
  days.flatMap(([date, people]) =>
    people.split("").map((personId) => ({ day: day(date), personId })),
  );

describe("the days whose words a company may read", () => {
  it("end where five people finished, and whoever comes after waits for four more", () => {
    expect(findSharedDay(finishes([1, "abc"], [2, "d"]))).toBeNull();
    expect(findSharedDay(finishes([1, "abc"], [2, "de"]))).toStrictEqual(day(2));
    expect(findSharedDay(finishes([1, "abcde"], [3, "f"]))).toStrictEqual(day(1));
    expect(findSharedDay(finishes([1, "abcde"], [3, "f"], [4, "ghij"]))).toStrictEqual(day(4));
  });

  it("count somebody who took it twice once", () => {
    expect(findSharedDay(finishes([1, "abcd"], [2, "a"]))).toBeNull();
  });
});

describe("what's hard for a team", () => {
  it("doesn't change whoever is taken out, and stops where one person decided the order", () => {
    expect(findHardest(TEAM)).toStrictEqual(["Refunds"]);

    TEAM.forEach((_, left) => {
      expect(findHardest(without(left)).slice(0, 1)).toStrictEqual(["Refunds"]);
    });
  });

  it("gives a step only where nobody alone moved it", () => {
    expect(Object.fromEntries(findSteps(TEAM))).toStrictEqual({
      "Our products": "yes",
      Refunds: "notYet",
    });
  });

  it("says nothing of four people, nor of what only four of them met", () => {
    const four = TEAM.slice(0, 4);

    const fourMetIt = [...four, scores(0, 1), scores(0, 1)].map(
      (person) => new Map([...person].filter(([subject]) => subject !== "Our products")),
    );

    expect(findHardest(four)).toStrictEqual([]);
    expect(findSteps(four).size).toBe(0);
    expect(findHardest(fourMetIt)).toStrictEqual(["Refunds"]);
    expect(findSteps(fourMetIt).has("Safe lifting")).toBe(false);
  });
});
