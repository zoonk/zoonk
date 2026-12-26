import { completeLessonContent } from "../library/generation/lesson-generation-state";
import {
  type LessonDraftState,
  checkLessonContent,
  fixLessonContent,
  writeLessonContent as writeDraft,
} from "../library/lessons/write-lesson-content";

export async function writeLessonContent(input: Parameters<typeof writeDraft>[0]) {
  const result = await writeDraft(input);

  if (result.status !== "drafted") {
    return result;
  }

  return checkDraft(result.draft);

  async function checkDraft(
    draft: LessonDraftState,
  ): Promise<Exclude<Awaited<ReturnType<typeof checkLessonContent>>, { status: "needsFix" }>> {
    const checked = await checkLessonContent({ ...input, draft });
    return checked.status === "needsFix" ? checkDraft(await fixLessonContent(checked)) : checked;
  }
}

/** Writes a lesson that must pass its checks, and finishes its generation as the workflow does. */
export async function publishLessonContent(input: Parameters<typeof writeDraft>[0]) {
  const written = await writeLessonContent(input);

  if (written.status !== "published") {
    throw new Error(`The test lesson wasn't published: ${written.status}`);
  }

  await completeLessonContent(input);
  return written;
}
