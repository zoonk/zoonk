import "server-only";
import { prisma } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { listUnvoicedTexts } from "../../audio/shared-speech-clips";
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

  const passages = [...bank.questions, ...(bank.confirmations ?? [])]
    .filter((question) => question.skill === "listening")
    .map((question) => question.passage);

  return listUnvoicedTexts({ language, texts: passages });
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
