import "server-only";
import { type LearningEvent, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type UsageDecision } from "../entitlements/contract";
import { inReaderScript } from "../language/reading-script/_utils/in-reader-script";
import {
  getReaderScript,
  loadReadingScripts,
} from "../language/reading-script/_utils/reader-script";
import { saveDayBeforeActivity } from "../sessions/save-day-before-activity";
import { countHeldTakes } from "../spoken-takes/_utils/count-held-takes";
import { getSession } from "../users/get-session";
import { trackLessonStarted } from "./_utils/lesson-events";
import { findLessonStudySessionId, getRunHyperdrive } from "./_utils/lesson-hyperdrive";
import {
  findOpenedVersion,
  findPlayableLessonRow,
  findStartableLesson,
} from "./_utils/lesson-rows";
import {
  findLessonRun,
  getRunStudySessionId,
  hasFinishedLessonBefore,
  loadProgressAnswers,
  loadProgressRuns,
} from "./_utils/lesson-runs";
import { loadLessonTakes } from "./_utils/lesson-takes";
import { loadPlayableSteps } from "./_utils/load-playable-steps";
import { openLessonRun, reopenRunClock } from "./_utils/open-lesson-run";
import { practiceAnswers } from "./_utils/practice-answers";
import { restoreRunAnswers } from "./_utils/restore-run-answers";
import { readPlaces, savedPlace } from "./_utils/saved-place";
import { getLatePictureStepIds } from "./_utils/screen-pictures";
import { readExcusedStepIds, readUncheckedStepIds } from "./_utils/unchecked-answers";
import { type LibraryLessonRun, type LibraryLessonStartInput } from "./contract";

export type LibraryLessonStartOutcome =
  | Exclude<UsageDecision, { status: "allowed" }>
  | { run: LibraryLessonRun; status: "started" }
  | { status: "notFound" }
  | { status: "retryable" }
  | { status: "setupRequired" };

async function loadRunProgress({
  lessonId,
  run,
  userId,
}: {
  lessonId: string;
  run: LearningEvent;
  userId: string;
}) {
  const runs = await loadProgressRuns({ lessonId, until: run.startedAt, userId });
  const since = runs[0]?.startedAt ?? run.startedAt;
  const completions = practiceAnswers(runs);
  const stepIds = completions.map((item) => item.stepId);

  const version =
    (await findOpenedVersion({ lessonId, since, userId })) ??
    (stepIds.length > 0 ? await findOpenedVersion({ lessonId, stepIds, userId }) : null);

  const [attempts, lesson, takes, scripts] = await Promise.all([
    loadProgressAnswers({ lessonId, since, userId, version }),
    findPlayableLessonRow({ lessonId, userId, version }),
    loadLessonTakes({ lessonId, onlyDisputed: true, since, userId, version }),
    loadReadingScripts(userId),
  ]);

  if (!lesson) {
    return null;
  }

  const answeredIds = new Set([...stepIds, ...attempts.map((attempt) => attempt.stepId)]);

  const steps = await loadPlayableSteps({
    lesson,
    rows: lesson.steps.filter((row) => answeredIds.has(row.id)),
  });

  const studySessionId = getRunStudySessionId(run);

  const language = lesson.targetLanguage;
  const readingScript = getReaderScript({ language, scripts });

  const [answers, hyperdrive] = await Promise.all([
    restoreRunAnswers({
      attempts,
      completions,
      lesson: {
        ...lesson,
        readingScript,
        steps: inReaderScript(steps, { language, script: readingScript }),
      },
      takes: takes.map((take) => ({
        ...take,
        targetText: inReaderScript(take.targetText, { language, script: readingScript }),
      })),
      userId,
    }),
    getRunHyperdrive({ run, steps: lesson.steps, studySessionId, userId }),
  ]);

  return {
    ...savedPlace({ places: readPlaces(runs, run), steps: lesson.steps }),
    answers,
    hyperdrive,
    optionalStepIds: [
      ...getLatePictureStepIds({ rows: lesson.steps, runStartedAt: run.startedAt }),
      ...readExcusedStepIds({
        answers: attempts,
        uncheckedStepIds: readUncheckedStepIds(runs.length > 0 ? runs : [run]),
      }),
    ],
  };
}

