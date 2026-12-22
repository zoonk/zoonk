import { type AnswerTarget } from "@zoonk/core/brands/problems/brand-request-contract";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../../_shared/content-analytics";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { saveLibraryLessons } from "../../_shared/library-lessons";
import {
  attachAnswerChapterStep,
  claimAnswerStep,
  ensureAnswerCourseStep,
  finishAnswerChapterStep,
  finishAnswerCourseStep,
  planAnswerChapterStep,
  writeAnswerStep,
} from "./steps/answer-steps";

export type AnswerProblemInput = { analytics?: ContentAnalytics; target: AnswerTarget };
type AnswerProblemResult = { status: "missing" | "ready" };

type Course = NonNullable<Awaited<ReturnType<typeof ensureAnswerCourseStep>>>;

async function saveAnswer({
  course,
  workflowRunId,
  ...input
}: AnswerProblemInput & { course: Course; workflowRunId: string }): Promise<void> {
  const written = await writeAnswerStep({ ...input, workflowRunId });

  if (!written) {
    throw new Error("The problem this answer is for is gone.");
  }

  const plan = await planAnswerChapterStep({ ...input, course, workflowRunId, written });

  const { chapterId, kept, lessons } = await deliverCourseContent(
    attachAnswerChapterStep({ chapterId: course.chapterId, plan }),
  );

  const lessonIds = lessons ? await deliverCourseContent(saveLibraryLessons(lessons)) : null;
  await deliverCourseContent(finishAnswerChapterStep({ chapterId, kept, lessonIds, plan }));
}

export async function answerProblemWorkflow(
  input: AnswerProblemInput,
): Promise<AnswerProblemResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const course = await ensureAnswerCourseStep(input.target);

  if (!course) {
    return { status: "missing" };
  }

  if (!(await claimAnswerStep({ chapterId: course.chapterId, workflowRunId }))) {
    return { status: "ready" };
  }

  const finish = (status: "completed" | "failed") =>
    deliverCourseContent(finishAnswerCourseStep({ course, status, workflowRunId }));

  try {
    await saveAnswer({ ...input, course, workflowRunId });
  } catch (error) {
    await finish("failed");
    throw error;
  }

  await finish("completed");
  return { status: "ready" };
}
