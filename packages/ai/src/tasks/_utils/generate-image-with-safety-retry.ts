import { getString, stringifyUnknown } from "@zoonk/utils/json";
import { type GenerateImageResult, generateImage } from "ai";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { rewriteImageInputForSafetyRetry } from "../images/image-prompt-safety-rewrite";

type GenerateImageParams = Parameters<typeof generateImage>[0];
type ImagePromptBuilder = ({ input }: { input: string }) => string;

type GenerateImageWithSafetyRetryParams = Omit<GenerateImageParams, "prompt"> & {
  buildPrompt: ImagePromptBuilder;
  input: string;
};

const MAX_ERROR_INSPECTION_DEPTH = 4;

const safetyRejectionSignals = [
  "rejected by the safety system",
  "blocked by the safety system",
  "violates our content policy",
  "content policy",
  "safety policy",
  "safety policies",
  "disallowed content",
  "copyright",
  "trademark",
] as const;

async function rewriteSafetyRejectedImageInput({
  analytics,
  error,
  input,
}: {
  analytics?: AiGenerationContext;
  error: unknown;
  input: string;
}): Promise<string> {
  const { data } = await rewriteImageInputForSafetyRetry({
    analytics,
    errorContext: getErrorInspectionText({ error }),
    input,
  });

  return data.input.trim();
}

function buildGenerateImageParams({
  buildPrompt,
  input,
  ...params
}: GenerateImageWithSafetyRetryParams): GenerateImageParams {
  return { ...params, prompt: buildPrompt({ input }) };
}

/** Retries once, only after a safety rejection; the AI SDK retries transient failures. */
export async function generateImageWithSafetyRetry({
  analytics,
  ...params
}: GenerateImageWithSafetyRetryParams & {
  analytics?: AiGenerationContext;
}): Promise<GenerateImageResult> {
  try {
    return await generateImage(buildGenerateImageParams(params));
  } catch (error) {
    if (!isImageSafetyRejection({ error })) {
      throw error;
    }

    const input = await rewriteSafetyRejectedImageInput({ analytics, error, input: params.input });

    return generateImage(buildGenerateImageParams({ ...params, input }));
  }
}

/** Reads the wording, not the HTTP code: Gateway wraps the same rejection in different errors. */
function isImageSafetyRejection({ error }: { error: unknown }): boolean {
  return saysImageRefused(getErrorInspectionText({ error }));
}

export function saysImageRefused(text: string): boolean {
  const words = text.toLowerCase();
  return safetyRejectionSignals.some((signal) => words.includes(signal));
}

/** Never the request an error carries: our own prompt can name a safety policy or a trademark. */
function getErrorInspectionText({ error, depth = 0 }: { error: unknown; depth?: number }): string {
  if (depth > MAX_ERROR_INSPECTION_DEPTH || error === null || error === undefined) {
    return "";
  }

  if (!(error instanceof Error)) {
    return stringifyUnknown(error);
  }

  const causeText = getErrorInspectionText({ depth: depth + 1, error: error.cause });

  return [error.name, error.message, getString(error, "responseBody"), causeText]
    .filter(Boolean)
    .join("\n");
}
