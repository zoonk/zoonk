import { db, foundRow, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";

export async function goalUnderstandingFixture({
  goal,
  language = "en",
  result,
  userId,
}: {
  goal: string;
  language?: string;
  result: unknown;
  userId: string;
}) {
  const normalizedPrompt = normalizeString(goal);

  const data = { generatedAt: new Date(), model: "test", promptVersion: "test", result };

  return db
    .insert(tables.goalUnderstandings)
    .values({ ...data, language, normalizedPrompt, userId })
    .onConflictDoUpdate({
      set: data,
      target: [
        tables.goalUnderstandings.userId,
        tables.goalUnderstandings.language,
        tables.goalUnderstandings.normalizedPrompt,
      ],
    })
    .returning()
    .then(foundRow);
}
