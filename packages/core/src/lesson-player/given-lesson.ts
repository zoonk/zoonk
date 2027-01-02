import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { findFixedScreens, loadStepToCheck } from "./_utils/fixed-screens";
import { findGivenStepRow } from "./_utils/lesson-rows";
import { getLoadedPlayableLesson } from "./get-playable-library-lesson";
import { type PlayableLibraryLesson, type PlayableLibraryStep } from "./playable-lesson";

/**
 * A lesson an organization gave, at the version it was given, with what was corrected in place since. Its screens
 * hold their answers, so it never leaves the server like this. Null when it isn't there, or that version has nothing
 * `plays` keeps.
 */
export async function loadLessonAt({
  lessonId,
  plays,
  version,
}: {
  lessonId: string;
  plays: (step: PlayableLibraryStep) => boolean;
  version: number;
}): Promise<PlayableLibraryLesson | null> {
  const current = await getLoadedPlayableLesson(lessonId);

  // The map belongs to the current screens, so a version that was replaced has none.
  const loaded =
    current?.version === version ? current : await getLoadedPlayableLesson(lessonId, version);

  if (loaded?.result.status !== "ready") {
    return null;
  }

  const { lesson } = loaded.result;
  const steps = lesson.steps.filter((step) => plays(step));
  return steps.length > 0 ? { ...lesson, steps } : null;
}

/**
 * One screen as it's graded, read before a transaction opens. Whoever answers names its id alone, so the caller
 * checks whose lesson it's in.
 */
export async function loadGivenScreen(stepId: string) {
  const row = isUuid(stepId) ? await findGivenStepRow(stepId) : null;

  if (!row) {
    return null;
  }

  const [loaded, fixed] = await Promise.all([
    loadStepToCheck({ covered: false, row, saved: null, userId: null }),
    findFixedScreens({ screens: [row], startedAt: row.generatedAt }),
  ]);

  return { fixedAt: fixed.get(row.id) ?? null, loaded, row };
}

export type GivenScreen = NonNullable<Awaited<ReturnType<typeof loadGivenScreen>>>;
