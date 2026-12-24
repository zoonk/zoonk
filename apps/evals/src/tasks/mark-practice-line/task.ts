import { type CodeCheckResult, type Task } from "@/lib/types";
import {
  type MarkPracticeLineParams,
  type MarkedPracticeLine,
  markPracticeLine,
} from "@zoonk/ai/tasks/practice/mark-practice-line";
import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { type ExpectedMarks } from "./bank";
import { TEST_CASES } from "./test-cases";

/** A list names what has to be in it, since a line can honestly do more. An empty one has to be empty. */
function isRight({ is, should }: { is: unknown; should: unknown }): boolean {
  return Array.isArray(should) && Array.isArray(is) && should.length > 0
    ? should.every((index) => is.includes(index))
    : JSON.stringify(should) === JSON.stringify(is);
}

/** Only the marks a case names are checked: the others could honestly go either way. */
function checkMarks({
  expected,
  output,
}: {
  expected: ExpectedMarks;
  output: MarkedPracticeLine;
}): CodeCheckResult {
  const { danger = null, ...marks } = expected;
  const names = Object.keys(NO_MARKS) as (keyof typeof NO_MARKS)[];

  const wrong = names.filter(
    (name) => name in marks && !isRight({ is: output.marks[name], should: marks[name] }),
  );

  const problems = [
    ...wrong.map(
      (name) =>
        `${name} should be ${JSON.stringify(marks[name])}, got ${JSON.stringify(output.marks[name])}`,
    ),
    ...(output.danger === danger ? [] : [`danger should be ${danger}, got ${output.danger}`]),
  ];

  const total = Object.keys(marks).length + 1;
  return { passed: total - problems.length, problems, total };
}

export const markPracticeLineTask: Task<MarkPracticeLineParams, MarkedPracticeLine, ExpectedMarks> =
  {
    codeChecks: ({ output, testCase }) =>
      checkMarks({
        expected: testCase.expected ?? {},
        output: JSON.parse(output) as MarkedPracticeLine,
      }),
    description: "Mark what somebody did in one line of a practice, from its words alone",
    generate: markPracticeLine,
    id: "mark-practice-line",
    latencyBudget: { p50: 2, p95: 3 },
    name: "Practice marks",
    priorities: {
      distribution: "private",
      first: "quality",
      reads: "Core's rules, which move the other person's mood",
      reason:
        "A wrong mark makes the other person unfair, and one that comes late makes them slow. It runs on every line, inside the wait for the answer.",
      waits: "Somebody waits for the other person's answer, which starts after the marks",
    },
    testCases: TEST_CASES,
  };
