import { type LearningEvent, and, countRows, jsonAt, prisma } from "@zoonk/db";
import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { type UsageDecision } from "../entitlements/contract";
import { findActiveGoalId } from "../goals/_utils/goal-view";
import { inReaderScript } from "../language/reading-script/_utils/in-reader-script";
import {
  getReaderScript,
  loadReadingScripts,
} from "../language/reading-script/_utils/reader-script";
import { type LearnerScope, toLearnerScope } from "../learner/_utils/learner-scope";
import { opensHere } from "../library/_utils/opens-here";
import { saveDayBeforeActivity } from "../sessions/save-day-before-activity";
import { countHeldTakes } from "../spoken-takes/_utils/count-held-takes";
import { getLearnerSession } from "../users/get-session";
import { trackLessonStarted } from "./_utils/lesson-events";
import { findLessonStudySessionId, getRunHyperdrive } from "./_utils/lesson-hyperdrive";
import {
  findPlayableLessonRow,
  findSittingVersion,
  findStartableLesson,
} from "./_utils/lesson-rows";
import {
  findCountedGoals,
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
  learner,
  lessonId,
  run,
}: {
  learner: LearnerScope;
  lessonId: string;
  run: LearningEvent;
}) {
  const { userId } = learner;
  const runs = await loadProgressRuns({ ...learner, lessonId, until: run.startedAt });
  const since = runs[0]?.startedAt ?? run.startedAt;
  const completions = practiceAnswers(runs);
  const places = readPlaces(runs, run);
  const version = await findSittingVersion({ completions, lessonId, places, since, userId });

  const [attempts, lesson, takes, scripts] = await Promise.all([
    loadProgressAnswers({ lessonId, since, userId, version }),
    findPlayableLessonRow({ lessonId, userId, version }),
    loadLessonTakes({ lessonId, onlyDisputed: true, since, userId, version }),
    loadReadingScripts(userId),
  ]);

  if (!lesson) {
    return null;
  }

  const answeredIds = new Set([
    ...completions.map((item) => item.stepId),
    ...attempts.map((attempt) => attempt.stepId),
  ]);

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
      learner,
      lesson: {
        ...lesson,
        readingScript,
        steps: inReaderScript(steps, { language, script: readingScript }),
      },
      takes: takes.map((take) => ({
        ...take,
        targetText: inReaderScript(take.targetText, { language, script: readingScript }),
      })),
    }),
    getRunHyperdrive({ learner, lessonId, run, steps: lesson.steps, studySessionId }),
  ]);

  return {
    ...savedPlace({ places, steps: lesson.steps }),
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
  learner,
  lessonId,
  run,
}: {
  clockId: string | null;
  learner: LearnerScope;
  lessonId: string;
  run: LearningEvent;
}): Promise<LibraryLessonRun | null> {
  const { organizationId, userId } = learner;
  const goalIds = await findCountedGoals(prisma, learner);

  const [progress, replay, saved] = await Promise.all([
    loadRunProgress({ learner, lessonId, run }),
    hasFinishedLessonBefore(prisma, { lessonId, organizationId, runId: run.id, userId }),
    countRows(
      prisma.orm.public.SavedLesson.where({ lessonId, userId }).with(
        (rows) => goalIds && rows.where((row) => row.goalId.in(goalIds)),
      ),
    ),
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
  return countHeldTakes({
    userId,
    where: (take) => and(take.lessonId.eq(lessonId), take.surface.eq("lesson")),
  });
}

async function findStartGoal({
  input,
  organizationId,
  userId,
}: {
  input: LibraryLessonStartInput;
  organizationId: string;
  userId: string;
}) {
  const siteGoalId = organizationId
    ? await findActiveGoalId(userId, undefined, prisma, organizationId)
    : null;

  if (
    organizationId &&
    (!siteGoalId ||
      (input.goalId &&
        !(await prisma.orm.public.Goal.where({ id: input.goalId, organizationId, userId })
          .select("id")
          .first())) ||
      (input.studySessionId &&
        !(await prisma.orm.public.StudySession.where({ id: input.studySessionId, userId })
          .where((row) => row.goal.some({ organizationId }))
          .select("id")
          .first())))
  ) {
    return null;
  }

  return siteGoalId;
}

/** Requires a learner or guest session; retries within half an hour resume the run and restarts do not consume lesson allowance again. */
export async function startLibraryLesson({
  input,
  lessonId,
}: {
  input: LibraryLessonStartInput;
  lessonId: string;
}): Promise<LibraryLessonStartOutcome> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!isUuid(lessonId) || (input.runId !== undefined && !isUuid(input.runId))) {
    return { status: "notFound" };
  }

  const userId = session.user.id;

  // Continuing an admitted run does not repeat new-start admission when limits or the local day change.
  if (input.runId) {
    return resumeLessonRun({
      lessonId,
      organizationId: session.site?.organizationId,
      runId: input.runId,
      userId,
    });
  }

  const siteGoalId = session.site
    ? await findStartGoal({ input, organizationId: session.site.organizationId, userId })
    : null;

  if (session.site && !siteGoalId) {
    return { status: "notFound" };
  }

  const now = new Date();
  const learner = toLearnerScope(session);
  const lesson = await findStartableLesson({ lessonId, userId });

  if (!lesson || !(await opensHere(learner, { id: lesson.id, kind: "lesson" }))) {
    return { status: "notFound" };
  }

  await countLessonTakes({ lessonId, userId });

  await saveDayBeforeActivity({
    goalId: siteGoalId ?? undefined,
    now,
    timeZone: input.timeZone,
    userId,
  });

  const studySessionId = await findLessonStudySessionId({
    lessonId: lesson.id,
    studySessionId: input.studySessionId,
    userId,
  });

  const askedRedo =
    studySessionId &&
    (await prisma.orm.public.StudySessionBlock.where((row, tools) =>
      and(
        row.kind.eq("learn"),
        row.lessonId.eq(lessonId),
        jsonAt(tools, row.payload, ["returning"]).eq("asked"),
        row.session.some((sessionRow) =>
          and(sessionRow.id.eq(studySessionId), sessionRow.userId.eq(userId)),
        ),
        row.status.eq("active"),
      ),
    )
      .orderBy((row) => row.startedAt.desc())
      .select("id")
      .first());

  const opened = await openLessonRun({
    askedRedoBlockId: askedRedo ? askedRedo.id : null,
    goalId: input.goalId ?? siteGoalId ?? undefined,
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
      stepCount: lesson.steps,
    });
  }

  const started = await readRun({ clockId, learner, lessonId: lesson.id, run });
  return started ? { run: started, status: "started" } : { status: "notFound" };
}

async function resumeLessonRun({
  organizationId,
  lessonId,
  runId,
  userId,
}: {
  lessonId: string;
  runId: string;
  organizationId?: string;
  userId: string;
}): Promise<LibraryLessonStartOutcome> {
  const requested = await findLessonRun({ lessonId, organizationId, runId, userId });

  if (!requested || requested.endedAt) {
    return { status: "notFound" };
  }

  await countLessonTakes({ lessonId, userId });

  const reopened = await reopenRunClock({ claim: null, lessonId, run: requested, userId });

  const run =
    "run" in reopened && !reopened.run.endedAt
      ? await readRun({ ...reopened, learner: { organizationId, userId }, lessonId })
      : null;

  return run ? { run, status: "started" } : { status: "notFound" };
}
