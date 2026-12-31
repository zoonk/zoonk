import { toError } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type GenerateImageResult, generateImage } from "ai";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { readFailedAttempts } from "../../provenance/gateway-metadata";
import { type ImageCall, buildImageCalls } from "../../provider-options";
import { rewriteImageInputForSafetyRetry } from "../images/image-prompt-safety-rewrite";

type ImageSize = NonNullable<Parameters<typeof generateImage>[0]["size"]>;

type ImageChain = Parameters<typeof buildImageCalls>[0] & {
  prompt: (call: ImageCall) => string;
  size: ImageSize;
};

const REFUSAL_WORDS = [
  "safety system",
  "safety polic",
  "content policy",
  "content management policy",
  "content moderation",
  "content-moderated",
  "request moderated",
  "disallowed content",
  "copyright",
  "trademark",
] as const;

/** Every model asked refused the subject, so asking again changes nothing. */
export class ImageRefusedError extends Error {
  override name = "ImageRefusedError";
}

function isRefusal(answer: string): boolean {
  const words = answer.toLowerCase();
  return REFUSAL_WORDS.some((word) => words.includes(word));
}

/** One that was only down may still draw what the others refuse. */
function isRefusedByEveryModel(error: Error): boolean {
  const models = readFailedAttempts(error);

  return (
    models.length > 0 && models.every((answers) => answers.some((answer) => isRefusal(answer)))
  );
}

async function drawWithCalls({
  calls,
  prompt,
  refused = true,
  size,
}: Pick<ImageChain, "prompt" | "size"> & {
  calls: readonly ImageCall[];
  refused?: boolean;
}): Promise<GenerateImageResult> {
  const [call, ...rest] = calls;

  if (!call) {
    throw new Error("No image model to draw with");
  }

  try {
    return await generateImage({ ...call, maxImagesPerCall: 1, prompt: prompt(call), size });
  } catch (error) {
    const failure = toError(error);
    const isRefused = refused && isRefusedByEveryModel(failure);

    if (rest.length === 0) {
      throw isRefused ? new ImageRefusedError(failure.message, { cause: failure }) : failure;
    }

    logWarning(`${call.model} drew no picture; trying its fallback`, failure.name);
    return drawWithCalls({ calls: rest, prompt, refused: isRefused, size });
  }
}

/**
 * Draws with the task's model, then with each fallback in turn, on options each one accepts.
 * Throws `ImageRefusedError` when all of them refuse the subject.
 */
export function runImageChain({ prompt, size, ...chain }: ImageChain) {
  return drawWithCalls({ calls: buildImageCalls(chain), prompt, size });
}

/**
 * Asks every model for the subject itself first, since another maker often draws a character the
 * first one refuses. Only a subject they all refuse is rewritten into something else, once.
 */
export async function drawPicture({
  analytics,
  buildPrompt,
  input,
  ...chain
}: Omit<ImageChain, "prompt"> & {
  analytics?: AiGenerationContext;
  buildPrompt: (input: string) => string;
  /** The only part of the prompt a rewrite changes. */
  input: string;
}): Promise<GenerateImageResult> {
  try {
    return await runImageChain({ ...chain, prompt: () => buildPrompt(input) });
  } catch (error) {
    if (!(error instanceof ImageRefusedError)) {
      throw error;
    }

    const { data } = await rewriteImageInputForSafetyRetry({
      analytics,
      errorContext: error.message,
      input,
    });

    return runImageChain({ ...chain, prompt: () => buildPrompt(data.input.trim()) });
  }
}
