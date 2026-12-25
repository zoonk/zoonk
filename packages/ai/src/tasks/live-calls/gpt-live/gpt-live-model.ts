/**
 * GPT-Live 1.2 (22 Dec 2026) costs the same and repeats recordings of real people better, 80 of 105
 * right to 1.1's 42 of 70, but it doesn't leave a learner in peace: it asked another question while
 * they were still writing a reply in 25 of 36 typed calls (1.1: 6 of 36), and `speech_eagerness:
 * "low"` didn't stop it (18 of 24). It talked over 23 of 70 pauses inside a spoken line, 1.1 over 18
 * of 70, both on "low".
 *
 * Practice calls at work run on it too (24 Dec 2026). Told in its prompt that a caller who stops may
 * only be thinking, 1.1 spoke into 1 of 12 pauses of 1.1 and 1.4 s, and 1.2 into 6. Now and then it
 * says a small yes to an offer by itself, as every voice tried did, so our writer goes on after each
 * one. What our writer gives it comes after about 1.5 s, and it hears accented English less well
 * than Gemini Live.
 */
export const GPT_LIVE_MODEL = "openai/gpt-live-1.1";

/** Its Brazilian Portuguese voices are natural; the others are English with a regional accent. */
const VOICES = { man: { any: "cedar", pt: "tempo" }, woman: { any: "marin", pt: "bossa" } };

export function getGptLiveVoice(language: string, speaker: "man" | "woman" = "woman"): string {
  const { any, pt } = VOICES[speaker];
  return language.split("-")[0] === "pt" ? pt : any;
}
