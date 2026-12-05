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
import { type LevelTestBank } from "./level-test-contract";

/** The same limit the daily sweep puts on silent words, so one day never voices a whole backlog. */
const SILENT_PASSAGES_PER_SWEEP = 500;

export type SilentLevelTestPassage = { language: string; text: string };

function listListeningPassages(bank: LevelTestBank): string[] {
  return [...bank.questions, ...(bank.confirmations ?? [])]
    .filter((question) => question.skill === "listening")
    .map((question) => normalizeSpeechText(question.passage));
}

async function findPassagesWithoutClips(
  passages: readonly SilentLevelTestPassage[],
): Promise<SilentLevelTestPassage[]> {
  const keys = new Map(passages.map((passage) => [getSpeechClipKey(passage), passage]));

  if (keys.size === 0) {
    return [];
  }

  const stored = await prisma.mediaAsset.findMany({
    select: { reuseKey: true },
    where: { reuseKey: { in: [...keys.keys()] } },
  });

  const voiced = new Set(stored.map((clip) => clip.reuseKey));
  return [...keys].flatMap(([key, passage]) => (voiced.has(key) ? [] : [passage]));
}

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

  const passages = listListeningPassages(bank).map((text) => ({ language, text }));
  const silent = await findPassagesWithoutClips(passages);

  return silent.map((passage) => passage.text);
}

/**
 * Internal bridge for the daily sweep: every stored bank's listening passages that still have no
 * clip, such as one whose voicing failed while the bank was written.
 */
export async function listSilentLevelTestPassages(): Promise<SilentLevelTestPassage[]> {
  const rows = await prisma.languageLevelTest.findMany({
    select: { content: true, targetLanguage: true },
  });

  const passages = rows.flatMap((row) => {
    const bank = readBank(row);

    if (!bank || !isTTSSupportedLanguage(row.targetLanguage)) {
      return [];
    }

    return listListeningPassages(bank).map((text) => ({ language: row.targetLanguage, text }));
  });

  const silent = await findPassagesWithoutClips(passages);
  return silent.slice(0, SILENT_PASSAGES_PER_SWEEP);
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
