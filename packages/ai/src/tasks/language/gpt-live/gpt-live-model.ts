/**
 * GPT-Live 1.2 (22 Dec 2026) costs the same and repeats recordings of real people better, 80 of 105
 * right to 1.1's 42 of 70, but it doesn't leave a learner in peace: it asked another question while
 * they were still writing a reply in 25 of 36 typed calls (1.1: 6 of 36), and `speech_eagerness:
 * "low"` didn't stop it (18 of 24). It talked over 23 of 70 pauses inside a spoken line, 1.1 over 18
 * of 70, both on "low".
 */
export const GPT_LIVE_MODEL = "openai/gpt-live-1.1";

/** Its Brazilian Portuguese voice is natural; the others are English with a regional accent. */
export function getGptLiveVoice(targetLanguage: string): string {
  return targetLanguage.split("-")[0] === "pt" ? "bossa" : "marin";
}
