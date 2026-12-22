import { isUnusableOutput } from "@zoonk/ai/unusable-output";
import { type ReleaseComparisonResult } from "@zoonk/core/library/products/release-comparison";
import { deliverCourseContent } from "../_shared/course-content-notification";
import {
  advanceCourseReleaseStep,
  findWhatsNewChapterStep,
  outlineWhatsNewChapterStep,
  saveWhatsNewChapterStep,
  saveWhatsNewSkillsStep,
} from "./steps/course-release-steps";

export type ReleaseRun = { courseId: string; workflowRunId: string };

type Move = ReleaseRun & {
  comparison: ReleaseComparisonResult | null;
  state: { fromReleaseId: string | null; toReleaseId: string };
};

/** When the model can't outline the chapter, the course moves without it. */
async function writeWhatsNewChapter({
  courseId,
  provenance,
  releaseId,
  whatsNew,
  workflowRunId,
}: ReleaseRun & Parameters<typeof saveWhatsNewSkillsStep>[0]): Promise<void> {
  const skills = await saveWhatsNewSkillsStep({ courseId, provenance, releaseId, whatsNew });

  const outline = await outlineWhatsNewChapterStep({
    courseId,
    skills,
    whatsNew,
    workflowRunId,
  }).catch((error: unknown) => {
    if (isUnusableOutput(error)) {
      return null;
    }

    throw error;
  });

  if (!outline) {
    return;
  }

  await deliverCourseContent(
    saveWhatsNewChapterStep({
      chapter: outline.chapter,
      courseId,
      level: whatsNew.level,
      provenance: outline.provenance,
      releaseId,
      skills,
      workflowRunId,
    }),
  );
}

/**
 * Before the course moves, so a failure a later run can fix leaves it behind and the next run does
 * it again; that run keeps the chapter an earlier one saved instead of writing another.
 */
async function addWhatsNew({ comparison, courseId, state, workflowRunId }: Move): Promise<void> {
  const whatsNew = comparison?.whatsNew;

  // A course that taught no release has none to tell what's new against: it only gets its rewrites.
  if (!whatsNew || !state.fromReleaseId) {
    return;
  }

  const { provenance } = comparison;

  const releaseId = state.toReleaseId;

  if (await findWhatsNewChapterStep({ courseId, releaseId })) {
    return;
  }

  await writeWhatsNewChapter({ courseId, provenance, releaseId, whatsNew, workflowRunId });
}

/**
 * A course's move to one release: its "What's new" chapter, then the release it teaches. Returns
 * the flags of the lessons to write again, or null when the course moved meanwhile.
 */
export async function moveCourse(move: Move): Promise<string[] | null> {
  const { comparison, courseId, state } = move;
  await addWhatsNew(move);

  return deliverCourseContent(advanceCourseReleaseStep({ comparison, courseId, state }));
}
