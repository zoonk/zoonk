import { type Page } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { reply } from "./generation-run";

/**
 * The API can't find a run faked with `followRun`, so this answers its readiness as for a live run
 * (or, given none, for a lesson nobody writes) until the lesson is written, as the API reads it live.
 * Returns what changes the run writing it.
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
  let writer = runId;

  await page.route(`**/v1/library/lessons/${lessonId}/readiness`, async (route) => {
    const { contentStatus } = await prisma.lesson.findUniqueOrThrow({
      select: { contentStatus: true },
      where: { id: lessonId },
    });

    const written = contentStatus === "completed";
    const writing = !written && writer !== null;

    return reply(route, {
      json: {
        alternative: null,
        generationId: writing ? writer : null,
        kind: "lesson",
        setAside: false,
        status: (written && "ready") || (writing && "generating") || "notStarted",
      },
      status: 200,
    });
  });

  return (next: string | null) => {
    writer = next;
  };
}
