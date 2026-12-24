import { describe, expect, it } from "vitest";
import { findWhoseDay } from "./whose-day";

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
