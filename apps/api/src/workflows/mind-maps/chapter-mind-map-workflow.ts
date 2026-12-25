import { type MindMapImageCheck } from "@zoonk/core/mind-maps/chapter-mind-map-generation";
import { safeAsync } from "@zoonk/utils/error";
import { getWorkflowMetadata, sleep } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { repeatUntil } from "../_shared/repeat-until";
import { startOnce } from "../_shared/run-token";
import { settleHoldStep } from "../brands/steps/hold-steps";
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
  redrawMindMapStep,
  removeMindMapImageStep,
  showMindMapCandidateStep,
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

/** The map keeps its picture unless the redraw passes its check with fewer mistakes. */
async function redrawMindMap({
  first,
  run,
}: {
  first: MindMapImageCheck;
  run: MindMapRun;
}): Promise<boolean> {
  const candidate = await redrawMindMapStep({ ...run, corrections: first.problems });

  if (!candidate) {
    return false;
  }

  const second = await checkMindMapStep({ ...run, candidate });

  if (!second.passed || (first.passed && second.mistakes >= first.mistakes)) {
    return false;
  }

  await showMindMapCandidateStep({
    candidate,
    chapterId: run.chapterId,
    runId: run.analytics.runId,
  });

  return true;
}

/**
 * Any wrong or missing word earns one corrective redraw, since a learner learns a word as the
 * picture letters it. A picture that passed is never lost to it: a redraw that fails, or can't be
 * drawn or checked, leaves it in place. Only a picture with a serious problem is dropped for the
 * outline alone.
 */
async function checkShownMindMap(run: MindMapRun): Promise<ChapterMindMapResult> {
  const first = await checkMindMapStep(run);

  if (first.problems.length === 0 || !first.imageUrl) {
    return { hasImage: first.imageUrl !== null };
  }

  if (first.passed) {
    await safeAsync(() => redrawMindMap({ first, run }));
    return { hasImage: true };
  }

  if (await redrawMindMap({ first, run })) {
    return { hasImage: true };
  }

  await removeMindMapImageStep({
    chapterId: run.chapterId,
    imageUrl: first.imageUrl,
    runId: run.analytics.runId,
  });

  return { hasImage: false };
}

async function makeMap({
  input: { analytics, chapterId, lessons, redraw },
  run,
}: {
  input: ChapterMindMapInput;
  run: MindMapRun;
}): Promise<ChapterMindMapResult> {
  const { runId } = run.analytics;

  if (!redraw && !(await claimChapterMapStep({ chapterId, runId }))) {
    return { hasImage: false };
  }

  if (lessons && lessons.ids.length > 0) {
    await writeLessons({ analytics, chapterId, lessons });
  }

  const claimed = redraw
    ? await claimMindMapRedrawStep({ chapterId, runId })
    : await writeMindMapStructureStep(run);

  if (!claimed) {
    return { hasImage: false };
  }

  await drawMindMapStep(run);
  const result = await checkShownMindMap(run);

  if (redraw) {
    await finishMindMapRedrawStep({ chapterId, runId });
  }

  return result;
}

/** A failed map can be asked for again at once, so its hold ends before it reads as failed. */
export async function chapterMindMapWorkflow(
  input: ChapterMindMapInput,
): Promise<ChapterMindMapResult> {
  "use workflow";

  const { workflowRunId: runId } = getWorkflowMetadata();
  const { analytics, chapterId } = input;
  const { distinctId, goalId, holdId } = analytics ?? {};

  try {
    try {
      return await makeMap({
        input,
        run: { analytics: { distinctId, goalId, holdId, runId }, chapterId },
      });
    } finally {
      if (holdId) {
        await settleHoldStep(holdId);
      }
    }
  } catch (error) {
    await failMindMapStep({ chapterId, runId });
    throw error;
  }
}
