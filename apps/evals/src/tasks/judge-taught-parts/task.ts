import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type JudgeTaughtPartsParams,
  type TaughtPartsJudgement,
  judgeTaughtParts,
} from "@zoonk/ai/tasks/schools/judge-taught-parts";
import { TEST_CASES, type TaughtPartsExpected } from "./test-cases";

const checkVerdicts: TaskCodeChecks<TaughtPartsExpected> = ({ output, testCase }) => {
  const { parts } = JSON.parse(output) as TaughtPartsJudgement;
  const taught = testCase.expected?.taught ?? [];

  const problems = taught.flatMap((isTaught, index) => {
    const verdict = parts.find(({ part }) => part === index + 1);

    return verdict?.isTaught === isTaught
      ? []
      : [
          `Part ${String(index + 1)} should be ${isTaught ? "taught" : "not taught"}: ${verdict?.shown ?? "no answer"} ${verdict?.done ?? ""}`,
        ];
  });

  return {
    judgedOutput: output,
    passed: taught.length - problems.length,
    problems,
    total: taught.length,
  };
};

export const judgeTaughtPartsTask: Task<
  JudgeTaughtPartsParams,
  TaughtPartsJudgement,
  TaughtPartsExpected
> = {
  codeChecks: checkVerdicts,
  description: "Say which parts of a school's curriculum a finished lesson teaches",
  generate: judgeTaughtParts,
  id: "judge-taught-parts",
  name: "Judge what a school's lesson teaches",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads:
      "The writer fixes what it says is missing, and only a part it calls taught counts as taught",
    reason: "A school shows it as the proof that its curriculum was taught",
    waits: "Nobody: it's written ahead with the class",
  },
  testCases: TEST_CASES,
};
