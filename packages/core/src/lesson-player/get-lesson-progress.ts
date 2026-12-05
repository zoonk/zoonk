import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { readLessonProgressRuns } from "../learner/facts/lesson-progress-runs";
import { readSavedLessonIds } from "../learner/facts/saved-lessons";
import { getSession } from "../users/get-session";
import { type DisputedTake, loadDisputedTakes } from "./_utils/disputed-takes";
import { type ProgressAttempt, loadProgressAnswers } from "./_utils/lesson-runs";
import { restoreRunAnswers } from "./_utils/restore-run-answers";
import { type LibraryLessonRun } from "./contract";
import { getPlayableLibraryLesson } from "./get-playable-library-lesson";

/** What the learner answered in the lesson's unfinished sittings: counted answers and disputed spoken takes. */
async function readProgressAnswers({
  lessonId,
  userId,
}: {
  lessonId: string;
  userId: string;
}): Promise<{ attempts: ProgressAttempt[]; disputed: DisputedTake[] }> {
  const id = lessonId.toLowerCase();
  const [first] = await readLessonProgressRuns(userId, id);

  if (!first) {
    return { attempts: [], disputed: [] };
  }

  const progress = { lessonId: id, since: first.startedAt, userId };

  const [attempts, disputed] = await Promise.all([
    loadProgressAnswers(progress),
    loadDisputedTakes(progress),
  ]);

  return { attempts, disputed };
}

export async function getLessonVisit({
  lessonId,
}: {
  lessonId: string;
}): Promise<{ resume: LibraryLessonRun["answers"]; saved: boolean }> {
  "use cache: private";

  const session = isUuid(lessonId) ? await getSession() : null;

  if (!session) {
    return { resume: [], saved: false };
  }

  const userId = session.user.id;

  const [{ attempts, disputed }, played, saved] = await Promise.all([
    readProgressAnswers({ lessonId, userId }),
    getPlayableLibraryLesson({ lessonId }),
    readSavedLessonIds(userId),
  ]);

  const lesson = played?.status === "ready" ? played.lesson : null;

  const resume = await restoreRunAnswers({ attempts, disputed, lesson, userId });

  return { resume, saved: saved.has(lessonId.toLowerCase()) };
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

  const { attempts, disputed } = await readProgressAnswers({ lessonId, userId: session.user.id });
  return attempts.length + disputed.length > 0;
}
