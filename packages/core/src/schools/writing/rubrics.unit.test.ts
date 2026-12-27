import { WRITING_KINDS } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { describe, expect, it } from "vitest";
import curricula from "../curricula/generated/bncc.json";
import { READY_POINTS, listRubricPoints } from "./rubrics";

const COMMON_CORE = /^(?:W|L)\.(?:[2-8]|9-10|11-12)\.[1-4]$/u;
const items = curricula.flatMap((curriculum) => curriculum.items);
const EACH = WRITING_KINDS.flatMap((kind) => [8, 12, 16].map((age) => ({ age, kind })));

/** The age each grade of Brazil's curriculum is for: its 1º ano at 6, and its last three at 15 to 17. */
function toAge(grade: string): number {
  return grade.startsWith("EM") ? 14 + Number(grade.slice(2)) : 5 + Number(grade);
}

describe(listRubricPoints, () => {
  it.each(EACH)("reads a $kind at $age for four points, spelling last", ({ age, kind }) => {
    const points = listRubricPoints({ age, kind });

    expect(points).toHaveLength(4);
    expect(new Set(points.map(({ criterion }) => criterion.en)).size).toBe(4);
    expect(points.at(-1)?.criterion.en).toBe("Spelling and punctuation");
  });

  it.each(EACH)("names only real codes, for a $kind at $age", ({ age, kind }) => {
    for (const { codes } of listRubricPoints({ age, kind })) {
      const brazilian = codes.filter((code) => !COMMON_CORE.test(code));

      expect(brazilian.length).toBeGreaterThan(0);

      for (const code of brazilian) {
        const item = items.find((one) => one.code === code);

        expect({ code, item }).toMatchObject({ item: { code } });

        const ages = item?.grades.map((grade) => toAge(grade)) ?? [];
        const youngest = { 12: 11, 16: 15, 8: 6 }[age] ?? 0;
        const oldest = { 12: 14, 16: 17, 8: 10 }[age] ?? 0;

        const fits = ages.some((one) => one >= youngest && one <= oldest);

        expect({ code, fits }).toStrictEqual({ code, fits: true });
      }
    }
  });

  it("never calls two points the same, or a grade's letters would count with its news", () => {
    const keys = READY_POINTS.map(({ key }) => key);

    expect(keys.filter((key, index) => keys.indexOf(key) !== index)).toStrictEqual([]);
  });
});
