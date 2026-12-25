import { classify } from "@zoonk/ai/evaluate/classify";
import { decideBoolean } from "@zoonk/ai/evaluate/decisions";
import { evaluateQuestions } from "@zoonk/ai/evaluate/evaluate-questions";
import { type Experimental_DecisionQuestion } from "ai";
import { createFixedScore } from "./score";
import { type TaskScorer } from "./types";

type EvaluationInput<TInput> = TInput & { model: string };
type BooleanQuestion = Extract<Experimental_DecisionQuestion, { type: "boolean" }>;

/**
 * Evals decide at the cutoff production decides with, so a model is ranked as it would behave there.
 * A classifier production doesn't decide with is scored at even odds.
 */
const EVEN_ODDS = 0.5;

const EVAL_TASK = "evals";

export function createChoiceEvaluation<TInput, LABEL extends string, TOutput>({
  classifier,
  toOutput,
}: {
  classifier: {
    instructions: string;
    labels: Readonly<Record<LABEL, string>>;
    toInput: (input: TInput) => Record<string, string>;
  };
  toOutput: (label: LABEL) => TOutput;
}) {
  return async (input: EvaluationInput<TInput>) => {
    const result = await classify({
      input: classifier.toInput(input),
      instructions: classifier.instructions,
      labels: classifier.labels,
      model: input.model,
      task: EVAL_TASK,
    });

    return {
      data: toOutput(result.choice),
      probabilities: result.probabilities,
      systemPrompt: classifier.instructions,
      usage: result.usage,
      userPrompt: result.state,
    };
  };
}

export function createBooleanEvaluation<TInput, TOutput>({
  classifier,
  toOutput,
}: {
  classifier: {
    question: BooleanQuestion & { instructions: string };
    threshold?: number;
    toInput: (input: TInput) => Record<string, string>;
  };
  toOutput: (value: boolean) => TOutput;
}) {
  return async (input: EvaluationInput<TInput>) => {
    const run = await evaluateQuestions({
      input: classifier.toInput(input),
      model: input.model,
      questions: { answer: classifier.question },
      task: EVAL_TASK,
    });

    const { probability } = run.answers.answer;

    return {
      data: toOutput(decideBoolean({ probability, threshold: classifier.threshold ?? EVEN_ODDS })),
      probabilities: { true: probability },
      systemPrompt: classifier.question.instructions,
      usage: run.usage,
      userPrompt: run.state,
    };
  };
}

export function createBooleanScorer<TField extends string>({
  field,
  labels,
  missedScore = { no: 6, yes: 6 },
}: {
  field: TField;
  labels: { no: string; yes: string };
  missedScore?: { no: number; yes: number };
}): TaskScorer<Record<TField, boolean>> {
  return ({ output, testCase }) => {
    const predicted = (JSON.parse(output) as Record<TField, boolean>)[field];
    const expected = testCase.expected?.[field];
    const answer = expected ? "yes" : "no";

    const classification = {
      expected: labels[answer],
      predicted: labels[predicted ? "yes" : "no"],
    };

    return {
      ...createFixedScore({
        conclusion: `Expected ${classification.expected}; got ${classification.predicted}.`,
        score: predicted === expected ? 10 : missedScore[answer],
      }),
      classification,
    };
  };
}
