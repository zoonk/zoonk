/**
 * GPT-Live 1.2 costs the same and repeats recordings of real people better, but it doesn't leave a
 * learner in peace: it often asks another question while they're still writing a reply, and
 * `speech_eagerness: "low"` doesn't stop it. It also talks over more pauses inside a spoken line
 * than 1.1.
 */
export const GPT_LIVE_MODEL = "openai/gpt-live-1.1";

/** Its Brazilian Portuguese voice is natural; the others are English with a regional accent. */
export function getGptLiveVoice(targetLanguage: string): string {
  return targetLanguage.split("-")[0] === "pt" ? "bossa" : "marin";
}
