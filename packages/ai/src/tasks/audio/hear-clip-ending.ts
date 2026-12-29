import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type ClipEndingCheck, checkClipEnding } from "./check-clip-ending";
import { isOpenPhrase } from "./clip-voicing-plan";

export type ClipAddition = Exclude<ClipEndingCheck["added"], "none">;

/**
 * A new lesson waits for its clips. The slowest of 116 checks took 12 seconds, and the next one
 * never answered.
 */
const ENDING_CHECK_TIMEOUT_MS = 20_000;

/** `unchecked` when the check couldn't answer. */
export type ClipEnding = ClipAddition | "clean" | "unchecked";

/**
 * One paid call. When the check can't answer, the clip is kept, since no audio is worse, so its
 * failure is logged here instead of retried. A clip whose replacement must be heard first calls
 * `checkClipEnding` itself.
 */
export async function hearClipEnding({
  analytics,
  audio,
  language,
  text,
}: {
  analytics?: AiGenerationContext;
  audio: Uint8Array;
  language: string;
  text: string;
}): Promise<ClipEnding> {
  if (!isOpenPhrase(text)) {
    return "clean";
  }

  const { data, error } = await safeAsync(() =>
    checkClipEnding({
      abortSignal: AbortSignal.timeout(ENDING_CHECK_TIMEOUT_MS),
      analytics,
      audio,
      language,
      mediaType: "audio/mpeg",
      text,
    }),
  );

  if (error) {
    logWarning("Checking a clip's ending failed:", error.name);
    return "unchecked";
  }

  return data.data.added === "none" ? "clean" : data.data.added;
}
