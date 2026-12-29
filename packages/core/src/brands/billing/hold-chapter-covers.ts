import "server-only";
import { db } from "@zoonk/db";
import { CHAPTER_COVERS_MICROS } from "../../library/lessons/owed-covers";
import { holdCompanyWork } from "./hold-company-work";

/**
 * Before the covers of a chapter's lessons are written. A company pays for its own, so while its
 * limit is full they stay owed until a learner comes near them again. A guest's are Zoonk's cost.
 */
export async function holdChapterCovers({
  chapterId,
  guestId,
  runId,
}: {
  chapterId: string;
  guestId: string | null;
  runId: string;
}): Promise<{ holdId: string | null; status: "ready" } | { status: "waiting" }> {
  const chapter = await db.query.chapters.findFirst({
    columns: { organizationId: true },
    where: { id: chapterId },
  });

  if (!chapter?.organizationId || guestId) {
    return { holdId: null, status: "ready" };
  }

  const work = await holdCompanyWork({
    costMicros: CHAPTER_COVERS_MICROS,
    id: `covers:${chapterId}:${runId}`,
    organizationId: chapter.organizationId,
  });

  if (work.status === "full") {
    return { status: "waiting" };
  }

  return { holdId: work.status === "held" ? work.holdId : null, status: "ready" };
}
