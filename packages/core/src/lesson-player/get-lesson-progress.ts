import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { loadLessonOpeners } from "../language/words/load-lesson-openers";
import { type LearnerScope, getLearnerScope } from "../learner/_utils/learner-scope";
import { readAdmittedActiveGoal } from "../learner/facts/learning-profile";
import {
  readLessonProgressAnswers,
  readLinkedGuestIds,
} from "../learner/facts/lesson-progress-runs";
import { getRequestInstant } from "../learner/facts/request-instant";
import { readSavedLessonIds } from "../learner/facts/saved-lessons";
import { restoreRunAnswers } from "./_utils/restore-run-answers";
import { savedPlace } from "./_utils/saved-place";
import { readExcusedStepIds } from "./_utils/unchecked-answers";
import { type LibraryLessonRun } from "./contract";
import { getPlayableLibraryLesson } from "./get-playable-library-lesson";
import { type PlayableLibraryLesson, type PlayableLibraryStep } from "./playable-lesson";

export async function getLessonVisit({
  lessonId,
}: {
  lessonId: string;
}): Promise<{
  guestIds?: string[];
  guestRuns?: { guestId: string; runId: string }[];
  openers?: PlayableLibraryStep[];
  optionalStepIds?: string[];
  place?: LibraryLessonRun["place"];
  resume: LibraryLessonRun["answers"];
  saved: boolean;
}> {
  "use cache: private";

  const learner = isUuid(lessonId) ? await getLearnerScope() : null;

  if (!learner) {
    return { resume: [], saved: false };
  }

  const { organizationId, userId } = learner;

  const lessonRead = getPlayableLibraryLesson({ lessonId }).then((played) =>
    played?.status === "ready" ? played.lesson : null,
  );

  const [
    { attempts, completions, guestRuns, places, takes, uncheckedStepIds },
    lesson,
    due,
    saved,
    guestIds,
  ] = await Promise.all([
    readLessonProgressAnswers(userId, lessonId.toLowerCase(), organizationId),
    lessonRead,
    lessonRead.then((played) => (played ? readLessonOpeners({ learner, lesson: played }) : [])),
    readSavedLessonIds(userId, organizationId),
    readLinkedGuestIds(userId),
  ]);

  const isUnderWay = [attempts, completions, places, takes, uncheckedStepIds].some(
    (progress) => progress.length > 0,
  );

  const openers = isUnderWay ? [] : due;
  const resume = await restoreRunAnswers({ attempts, completions, learner, lesson, takes });
  const optionalStepIds = readExcusedStepIds({ answers: attempts, uncheckedStepIds });

  return {
    ...(lesson && guestIds.length > 0 && { guestIds }),
    ...(lesson && guestRuns.length > 0 && { guestRuns }),
    ...(openers.length > 0 && { openers }),
    ...(optionalStepIds.length > 0 && { optionalStepIds }),
    ...savedPlace({ places, steps: lesson?.steps ?? [] }),
    resume,
    saved: saved.has(lessonId.toLowerCase()),
  };
}

async function readLessonOpeners({
  learner,
  lesson,
}: {
  learner: LearnerScope;
  lesson: PlayableLibraryLesson;
}) {
  const [goal, now] = await Promise.all([
    readAdmittedActiveGoal(learner.userId),
    getRequestInstant(),
  ]);

  return loadLessonOpeners({ goal, learner, lesson, now });
}

/** Whether a lesson's public page offers "Continue the lesson": an unfinished sitting with progress. */
export async function hasStartedLesson({ lessonId }: { lessonId: string }): Promise<boolean> {
  if (!isUuid(lessonId)) {
    return false;
  }

  const learner = await getLearnerScope();

  if (!learner) {
    return false;
  }

  const { attempts, completions, places, takes } = await readLessonProgressAnswers(
    learner.userId,
    lessonId.toLowerCase(),
    learner.organizationId,
  );

  if (attempts.length + completions.length + takes.length > 0) {
    return true;
  }

  if (places.length === 0) {
    return false;
  }

  const played = await getPlayableLibraryLesson({ lessonId });

  return (
    played?.status === "ready" && Boolean(savedPlace({ places, steps: played.lesson.steps }).place)
  );
}
