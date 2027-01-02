import "server-only";
import { db } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { normalizeSpeechText } from "./speech-clip-contract";
import { getSpeechClipKey } from "./speech-clip-key";
import { type ClipCandidate } from "./voice-clip";

type ClipsOf = {
  language: string;
  /** The team whose private lesson says it, which keeps clips of its own. */
  teamId?: string | null;
};

/** The address of the clip that says each text, by the text as it was asked. A text without one is left out. */
export async function findClipUrls({
  language,
  teamId = null,
  texts,
}: ClipsOf & { texts: readonly string[] }): Promise<Map<string, string>> {
  if (texts.length === 0) {
    return new Map();
  }

  const keys = new Map(
    texts.map((text) => [text, getSpeechClipKey({ language, ownerId: teamId, text })]),
  );

  const stored = await db.query.mediaAssets.findMany({
    columns: { reuseKey: true, url: true },
    where: { reuseKey: { in: [...new Set(keys.values())] } },
  });

  const urls = new Map(stored.map(({ reuseKey, url }) => [reuseKey, url]));

  return new Map(
    [...keys].flatMap(([text, key]) => {
      const url = urls.get(key);
      return url ? [[text, url]] : [];
    }),
  );
}

/** Each text no clip says yet, once and normalized; none in a language no voice speaks. */
export async function listUnvoicedTexts({
  language,
  readingKey,
  teamId = null,
  texts,
}: ClipsOf & { readingKey?: string; texts: readonly string[] }): Promise<string[]> {
  if (!isTTSSupportedLanguage(language) || texts.length === 0) {
    return [];
  }

  const normalized = texts.map((text) => normalizeSpeechText(text));

  const keys = new Map(
    normalized.map((text) => [
      getSpeechClipKey({ language, ownerId: teamId, readingKey, text }),
      text,
    ]),
  );

  const stored = await db.query.mediaAssets.findMany({
    columns: { reuseKey: true },
    where: { reuseKey: { in: [...keys.keys()] } },
  });

  const voiced = new Set(stored.map((clip) => clip.reuseKey));
  return [...keys].flatMap(([key, text]) => (voiced.has(key) ? [] : [text]));
}

/** Internal workflow bridge: saves a shared or a team's clip, or deletes it when one was saved first. */
export async function storeSharedSpeechClip({
  candidate,
  language,
  readingKey,
  teamId = null,
  text,
}: ClipsOf & { candidate: ClipCandidate; readingKey?: string; text: string }): Promise<void> {
  const { storeSpeechClip } = await import("./_utils/speech-clips");

  await storeSpeechClip({
    candidate,
    language,
    ownerId: null,
    reuseKey: getSpeechClipKey({ language, ownerId: teamId, readingKey, text }),
    teamId,
    text,
  });
}
