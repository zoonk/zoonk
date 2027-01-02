import "server-only";
import { db } from "@zoonk/db";
import { getOptionPictureRequests, getStepImageRequest } from "./_utils/step-image-request";

/** What a lesson for children who don't read yet has them count, one of each, which code repeats. */
export async function listCountedLooks(lessonId: string): Promise<string[]> {
  const steps = await db.query.steps.findMany({
    columns: { content: true, kind: true },
    where: { lesson: { stage: "firstReaders" }, lessonId, retiredAt: { isNull: true } },
  });

  return steps
    .flatMap((step) => [getStepImageRequest(step), ...getOptionPictureRequests(step)])
    .flatMap((request) => request?.counted?.look ?? []);
}
