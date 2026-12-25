import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { getOptionPictureRequests, getStepImageRequest } from "../media/_utils/step-image-request";

const QUESTIONS = new Set(["activity", "check"]);

async function findUnpicturedSteps(lessonId: string) {
  const steps = await db.query.steps.findMany({
    columns: { content: true, id: true, kind: true, mediaAssetId: true },
    where: { lessonId, retiredAt: { isNull: true }, staged: false },
    with: { optionPictures: { columns: { optionId: true } } },
  });

  return steps.filter(
    (step) =>
      (!step.mediaAssetId && getStepImageRequest(step) !== null) ||
      getOptionPictureRequests(step).length > step.optionPictures.length,
  );
}

/** Internal workflow bridge: a picture whose drawings failed gets one more try, from a fresh plan. */
export async function reopenLessonPictures(lessonId: string): Promise<number> {
  const steps = await findUnpicturedSteps(lessonId);

  const count =
    (
      await db
        .update(tables.steps)
        .set({ pictureRemovedAt: null })
        .where(matching.steps({ id: { in: steps.map(({ id }) => id) } }))
    ).rowCount ?? 0;

  revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  return count;
}

/** A child can't answer from a picture's description, so a question without its picture isn't given. */
export async function hasUnpicturedQuestion(lessonId: string): Promise<boolean> {
  const steps = await findUnpicturedSteps(lessonId);
  return steps.some(({ kind }) => QUESTIONS.has(kind));
}
