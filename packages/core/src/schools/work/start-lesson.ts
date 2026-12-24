import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, type Work, type WorkAnswer } from "@zoonk/db";
import { getLatePictureStepIds } from "../../lesson-player/_utils/screen-pictures";
import { showLessonSteps } from "../../lesson-player/_utils/shown-step-options";
import { type LibraryLessonRun } from "../../lesson-player/contract";
import { mergeLessonPlaces } from "../../lesson-player/lesson-place";
import { type LessonPlace } from "../../lesson-player/lesson-place-contract";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { pauseTiming } from "../../player/contracts/completion-duration";
import { signLessonPictures } from "../library/lesson-pictures";
import { type GivenScreens } from "./given-lesson";
import { getWorkSeed, holdLessonWork } from "./hold-work";
import { restoreWorkAnswers } from "./lesson-answers";
import { findOpenTry, openTry } from "./open-try";
import { toJson } from "./to-json";
import { readWorkPlace, toSavedPlace } from "./work-place";

type WorkDb = Parameters<typeof holdLessonWork>[0];

export type StartedLesson = { answers: WorkAnswer[]; clockId: string; work: Work };

/** Starts the lesson or goes on with it. Two tabs opening it at once share one try. */
export async function startGivenLesson({
  assignmentId,
  db,
  now,
  student,
}: {
  assignmentId: string;
  db: WorkDb;
  now: Date;
  student: Parameters<typeof openTry>[0]["student"];
}): Promise<StartedLesson | null> {
  const id = await openTry({ assignmentId, db, now, student });
  const held = await holdLessonWork(db, id);

  if (!held) {
    return null;
  }

  const sitting = readWorkPlace(held.work);
  const clockId = randomUUID();

  const place = {
    ...sitting,
    openedAt: now,
    timing: {
      ...pauseTiming({ lesson: true, now, timing: sitting.timing }),
      activeAt: now.toISOString(),
      clock: { id: clockId, runId: id, sequence: 0 },
    },
  };

  const work = await db.work.update({
    data: { place: toJson(toSavedPlace(place)) },
    where: { id },
  });

  return { answers: held.answers, clockId, work };
}

/** What a page shows before anyone presses anything: the open try, or the next one, which nothing has made yet. */
export async function readGivenLesson({
  assignmentId,
  db,
  enrollmentId,
}: {
  assignmentId: string;
  db: Pick<TransactionClient, "work" | "workAnswer">;
  enrollmentId: string;
}): Promise<{ answers: WorkAnswer[]; round: number; work: Work | null }> {
  const works = await db.work.findMany({ where: { assignmentId, enrollmentId } });
  const { latest, next } = findOpenTry(works);

  const answers = latest
    ? await db.workAnswer.findMany({ orderBy: { answeredAt: "asc" }, where: { workId: latest.id } })
    : [];

  return { answers, round: next, work: latest };
}

/** The lesson's screens as this try shows them, with nothing a private screen keeps to itself. */
export function showGivenLesson({
  enrollmentId,
  lesson,
  round,
}: {
  enrollmentId: string;
  lesson: PlayableLibraryLesson;
  round: number;
}): PlayableLibraryLesson {
  return {
    ...lesson,
    steps: signLessonPictures(
      showLessonSteps({
        lesson: { ...lesson, visibility: "private" },
        seed: getWorkSeed({ enrollmentId, lessonId: lesson.id, round }),
        steps: lesson.steps,
      }),
    ),
  };
}

export type GivenLessonRun = Pick<
  LibraryLessonRun,
  "answers" | "optionalStepIds" | "place" | "replay" | "runId" | "startedAt"
>;

/** What the shared player needs to go on from where this try stopped. */
export async function toGivenRun({
  answers,
  lesson,
  screens,
  work,
}: {
  answers: readonly WorkAnswer[];
  /** With its answers, not as it's shown. */
  lesson: PlayableLibraryLesson;
  screens: GivenScreens;
  work: Work;
}): Promise<GivenLessonRun> {
  const { openedAt, place } = readWorkPlace(work);
  const stepIds = lesson.steps.map((step) => step.id);
  const places: LessonPlace[] = place ? [place] : [];

  return {
    answers: await restoreWorkAnswers({ answers, lesson }),
    optionalStepIds: [...getLatePictureStepIds({ rows: screens.rows, runStartedAt: openedAt })],
    place: mergeLessonPlaces({ places, stepIds }),
    replay: work.try > 1,
    runId: work.id,
    startedAt: work.startedAt.toISOString(),
  };
}
