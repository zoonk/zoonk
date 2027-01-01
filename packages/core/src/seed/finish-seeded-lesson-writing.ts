import "server-only";
import { setInterval } from "node:timers/promises";
import { type TransactionClient, db, eq, foundRow, sql, tables } from "@zoonk/db";

/** What a written lesson holds besides its own row, each keyed by `lesson_id`. */
const WRITTEN_TABLES = ["library_steps", "lesson_words", "lesson_sentences"] as const;

const FINISHED_CHECK_MS = 1000;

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
  const columns = (
    await tx.execute<{ name: string }>(sql`
    SELECT column_name AS name FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = ${table}
      AND column_name NOT IN ('id', 'lesson_id')`)
  ).rows;

  const written = sql.identifier(table);

  const names = sql.join(
    columns.map(({ name }) => sql.identifier(name)),
    sql`, `,
  );

  const current = table === "library_steps" ? sql`AND retired_at IS NULL AND NOT staged` : sql``;

  await tx.execute(sql`
    INSERT INTO ${written} (lesson_id, ${names})
    SELECT ${to}::uuid, ${names} FROM ${written} WHERE lesson_id = ${from}::uuid ${current}`);
}

/**
 * Finishes a persona's lesson being written with no model call: it gets the written screens of the
 * Library lesson it was copied from and is done, as its writer would leave it, so the page waiting
 * on it moves on. Its run, held with no answer, can no longer save: it lost its claim. @internal
 */
export async function finishSeededLessonWriting(lessonId: string): Promise<void> {
  const copy = await db.query.lessons.findFirst({
    columns: { contentStatus: true, language: true, normalizedTitle: true, runId: true },
    where: { id: lessonId },
    with: { owner: { columns: { email: true } } },
  });

  if (!copy?.owner?.email.endsWith("@zoonk.test") || copy.contentStatus === "completed") {
    throw new Error(
      `${lessonId} isn't a lesson pnpm dev:persona --state lesson-writing left to write.`,
    );
  }

  const source = foundRow(
    await db.query.lessons.findFirst({
      columns: { id: true, spec: true, specStatus: true, summary: true },
      where: {
        contentStatus: "completed",
        language: copy.language,
        normalizedTitle: copy.normalizedTitle,
        ownerId: { isNull: true },
        runId: copy.runId,
      },
    }),
  );

  await db.transaction(async (tx) => {
    for (const table of WRITTEN_TABLES) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's statements run in turn.
      await copyRows({ from: source.id, table, to: lessonId, tx });
    }

    await tx
      .update(tables.lessons)
      .set({
        contentRunId: null,
        contentStatus: "completed",
        spec: source.spec ?? undefined,
        specStatus: source.specStatus,
        summary: source.summary ?? undefined,
      })
      .where(eq(tables.lessons.id, lessonId))
      .returning({ id: tables.lessons.id })
      .then(foundRow);
  });
}

/**
 * Resolves with the lesson `runId` was writing once `finishSeededLessonWriting` finished it, or
 * with null at once when the run holds no lesson. @internal
 */
export async function waitForFinishedWriting(runId: string): Promise<string | null> {
  const held = await db.query.lessons.findFirst({
    columns: { id: true },
    where: { contentRunId: runId, contentStatus: "running" },
  });

  if (!held) {
    return null;
  }

  for await (const _ of setInterval(FINISHED_CHECK_MS)) {
    const lesson = await db.query.lessons.findFirst({
      columns: { contentStatus: true },
      where: { id: held.id },
    });

    if (lesson?.contentStatus !== "running") {
      return lesson?.contentStatus === "completed" ? held.id : null;
    }
  }

  return null;
}
