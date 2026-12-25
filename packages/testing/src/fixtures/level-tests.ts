import { randomInt, randomUUID } from "node:crypto";
import { db, foundRow, sql, tables } from "@zoonk/db";

/** A private-use language with a random script subtag so test pairs stay distinct and Intl-readable. */
export function fixtureLanguageCode(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz";
  const privateRange = "abcdefghijklmnopqrst";
  const letter = () => alphabet.charAt(randomInt(alphabet.length));
  const language = `q${privateRange.charAt(randomInt(privateRange.length))}${letter()}`;
  const script = `${letter().toUpperCase()}${letter()}${letter()}${letter()}`;

  return `${language}-${script}`;
}

/**
 * Two reading and two listening questions per level, ids like `reading-B1-0`, each keyed on its
 * first option.
 */
export function levelTestQuestions<Level extends string>(levels: readonly Level[]) {
  return levels.flatMap((level) =>
    (["reading", "listening"] as const).flatMap((skill) =>
      [0, 1].map((index) => ({
        answerIndex: 0,
        id: `${skill}-${level}-${index}`,
        level,
        options: ["a", "b", "c", "d"],
        passage: `${skill} ${level}`,
        question: "What does it say?",
        skill,
      })),
    ),
  );
}

/** A stored placement bank of `levelTestQuestions` for a pair no other test uses. */
export async function levelTestBankFixture({ levels }: { levels: readonly string[] }) {
  const pair = { language: fixtureLanguageCode(), targetLanguage: "ja" };
  const questions = levelTestQuestions(levels);
  const { runId } = await storeLevelTestBankFixture({ content: { questions, speaking: [] }, pair });

  return { pair, questions, runId };
}

/**
 * A stored bank whose run is still voicing its listening messages, so the test asks them before
 * their clips exist; a bank that stopped voicing leaves out the messages that have none.
 */
export async function storeLevelTestBankFixture({
  content,
  pair,
}: {
  content: unknown;
  pair: { language: string; targetLanguage: string };
}) {
  const bank = foundRow(
    await db
      .insert(tables.languageLevelTests)
      .values({
        ...pair,
        audioOwedAt: new Date(),
        content,
        model: "test",
        promptVersion: "test",
        runId: randomUUID(),
      })
      .returning(),
  );

  await db.execute(sql`
    UPDATE language_level_tests SET content = content || '{"voicing":true}'::jsonb
    WHERE id = ${bank.id}`);

  return bank;
}

/** `count` kept level tests that each gave `picks`: question id to option, null for "I don't know". */
export async function recordedLevelTestsFixture({
  count,
  pair,
  picks,
  runId,
  startScore,
}: {
  count: number;
  pair: { language: string; targetLanguage: string };
  picks: Record<string, number | null>;
  runId: string;
  startScore: number;
}) {
  const answers = Object.entries(picks).map(([id, answerIndex]) => ({
    answerIndex,
    durationMs: 0,
    id,
  }));

  await db
    .insert(tables.anonymousLevelTests)
    .values(
      Array.from({ length: count }, () => ({
        ...pair,
        answers,
        bankRunId: runId,
        id: randomUUID(),
        questions: [],
        startScore,
      })),
    );
}
