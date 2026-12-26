import { type TestCase } from "@/lib/types";
import { type PlanSchoolUnitParams } from "@zoonk/ai/tasks/schools/plan-school-unit";
import {
  BRAZIL_GRADE_3,
  BRAZIL_GRADE_6,
  SCHOOL_ITEMS,
  US_GRADE_6,
} from "../_fixtures/school-items";

export type UnitExpected = {
  /** Words of the pieces only a class can do. */
  inClass?: string[];
  maxLessons?: number;
  needsSource?: boolean;
};

export const TEST_CASES: TestCase<UnitExpected, PlanSchoolUnitParams>[] = [
  {
    expectations:
      "Drawing with instruments happens in class. The lessons are about the choices that make a drawing come out right.",
    expected: { inClass: ["instrumentos"], maxLessons: 4, needsSource: false },
    id: "pt-fractions-and-instruments",
    userInput: { ...BRAZIL_GRADE_6, items: [SCHOOL_ITEMS.fractions, SCHOOL_ITEMS.parallels] },
  },
  {
    expectations:
      "Names a public body's guide on children and what they share online, and never asks a child about their own life.",
    expected: { maxLessons: 3, needsSource: true },
    id: "pt-true-false-and-sharing",
    userInput: { ...BRAZIL_GRADE_3, items: [SCHOOL_ITEMS.trueFalse, SCHOOL_ITEMS.sharing] },
  },
  {
    expectations:
      "The four lettered pieces of the statistics item and both halves of the percent item each have a home.",
    expected: { maxLessons: 5 },
    id: "en-percent-and-data",
    userInput: { ...US_GRADE_6, items: [SCHOOL_ITEMS.percent, SCHOOL_ITEMS.dataSummary] },
  },
];
