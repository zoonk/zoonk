import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { getIpaDistance } from "../language/_utils/ipa-similarity";
import { writeWordIpa } from "../language/word-ipa";
import {
  type ClipVoicingInput,
  type ClipVoicingPlan,
  type LookAlike,
  buildClipVoicingPlan,
  owesWordIpa,
} from "./clip-voicing-plan";

/**
 * Readings at most one sound apart, like German "Kino" /ˈkiːno/ and English /ˈkiːnoʊ/, differ like
 * an accent, and an accent beats silence. Listens can't be trusted there: on 20 Dec 2026 every
 * model tried (Gemini 3.5 Flash Lite, Gemini 3.8 Flash, MiMo V2.6 Flash and Pro) heard a German
 * "Kino" clip as English in 2 or 3 of 3 runs, and production's listens left "Kino" silent.
 */
const ACCENT_SOUNDS = 1;

/**
 * Null when English says the same sounds, or all but one (Finnish "än", German "Kino"), since no
 * clip could be heard closer to one reading than the other, and when the IPA couldn't be written:
 * the word is still voiced, as no audio is worse, so that failure is logged here instead of retried.
 */
async function findLookAlike({
  analytics,
  language,
  text,
}: {
  analytics?: AiGenerationContext;
  language: string;
  text: string;
}): Promise<LookAlike | null> {
  const { data, error } = await safeAsync(() => writeWordIpa({ analytics, language, word: text }));

  if (error) {
    logWarning("Writing a word's IPA failed; voicing it without:", error.name);
    return null;
  }

  const { englishIpa, ipa } = data.data;

  if (!englishIpa || !ipa || getIpaDistance(ipa, englishIpa) <= ACCENT_SOUNDS) {
    return null;
  }

  return { englishIpa, ipa };
}

/** At most one paid call: a single non-English word gets its IPA. */
export async function planClipVoicing({
  analytics,
  ...input
}: ClipVoicingInput & { analytics?: AiGenerationContext }): Promise<ClipVoicingPlan> {
  const { language, text } = input;
  const lookAlike = owesWordIpa(input) ? await findLookAlike({ analytics, language, text }) : null;

  return buildClipVoicingPlan({ ...input, lookAlike });
}
