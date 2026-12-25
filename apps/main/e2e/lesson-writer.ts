import { type Page } from "@playwright/test";
import { db, foundRow } from "@zoonk/db";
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