async function readRun({
  clockId,
  lessonId,
  run,
  userId,
}: {
  lessonId: string;
  run: LearningEvent;
  userId: string;
  clockId: string | null;
}): Promise<LibraryLessonRun | null> {
  const [progress, replay, saved] = await Promise.all([
    loadRunProgress({ lessonId, run, userId }),
    hasFinishedLessonBefore(prisma, { lessonId, runId: run.id, userId }),
    prisma.savedLesson.count({ where: { lessonId, userId } }),
  ]);

  return progress
    ? {
        ...progress,
        clockId,
        replay,
        runId: run.id,
        saved: Boolean(saved),
        sessionId: getRunStudySessionId(run),
        startedAt: run.startedAt.toISOString(),
      }
    : null;
}

/**
 * A spoken take still held in the lesson counts before the run's answers and streak are read, once
 * the start is known to go ahead: a refused one leaves it to the run still open.
 */
function countLessonTakes({ lessonId, userId }: { lessonId: string; userId: string }) {
  return countHeldTakes({ userId, where: { lessonId, surface: "lesson" } });
}

/** Requires a learner or guest session; retries within half an hour resume the run and restarts do not consume lesson allowance again. */
export async function startLibraryLesson({
  input,
  lessonId,
}: {
  input: LibraryLessonStartInput;
  lessonId: string;
}): Promise<LibraryLessonStartOutcome> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!isUuid(lessonId) || (input.runId !== undefined && !isUuid(input.runId))) {
    return { status: "notFound" };
  }

  const userId = session.user.id;

  // Continuing an admitted run does not repeat new-start admission when limits or the local day change.
  if (input.runId) {
    return resumeLessonRun({ lessonId, runId: input.runId, userId });
  }

  const now = new Date();
  const lesson = await findStartableLesson({ lessonId, userId });

  if (!lesson) {
    return { status: "notFound" };
  }

  await countLessonTakes({ lessonId, userId });

  await saveDayBeforeActivity({ now, timeZone: input.timeZone, userId });

  const studySessionId = await findLessonStudySessionId({
    lessonId: lesson.id,
    studySessionId: input.studySessionId,
    userId,
  });

  const askedRedo =
    studySessionId &&
    (await prisma.studySessionBlock.findFirst({
      orderBy: { startedAt: "desc" },
      select: { id: true },
      where: {
        kind: "learn",
        lessonId,
        payload: { equals: "asked", path: ["returning"] },
        session: { id: studySessionId, userId },
        status: "active",
      },
    }));

  const opened = await openLessonRun({
    askedRedoBlockId: askedRedo ? askedRedo.id : null,
    goalId: input.goalId,
    lesson,
    now,
    studySessionId,
    timeZone: input.timeZone,
    userId,
  });

  if ("refused" in opened) {
    return opened.refused;
  }

  const { clockId, isNew, run } = opened;

  if (isNew) {
    trackLessonStarted({
      isGuest: session.user.isAnonymous === true,
      lessonId: lesson.id,
      run,
      stepCount: lesson._count.steps,
    });
  }

  const started = await readRun({ clockId, lessonId: lesson.id, run, userId });
  return started ? { run: started, status: "started" } : { status: "notFound" };
}

async function resumeLessonRun({
  lessonId,
  runId,
  userId,
}: {
  lessonId: string;
  runId: string;
  userId: string;
}): Promise<LibraryLessonStartOutcome> {
  const requested = await findLessonRun({ lessonId, runId, userId });

  if (!requested || requested.endedAt) {
    return { status: "notFound" };
  }

  await countLessonTakes({ lessonId, userId });

  const reopened = await reopenRunClock({ claim: null, lessonId, run: requested, userId });

  const run =
    "run" in reopened && !reopened.run.endedAt
      ? await readRun({ ...reopened, lessonId, userId })
      : null;

  return run ? { run, status: "started" } : { status: "notFound" };
}
