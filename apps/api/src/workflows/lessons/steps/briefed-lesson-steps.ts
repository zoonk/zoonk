import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type LessonRun, loadLessonRun } from "@zoonk/core/library/drawings/lesson-run";
import { toContentAnalytics } from "@zoonk/core/library/generation/content-analytics";
import { type ImageScope } from "@zoonk/core/library/lessons/image-scope";
import { getLessonWriteTarget } from "@zoonk/core/library/lessons/lesson-write-target";
import { type WriteInput } from "./write-lesson-content-step";

/** What a lesson is made from, whether it's drawn or practiced on a tool. */
export type BriefedRun = {
  imageScope: ImageScope;
  readers: { ownerId: string | null; teamId: null };
  writing: LessonRun;
};

/** Null for a lesson that's planned screen by screen. */
export async function loadBriefedRunStep(input: WriteInput): Promise<BriefedRun | null> {
  "use step";

  const lesson = await getLessonWriteTarget(input.lessonId);

  const writing =
    lesson &&
    (await loadLessonRun({
      analytics: toContentAnalytics({ ...input, scope: lesson }),
      lessonId: input.lessonId,
      serviceTier: chooseServiceTier({ wait: input.wait ?? "soon" }),
      workflowRunId: input.workflowRunId,
    }));

  return writing
    ? { imageScope: lesson.imageScope, readers: { ownerId: lesson.ownerId, teamId: null }, writing }
    : null;
}
