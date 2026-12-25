import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getUserProgressCacheTag } from "../cache/tags";
import { getLearnerSession } from "../users/get-session";

export async function getFinishedLessonStudyBlock({
  lessonId,
  sessionId,
}: {
  lessonId: string;
  sessionId: string | null;
}): Promise<string | null> {
  "use cache: private";

  if (!sessionId || !isUuid(sessionId) || !isUuid(lessonId)) {
    return null;
  }

  const actor = await getLearnerSession();

  if (!actor) {
    return null;
  }

  cacheTag(getUserProgressCacheTag(actor.user.id));

  const block = await db.query.studySessionBlocks.findFirst({
    columns: { id: true },
    orderBy: { position: "asc" },
    where: {
      kind: "learn",
      lessonId,
      session: { userId: actor.user.id },
      sessionId,
      status: "completed",
    },
  });

  return block?.id ?? null;
}
