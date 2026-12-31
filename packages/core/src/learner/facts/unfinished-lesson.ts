import "server-only";
import { db } from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { cacheTag } from "next/cache";
import { getAllowanceCacheTag, getUserProgressCacheTag } from "../../cache/tags";
import { type Allowance } from "../../entitlements/contract";
import { inLearnerScript } from "../../language/reading-script/_utils/learner-script";
import { startableLessonWhere } from "../../lesson-player/_utils/lesson-rows";
import {
  LESSON_RUN_KINDS,
  NOT_A_CAPSULE,
  listFinishedLessonIds,
} from "../../lesson-player/_utils/lesson-runs";
import { filterVisibleLibraryRows } from "../../library/_utils/library-visibility";

/** Each visit to a lesson can leave a run open, so the last few can all be of one lesson. */
const LATEST_RUNS = 20;

export async function readUnfinishedLesson(userId: string): Promise<Allowance["unfinishedLesson"]> {
  "use cache: private";

  cacheTag(getAllowanceCacheTag(userId), getUserProgressCacheTag(userId));

  const runs = await db.query.learningEvents.findMany({
    columns: { contentIds: true },
    limit: LATEST_RUNS,
    orderBy: { startedAt: "desc" },
    where: {
      ...NOT_A_CAPSULE,
      endedAt: { isNull: true },
      kind: { in: [...LESSON_RUN_KINDS] },
      userId,
    },
  });

  const lessonIds = [
    ...new Set(runs.flatMap((run) => getString(run.contentIds, "lessonId") ?? [])),
  ];

  if (lessonIds.length === 0) {
    return null;
  }

  const [finishedIds, lessons] = await Promise.all([
    listFinishedLessonIds({ lessonIds, userId }),
    db.query.lessons
      .findMany({
        columns: {
          id: true,
          organizationId: true,
          ownerId: true,
          targetLanguage: true,
          title: true,
          visibility: true,
        },
        where: {
          ...startableLessonWhere(userId),
          NOT: {
            OR: [{ planItems: { plan: { goal: { userId } } } }, { openingGoals: { userId } }],
          },
          id: { in: lessonIds },
        },
      })
      .then((rows) => filterVisibleLibraryRows(rows, "lesson")),
  ]);

  const unfinished = lessonIds
    .filter((id) => !finishedIds.has(id))
    .flatMap((id) => lessons.find((lesson) => lesson.id === id) ?? [])
    .at(0);

  if (!unfinished) {
    return null;
  }

  const { id, targetLanguage, title } = unfinished;
  return inLearnerScript({ id, title }, { language: targetLanguage, userId });
}
