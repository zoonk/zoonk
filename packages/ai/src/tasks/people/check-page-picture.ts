import "server-only";
import { decideBoolean } from "../../evaluate/decisions";
import { evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import instructions from "./check-page-picture.prompt.md";

/**
 * On 86 pictures, nearly all public domain (28 Dec 2026), Decider V1.3 refused 34 of the 35 that must
 * stay off (wounds, blood, painted nudes, weapons for sale, symbols of hate) and 1 of the 47 that may
 * stay. Jev 1.16.0 refused all but one and 6 that may stay. Luna let 9 through, a third of the nudes
 * among them, so it isn't the fallback. No photo of a nude person was tried, and we
 * found no published number for one. Per 1k: $0.018, $0.039 and $0.37.
 */
const EVALUATION_MODEL = "perplexity/pplx-decider-v1.3";
const FALLBACK_EVALUATION_MODEL = "typesafe-ai/jev-1.16.0";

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
