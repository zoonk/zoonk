import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { readLessonProgressAnswers } from "../learner/facts/lesson-progress-runs";
import { readSavedLessonIds } from "../learner/facts/saved-lessons";
import { getLearnerSession } from "../users/get-session";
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
  guestRuns?: { guestId: string; runId: string }[];
  optionalStepIds?: string[];
  place?: LibraryLessonRun["place"];
  resume: LibraryLessonRun["answers"];
  saved: boolean;
}> {
  "use cache: private";

  const session = isUuid(lessonId) ? await getLearnerSession() : null;

  if (!session) {
    return { resume: [], saved: false };
  }

  const userId = session.user.id;

  const [{ attempts, completions, guestRuns, places, takes, uncheckedStepIds }, played, saved] =
    await Promise.all([
      readLessonProgressAnswers(userId, lessonId.toLowerCase()),
      getPlayableLibraryLesson({ lessonId }),
      readSavedLessonIds(userId),
    ]);

  const lesson = played?.status === "ready" ? played.lesson : null;

  const resume = await restoreRunAnswers({ attempts, completions, lesson, takes, userId });
  const optionalStepIds = readExcusedStepIds({ answers: attempts, uncheckedStepIds });

  return {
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

  const session = await getLearnerSession();

  if (!session) {
    return false;
  }

  const { attempts, completions, places, takes } = await readLessonProgressAnswers(
    session.user.id,
    lessonId.toLowerCase(),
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
