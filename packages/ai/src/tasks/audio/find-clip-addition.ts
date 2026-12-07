import { safeAsync } from "@zoonk/utils/error";
import { logError } from "@zoonk/utils/logger";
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

/**
 * Null when nothing was added, and when the check can't answer: no audio is worse. Nobody waits on
 * it: a clip a learner asks for is checked after it plays (`checkSpeechClipEnding` in core).
 */
export async function findClipAddition({
  analytics,
  audio,
  language,
  text,
}: {
  analytics?: AiGenerationContext;
  audio: Uint8Array;
  language: string;
  text: string;
}): Promise<ClipAddition | null> {
  if (!isOpenPhrase(text)) {
    return null;
  }

  const { data, error } = await safeAsync(() =>
    checkClipEnding({ analytics, audio, language, mediaType: "audio/mpeg", text }),
  );

  if (error) {
    logError("Checking a clip's ending failed:", error.name);
    return null;
  }

  return data.data.added === "none" ? null : data.data.added;
}
