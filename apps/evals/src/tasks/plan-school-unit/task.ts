import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type PlanSchoolUnitParams,
  planSchoolUnit,
} from "@zoonk/ai/tasks/schools/plan-school-unit";
import { findUnitFlaws } from "@zoonk/ai/tasks/schools/school-unit-checks";
import { type SchoolUnit } from "@zoonk/ai/tasks/schools/school-unit-schema";
import { FITS_STUDENTS_CRITERION, TEACHES_ITEM_CRITERION } from "../_fixtures/school-criteria";
import { TEST_CASES, type UnitExpected } from "./test-cases";

const checkUnit: TaskCodeChecks<UnitExpected> = ({ output, testCase }) => {
  const unit = JSON.parse(output) as SchoolUnit;
  const { items } = testCase.userInput as PlanSchoolUnitParams;
  const { inClass = [], maxLessons, needsSource } = testCase.expected ?? {};

  const classParts = unit.items
    .flatMap(({ parts }) => parts.filter((part) => part.inClass))
    .map(({ asks }) => asks.toLowerCase());

  const checks = [
    ...findUnitFlaws({ items, unit }).map((problem) => ({ passed: false, problem })),
    {
      passed: findUnitFlaws({ items, unit }).length === 0,
      problem: "The unit loses part of an item",
    },
    {
      passed: maxLessons === undefined || unit.lessons.length <= maxLessons,
      problem: `Plans ${unit.lessons.length} lessons; ${maxLessons} are enough`,
    },
    {
      passed: needsSource === undefined || unit.sources.length > 0 === needsSource,
      problem: needsSource ? "Names no official document" : "Names a document it doesn't need",
    },
    ...inClass.map((words) => ({
      passed: classParts.some((asks) => asks.includes(words)),
      problem: `Leaves "${words}" out of the class`,
    })),
  ];

  const failed = checks.filter(({ passed }) => !passed);

  return {
    judgedOutput: output,
    passed: checks.length - failed.length,
    problems: failed.map(({ problem }) => problem),
    total: checks.length,
  };
};

export const planSchoolUnitTask: Task<PlanSchoolUnitParams, SchoolUnit, UnitExpected> = {
  codeChecks: checkUnit,
  criteria: [TEACHES_ITEM_CRITERION, FITS_STUDENTS_CRITERION],
  description:
    "Plan a unit from a school curriculum's official items: which lessons and classes teach each piece of their text",
  generate: planSchoolUnit,
  id: "plan-school-unit",
  name: "Plan a school unit",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The writers of its lessons and classes",
    reason: "A piece of the official text it loses is taught nowhere",
    waits: "Nobody: units are written ahead of the class",
  },
  testCases: TEST_CASES,
};
