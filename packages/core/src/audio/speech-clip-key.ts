import { sha256 } from "@zoonk/utils/sha256";
import { normalizeSpeechText } from "./speech-clip-contract";

const TEXT_HASH_LENGTH = 32;

/**
 * `readingKey` tells apart two ways of saying one text, and is empty for a text with one reading.
 * Voice changes apply only to new clips; re-voicing stored clips requires an explicit decision.
 */
export function getSpeechClipKey({
  language,
  ownerId = null,
  readingKey = "",
  text,
}: {
  language: string;
  ownerId?: string | null;
  readingKey?: string;
  text: string;
}): string {
  const said = normalizeSpeechText(text);
  const spoken = readingKey ? `${said}\n${readingKey}` : said;
  const textHash = sha256(spoken).slice(0, TEXT_HASH_LENGTH);

  const key = `audio:${language}:${textHash}`;

  return ownerId ? `${key}:${ownerId}` : key;
}
