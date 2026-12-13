import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { checkWordPronunciation } from "../language/check-word-pronunciation";
import { type ClipReading } from "./judge-clip";
import { type LookAlike } from "./plan-clip-voicing";

/** Flash Lite checks a clip in 1.5 s p95; one MiMo check took 186 s in its eval (8 Nov 2026). */
const PRONUNCIATION_CHECK_TIMEOUT_MS = 15_000;

/**
 * One paid call. A listen that can't answer keeps the clip, since the IPA already steers the voice
 * and no audio is worse, so its failure is logged here instead of retried.
 */
export async function hearClipReading({
  analytics,
  audio,
  language,
  lookAlike,
  text,
}: {
  analytics?: AiGenerationContext;
  audio: Uint8Array;
  language: string;
  lookAlike: LookAlike;
  text: string;
}): Promise<ClipReading> {
  const { data, error } = await safeAsync(() =>
    checkWordPronunciation({
      abortSignal: AbortSignal.timeout(PRONUNCIATION_CHECK_TIMEOUT_MS),
      analytics,
      audio,
      englishIpa: lookAlike.englishIpa,
      ipa: lookAlike.ipa,
      language,
      mediaType: "audio/mpeg",
      word: text,
    }),
  );

  if (error) {
    logWarning("Checking a word's pronunciation failed:", error.name);
    return "noAnswer";
  }

  return data.data.soundsNative ? "native" : "nonNative";
}
