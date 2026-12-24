import "server-only";
import { prisma } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { normalizeSpeechText } from "./speech-clip-contract";
import { getSpeechClipKey } from "./speech-clip-key";
import { type ClipCandidate } from "./voice-clip";

/** Each text no shared clip says yet, once and normalized; none in a language no voice speaks. */
export async function listUnvoicedTexts({
  language,
  texts,
}: {
  language: string;
  texts: readonly string[];
}): Promise<string[]> {
  if (!isTTSSupportedLanguage(language) || texts.length === 0) {
    return [];
  }

  const normalized = texts.map((text) => normalizeSpeechText(text));
  const keys = new Map(normalized.map((text) => [getSpeechClipKey({ language, text }), text]));

  const stored = await prisma.orm.public.MediaAsset.where((row) =>
    row.reuseKey.in([...keys.keys()]),
  )
    .select("reuseKey")
    .all();

  const voiced = new Set(stored.map((clip) => clip.reuseKey));
  return [...keys].flatMap(([key, text]) => (voiced.has(key) ? [] : [text]));
}

/** Internal workflow bridge: saves a shared clip, or deletes it when one was saved first. */
export async function storeSharedSpeechClip({
  candidate,
  language,
  text,
}: {
  candidate: ClipCandidate;
  language: string;
  text: string;
}): Promise<void> {
  const { storeSpeechClip } = await import("./_utils/speech-clips");

  await storeSpeechClip({
    candidate,
    language,
    ownerId: null,
    reuseKey: getSpeechClipKey({ language, text }),
    text,
  });
}
