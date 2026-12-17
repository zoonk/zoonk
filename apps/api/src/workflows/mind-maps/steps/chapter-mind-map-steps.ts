import {
  type LessonGenerationState,
  getLessonGenerationStates,
} from "@zoonk/core/library/generation/lesson-generation-state";
import {
  type MindMapAnalytics,
  type MindMapCandidate,
  type MindMapImageCheck,
  checkChapterMindMapImage,
  claimChapterMindMapRedraw,
  drawChapterMindMap,
  failChapterMindMap,
  finishChapterMindMapRedraw,
  holdChapterMindMap,
  listOwedMindMapRedraws,
  removeChapterMindMapImage,
  saveChapterMindMapCandidate,
  showChapterMindMap,
  showChapterMindMapCandidate,
  writeChapterMindMapStructure,
} from "@zoonk/core/mind-maps/chapter-mind-map-generation";
import { releaseEndedMaps } from "@zoonk/core/mind-maps/release-ended-maps";
import { safeAsync } from "@zoonk/utils/error";
import { FatalError } from "workflow";
import { isRunActive } from "../../_shared/run-activity";

export type MindMapLessons = { unsettled: number; writing: number };

type MapLesson = { lessonId: string; runId: string };

type LessonProgress = "settled" | "unsettled" | "writing";

async function readProgress({
  lesson,
  state,
}: {
  lesson: MapLesson;
  state: LessonGenerationState | undefined;
}): Promise<LessonProgress> {
  if (!state || state.status === "ready" || (state.status === "failed" && state.setAside)) {
    return "settled";
  }

  const owners = state.status === "generating" ? [lesson.runId, state.runId] : [lesson.runId];
  const active = await Promise.all(owners.map((runId) => isRunActive(runId)));

  return active.some(Boolean) ? "writing" : "unsettled";
}

export async function claimChapterMapStep(input: {
  chapterId: string;
  runId: string;
}): Promise<boolean> {
  "use step";
  return holdChapterMindMap(input);
}

export async function readMapLessonsStep(lessons: MapLesson[]): Promise<MindMapLessons> {
  "use step";

  const states = await getLessonGenerationStates(lessons.map((lesson) => lesson.lessonId));

  const progress = await Promise.all(
    lessons.map((lesson) => readProgress({ lesson, state: states.get(lesson.lessonId) })),
  );

  return {
    unsettled: progress.filter((value) => value === "unsettled").length,
    writing: progress.filter((value) => value === "writing").length,
  };
}

export async function writeMindMapStructureStep(input: {
  analytics: MindMapAnalytics;
  chapterId: string;
}): Promise<boolean> {
  "use step";

  return writeChapterMindMapStructure(input);
}

export async function claimMindMapRedrawStep(input: {
  chapterId: string;
  runId: string;
}): Promise<boolean> {
  "use step";

  return claimChapterMindMapRedraw({ ...input, isRunActive });
}

/** A drawn picture is paid for, so a failed store fails the run instead of retrying to draw another. */
export async function drawMindMapStep(input: {
  analytics: MindMapAnalytics;
  chapterId: string;
}): Promise<void> {
  "use step";

  const drawn = await drawChapterMindMap(input);

  const { error } = await safeAsync(() =>
    showChapterMindMap({ chapterId: input.chapterId, drawn, runId: input.analytics.runId }),
  );

  if (error) {
    throw new FatalError(
      `Chapter ${input.chapterId}'s mind map couldn't be stored: ${error.message}`,
    );
  }
}

/** Draws the picture again and stores it apart from the map, paid for like the first one. */
export async function redrawMindMapStep(input: {
  analytics: MindMapAnalytics;
  chapterId: string;
  corrections: string[];
}): Promise<MindMapCandidate | null> {
  "use step";

  const drawn = await drawChapterMindMap(input);

  const { data, error } = await safeAsync(() =>
    saveChapterMindMapCandidate({
      chapterId: input.chapterId,
      drawn,
      runId: input.analytics.runId,
    }),
  );

  if (error) {
    throw new FatalError(
      `Chapter ${input.chapterId}'s redrawn mind map couldn't be stored: ${error.message}`,
    );
  }

  return data;
}

export async function checkMindMapStep(input: {
  analytics: MindMapAnalytics;
  candidate?: MindMapCandidate;
  chapterId: string;
}): Promise<MindMapImageCheck> {
  "use step";

  return checkChapterMindMapImage(input);
}

export async function showMindMapCandidateStep(input: {
  candidate: MindMapCandidate;
  chapterId: string;
  runId: string;
}): Promise<void> {
  "use step";

  await showChapterMindMapCandidate(input);
}

export async function removeMindMapImageStep(input: {
  chapterId: string;
  imageUrl: string;
  runId: string;
}): Promise<void> {
  "use step";

  await removeChapterMindMapImage(input);
}

export async function failMindMapStep(input: { chapterId: string; runId: string }): Promise<void> {
  "use step";

  await failChapterMindMap(input);
}

export async function finishMindMapRedrawStep(input: {
  chapterId: string;
  runId: string;
}): Promise<void> {
  "use step";
  await finishChapterMindMapRedraw(input);
}

export async function listOwedMindMapRedrawsStep(): Promise<string[]> {
  "use step";
  return listOwedMindMapRedraws();
}

export async function releaseEndedMapsStep(): Promise<void> {
  "use step";
  await releaseEndedMaps();
}
