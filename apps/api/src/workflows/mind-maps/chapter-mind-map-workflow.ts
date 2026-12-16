import { getWorkflowMetadata, sleep } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { repeatUntil } from "../_shared/repeat-until";
import { startOnce } from "../_shared/run-token";
import { getLessonContentHookToken } from "../lessons/lesson-content-result";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { type ChapterMindMapInput } from "./chapter-mind-map-input";
import {
  checkMindMapStep,
  claimChapterMapStep,
  claimMindMapRedrawStep,
  drawMindMapStep,
  failMindMapStep,
  finishMindMapRedrawStep,
  readMapLessonsStep,
  removeMindMapImageStep,
  writeMindMapStructureStep,
} from "./steps/chapter-mind-map-steps";

export type ChapterMindMapResult = { hasImage: boolean };

type MindMapRun = Parameters<typeof checkMindMapStep>[0];

const LESSON_POLL = "10s";
const MAX_LESSON_POLLS = 240;

/**
 * Each lesson is written by its own run, joined when one already writes it. The map draws only once
 * every lesson is written or set aside, so a lesson that ended unwritten fails the map, and the
 * learner's "Try again" writes it again.
 */
async function writeLessons({
  analytics,
  chapterId,
  lessons,
}: {
  analytics?: ContentAnalytics;
  chapterId: string;
  lessons: NonNullable<ChapterMindMapInput["lessons"]>;
}): Promise<void> {
  const lessonRuns = await Promise.all(
    lessons.ids.map(async (lessonId) => ({
      lessonId,
      runId: await startOnce(
        lessonContentWorkflow,
        [{ analytics, forExam: lessons.forExam, lessonId, wait: "learner" }],
        getLessonContentHookToken(lessonId),
      ),
    })),
  );

  const progress = await repeatUntil({
    done: (current) => current.writing === 0,
    run: () => readMapLessonsStep(lessonRuns),
    times: MAX_LESSON_POLLS,
    wait: () => sleep(LESSON_POLL),
  });

  if (progress.writing > 0 || progress.unsettled > 0) {
    throw new Error(`Chapter ${chapterId}'s lessons weren't all written, so its map wasn't drawn.`);
  }
}

/**
 * Any wrong or missing word earns one corrective redraw, since a learner learns a word as the
 * picture letters it. Only a redraw with a serious problem is dropped for the outline alone.
 */
async function checkShownMindMap(run: MindMapRun): Promise<ChapterMindMapResult> {
  const first = await checkMindMapStep(run);

  if (first.problems.length === 0) {
    return { hasImage: first.imageUrl !== null };
  }

  await drawMindMapStep({ ...run, corrections: first.problems });
  const second = await checkMindMapStep(run);

  if (second.passed || !second.imageUrl) {
    return { hasImage: second.imageUrl !== null };
  }

  await removeMindMapImageStep({
    chapterId: run.chapterId,
    imageUrl: second.imageUrl,
    runId: run.analytics.runId,
  });

  return { hasImage: false };
}

export async function chapterMindMapWorkflow({
  analytics,
  chapterId,
  lessons,
  redraw,
}: ChapterMindMapInput): Promise<ChapterMindMapResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();

  const run = {
    analytics: {
      distinctId: analytics?.distinctId,
      goalId: analytics?.goalId,
      runId: workflowRunId,
    },
    chapterId,
  };

  try {
    if (!redraw && !(await claimChapterMapStep({ chapterId, runId: workflowRunId }))) {
      return { hasImage: false };
    }

    if (lessons && lessons.ids.length > 0) {
      await writeLessons({ analytics, chapterId, lessons });
    }

    const claimed = redraw
      ? await claimMindMapRedrawStep({ chapterId, runId: workflowRunId })
      : await writeMindMapStructureStep(run);

    if (!claimed) {
      return { hasImage: false };
    }

    await drawMindMapStep(run);
    const result = await checkShownMindMap(run);

    if (redraw) {
      await finishMindMapRedrawStep({ chapterId, runId: workflowRunId });
    }

    return result;
  } catch (error) {
    await failMindMapStep({ chapterId, runId: workflowRunId });
    throw error;
  }
}
