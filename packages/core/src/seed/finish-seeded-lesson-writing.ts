import "server-only";
import { Sql, type TransactionClient, executeSql, found, prisma, queryRows, sql } from "@zoonk/db";

/** What a written lesson holds besides its own row, each keyed by `lesson_id`. */
const WRITTEN_TABLES = ["library_steps", "lesson_words", "lesson_sentences"] as const;

async function copyRows({
  from,
  table,
  to,
  tx,
}: {
  from: string;
  table: (typeof WRITTEN_TABLES)[number];
  to: string;
  tx: TransactionClient;
}) {
  const columns = await queryRows(
    sql`
    SELECT column_name AS name FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = ${table}
      AND column_name NOT IN ('id', 'lesson_id')`,
    { name: "pg/text@1" },
    tx,
  );

  const names = new Sql([columns.map(({ name }) => `"${name}"`).join(", ")], []);
  const rows = new Sql([`"${table}"`], []);
  const current = table === "library_steps" ? sql`AND retired_at IS NULL AND NOT staged` : sql``;

  await executeSql(
    sql`
    INSERT INTO ${rows} (lesson_id, ${names})
    SELECT ${to}::uuid, ${names} FROM ${rows} WHERE lesson_id = ${from}::uuid ${current}`,
    tx,
  );
}

/**
 * Finishes a persona's lesson being written with no model call: it gets the written screens of the
 * Library lesson it was copied from and is done, as its writer would leave it, so the page waiting
 * on it moves on. Its run, held with no answer, can no longer save: it lost its claim. @internal
 */
export async function finishSeededLessonWriting(lessonId: string): Promise<void> {
  const copy = await prisma.orm.public.Lesson.where({ id: lessonId })
    .select("contentStatus", "language", "normalizedTitle", "runId")
    .include("owner", (owner) => owner.select("email"))
    .first();

  if (!copy?.owner?.email.endsWith("@zoonk.test") || copy.contentStatus === "completed") {
    throw new Error(
      `${lessonId} isn't a lesson pnpm dev:persona --state lesson-writing left to write.`,
    );
  }

  const source = await prisma.orm.public.Lesson.where({
    contentStatus: "completed",
    language: copy.language,
    normalizedTitle: copy.normalizedTitle,
    ownerId: null,
    runId: copy.runId,
  })
    .select("id", "spec", "specStatus", "summary")
    .firstOrThrow();

  await prisma.transaction(async (tx) => {
    for (const table of WRITTEN_TABLES) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's statements run in turn.
      await copyRows({ from: source.id, table, to: lessonId, tx });
    }

    await found(
      tx.orm.public.Lesson.where({ id: lessonId }).updateAll({
        contentRunId: null,
        contentStatus: "completed",
        spec: source.spec ?? undefined,
        specStatus: source.specStatus,
        summary: source.summary ?? undefined,
      }),
    );
  });
}
