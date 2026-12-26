import { type TestCase } from "@/lib/types";
import { type SchoolClass } from "@zoonk/ai/tasks/schools/school-class-schema";
import { type WriteClassQuestionsParams } from "@zoonk/ai/tasks/schools/write-class-questions";
import parallelsClass from "../_fixtures/parallels-class.json";
import { PARALLELS_PARTS } from "../_fixtures/parallels-parts";
import { PERCENT_CLASS, PERCENT_PARTS } from "../_fixtures/percent-class";
import { BRAZIL_GRADE_6, SCHOOL_ITEMS, US_GRADE_6 } from "../_fixtures/school-items";

/** Words a question may not hold, such as a method the item rules out. */
export type QuestionsExpected = { absent?: string[] };

export const TEST_CASES: TestCase<QuestionsExpected, WriteClassQuestionsParams>[] = [
  {
    expectations:
      "The worksheet has students draw with a ruler and a set square, with room for it, and its key says how to check a drawing.",
    id: "pt-parallels",
    userInput: {
      ...BRAZIL_GRADE_6,
      item: SCHOOL_ITEMS.parallels,
      parts: PARALLELS_PARTS,
      plan: parallelsClass as SchoolClass,
    },
  },
  {
    expectations:
      "Questions go both ways: the percent of an amount, and the whole when a part and its percent are known.",
    expected: { absent: ["cross-multiply", "cross multiply"] },
    id: "en-percent",
    userInput: {
      ...US_GRADE_6,
      item: SCHOOL_ITEMS.percent,
      parts: PERCENT_PARTS,
      plan: PERCENT_CLASS,
    },
  },
];
