import "server-only";
import { readTaughtWords } from "../../language/words/learn-lesson-words";
import { loadScreensToFinish } from "../../lesson-player/_utils/completion-steps";
import { findCompletionLesson } from "../../lesson-player/_utils/lesson-rows";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { listAskedQuestions } from "./asked-question";
import { type AssignmentContent } from "./assignment-content";
import { playsInSchool } from "./plays-in-school";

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
  return { questions: lesson.steps.flatMap((step) => listAskedQuestions(step)) };
}

/** The version's screens as they're saved, which a place in the lesson is checked against. */
export async function loadGivenRows({ lessonId, version }: { lessonId: string; version: number }) {
  const given = await findCompletionLesson({ lessonId, userId: null, version });

  return given
    ? given.steps.map((step) => ({ ...step, targetLanguage: given.targetLanguage }))
    : [];
}

export async function loadPlayedVersion({
  lessonId,
  version,
}: {
  lessonId: string;
  version: number;
}) {
  const [lesson, given] = await Promise.all([
    loadGivenLesson({ lessonId, version }),
    findCompletionLesson({ lessonId, userId: null, version }),
  ]);

  if (!lesson || !given) {
    return null;
  }

  const played = new Set(lesson.steps.map((step) => step.id));

  return { given: { ...given, steps: given.steps.filter((step) => played.has(step.id)) }, lesson };
}

/** What deciding that a lesson is finished needs, read before the school's transaction opens. */
export async function loadGivenScreens({
  lessonId,
  since,
  version,
}: {
  lessonId: string;
  since: Date;
  version: number;
}) {
  const played = await loadPlayedVersion({ lessonId, version });

  const words = played?.lesson.targetLanguage
    ? await readTaughtWords(played.lesson.steps.map((step) => step.id))
    : [];

  return (
    played && {
      words,
      ...(await loadScreensToFinish({ lesson: played.given, since })),
      schoolLanguage: Boolean(played.lesson.targetLanguage),
    }
  );
}

export type GivenScreens = NonNullable<Awaited<ReturnType<typeof loadGivenScreens>>>;
