import { describe, expect, it } from "vitest";
import { findEverybodysDay, findToRemind, findWhoseDay } from "./whose-day";

const TODAY = new Date("2026-12-24");
const MONDAY = new Date("2026-12-28");
const LATER = new Date("2027-01-03");
const PASSED = new Date("2026-12-20");

const names = (found: { people: { name: string }[] }) => found.people.map(({ name }) => name);

describe("whose day it is", () => {
  it("never tells somebody a day sooner than theirs", () => {
    const found = findWhoseDay(
      [
        { dueOn: LATER, name: "Ivy" },
        { dueOn: MONDAY, name: "Marcus" },
        { dueOn: null, name: "Noah" },
        { dueOn: MONDAY, name: "Nina" },
      ],
      TODAY,
    );

    expect(names(found)).toStrictEqual(["Marcus", "Nina"]);
    expect(found.dueOn).toStrictEqual(MONDAY);
  });

  it("has whoever's day is today beside whoever's passed, and says no day that passed", () => {
    const passed = { dueOn: PASSED, name: "Ivy" };
    const later = { dueOn: MONDAY, name: "Marcus" };

    const both = findWhoseDay([passed, { dueOn: TODAY, name: "Nina" }, later], TODAY);
    const alone = findWhoseDay([passed, later], TODAY);

    expect(names(both)).toStrictEqual(["Ivy", "Nina"]);
    expect(both.dueOn).toStrictEqual(TODAY);
    expect(names(alone)).toStrictEqual(["Ivy"]);
    expect(alone.dueOn).toBeNull();
  });

  it("is about everybody when nobody has a day", () => {
    const found = findWhoseDay(
      [
        { dueOn: null, name: "Ivy" },
        { dueOn: null, name: "Nina" },
      ],
      TODAY,
    );

    expect(names(found)).toStrictEqual(["Ivy", "Nina"]);
    expect(found.dueOn).toBeNull();
  });
});

describe("whom a reminder is for", () => {
  it("leaves out whoever has nothing to open, or was excused", () => {
    const found = findToRemind(
      [
        { dueOn: MONDAY, excused: null, name: "Nina", workId: "hers" },
        { dueOn: MONDAY, excused: { isAway: true }, name: "Marcus", workId: "his" },
        { dueOn: null, excused: null, name: "Noah", workId: null },
      ],
      TODAY,
    );

    expect(names(found)).toStrictEqual(["Nina"]);
  });
});

describe("the day a course's head says", () => {
  it("is there only where it's everybody's, and one that passed is today's", () => {
    const dayOf = (...days: (Date | null)[]) =>
      findEverybodysDay(
        days.map((dueOn) => ({ dueOn })),
        TODAY,
      );

    expect(dayOf(MONDAY, MONDAY)).toStrictEqual(MONDAY);
    expect(dayOf(PASSED, TODAY)).toStrictEqual(TODAY);
    expect(dayOf(MONDAY, LATER)).toBeNull();
    expect(dayOf(MONDAY, null)).toBeNull();
    expect(dayOf()).toBeNull();
  });
});
