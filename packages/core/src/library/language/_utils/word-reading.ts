import { type WordReading } from "@zoonk/ai/tasks/audio/language-audio-prompt";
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
  const latin = !computesRomanization(language) && romanization?.trim().normalize();

  if (latin) {
    return `latin:${latin}`;
  }

  const ipa = readingIpa
    ?.normalize()
    .replaceAll(/[/[\].]|\u0361|\u035C/gu, "")
    .trim();

  return ipa ? `ipa:${ipa}` : "";
}

export const readingSelect = {
  meaning: true,
  pronunciations: { select: { pronunciation: true, userLanguage: true } },
  readingKey: true,
  readingLanguage: true,
  romanization: true,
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
