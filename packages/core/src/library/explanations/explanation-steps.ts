import { type QuickExplanation } from "@zoonk/ai/tasks/explain/quick-explanation";
import { checkQuickExplanation } from "@zoonk/ai/tasks/explain/quick-explanation-checks";
import { type StepKind } from "@zoonk/db";
import { getOptionId, shuffleAnswerOptions } from "../_utils/answer-options";
import { type ChartVisual, safeParseStepContent } from "../steps/contract/step-contract";

export type ExplanationStep = { content: object; kind: StepKind };

/** A chart one screen shows in place of its picture; `screen` counts from 1, as its writer does. */
export type ExplanationChart = { screen: number; visual: ChartVisual };

type Screen = QuickExplanation["screens"][number];
type CheckOption = QuickExplanation["check"]["options"][number];

function toExplanationScreen({ screen, visual }: { screen: Screen; visual?: ChartVisual }) {
  return {
    text: screen.text,
    title: screen.title,
    ...(visual ? { visual } : { image: screen.image ?? undefined }),
  };
}

function toCheckOption(option: CheckOption, index: number) {
  return {
    id: getOptionId(index),
    isCorrect: option.isCorrect,
    reason: option.feedback,
    text: option.text,
  };
}

export function toCheckStep({ options, question }: QuickExplanation["check"]): ExplanationStep {
  return {
    content: {
      basis: null,
      options: shuffleAnswerOptions(options).map((option, index) => toCheckOption(option, index)),
      question,
    },
    kind: "check",
  };
}

function toSteps(explanation: QuickExplanation, chart: ExplanationChart | null): ExplanationStep[] {
  return [
    ...explanation.screens.map((screen, index) => ({
      content: toExplanationScreen({
        screen,
        visual: chart?.screen === index + 1 ? chart.visual : undefined,
      }),
      kind: "explanation" as const,
    })),
    toCheckStep(explanation.check),
    { content: { ideas: explanation.recap.map((text) => ({ text })) }, kind: "summary" },
  ];
}

export function toExplanationSteps(
  explanation: QuickExplanation,
  chart: ExplanationChart | null = null,
): { problems: string[]; steps: ExplanationStep[] } {
  const checked = toSteps(explanation, chart).map((step, index) => {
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
