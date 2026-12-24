import { isJsonObject } from "@zoonk/utils/json";
import { type JsonValue, type TransactionClient, found, queryRows, sql } from "../../../index";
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
  prisma,
}: {
  course: SeedCourse;
  language: SeedLanguage;
  prisma: TransactionClient;
}): Promise<void> {
  const { levelTest, targetLanguage } = course;

  if (!levelTest || !targetLanguage) {
    return;
  }

  const languagePair = { language, targetLanguage };

  // Checked, so the daily sweep doesn't send hand-written questions to a model.
  await prisma.orm.public.LanguageLevelTest.createAndCount(
    [
      {
        ...languagePair,
        checkedAt: WRITTEN_AT,
        content: levelTest,
        generatedAt: WRITTEN_AT,
        ...SEED_PROVENANCE,
      },
    ],
    { onConflict: "skip" },
  );

  // The same row lock the app takes to append level checks, so neither write loses the other's.
  await prisma.transaction(async (tx) => {
    const [row] = await queryRows(
      sql`
      SELECT content FROM language_level_tests
      WHERE language = ${language} AND target_language = ${targetLanguage}
      FOR UPDATE`,
      { content: "pg/jsonb@1" },
      tx,
    );

    const bank = isJsonObject(row?.content) ? row.content : {};

    await found(
      tx.orm.public.LanguageLevelTest.where(languagePair).updateAll({
        content: {
          ...bank,
          confirmations: mergeById(bank.confirmations, levelTest.confirmations),
          questions: mergeById(bank.questions, levelTest.questions),
        },
      }),
    );
  });
}
