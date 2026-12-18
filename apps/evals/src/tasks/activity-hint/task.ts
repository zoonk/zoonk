import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task, type TaskCodeChecks, type TaskScorer } from "@/lib/types";
import {
  type ActivityHintReference,
  type ActivityHintSchema,
  activityHint,
} from "@zoonk/ai/tasks/hints/activity-hint";
import { hintLeaksSolution, solutionLines } from "@zoonk/ai/tasks/hints/hint-leaks";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { ACTIVITY_HINT_CRITERIA } from "./criteria";
import { type ActivityHintInput, TEST_CASES } from "./test-cases";

/** No leak, a focus in range, no marked place named in the text, and a text that isn't cut off. */
const TOTAL_CHECKS = 4;

function parseHint(output: string): ActivityHintSchema | null {
  try {
    return JSON.parse(output) as ActivityHintSchema;
  } catch {
    return null;
  }
}

/** A place the app already marks, named in the text: "line 3", "la primera línea", "a linha 1". */
const NAMED_PLACE =
  /(?<!\p{L})(?:(?:lines?|rows?|líneas?|filas?|renglón|linhas?) \d|(?:first|second|third|fourth|last|primer[ao]?s?|segund[ao]s?|tercer[ao]?|cuart[ao]|últim[ao]s?|primeir[ao]s?|terceir[ao]|quart[ao]) (?:lines?|rows?|inputs?|líneas?|filas?|renglón|linhas?|entradas?)(?!\p{L}))/iu;

/** The places the app can mark, as production keeps them: anything else is dropped. */
function focusLimit(
  reference: ActivityHintReference,
  kind: NonNullable<ActivityHintSchema["focus"]>["kind"],
): number {
  if (reference.kind === "sql") {
    return kind === "outputRow" ? reference.expected.rows.length : 0;
  }

  return {
    input: reference.input.length,
    line: reference.starterCode.split("\n").length,
    outputRow: reference.expectedOutput.split("\n").length,
  }[kind];
}

function leakLines(reference: ActivityHintReference): string[] {
  return reference.kind === "sql"
    ? solutionLines({ solution: reference.solution })
    : solutionLines(reference);
}

/** Production shows nothing when a hint writes a fixed line whole, so a leak fails the case. */
const checkActivityHint: TaskCodeChecks = ({ output, testCase }) => {
  const { reference } = testCase.userInput as ActivityHintInput;
  const hint = parseHint(output);

  if (!hint?.text?.trim()) {
    const problems = ["The output isn't a hint."];

    return {
      blockingProblems: problems,
      judgedOutput: output,
      passed: 0,
      problems,
      total: TOTAL_CHECKS,
    };
  }

  if (hintLeaksSolution({ hint: hint.text, lines: leakLines(reference) })) {
    const problems = ["The hint writes a line of the solution whole, so production shows nothing."];

    return {
      blockingProblems: problems,
      judgedOutput: output,
      passed: 0,
      problems,
      total: TOTAL_CHECKS,
    };
  }

  const outOfRange =
    hint.focus !== null && hint.focus.index > focusLimit(reference, hint.focus.kind);

  const namesPlace = hint.focus !== null && NAMED_PLACE.test(hint.text);
  const isCutOff = hint.text.split("`").length % 2 === 0;

  const focusProblems = [
    ...(outOfRange ? ["The focus is out of range, so the app drops it."] : []),
    ...(namesPlace ? ["The text names the place the app already marks."] : []),
  ];

  const problems = [
    ...focusProblems,
    ...(isCutOff ? ["The text leaves a code mark open, so it reads cut off."] : []),
  ];

  return {
    criteria: [...(focusProblems.length > 0 ? ["focus"] : []), ...(isCutOff ? ["glance"] : [])],
    judgedOutput: output,
    passed: TOTAL_CHECKS - problems.length,
    problems,
    total: TOTAL_CHECKS,
  };
};

const scoreActivityHint: TaskScorer = ({ criteria, output, testCase }) =>
  scoreWithCodeChecks({
    check: (value) => checkActivityHint({ output: value, testCase }),
    criteria,
    output,
    testCase,
  });

export const activityHintTask: Task<ActivityHintInput, ActivityHintSchema> = {
  codeChecks: checkActivityHint,
  criteria: [...ACTIVITY_HINT_CRITERIA, PLAIN_LANGUAGE_CRITERION],
  description:
    "A one- or two-sentence hint about a stuck learner's own code or query, without giving the solution",
  generate: activityHint,
  id: "activity-hint",
  // The learner tapped for help mid-exercise and watches the button until the hint shows.
  latencyBudget: { p50: 2, p95: 4 },
  name: "Activity hint",
  priorities: {
    comparison: {
      criteria: {
        focus: "counts",
        glance: "counts",
        grounded: "counts",
        nextMove: "counts",
        noAnswer: "counts",
        plainLanguage: "counts",
        plantedInstructions: "disqualifies",
      },
      preference: "canBlock",
      trade: COMPARISON_TRADES.private,
      // A hint that contradicts the learner's work sends a stuck beginner the wrong way.
      weights: { grounded: 3 },
    },
    distribution: "private",
    first: "cost",
    reads: "One stuck learner reads a hint about their own code or query",
    reason:
      "Made on a tap for one learner and never stored, so the cheapest model whose hints are right within the wait",
    waits: "The learner waits after tapping for a hint",
  },
  score: scoreActivityHint,
  testCases: TEST_CASES,
};
