import "server-only";
import { db } from "@zoonk/db";
import { parseStoredLessonSpec } from "../lessons/_utils/stored-lesson-spec";
import { getOptionPictureRequests, getStepImageRequest } from "./_utils/step-image-request";

/** What a lesson has its reader count, one of each. */
async function listCountedLooks(lessonId: string): Promise<string[]> {
  const steps = await db.query.steps.findMany({
    columns: { content: true, kind: true },
    where: { lessonId, retiredAt: { isNull: true } },
  });

  return steps
    .flatMap((step) => [getStepImageRequest(step), ...getOptionPictureRequests(step)])
    .flatMap((request) => request?.counted?.look ?? []);
}

/** The look of each thing code draws or the lesson's pictures share: none on a lesson that isn't a school's. */
export async function listLessonLooks(lessonId: string): Promise<string[]> {
  const lesson = await db.query.lessons.findFirst({
    columns: { spec: true },
    where: { id: lessonId, stage: { isNotNull: true } },
  });

  if (!lesson) {
    return [];
  }

  const things = parseStoredLessonSpec(lesson.spec)?.curriculum?.things ?? [];
  return [...things.map(({ look }) => look), ...(await listCountedLooks(lessonId))];
}
