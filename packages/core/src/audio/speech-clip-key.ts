import { createHash } from "node:crypto";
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

  const textHash = createHash("sha256")
    .update(readingKey ? `${said}\n${readingKey}` : said)
    .digest("hex")
    .slice(0, TEXT_HASH_LENGTH);

  const key = `audio:${language}:${textHash}`;

  return ownerId ? `${key}:${ownerId}` : key;
}
