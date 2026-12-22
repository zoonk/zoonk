/**
 * The calls of the first store apps (v2.13.0), which speak only GPT-Live's events. Every newer
 * client calls Gemini Live. This folder, core's `gpt-live` folder and the API's `connections`
 * routes go together, once both stores carry an app that calls Gemini Live.
 */
export const GPT_LIVE_MODEL = "openai/gpt-live-1.1";

/** Its Brazilian Portuguese voice is natural; the others are English with a regional accent. */
export function getGptLiveVoice(targetLanguage: string): string {
  return targetLanguage.split("-")[0] === "pt" ? "bossa" : "marin";
}
