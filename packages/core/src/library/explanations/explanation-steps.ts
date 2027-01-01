import { type QuickExplanation } from "@zoonk/ai/tasks/explain/quick-explanation";
import { checkQuickExplanation } from "@zoonk/ai/tasks/explain/quick-explanation-checks";
import { type StepKind } from "@zoonk/db";
import { getOptionId, shuffleAnswerOptions } from "../_utils/answer-options";
import { safeParseStepContent } from "../steps/contract/step-contract";

export type ExplanationStep = { content: object; kind: StepKind };

type CheckOption = QuickExplanation["check"]["options"][number];

function toCheckOption(option: CheckOption, index: number) {
  return {
    id: getOptionId(index),
    isCorrect: option.isCorrect,
    reason: option.feedback,
    text: option.text,
  };
}

function toCheckStep({ options, question }: QuickExplanation["check"]): ExplanationStep {
  return {
    content: {
      basis: null,
      options: shuffleAnswerOptions(options).map((option, index) => toCheckOption(option, index)),
      question,
    },
    kind: "check",
  };
}

function toSteps(explanation: QuickExplanation): ExplanationStep[] {
  return [
    ...explanation.screens.map(({ image, text, title }) => ({
      content: { image: image ?? undefined, text, title },
      kind: "explanation" as const,
    })),
    toCheckStep(explanation.check),
    { content: { ideas: explanation.recap.map((text) => ({ text })) }, kind: "summary" },
  ];
}

export function toExplanationSteps(explanation: QuickExplanation): {
  problems: string[];
  steps: ExplanationStep[];
} {
  const checked = toSteps(explanation).map((step, index) => {
    const parsed = safeParseStepContent(step.kind, step.content);

    return parsed.success
      ? { problem: null, step: { content: parsed.data, kind: step.kind } }
      : { problem: `Screen ${index + 1} (${step.kind}) breaks the step contract.`, step };
  });

  return {
    problems: [
      ...checkQuickExplanation(explanation),
      ...checked.flatMap((entry) => (entry.problem ? [entry.problem] : [])),
    ],
    steps: checked.map((entry) => entry.step),
  };
}
