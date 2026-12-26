import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { applyClassChange } from "@zoonk/ai/tasks/schools/apply-class-change";
import {
  type ChangeSchoolClassParams,
  type ClassChange,
  changeSchoolClass,
} from "@zoonk/ai/tasks/schools/change-school-class";
import { type ClassChangeExpected, TEST_CASES } from "./test-cases";

const RIGHT = 10;
const WRONG = 1;

function findProblems({
  expected: { absent = [], fits, kept = [], minutes },
  given,
  output,
}: {
  expected: ClassChangeExpected;
  given: ChangeSchoolClassParams["class"];
  output: string;
}): string[] {
  const change = JSON.parse(output) as ClassChange;
  const changed = applyClassChange({ change, given });

  if (!fits || !changed) {
    return fits === (changed !== null) ? [] : [changed ? "It changed the class." : "No class."];
  }

  const text = JSON.stringify(changed.plan).toLowerCase();
  const [least, most] = minutes ?? [changed.minutes, changed.minutes];

  return [
    ...absent.filter((words) => text.includes(words)).map((words) => `It still says "${words}".`),
    ...kept
      .filter((step) => !change.steps.some(({ was, words }) => was === step && words === null))
      .map((step) => `Step ${step} was written again.`),
    ...(changed.minutes < least || changed.minutes > most
      ? [`It lasts ${changed.minutes} minutes.`]
      : []),
  ];
}

const score: TaskScorer<ClassChangeExpected> = ({ output, testCase }) => {
  const { class: given } = testCase.userInput as ChangeSchoolClassParams;
  const problems = findProblems({ expected: testCase.expected ?? { fits: true }, given, output });

  return createFixedScore({
    conclusion: problems.join(" ") || "It changed what was asked.",
    score: problems.length > 0 ? WRONG : RIGHT,
  });
};

export const changeSchoolClassTask: Task<
  ChangeSchoolClassParams,
  ClassChange,
  ClassChangeExpected
> = {
  description: "Change a written class to what its teacher asked in a few words, and nothing else",
  generate: changeSchoolClass,
  id: "change-school-class",
  name: "Change school class",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "The teacher who asked, and then their students",
    reason: "Nobody checks it again before class, and a teacher who has to fix it gives up on it",
    waits: "A teacher at night, with the class on screen",
  },
  score,
  testCases: TEST_CASES,
};
