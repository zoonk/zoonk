import "server-only";
import { loadScreensToFinish } from "../../../lesson-player/_utils/completion-steps";
import { findFixedScreens, loadStepToCheck } from "../../../lesson-player/_utils/fixed-screens";
import { findCompletionLesson, findGivenStepRow } from "../../../lesson-player/_utils/lesson-rows";
import { showLessonSteps } from "../../../lesson-player/_utils/shown-step-options";
import { getLoadedPlayableLesson } from "../../../lesson-player/get-playable-library-lesson";
import {
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
} from "../../../lesson-player/playable-lesson";
import { isSandboxLanguage } from "../../../library/activities/programs/program-languages";

export type LessonAt = { lessonId: string; version: number };

/**
 * What somebody says is graded from a recording, and a program some languages run in is our server's: both are
 * kept on their own Zoonk, so those screens leave a lesson the company gives.
 */
export function playsHere(step: PlayableLibraryStep): boolean {
  if (step.kind !== "activity") {
    return true;
  }

  const { content } = step;

  return (
    content.template !== "speak" &&
    !(content.template === "codeRunner" && isSandboxLanguage(content.fields.language))
  );
}

/** With its answers, so it never leaves the server like this: `showGivenLesson` lays it out. */
export async function loadLessonAt({
  lessonId,
  version,
}: LessonAt): Promise<PlayableLibraryLesson | null> {
  const current = await getLoadedPlayableLesson(lessonId);

  // The map belongs to the current screens, so a version that was replaced has none.
  const loaded =
    current?.version === version ? current : await getLoadedPlayableLesson(lessonId, version);

  if (loaded?.result.status !== "ready") {
    return null;
  }

  const { lesson } = loaded.result;
  const steps = lesson.steps.filter((step) => playsHere(step));
  return steps.length > 0 ? { ...lesson, steps } : null;
}

/** What deciding that a lesson is finished needs, and what a place in it is checked against. */
async function loadScreens({
  lesson,
  version,
}: {
  lesson: PlayableLibraryLesson;
  version: number;
}) {
  const given = await findCompletionLesson({ lessonId: lesson.id, userId: null, version });
  const played = new Set(lesson.steps.map(({ id }) => id));

  return (
    given &&
    loadScreensToFinish({
      lesson: { ...given, steps: given.steps.filter(({ id }) => played.has(id)) },
      since: new Date(0),
    })
  );
}

/** Everything a lesson is played from, read before a transaction opens. It says nothing of anybody. */
export async function loadToPlay(at: LessonAt) {
  const lesson = await loadLessonAt(at);
  const screens = lesson && (await loadScreens({ lesson, version: at.version }));
  return lesson && screens ? { lesson, screens } : null;
}

export type LoadedLesson = NonNullable<Awaited<ReturnType<typeof loadToPlay>>>;

/** One screen as it's graded. Whoever answers names its id alone, so the caller checks whose lesson it's in. */
export async function loadScreen(stepId: string) {
  const row = await findGivenStepRow(stepId);

  if (!row) {
    return null;
  }

  const [loaded, fixed] = await Promise.all([
    loadStepToCheck({ row, saved: null }),
    findFixedScreens({ screens: [row], startedAt: row.generatedAt }),
  ]);

  return { fixedAt: fixed.get(row.id) ?? null, loaded, row };
}

export type LoadedScreen = NonNullable<Awaited<ReturnType<typeof loadScreen>>>;

type Seeded = { givenId: string; lessonId: string; round: number; userId: string };

/** Names one go at one lesson, so the order of its choices stays put until it ends. */
export function getGivenSeed({ givenId, lessonId, round, userId }: Seeded): string {
  return `teams:${userId}:${givenId}:${lessonId}:${round}`;
}

/** The lesson as this person sees it, with nothing a private screen keeps to itself. */
export function showGivenLesson({
  lesson,
  ...seeded
}: Omit<Seeded, "lessonId"> & { lesson: PlayableLibraryLesson }): PlayableLibraryLesson {
  return {
    ...lesson,
    steps: showLessonSteps({
      lesson: { ...lesson, visibility: "private" },
      seed: getGivenSeed({ ...seeded, lessonId: lesson.id }),
      steps: lesson.steps,
    }),
  };
}
