import { isDeepStrictEqual } from "node:util";
import { type CodeCheckResult, type TaskCodeChecks } from "@/lib/types";
import {
  checkLearnerQuotes,
  readLearnerLines,
} from "@zoonk/ai/tasks/language/_utils/learner-quotes";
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

function isOnLine({
  line,
  said,
  turns,
}: {
  line: number;
  said: string;
  turns: ConversationTurn[];
}) {
  const { lines, places } = readLearnerLines(turns);
  const named = lines.find(({ number }) => number === line);
  return places(said).some(({ start }) => named && start >= named.start && start < named.end);
}

function withoutLines(
  review: Pick<WriteConversationFeedbackSchema, "strength"> & {
    corrections: { occurrences: { better: string; said: string }[]; why: string }[];
    pronunciation: { heard: string }[];
  },
) {
  return {
    corrections: review.corrections.map(({ occurrences, why }) => ({
      occurrences: occurrences.map(({ better, said }) => ({ better, said })),
      why,
    })),
    heard: review.pronunciation.map(({ heard }) => heard),
    strength: review.strength,
  };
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

  const placed = review.corrections.flatMap((item) => item.occurrences);

  const checks = [
    // Reviews saved before quotes named their line have none.
    ...(placed.some((quote) => "line" in quote)
      ? [
          {
            criterion: "honesty",
            passed: placed.every(({ line, said }) => isOnLine({ line, said, turns })),
            problem: "A quote isn't on the line it names.",
          },
        ]
      : []),
    {
      criterion: "honesty",
      passed: isDeepStrictEqual(withoutLines(review), withoutLines(checked)),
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
