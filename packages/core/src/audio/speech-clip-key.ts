import { sha256 } from "@zoonk/utils/sha256";
import { normalizeSpeechText } from "./speech-clip-contract";

const TEXT_HASH_LENGTH = 32;

/** Voice changes apply only to new clips; re-voicing stored clips requires an explicit decision. */
export function getSpeechClipKey({
  language,
  ownerId = null,
  text,
}: {
  language: string;
  ownerId?: string | null;
  text: string;
}): string {
  const textHash = sha256(normalizeSpeechText(text)).slice(0, TEXT_HASH_LENGTH);

  const key = `audio:${language}:${textHash}`;

  return ownerId ? `${key}:${ownerId}` : key;
}
