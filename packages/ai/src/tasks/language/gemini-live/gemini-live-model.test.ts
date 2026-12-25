import { describe, expect, it } from "vitest";
import { getGeminiLiveVoice } from "./gemini-live-model";

describe(getGeminiLiveVoice, () => {
  it("speaks the variety the lessons teach until the learner or the exam names a country", () => {
    const languageOf = (targetLanguage: string, targetRegion: string | null = null) =>
      getGeminiLiveVoice({ targetLanguage, targetRegion }).language;

    expect([
      languageOf("es"),
      languageOf("es", "MX"),
      languageOf("es", "ES"),
      languageOf("es", "AR"),
      languageOf("pt"),
      languageOf("en"),
      languageOf("ja"),
    ]).toStrictEqual(["es-MX", "es-MX", "es-ES", "es-AR", "pt-BR", "en-US", "ja-JP"]);
  });
});
