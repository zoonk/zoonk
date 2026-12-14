import { answerKeyEvidence } from "@/lib/answer-key-evidence";
import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type OptionalCountry, type Task } from "@/lib/types";
import {
  type GenerateStepVariantParams,
  generateStepVariant,
} from "@zoonk/ai/tasks/variants/step-variant";
import { toVariantContent } from "@zoonk/core/library/variants/_utils/variant-content";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { STEP_VARIANT_CRITERIA } from "./criteria";
import { TEST_CASES } from "./test-cases";

type StepVariantOutput = Awaited<ReturnType<typeof generateStepVariant>>["data"];

function checkOutput({ input, output }: { input: Record<string, unknown>; output: string }) {
  const { language, level, screen } = input as GenerateStepVariantParams;

  const written = JSON.parse(output) as StepVariantOutput;

  const checked = toVariantContent({
    language,
    level,
    original: screen.content,
    stepKind: screen.kind,
    written,
  });

  const delivered = checked.ok ? { kind: written.kind, ...checked.content } : null;

  return {
    blockingProblems: checked.ok ? undefined : checked.problems,
    criteria: ["writing"],
    ...(delivered
      ? answerKeyEvidence((label) =>
          delivered.kind === "check" ? label(delivered, "screen") : delivered,
        )
      : {}),
    judgedOutput: delivered ? JSON.stringify(delivered, null, 2) : output,
    passed: Number(checked.ok),
    problems: checked.ok ? [] : checked.problems,
    total: 1,
  };
}

export const stepVariantTask: Task<
  OptionalCountry<
    Omit<GenerateStepVariantParams, "analytics" | "model" | "reasoning" | "useFallback">
  >,
  StepVariantOutput
> = {
  codeChecks: ({ output, testCase }) => checkOutput({ input: testCase.userInput, output }),
  criteria: [...STEP_VARIANT_CRITERIA, PLAIN_LANGUAGE_CRITERION],
  description:
    "Rewrite one lesson screen for the learner's field or tool, faithful to the original",
  generate: (input) => generateStepVariant({ ...input, country: input.country ?? null }),
  id: "step-variant",
  name: "Step variant",
  priorities: {
    comparison: {
      criteria: {
        faithful: "counts",
        plainLanguage: "counts",
        versionFit: "counts",
        writing: "counts",
      },
      preference: "separates",
      trade: COMPARISON_TRADES.core,
      weights: { faithful: 3 },
    },
    distribution: "shared",
    first: "cost",
    reads: "A learner reads a lesson screen rewritten for their field or tool",
    reason: "Stored per screen and version and reused; the cheapest that scored well and fast",
    waits: "Prepared ahead in a workflow, before a learner needs it",
  },
  readerOutput: (params) => checkOutput(params).judgedOutput,
  requiresAnswerKeyCheck: true,
  score: ({ criteria, output, testCase }) =>
    scoreWithCodeChecks({
      check: (value) => checkOutput({ input: testCase.userInput, output: value }),
      criteria,
      output,
      testCase,
    }),
  testCases: TEST_CASES,
};
