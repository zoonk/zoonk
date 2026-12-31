import { type WordReading } from "@zoonk/ai/tasks/audio/language-audio-prompt";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { computesRomanization } from "./romanization";

export function readingKey({
  language,
  readingIpa,
  romanization,
}: {
  language: string;
  readingIpa?: string | null;
  romanization: string | null;
}): string {
  const ipa = readingIpa
    ?.normalize()
    .replaceAll(/[/[\].\s]|\u0361|\u035C/gu, "")
    .replaceAll("g", "ɡ");

  if (!ipa) {
    return "";
  }

  // An ending is set apart in some rows and not in others: "watashi-wa" reads as "watashiwa" does.
  const latin =
    !computesRomanization(language) && romanization?.trim().normalize().replaceAll("-", "");

  if (latin) {
    return `latin:${latin}`;
  }

  const sounds =
    getBaseLanguage(language) === "en" ? ipa.replaceAll(/[ˌːˑ]/gu, "").replaceAll("ɹ", "r") : ipa;

  return `ipa:${sounds}`;
}

export const readingSelect = {
  columns: { meaning: true, readingKey: true, readingLanguage: true, romanization: true },
} as const;

export function wordReading(row: {
  meaning: string | null;
  readingKey: string;
  readingLanguage: string | null;
  romanization: string | null;
}): WordReading | undefined {
  if (!row.readingKey || !row.readingLanguage || !row.meaning) {
    return undefined;
  }

  return {
    ...(row.readingKey.startsWith("ipa:") ? { ipa: row.readingKey.slice("ipa:".length) } : {}),
    learnerLanguage: row.readingLanguage,
    romanization: row.romanization,
    translation: row.meaning,
  };
}
