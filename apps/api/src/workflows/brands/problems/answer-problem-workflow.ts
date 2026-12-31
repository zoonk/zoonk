import { type AnswerTarget } from "@zoonk/core/brands/problems/brand-request-contract";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../../_shared/content-analytics";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { saveLibraryLessons } from "../../_shared/library-lessons";
import { startOnce, waitForRun } from "../../_shared/run-token";
import { giveRulesToLessonsStep } from "../../teams/steps/point-steps";
import { startOpeningSkills } from "../openings/opening-skills-workflow";
import {
  attachAnswerChapterStep,
  claimAnswerStep,
  ensureAnswerCourseStep,
  findCultureTargetStep,
  finishAnswerChapterStep,
  finishAnswerCourseStep,
  listPlacedLessonsStep,
  pickAnswerPagesStep,
  planAnswerChapterStep,
  saveAcademyLessonsStep,
  writeAnswerStep,
} from "./steps/answer-steps";

/** One run a target, whoever needs it and however many at once, so its lessons are named once. */
export function getAnswerToken(target: AnswerTarget): string {
  const language = "language" in target ? `:${target.language}` : "";
  return `brand-answer:${target.kind}:${target.id}${language}`;
}

export type AnswerProblemInput = { analytics?: ContentAnalytics; target: AnswerTarget };
export type AnswerProblemResult = { status: "missing" | "ready" };

type Course = NonNullable<Awaited<ReturnType<typeof ensureAnswerCourseStep>>>;

/**
 * A job's path opens on how the company works, so those lessons are named first, by whichever job
 * someone prepares for first. The job's own path goes on without them when they can't be.
 */
async function nameCulture({ analytics, target }: AnswerProblemInput): Promise<void> {
  const culture = await findCultureTargetStep(target);

  if (culture) {
    const input = { analytics, target: culture };
    const runId = await startOnce(answerProblemWorkflow, [input], getAnswerToken(culture));
    await waitForRun(runId, "1s");
  }
}

async function saveAnswer({
  course,
  workflowRunId,
  ...input
}: AnswerProblemInput & { course: Course; workflowRunId: string }): Promise<void> {
  await nameCulture(input);
  await pickAnswerPagesStep({ ...input, course, workflowRunId });
  const written = await writeAnswerStep({ ...input, courseId: course.courseId, workflowRunId });

  if (!written) {
    throw new Error("The problem this answer is for is gone.");
  }

  const plan = await planAnswerChapterStep({ ...input, course, workflowRunId, written });

  if (input.target.kind === "academy") {
    await deliverCourseContent(saveAcademyLessonsStep({ course, plan, workflowRunId }));
    return;
  }

  const { chapterId, kept, lessons } = await deliverCourseContent(
    attachAnswerChapterStep({ chapterId: course.chapterId, plan }),
  );

  const ownLessonIds = lessons ? await deliverCourseContent(saveLibraryLessons(lessons)) : null;

  const lessonIds = ownLessonIds && [
    ...(await listPlacedLessonsStep(input.target)),
    ...ownLessonIds,
  ];

  await deliverCourseContent(finishAnswerChapterStep({ chapterId, kept, lessonIds, plan }));

  if (ownLessonIds && written.rules.length > 0) {
    await giveRulesToLessonsStep({
      courseId: course.courseId,
      lessonIds: ownLessonIds,
      rules: written.rules,
    });
  }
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

  if (input.target.kind === "opening") {
    await startOpeningSkills({ language: input.target.language, openingId: input.target.id });
  }

  return { status: "ready" };
}
