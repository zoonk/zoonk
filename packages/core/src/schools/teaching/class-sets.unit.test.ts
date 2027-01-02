import { readFileSync } from "node:fs";
import { findClassProblems, findSizeWords } from "@zoonk/ai/tasks/schools/school-class-checks";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { classPlanSchema } from "../library/plan-content";
import { listClassSets } from "./class-sets";

const unitSchema = z.object({
  plans: z.array(z.object({ minutes: z.number(), plan: classPlanSchema })).min(1),
});

/** A class the writer made once, as every school has it. */
function readStored(name: string) {
  const file = new URL(`../../../fixtures/school-units/${name}.json`, import.meta.url);
  const [first] = unitSchema.parse(JSON.parse(readFileSync(file, "utf8"))).plans;

  if (!first) {
    throw new Error(`${name} has no class`);
  }

  return first;
}

const MIXES = readStored("6rpa3a");
const LINES = readStored("ef06ma22");
const SURVEY = readStored("ef06ma33");

function setsFor({ plan }: typeof MIXES, students: number | null) {
  return listClassSets({ bring: plan.bring, groupSize: plan.activity.groupSize, students });
}

const countFor = (stored: typeof MIXES, students: number | null) =>
  Object.fromEntries(setsFor(stored, students).map(({ count, who }) => [who, count]));

/** What stops the mixes' class with these words in it, up to what they are. */
function findTotals(groups: string, thing: string): string[] {
  const { minutes, plan } = MIXES;

  return findClassProblems({
    minutes,
    plan: { ...plan, activity: { ...plan.activity, groups }, bring: [{ thing, who: "class" }] },
  }).map(({ problem }) => problem.slice(0, problem.indexOf(" is right")));
}

describe(listClassSets, () => {
  it("puts together what each needs, with what's brought once first", () => {
    expect(setsFor(MIXES, 26)).toStrictEqual([
      { count: null, things: ["Chalk"], who: "class" },
      {
        count: 13,
        things: ["4 blue and 6 yellow counters, or paper squares in two colors", "1 worksheet"],
        who: "pair",
      },
      { count: 26, things: ["A pencil"], who: "student" },
    ]);
  });

  it("counts one stored class for 8, 26 and 33 students, the odd one in a pair", () => {
    expect(countFor(MIXES, 8)).toStrictEqual({ class: null, pair: 4, student: 8 });
    expect(countFor(MIXES, 26)).toStrictEqual({ class: null, pair: 13, student: 26 });
    // 15 pairs and one of three.
    expect(countFor(MIXES, 33)).toStrictEqual({ class: null, pair: 16, student: 33 });
  });

  it("lets a group go one short instead of leaving anybody out", () => {
    expect(countFor(SURVEY, 8)).toStrictEqual({ class: null, group: 2, student: 8 });
    // 5 of four and 2 of three.
    expect(countFor(SURVEY, 26)).toStrictEqual({ class: null, group: 7, student: 26 });
    // 6 of four and 3 of three.
    expect(countFor(SURVEY, 33)).toStrictEqual({ class: null, group: 9, student: 33 });
  });

  it("gives no number where nobody knows the class", () => {
    expect(countFor(MIXES, null)).toStrictEqual({ class: null, pair: null, student: null });
    expect(countFor(MIXES, 0)).toStrictEqual({ class: null, pair: null, student: null });
  });
});

describe("a class for any number of students", () => {
  it.each([
    ["MIXES", MIXES],
    ["LINES", LINES],
    ["SURVEY", SURVEY],
  ])("has no total in %s", (_name, { minutes, plan }) => {
    expect(findClassProblems({ minutes, plan })).toStrictEqual([]);
    expect(findSizeWords(plan)).toStrictEqual([]);
  });

  it("stops one that counts its students, whatever language it says it in", () => {
    expect(findTotals("16 duplas. Um segura a régua.", "Giz")).toStrictEqual(['"16 duplas"']);
    expect(findTotals("8 groups of 4 at the tables.", "Chalk")).toStrictEqual(['"8 groups"']);
    expect(findTotals("One draws.", "Paper for 32 students")).toStrictEqual(['"32 students"']);
    // What any class has, and a number that isn't anybody.
    expect(findTotals("2 students hold the string.", "12 bottle caps")).toStrictEqual([]);
  });

  it("wants groups where something is for each group", () => {
    const [problem] = findClassProblems({
      minutes: MIXES.minutes,
      plan: { ...MIXES.plan, bring: [{ thing: "1 large sheet", who: "group" }] },
    });

    expect(problem?.problem).toContain("nobody works in groups");
  });
});
