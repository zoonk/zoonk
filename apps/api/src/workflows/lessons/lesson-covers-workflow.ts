import { type AnalyticsPlatform } from "@zoonk/core/analytics/shared-properties";
import { getWorkflowMetadata } from "workflow";
import { start } from "workflow/api";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import {
  draftChapterCoversStep,
  listCourseCoversStep,
  listCoversAheadStep,
  saveChapterCoversStep,
} from "./steps/lesson-covers-steps";

type ChapterCoversInput = {
  analytics: ContentAnalytics;
  chapterId: string;
  guestId: string | null;
};

function getChapterCoversToken(chapterId: string): string {
  return `chapter-covers:${chapterId}`;
}

type ChapterCoversResult = "changed" | "skipped" | "written";

/**
 * Writes the covers one chapter's lessons miss, holding its token through `startOnce`.
 *
 * @public Tests run it whole.
 */
export async function chapterCoversWorkflow({
  analytics,
  chapterId,
  guestId,
}: ChapterCoversInput): Promise<ChapterCoversResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const covers = await draftChapterCoversStep({ analytics, chapterId, guestId, workflowRunId });

  return covers ? saveChapterCoversStep(covers) : "skipped";
}

/** Writes the covers these chapters miss, in runs of their own. */
export async function startChapterCovers({
  analytics,
  chapterIds,
  guestId,
}: Omit<ChapterCoversInput, "chapterId"> & { chapterIds: readonly string[] }): Promise<void> {
  await settle(
    "chapterCoversStart",
    chapterIds.map((chapterId) => startCovers({ analytics, chapterId, guestId })),
  );
}

function startCovers(input: ChapterCoversInput): Promise<string> {
  return startOnce(chapterCoversWorkflow, [input], getChapterCoversToken(input.chapterId));
}

/** The covers of a course a company just named, and the course's own picture. */
export async function writeCourseCovers({ courseId }: { courseId: string }): Promise<void> {
  const chapterIds = await listCourseCoversStep(courseId);

  await settle(
    "courseCovers",
    chapterIds.map(async (chapterId) =>
      waitForRun(await startCovers({ analytics: {}, chapterId, guestId: null })),
    ),
  );
}

type GoalCoversInput = { goalId: string; platform?: AnalyticsPlatform | null };

/** @public Tests run it whole. */
export async function goalCoversWorkflow({ goalId, platform }: GoalCoversInput): Promise<void> {
  "use workflow";

  const ahead = await listCoversAheadStep(goalId);

  if (!ahead) {
    return;
  }

  const { chapterIds, guestId, userId } = ahead;
  const analytics = { distinctId: userId, goalId, platform };
  await startChapterCovers({ analytics, chapterIds, guestId });
}

/**
 * Writes the covers a goal's learner is about to see. A run of its own, so no lesson, outline or
 * plan waits for a picture and a line: a lesson shows its description until they come.
 */
export async function startGoalCovers(input: GoalCoversInput): Promise<void> {
  await settle("goalCoversStart", [start(goalCoversWorkflow, [input])]);
}
