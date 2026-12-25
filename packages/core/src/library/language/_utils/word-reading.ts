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

  const latin = !computesRomanization(language) && romanization?.trim().normalize();

  if (latin) {
    return `latin:${latin}`;
  }

  const sounds =
    getBaseLanguage(language) === "en" ? ipa.replaceAll(/[ˌːˑ]/gu, "").replaceAll("ɹ", "r") : ipa;

  return `ipa:${sounds}`;
}

export const readingSelect = {
  columns: { meaning: true, readingKey: true, readingLanguage: true, romanization: true },
  with: { pronunciations: { columns: { pronunciation: true, userLanguage: true } } },
} as const;

export function wordReading(row: {
  meaning: string | null;
  pronunciations: { pronunciation: string; userLanguage: string }[];
  readingKey: string;
  readingLanguage: string | null;
  romanization: string | null;
}): WordReading | undefined {
  if (!row.readingKey || !row.readingLanguage || !row.meaning) {
    return undefined;
  }

  const guide = row.pronunciations.find((item) => item.userLanguage === row.readingLanguage);

  return {
    ...(row.readingKey.startsWith("ipa:") ? { ipa: row.readingKey.slice("ipa:".length) } : {}),
    learnerLanguage: row.readingLanguage,
    pronunciation: guide?.pronunciation ?? null,
    romanization: row.romanization,
    translation: row.meaning,
  };
}
