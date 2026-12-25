import "server-only";
import { type Filter, db, sql } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { listUnvoicedTexts } from "../../audio/shared-speech-clips";
import { AUDIO_FAILURES, type LanguagePair, findBankRow, readBank } from "./_utils/level-test-bank";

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

const OWED_AUDIO_PER_SWEEP = 100;

const owesAudio = {
  audioFailures: { lt: AUDIO_FAILURES },
  audioOwedAt: { isNotNull: true },
} satisfies Filter<"languageLevelTests">;

/** Internal bridge for the daily sweep: banks with a passage a run couldn't voice. */
export async function listOwedLevelTestAudio(): Promise<LanguagePair[]> {
  return db.query.languageLevelTests.findMany({
    columns: { language: true, targetLanguage: true },
    limit: OWED_AUDIO_PER_SWEEP,
    orderBy: { audioOwedAt: "asc" },
    where: owesAudio,
  });
}

export type OwedLevelTestAudio = { audioFailures: number; audioOwedAt: Date };

/** Only a running or queued job is worth waiting for. A daily retry can still be owed in between. */
export async function beginLevelTestAudio(pair: LanguagePair): Promise<OwedLevelTestAudio | null> {
  const [run] = (
    await db.execute<OwedLevelTestAudio>(sql`
    UPDATE language_level_tests
    SET content = content || '{"voicing":true}'::jsonb
    WHERE language = ${pair.language} AND target_language = ${pair.targetLanguage}
      AND audio_owed_at IS NOT NULL AND audio_failures < ${AUDIO_FAILURES}
    RETURNING audio_failures AS "audioFailures", audio_owed_at AS "audioOwedAt"`)
  ).rows;

  return run ?? null;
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
  const failed = silent.length > 0 && countFailure;

  await db.execute(sql`
    UPDATE language_level_tests
    SET content = content - 'voicing',
        audio_owed_at = CASE WHEN ${silent.length === 0} THEN NULL ELSE audio_owed_at END,
        audio_failures = audio_failures + ${failed ? 1 : 0}
    WHERE language = ${pair.language} AND target_language = ${pair.targetLanguage}
      AND audio_failures = ${owed.audioFailures} AND audio_owed_at = ${owed.audioOwedAt}`);
}
