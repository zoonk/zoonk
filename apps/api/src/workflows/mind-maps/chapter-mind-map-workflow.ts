import { getWorkflowMetadata, sleep } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { repeatUntil } from "../_shared/repeat-until";
import { startOnce } from "../_shared/run-token";
import { underHold } from "../brands/under-hold";
import { getLessonContentHookToken } from "../lessons/lesson-content-result";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { type ChapterMindMapInput } from "./chapter-mind-map-input";
import { checkDrawnMap } from "./check-drawn-map";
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

  const hasImage = await checkDrawnMap({
    check: (candidate) => checkMindMapStep({ ...run, candidate }),
    redraw: (corrections) => redrawMindMapStep({ ...run, corrections }),
    remove: (imageUrl) => removeMindMapImageStep({ chapterId, imageUrl, runId }),
    show: (candidate) => showMindMapCandidateStep({ candidate, chapterId, runId }),
  });

  if (redraw) {
    await finishMindMapRedrawStep({ chapterId, runId });
  }

  return { hasImage };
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
    return await underHold(holdId, async (onMade) => {
      const map = await makeMap({
        input,
        run: { analytics: { distinctId, goalId, holdId, runId }, chapterId },
      });

      if (map.hasImage) {
        onMade();
      }

      return map;
    });
  } catch (error) {
    await failMindMapStep({ chapterId, runId });
    throw error;
  }
}
