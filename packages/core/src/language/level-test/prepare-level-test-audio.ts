import "server-only";
import { prisma } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { storeSpeechClip } from "../../audio/_utils/speech-clips";
import { normalizeSpeechText } from "../../audio/speech-clip-contract";
import { getSpeechClipKey } from "../../audio/speech-clip-key";
import { type ClipCandidate } from "../../audio/voice-clip";
import { type LanguagePair, findBankRow, readBank } from "./_utils/level-test-bank";

/** System workflow capability without a learner session; never call from a render or GET. */
export async function listLevelTestPassagesToVoice(pair: LanguagePair): Promise<string[]> {
  const language = pair.targetLanguage;

  if (!isTTSSupportedLanguage(language)) {
    return [];
  }

  const bank = readBank(await findBankRow(pair));

  if (!bank) {
    throw new Error("The placement question bank is not ready");
  }

  const passages = [
    ...new Set(
      [...bank.questions, ...(bank.confirmations ?? [])]
        .filter((question) => question.skill === "listening")
        .map((question) => normalizeSpeechText(question.passage)),
    ),
  ];

  const keys = new Map(passages.map((text) => [getSpeechClipKey({ language, text }), text]));

  const stored = await prisma.mediaAsset.findMany({
    select: { reuseKey: true },
    where: { reuseKey: { in: [...keys.keys()] } },
  });

  const voiced = new Set(stored.map((clip) => clip.reuseKey));
  return [...keys].flatMap(([key, text]) => (voiced.has(key) ? [] : [text]));
}

/** A run that ends with a passage still silent counts one; three, and the bank owes no more tries. */
const AUDIO_FAILURES = 3;

const OWED_AUDIO_PER_SWEEP = 100;

const owesAudio = { audioFailures: { lt: AUDIO_FAILURES }, audioOwedAt: { not: null } };

/** Internal bridge for the daily sweep: banks with a passage a run couldn't voice. */
export async function listOwedLevelTestAudio(): Promise<LanguagePair[]> {
  return prisma.languageLevelTest.findMany({
    orderBy: { audioOwedAt: "asc" },
    select: { language: true, targetLanguage: true },
    take: OWED_AUDIO_PER_SWEEP,
    where: owesAudio,
  });
}

export type OwedLevelTestAudio = { audioFailures: number; audioOwedAt: Date };

/** Internal workflow bridge: null when the bank owes no audio, so a run voices nothing. */
export async function findOwedLevelTestAudio(
  pair: LanguagePair,
): Promise<OwedLevelTestAudio | null> {
  const row = await prisma.languageLevelTest.findFirst({
    select: { audioFailures: true, audioOwedAt: true },
    where: { ...owesAudio, ...pair },
  });

  return row?.audioOwedAt
    ? { audioFailures: row.audioFailures, audioOwedAt: row.audioOwedAt }
    : null;
}

/**
 * Internal workflow bridge, after a run voiced the bank's passages: clears what the bank owes once
 * every passage has a clip, or counts the run as failed when `countFailure`, since a run cut short
 * by an outage says nothing about the passages. It changes only the debt the run read, so a retry
 * counts the failure once and passages a later write added stay owed.
 */
export async function settleLevelTestAudio({
  countFailure = true,
  owed,
  pair,
}: {
  countFailure?: boolean;
  owed: OwedLevelTestAudio;
  pair: LanguagePair;
}): Promise<void> {
  const silent = await listLevelTestPassagesToVoice(pair);

  if (silent.length > 0 && !countFailure) {
    return;
  }

  await prisma.languageLevelTest.updateMany({
    data: silent.length === 0 ? { audioOwedAt: null } : { audioFailures: owed.audioFailures + 1 },
    where: { ...pair, audioFailures: owed.audioFailures, audioOwedAt: owed.audioOwedAt },
  });
}

/** Internal workflow bridge: saves a passage's clip, or deletes it when one was saved first. */
export async function storeLevelTestPassage({
  candidate,
  language,
  text,
}: {
  candidate: ClipCandidate;
  language: string;
  text: string;
}): Promise<void> {
  await storeSpeechClip({
    candidate,
    language,
    ownerId: null,
    reuseKey: getSpeechClipKey({ language, text }),
    text,
  });
}
