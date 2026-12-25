import { type JsonValue, isJsonObject } from "@zoonk/utils/json";
import { type TransactionClient, foundRow, matching, sql, tables } from "../../index";
import { type SeedLanguage } from "../_utils/localize";
import { SEED_PROVENANCE } from "../_utils/provenance";
import { type SeedCourse } from "./types";

const WRITTEN_AT = new Date("2026-01-01T00:00:00.000Z");

/** The seed's entries replace their own ids; every entry the app wrote stays. */
function mergeById(stored: unknown, seeded: readonly { id: string }[]): JsonValue[] {
  const ids = new Set(seeded.map(({ id }) => id));

  const kept = (Array.isArray(stored) ? stored : []).filter(
    (entry): entry is JsonValue =>
      entry !== null && !(isJsonObject(entry) && typeof entry.id === "string" && ids.has(entry.id)),
  );

  return [...kept, ...seeded];
}

/**
 * Every bank for the pair holds the seed's questions and level checks, so a level check opens with
 * no model call, and a reseed never removes what the app wrote or appended.
 */
export async function writeLevelTest({
  course,
  language,
  db,
}: {
  course: SeedCourse;
  language: SeedLanguage;
  db: TransactionClient;
}): Promise<void> {
  const { levelTest, targetLanguage } = course;

  if (!levelTest || !targetLanguage) {
    return;
  }

  const languagePair = { language, targetLanguage };

  // Checked, so the daily sweep doesn't send hand-written questions to a model.
  await db
    .insert(tables.languageLevelTests)
    .values([
      {
        ...languagePair,
        checkedAt: WRITTEN_AT,
        content: levelTest,
        generatedAt: WRITTEN_AT,
        ...SEED_PROVENANCE,
      },
    ])
    .onConflictDoNothing();

  // The same row lock the app takes to append level checks, so neither write loses the other's.
  await db.transaction(async (tx) => {
    const [row] = (
      await tx.execute<{ content: unknown }>(sql`
      SELECT content FROM language_level_tests
      WHERE language = ${language} AND target_language = ${targetLanguage}
      FOR UPDATE`)
    ).rows;

    const bank = isJsonObject(row?.content) ? row.content : {};

    await tx
      .update(tables.languageLevelTests)
      .set({
        content: {
          ...bank,
          confirmations: mergeById(bank.confirmations, levelTest.confirmations),
          questions: mergeById(bank.questions, levelTest.questions),
        },
      })
      .where(matching.languageLevelTests({ ...languagePair }))
      .returning({ id: tables.languageLevelTests.id })
      .then(foundRow);
  });
}
