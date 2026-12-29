import "server-only";
import { chunk } from "@zoonk/utils/chunk";
import { decideBoolean } from "../../evaluate/decisions";
import { evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import instructions from "./check-page-words.prompt.md";

/**
 * On 14 pages in 5 languages, 3 runs each (28 Dec 2026), Decider V1.3 judged all 357 rows right at
 * $0.09 per 1k pages and 0.72 s p50. Jev 1.16.0 missed 3 at $0.10, and Gemini Decision 2 failed on 2
 * of the 14 pages. Luna got one run's 119 right at $1.41, so it's the fallback.
 */
const EVALUATION_MODEL = "perplexity/pplx-decider-v1.3";
const FALLBACK_EVALUATION_MODEL = "openai/gpt-6-luna";

const REFUSED_AT = 0.6;

const ROWS_A_CALL = 12;

function toField(index: number): string {
  return `ROW_${index + 1}`;
}

function toQuestion(field: string) {
  return {
    criteria: { false: "It may stay on the page.", true: "It must stay off the page." },
    instructions: `${instructions}\n\nThe field to judge: \`${field}\`.`,
    type: "boolean",
  } as const;
}

async function checkRows({
  analytics,
  model,
  rows,
  useFallback,
}: {
  analytics?: AiGenerationContext;
  model: string;
  rows: readonly string[];
  useFallback: boolean;
}) {
  const fields = rows.map((text, index) => [toField(index), text] as const);

  const { answers, ...run } = await evaluateQuestions({
    analytics,
    fallbackModel: useFallback ? FALLBACK_EVALUATION_MODEL : undefined,
    input: Object.fromEntries(fields),
    model,
    questions: Object.fromEntries(fields.map(([field]) => [field, toQuestion(field)])),
    task: "check-page-words",
  });

  const verdicts = fields.map(([field]) => {
    const answer = answers[field];

    if (!answer) {
      throw new Error(`No verdict on ${field}`);
    }

    return decideBoolean({ probability: answer.probability, threshold: REFUSED_AT });
  });

  return { run, verdicts };
}

/** For each row, in order, whether it must stay off a public page. */
export async function checkPageWordRows({
  analytics,
  model = EVALUATION_MODEL,
  rows,
  useFallback = true,
}: {
  analytics?: AiGenerationContext;
  model?: string;
  rows: readonly string[];
  useFallback?: boolean;
}) {
  const checked = await Promise.all(
    chunk(rows, ROWS_A_CALL).map((batch) =>
      checkRows({ analytics, model, rows: batch, useFallback }),
    ),
  );

  return {
    refused: checked.flatMap(({ verdicts }) => verdicts),
    runs: checked.map(({ run }) => run),
    systemPrompt: instructions,
  };
}
