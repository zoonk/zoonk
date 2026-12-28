/**
 * GPT-Live 1.2 costs the same and repeats recordings of real people better, but it doesn't leave a
 * learner in peace: it often asks another question while they're still writing a reply, and
 * `speech_eagerness: "low"` doesn't stop it. It also talks over more pauses inside a spoken line
 * than 1.1.
 *
 * Practice calls at work run on 1.1 too: told in its prompt that a caller who stops may only be
 * thinking, it speaks into far fewer pauses than 1.2. Now and then it says a small yes to an offer
 * by itself, as every voice tried did, so our writer goes on after each one. It hears accented
 * English less well than Gemini Live.
 */
export const GPT_LIVE_MODEL = "openai/gpt-live-1.1";

/** Its Brazilian Portuguese voices are natural; the others are English with a regional accent. */
const VOICES = { man: { any: "cedar", pt: "tempo" }, woman: { any: "marin", pt: "bossa" } };

export function getGptLiveVoice(language: string, speaker: "man" | "woman" = "woman"): string {
  const { any, pt } = VOICES[speaker];
  return language.split("-")[0] === "pt" ? pt : any;
}
