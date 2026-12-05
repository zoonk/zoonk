import "server-only";
import { prisma } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { voiceSpeechClip } from "../../audio/_utils/speech-clips";
import { normalizeSpeechText } from "../../audio/speech-clip-contract";
import { getSpeechClipKey } from "../../audio/speech-clip-key";
import {
  type LanguagePair,
  type LevelTestBankAnalytics,
  findBankRow,
  readBank,
} from "./_utils/level-test-bank";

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

/** Internal workflow bridge: null when the bank owes no audio, so a run voices nothing. */
export function findOwedLevelTestAudio(
  pair: LanguagePair,
): Promise<{ audioFailures: number } | null> {
  return prisma.languageLevelTest.findFirst({
    select: { audioFailures: true },
    where: { ...owesAudio, ...pair },
  });
}

/**
 * Internal workflow bridge, after a run voiced the bank's passages: clears what the bank owes once
 * every passage has a clip, or counts the run as failed. The count moves on from the one the run
 * read, so a retry of this write counts the failure once.
 */
export async function settleLevelTestAudio({
  audioFailures,
  pair,
}: {
  audioFailures: number;
  pair: LanguagePair;
}): Promise<void> {
  const silent = await listLevelTestPassagesToVoice(pair);

  await prisma.languageLevelTest.updateMany({
    data: silent.length === 0 ? { audioOwedAt: null } : { audioFailures: audioFailures + 1 },
    where: { ...pair, audioFailures },
  });
}

/** System workflow capability; throws when the clip couldn't be made, so its step retries it. */
export async function voiceLevelTestPassage({
  analytics = {},
  language,
  text,
}: {
  analytics?: LevelTestBankAnalytics;
  language: string;
  text: string;
}): Promise<void> {
  const clip = await voiceSpeechClip({
    analytics,
    language,
    ownerId: null,
    reuseKey: getSpeechClipKey({ language, text }),
    text,
  });

  if (!clip) {
    throw new Error("Could not voice a placement passage");
  }
}
