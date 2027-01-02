import "server-only";
import { loadScreensToFinish } from "../../../lesson-player/_utils/completion-steps";
import { findCompletionLesson } from "../../../lesson-player/_utils/lesson-rows";
import { showLessonSteps } from "../../../lesson-player/_utils/shown-step-options";
import { loadLessonAt as loadVersion } from "../../../lesson-player/given-lesson";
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
export function loadLessonAt(at: LessonAt): Promise<PlayableLibraryLesson | null> {
  return loadVersion({ ...at, plays: playsHere });
}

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

/** Read before a transaction opens. It says nothing of anybody. */
export async function loadToPlay(at: LessonAt) {
  const lesson = await loadLessonAt(at);
  const screens = lesson && (await loadScreens({ lesson, version: at.version }));
  return lesson && screens ? { lesson, screens } : null;
}

export type LoadedLesson = NonNullable<Awaited<ReturnType<typeof loadToPlay>>>;

type Seeded = { givenId: string; lessonId: string; round: number; userId: string };

export function getGivenSeed({ givenId, lessonId, round, userId }: Seeded): string {
  return `teams:${userId}:${givenId}:${lessonId}:${round}`;
}

/** With nothing a private screen keeps to itself. */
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
