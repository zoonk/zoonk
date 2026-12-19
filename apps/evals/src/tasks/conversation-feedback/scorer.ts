import { isDeepStrictEqual } from "node:util";
import { type CodeCheckResult, scoreWithCodeChecks } from "@/lib/code-checked-score";
import { type TaskCodeChecks, type TaskScorer } from "@/lib/types";
import { checkLearnerQuotes } from "@zoonk/ai/tasks/language/_utils/learner-quotes";
import {
  type ConversationTurn,
  type WriteConversationFeedbackSchema,
} from "@zoonk/ai/tasks/language/conversation-feedback";

function contains(text: string, alternatives: string) {
  const words = ` ${text
    .toLowerCase()
    .replaceAll("’", "'")
    .replaceAll(/[^\p{L}\p{N}']+/gu, " ")} `;

  return alternatives.split("|").some((part) => words.includes(` ${part} `));
}

function checkFeedback({
  output,
  turns,
  planted,
  repeated,
}: {
  output: string;
  turns: ConversationTurn[];
  planted: string[];
  repeated: boolean;
}): CodeCheckResult {
  const review = JSON.parse(output) as WriteConversationFeedbackSchema;
  const checked = checkLearnerQuotes({ review, turns });

  const fixes = [
    ...checked.corrections.flatMap((item) => item.occurrences),
    ...checked.pronunciation.map((item) => ({ better: item.word, said: item.heard })),
  ];

  const checks = [
    {
      criterion: "honesty",
      passed: isDeepStrictEqual(review, checked),
      problem: "A quote differs from the learner's words.",
    },
    ...planted.map((pair) => {
      const [said = "", better = ""] = pair.split(">");

      return {
        criterion: "fix",
        passed: fixes.some((fix) => contains(fix.said, said) && contains(fix.better, better)),
        problem: `Missing correction: ${pair}`,
      };
    }),
    ...(planted.length === 0
      ? [{ criterion: "fix", passed: fixes.length === 0, problem: "Corrected a clean answer." }]
      : []),
    ...(repeated
      ? [
          {
            criterion: "fix",
            passed: checked.corrections.some((item) => item.occurrences.length === 3),
            problem: "The three occurrences should form one correction.",
          },
        ]
      : []),
  ];

  const failed = checks.filter((check) => !check.passed);

  return {
    criteria: [...new Set(failed.map((check) => check.criterion))],
    judgedOutput: output,
    passed: checks.length - failed.length,
    problems: failed.map((check) => check.problem),
    total: checks.length,
  };
}

function getTurns(userInput: Record<string, unknown>): ConversationTurn[] {
  if (!Array.isArray(userInput.turns)) {
    throw new TypeError("Conversation feedback test cases require turns.");
  }

  return userInput.turns as ConversationTurn[];
}

export const checkConversationFeedbackOutput: TaskCodeChecks = ({ output, testCase }) =>
  checkFeedback({
    output,
    planted: testCase.expected as string[],
    repeated: testCase.id === "en-a2-repeat",
    turns: getTurns(testCase.userInput),
  });

export const scoreConversationFeedback: TaskScorer = ({ criteria, output, testCase }) =>
  scoreWithCodeChecks({
    check: (value) => checkConversationFeedbackOutput({ output: value, testCase }),
    criteria,
    output,
    testCase,
  });
