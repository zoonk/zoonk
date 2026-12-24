import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getUserProgressCacheTag } from "../cache/tags";
import { getLearnerSession } from "../users/get-session";

export async function getFinishedLessonStudyBlock({
  blockId,
  lessonId,
  sessionId,
}: {
  blockId?: string;
  lessonId: string;
  sessionId: string | null;
}): Promise<string | null> {
  "use cache: private";

  if (
    !sessionId ||
    !isUuid(sessionId) ||
    !isUuid(lessonId) ||
    (blockId !== undefined && !isUuid(blockId))
  ) {
    return null;
  }

  const actor = await getLearnerSession();

  if (!actor) {
    return null;
  }

  cacheTag(getUserProgressCacheTag(actor.user.id));

  const block = await prisma.orm.public.StudySessionBlock.where({
    kind: "learn",
    lessonId,
    sessionId,
    status: "completed",
  })
    .where((row) => row.session.some({ userId: actor.user.id }))
    .with((rows) => blockId && rows.where({ id: blockId }))
    .orderBy((row) => row.position.asc())
    .select("id")
    .first();

  return block?.id ?? null;
}
