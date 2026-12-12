import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { readLessonProgressAnswers } from "../learner/facts/lesson-progress-runs";
import { readSavedLessonIds } from "../learner/facts/saved-lessons";
import { getSession } from "../users/get-session";
import { restoreRunAnswers } from "./_utils/restore-run-answers";
import { type LibraryLessonRun } from "./contract";
import { getPlayableLibraryLesson } from "./get-playable-library-lesson";

export async function getLessonVisit({
  lessonId,
}: {
  lessonId: string;
}): Promise<{
  guestRuns?: { guestId: string; runId: string }[];
  resume: LibraryLessonRun["answers"];
  saved: boolean;
}> {
  "use cache: private";

  const session = isUuid(lessonId) ? await getSession() : null;

  if (!session) {
    return { resume: [], saved: false };
  }

  const userId = session.user.id;

  const [{ attempts, guestRuns, takes }, played, saved] = await Promise.all([
    readLessonProgressAnswers(userId, lessonId.toLowerCase()),
    getPlayableLibraryLesson({ lessonId }),
    readSavedLessonIds(userId),
  ]);

  const lesson = played?.status === "ready" ? played.lesson : null;

  const resume = await restoreRunAnswers({ attempts, lesson, takes, userId });

  return {
    ...(lesson && guestRuns.length > 0 && { guestRuns }),
    resume,
    saved: saved.has(lessonId.toLowerCase()),
  };
}

/** Whether a lesson's public page offers "Continue the lesson": an unfinished sitting with an answer. */
export async function hasStartedLesson({ lessonId }: { lessonId: string }): Promise<boolean> {
  if (!isUuid(lessonId)) {
    return false;
  }

  const session = await getSession();

  if (!session) {
    return false;
  }

  const { attempts, takes } = await readLessonProgressAnswers(
    session.user.id,
    lessonId.toLowerCase(),
  );

  return attempts.length + takes.length > 0;
}
