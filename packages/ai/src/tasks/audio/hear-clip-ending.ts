import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type ClipEndingCheck, checkClipEnding } from "./check-clip-ending";

/**
 * Voices finish a phrase left open, such as "vivo in" or "vivo in…"; a sentence ends where its
 * text does, even inside quotes or brackets ("「ありがとう。」", "« Fin. »").
 */
const SENTENCE_END = /(?<![.…])\p{Sentence_Terminal}[\s\p{Pe}\p{Pf}"']*$/u;

export type ClipAddition = Exclude<ClipEndingCheck["added"], "none">;

/** Only a clip of an open phrase can say more than its text, so only those owe a check. */
export function isOpenPhrase(text: string): boolean {
  return !SENTENCE_END.test(text);
}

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
