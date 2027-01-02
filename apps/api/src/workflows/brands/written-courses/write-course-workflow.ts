import { type CourseTarget } from "@zoonk/core/brands/written-courses/course-target";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../../_shared/content-analytics";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { saveLibraryLessons } from "../../_shared/library-lessons";
import { startOnce, waitForRun } from "../../_shared/run-token";
import { giveRulesToLessonsStep } from "../../teams/steps/point-steps";
import { startOpeningSkills } from "../openings/opening-skills-workflow";
import {
  attachWrittenChapterStep,
  claimWrittenCourseStep,
  ensureWrittenCourseStep,
  findCultureTargetStep,
  finishWrittenChapterStep,
  finishWrittenCourseStep,
  listPlacedLessonsStep,
  pickPagesStep,
  planWrittenChapterStep,
  writeLessonsStep,
} from "./steps/course-steps";

/** One run a target, whoever needs it and however many at once, so its lessons are named once. */
export function getWritingToken(target: CourseTarget): string {
  const language = "language" in target ? `:${target.language}` : "";
  return `written-course:${target.kind}:${target.id}${language}`;
}

export type WriteCourseInput = { analytics?: ContentAnalytics; target: CourseTarget };
export type WriteCourseResult = { status: "missing" | "ready" };

type Course = NonNullable<Awaited<ReturnType<typeof ensureWrittenCourseStep>>>;

/**
 * A job's path opens on how the company works, so those lessons are named first, by whichever job
 * someone prepares for first. The job's own path goes on without them when they can't be.
 */
async function nameCulture({ analytics, target }: WriteCourseInput): Promise<void> {
  const culture = await findCultureTargetStep(target);

  if (culture) {
    const input = { analytics, target: culture };
    const runId = await startOnce(writeCourseWorkflow, [input], getWritingToken(culture));
    await waitForRun(runId, "1s");
  }
}

async function saveLessons({
  course,
  workflowRunId,
  ...input
}: WriteCourseInput & { course: Course; workflowRunId: string }): Promise<void> {
  await nameCulture(input);
  await pickPagesStep({ ...input, course, workflowRunId });
  const written = await writeLessonsStep({ ...input, courseId: course.courseId, workflowRunId });

  if (!written) {
    throw new Error("What this course is for is gone.");
  }

  const plan = await planWrittenChapterStep({ ...input, course, workflowRunId, written });

  const { chapterId, kept, lessons } = await deliverCourseContent(
    attachWrittenChapterStep({ chapterId: course.chapterId, plan }),
  );

  const ownLessonIds = lessons ? await deliverCourseContent(saveLibraryLessons(lessons)) : null;

  const lessonIds = ownLessonIds && [
    ...(await listPlacedLessonsStep(input.target)),
    ...ownLessonIds,
  ];

  await deliverCourseContent(finishWrittenChapterStep({ chapterId, kept, lessonIds, plan }));

  if (ownLessonIds && written.rules.length > 0) {
    await giveRulesToLessonsStep({
      courseId: course.courseId,
      lessonIds: ownLessonIds,
      rules: written.rules,
    });
  }
}

export async function writeCourseWorkflow(input: WriteCourseInput): Promise<WriteCourseResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const course = await ensureWrittenCourseStep(input.target);

  if (!course) {
    return { status: "missing" };
  }

  if (!(await claimWrittenCourseStep({ chapterId: course.chapterId, workflowRunId }))) {
    return { status: "ready" };
  }

  const finish = (status: "completed" | "failed") =>
    deliverCourseContent(finishWrittenCourseStep({ course, status, workflowRunId }));

  try {
    await saveLessons({ ...input, course, workflowRunId });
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
