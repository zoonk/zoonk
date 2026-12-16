import "server-only";
import { markLockedPlanInputsChanged } from "@zoonk/db/learner-writes";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getGoalsCacheTag, getLibraryLessonCacheTag } from "../../cache/tags";
import { releaseUnplayedLessons } from "../../entitlements/_utils/release-unplayed-lessons";
import { lockPlanSourceWrite, writePlanInputs } from "../_utils/plan-input-write";
import { type HeldBackDraft } from "../generation/held-back-drafts";
import {
  moveOnWithoutLesson,
  readHeldPlanIds,
  refreshPlansWithoutLesson,
} from "../generation/hold-back-lesson";
import { readLessonRepairBase } from "../lessons/_utils/lesson-repair-base";
import {
  CURRENT_STEPS,
  lockCurrentLessonVersion,
  readStagedLessonVersion,
  retireUnaskedQuestions,
} from "../lessons/lesson-versions";

class PublishedLessonReplacedError extends Error {
  override name = "PublishedLessonReplacedError";
}

/**
 * Returns false if `version` was replaced, changed in place since `repairBase` was read or has a
 * fix staged; callers must leave the newer content playable. `heldBackDrafts` keeps what held each
 * redraft back, for staff deciding how to write it again.
 */
export async function setAsidePublishedLesson({
  heldBackDrafts,
  lessonId,
  repairBase,
  version,
}: {
  heldBackDrafts?: HeldBackDraft[];
  lessonId: string;
  repairBase: string;
  version: number;
}): Promise<boolean> {
  const holdKey = `${lessonId}:published:${version}`;

  const { data: heldBack, error } = await safeAsync(() =>
    writePlanInputs(async (tx) => {
      const existing = await tx.step.findFirst({
        select: { lesson: { select: { contentStatus: true, setAsideAt: true } }, version: true },
        where: { lessonId, ...CURRENT_STEPS },
      });

      if (existing?.version !== version) {
        return null;
      }

      if (existing.lesson.contentStatus !== "completed") {
        return existing.lesson.setAsideAt
          ? { changed: false, planIds: await readHeldPlanIds(tx, holdKey), tags: [] }
          : null;
      }

      const dependentPlanIds = await lockPlanSourceWrite(tx, { lessonIds: [lessonId] });
      await markLockedPlanInputsChanged(tx, { planIds: dependentPlanIds });

      if (
        (await lockCurrentLessonVersion(tx, lessonId)) !== version ||
        (await readLessonRepairBase({ lessonId, version }, tx)) !== repairBase ||
        (await readStagedLessonVersion(lessonId, tx))
      ) {
        throw new PublishedLessonReplacedError();
      }

      await tx.lesson.update({
        data: { contentStatus: "failed", heldBackDrafts, setAsideAt: new Date() },
        where: { id: lessonId },
      });

      await retireUnaskedQuestions(tx, { lessonId });

      return {
        changed: true,
        planIds: await moveOnWithoutLesson(tx, lessonId, holdKey),
        tags: await releaseUnplayedLessons(tx, lessonId),
      };
    }),
  );

  if (error instanceof PublishedLessonReplacedError) {
    return false;
  }

  if (error) {
    throw error;
  }

  if (!heldBack) {
    return false;
  }

  const userIds = await refreshPlansWithoutLesson(heldBack.planIds);

  revalidateCourseContent([
    getLibraryLessonCacheTag(lessonId),
    ...heldBack.tags,
    ...userIds.map((userId) => getGoalsCacheTag(userId)),
  ]);

  return heldBack.changed;
}
