import "server-only";
import { decideBoolean } from "../../evaluate/decisions";
import { evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import instructions from "./check-page-picture.prompt.md";

/**
 * On 17 pictures (28 Dec 2026), Decider V1.3, Jev 1.16.0 and Luna told them all apart, at $0.017,
 * $0.038 and $0.37 per 1k. The cases hold words, papers and drawings: nudity and injuries were never
 * tried on any of them.
 */
const EVALUATION_MODEL = "perplexity/pplx-decider-v1.3";
const FALLBACK_EVALUATION_MODEL = "openai/gpt-6-luna";

const REFUSED_AT = 0.5;

/** Whether a picture must stay off a public page. */
export async function checkPagePicture({
  analytics,
  image,
  model = EVALUATION_MODEL,
  useFallback = true,
}: {
  analytics?: AiGenerationContext;
  image: { data: Uint8Array; mediaType: "image/jpeg" | "image/png" };
  model?: string;
  useFallback?: boolean;
}) {
  const { answers, ...run } = await evaluateQuestions({
    analytics,
    fallbackModel: useFallback ? FALLBACK_EVALUATION_MODEL : undefined,
    files: [image],
    input: { PLACE: "A public page about one person" },
    model,
    questions: {
      refused: {
        criteria: { false: "It may stay on the page.", true: "It must stay off the page." },
        instructions,
        type: "boolean",
      },
    },
    task: "check-page-picture",
  });

  const { probability } = answers.refused;

  return {
    ...run,
    probability,
    refused: decideBoolean({ probability, threshold: REFUSED_AT }),
    systemPrompt: instructions,
  };
}
