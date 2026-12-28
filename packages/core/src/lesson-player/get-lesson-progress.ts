import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import {
  readLessonProgressAnswers,
  readLinkedGuestIds,
} from "../learner/facts/lesson-progress-runs";
import { readSavedLessonIds } from "../learner/facts/saved-lessons";
import { restoreRunAnswers } from "./_utils/restore-run-answers";
import { savedPlace } from "./_utils/saved-place";
import { readExcusedStepIds } from "./_utils/unchecked-answers";
import { type LibraryLessonRun } from "./contract";
import { getPlayableLibraryLesson } from "./get-playable-library-lesson";

export async function getLessonVisit({
  lessonId,
}: {
  lessonId: string;
}): Promise<{
  guestIds?: string[];
  guestRuns?: { guestId: string; runId: string }[];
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

  const [
    { attempts, completions, guestRuns, places, takes, uncheckedStepIds },
    played,
    saved,
    guestIds,
  ] = await Promise.all([
    readLessonProgressAnswers(userId, lessonId.toLowerCase(), organizationId),
    getPlayableLibraryLesson({ lessonId }),
    readSavedLessonIds(userId, organizationId),
    readLinkedGuestIds(userId),
  ]);

  const lesson = played?.status === "ready" ? played.lesson : null;

  const resume = await restoreRunAnswers({ attempts, completions, learner, lesson, takes });
  const optionalStepIds = readExcusedStepIds({ answers: attempts, uncheckedStepIds });

  return {
    ...(lesson && guestIds.length > 0 && { guestIds }),
    ...(lesson && guestRuns.length > 0 && { guestRuns }),
    ...(optionalStepIds.length > 0 && { optionalStepIds }),
    ...savedPlace({ places, steps: lesson?.steps ?? [] }),
    resume,
    saved: saved.has(lessonId.toLowerCase()),
  };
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
