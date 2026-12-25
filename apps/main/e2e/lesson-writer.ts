import { type Page } from "@playwright/test";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { reply } from "./generation-run";

/**
 * The API can't find a run faked with `followRun`, so this answers its readiness as for a live run
 * (or, given none, for a lesson nobody writes) until the lesson is written, as the API reads it live.
 */
export async function confirmLessonWriter({
  lessonId,
  page,
  runId,
}: {
  lessonId: string;
  page: Page;
  runId: string | null;
}) {
  await page.route(`**/v1/library/lessons/${lessonId}/readiness`, async (route) => {
    const { contentStatus } = foundRow(
      await db.query.lessons.findFirst({
        columns: { contentStatus: true },
        where: { id: lessonId },
      }),
    );

    const written = contentStatus === "completed";
    const writing = !written && runId !== null;

    return reply(route, {
      json: {
        alternative: null,
        generationId: writing ? runId : null,
        kind: "lesson",
        setAside: false,
        status: (written && "ready") || (writing && "generating") || "notStarted",
      },
      status: 200,
    });
  });
}

/** As the API's workflows do: from another app, whose cache revalidation never reaches this one. */
export async function writeLessonElsewhere(lessonId: string) {
  await Promise.all([
    libraryStepFixture({
      content: playableStepContent.explanation,
      kind: "explanation",
      lessonId,
      position: 0,
    }),
    libraryStepFixture({
      content: playableStepContent.check,
      kind: "check",
      lessonId,
      position: 1,
    }),
  ]);

  await db
    .update(tables.lessons)
    .set({ contentStatus: "completed" })
    .where(eq(tables.lessons.id, lessonId));
}
