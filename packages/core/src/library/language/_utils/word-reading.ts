import { type WordReading } from "@zoonk/ai/tasks/audio/language-audio-prompt";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { computesRomanization } from "./romanization";

export const LATIN_READING = "latin:";

/**
 * How a line or a tile is read, by its romanization. Case, punctuation and an ending set apart don't
 * make another reading.
 */
export function lineReadingKey(romanization: string): string {
  const read = romanization
    .normalize()
    .toLowerCase()
    .replaceAll(/\p{P}/gu, "")
    .replaceAll(/\s+/gu, " ")
    .trim();

  return read ? `${LATIN_READING}${read}` : "";
}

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
    return `${LATIN_READING}${latin}`;
  }

  const sounds =
    getBaseLanguage(language) === "en" ? ipa.replaceAll(/[ˌːˑ]/gu, "").replaceAll("ɹ", "r") : ipa;

  return `ipa:${sounds}`;
}

export const readingSelect = {
  columns: { meaning: true, readingKey: true, readingLanguage: true, romanization: true },
} as const;

/** What the voice is told to say: a word card's meaning too, which a line and a tile don't need. */
export function wordReading(row: {
  meaning?: string | null;
  readingKey: string;
  readingLanguage?: string | null;
  romanization: string | null;
}): WordReading | undefined {
  if (!row.readingKey) {
    return undefined;
  }

  return {
    ...(row.readingKey.startsWith("ipa:") ? { ipa: row.readingKey.slice("ipa:".length) } : {}),
    ...(row.meaning && row.readingLanguage
      ? { learnerLanguage: row.readingLanguage, translation: row.meaning }
      : {}),
    romanization: row.romanization,
  };
}
