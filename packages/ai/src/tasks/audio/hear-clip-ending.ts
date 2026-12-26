import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type ClipEndingCheck, checkClipEnding } from "./check-clip-ending";
import { isOpenPhrase } from "./clip-voicing-plan";

export type ClipAddition = Exclude<ClipEndingCheck["added"], "none">;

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
    checkClipEnding({ analytics, audio, language, mediaType: "audio/mpeg", text }),
  );

  if (error) {
    logWarning("Checking a clip's ending failed:", error.name);
    return "unchecked";
  }

  return data.data.added === "none" ? "clean" : data.data.added;
}
