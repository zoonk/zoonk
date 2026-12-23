import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { loadScreensToFinish } from "../../lesson-player/_utils/completion-steps";
import { findCompletionLesson } from "../../lesson-player/_utils/lesson-rows";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { toAskedQuestion } from "./asked-question";
import { type AssignmentContent } from "./assignment-content";
import { playsInSchool } from "./plays-in-school";

/** Longer than anyone keeps one lesson open without loading it again. */
const LONGEST_SITTING_MS = 30 * MS_PER_DAY;

/**
 * The lesson at the version it was given, with what was corrected in place since. Its screens hold their
 * answers: lay it out with `showGivenLesson` before it leaves. Null when it isn't there, or that version
 * has nothing to play.
 */
export async function loadGivenLesson({
  lessonId,
  version,
}: {
  lessonId: string;
  version: number;
}): Promise<PlayableLibraryLesson | null> {
  const current = await getLoadedPlayableLesson(lessonId);

  // The lesson's map belongs to its current screens, so only a version that isn't current loses it.
  const loaded =
    current?.version === version ? current : await getLoadedPlayableLesson(lessonId, version);

  if (loaded?.result.status !== "ready") {
    return null;
  }

  const { lesson } = loaded.result;
  const steps = lesson.steps.filter((step) => playsInSchool(step));
  return steps.length > 0 ? { ...lesson, steps } : null;
}

/** What the lesson's questions say on the day it's given. */
export function toLessonContent(lesson: PlayableLibraryLesson): AssignmentContent<"lesson"> {
  return { questions: lesson.steps.flatMap((step) => toAskedQuestion(step) ?? []) };
}

/** The version's screens as they're saved, which a place in the lesson is checked against. */
export async function loadGivenRows({ lessonId, version }: { lessonId: string; version: number }) {
  const given = await findCompletionLesson({ lessonId, userId: null, version });
  return given?.steps ?? [];
}

/** What deciding that a lesson is finished needs, read before the school's transaction opens. */
export async function loadGivenScreens({
  lesson,
  version,
}: {
  lesson: PlayableLibraryLesson;
  version: number;
}) {
  const given = await findCompletionLesson({ lessonId: lesson.id, userId: null, version });

  if (!given) {
    return null;
  }

  const played = new Set(lesson.steps.map((step) => step.id));

  return loadScreensToFinish({
    lesson: { ...given, steps: given.steps.filter((step) => played.has(step.id)) },
    since: new Date(Date.now() - LONGEST_SITTING_MS),
  });
}

export type GivenScreens = NonNullable<Awaited<ReturnType<typeof loadGivenScreens>>>;
