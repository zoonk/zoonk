import "server-only";
import { prisma } from "@zoonk/db";
import { readAiPrice } from "./_utils/ai-price";
import { LESSON_HOLD_MICROS } from "./_utils/bill-amounts";
import { holdCompanyWork } from "./hold-company-work";

/**
 * Before a lesson whose source or product changed is taken down to be written again. A company pays
 * to keep its own lessons current, so with a full limit the lesson stays up as it is and its flag
 * stays open: the daily sweep asks again. `holdId` is null when nobody but Zoonk pays.
 */
export async function holdLessonUpkeep({
  lessonId,
  runId,
}: {
  lessonId: string;
  runId: string;
}): Promise<{ holdId: string | null; status: "ready" } | { status: "waiting" }> {
  const lesson = await prisma.lesson.findUnique({
    select: { organizationId: true },
    where: { id: lessonId },
  });

  if (!lesson?.organizationId) {
    return { holdId: null, status: "ready" };
  }

  const work = await holdCompanyWork({
    costMicros: Math.ceil(LESSON_HOLD_MICROS / (readAiPrice() ?? 1)),
    id: `upkeep:${lessonId}:${runId}`,
    lessonId,
    organizationId: lesson.organizationId,
  });

  if (work.status === "full") {
    return { status: "waiting" };
  }

  return { holdId: work.status === "held" ? work.holdId : null, status: "ready" };
}
