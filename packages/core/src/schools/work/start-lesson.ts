import "server-only";
import { randomUUID } from "node:crypto";
import { type Work, type WorkAnswer, asc, eq, foundRow, tables } from "@zoonk/db";
import { getLatePictureStepIds } from "../../lesson-player/_utils/screen-pictures";
import { showLessonSteps } from "../../lesson-player/_utils/shown-step-options";
import { type LibraryLessonRun } from "../../lesson-player/contract";
import { mergeLessonPlaces } from "../../lesson-player/lesson-place";
import { type LessonPlace } from "../../lesson-player/lesson-place-contract";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { pauseTiming } from "../../player/contracts/completion-duration";
import { type ReadsOf } from "../access/in-schools";
import { signLessonPictures } from "../library/lesson-pictures";
import { type GivenScreens } from "./given-lesson";
import { getWorkSeed, holdLessonWork } from "./hold-work";
import { type LessonAnswerRow, type ReadsNext, restoreWorkAnswers } from "./lesson-answers";
import { findOpenTry, openTry } from "./open-try";
import { joinSituations } from "./situation-answers";
import { toJson } from "./to-json";
import { type WorkPlace, readWorkPlace, toSavedPlace } from "./work-place";

type WorkDb = Parameters<typeof holdLessonWork>[0];

export type StartedLesson = { answers: WorkAnswer[]; clockId: string; work: Work };

/** A sitting begins or goes on: its clock runs from now, by ours and not the device's. */
export function openSitting({
  now,
  runId,
  sitting,
}: {
  now: Date;
  runId: string;
  sitting: WorkPlace;
}): { clockId: string; sitting: WorkPlace } {
  const clockId = randomUUID();

  return {
    clockId,
    sitting: {
      ...sitting,
      openedAt: now,
      timing: {
        ...pauseTiming({ lesson: true, now, timing: sitting.timing }),
        activeAt: now.toISOString(),
        clock: { id: clockId, runId, sequence: 0 },
      },
    },
  };
}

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

  const { clockId, sitting } = openSitting({ now, runId: id, sitting: readWorkPlace(held.work) });

  const work = foundRow(
    await db
      .update(tables.works)
      .set({ place: toJson(toSavedPlace(sitting)) })
      .where(eq(tables.works.id, id))
      .returning(),
  );

  return { answers: held.answers, clockId, work };
}

/** What a page shows before anyone presses anything: the open try, or the next one, which nothing has made yet. */
export async function readGivenLesson({
  assignmentId,
  db,
  enrollmentId,
}: {
  assignmentId: string;
  db: ReadsOf<"workAnswers" | "works">;
  enrollmentId: string;
}): Promise<{ answers: WorkAnswer[]; round: number; work: Work | null }> {
  const works = await db.query.works.findMany({ where: { assignmentId, enrollmentId } });
  const { latest, next } = findOpenTry(works);

  const answers = latest
    ? await db.query.workAnswers.findMany({
        orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
        where: { workId: latest.id },
      })
    : [];

  return { answers: joinSituations(answers), round: next, work: latest };
}

/** The lesson's screens as one try shows them, with nothing a private screen keeps to itself. */
export function showLessonTry({
  lesson,
  seed,
}: {
  lesson: PlayableLibraryLesson;
  seed: string;
}): PlayableLibraryLesson {
  return {
    ...lesson,
    steps: signLessonPictures(
      showLessonSteps({ lesson: { ...lesson, visibility: "private" }, seed, steps: lesson.steps }),
    ),
  };
}

export function showGivenLesson({
  enrollmentId,
  lesson,
  round,
}: {
  enrollmentId: string;
  lesson: PlayableLibraryLesson;
  round: number;
}): PlayableLibraryLesson {
  const seed = getWorkSeed({ enrollmentId, lessonId: lesson.id, round });
  return showLessonTry({ lesson, seed });
}

export type GivenLessonRun = Pick<
  LibraryLessonRun,
  "answers" | "optionalStepIds" | "place" | "replay" | "runId" | "startedAt"
>;

/** What the shared player needs to go on from where a try stopped. */
export async function toLessonRun({
  answers,
  lesson,
  readsNext,
  replay,
  runId,
  rows,
  sitting: { openedAt, place },
  startedAt,
}: {
  answers: readonly LessonAnswerRow[];
  /** With its answers, not as it's shown. */
  lesson: PlayableLibraryLesson;
  readsNext: ReadsNext;
  replay: boolean;
  runId: string;
  rows: GivenScreens["rows"];
  sitting: WorkPlace;
  startedAt: Date;
}): Promise<GivenLessonRun> {
  const stepIds = lesson.steps.map((step) => step.id);
  const places: LessonPlace[] = place ? [place] : [];

  return {
    answers: await restoreWorkAnswers({ answers, lesson, readsNext }),
    optionalStepIds: [...getLatePictureStepIds({ rows, runStartedAt: openedAt })],
    place: mergeLessonPlaces({ places, stepIds }),
    replay,
    runId,
    startedAt: startedAt.toISOString(),
  };
}

export function toGivenRun({
  work,
  ...played
}: Pick<Parameters<typeof toLessonRun>[0], "answers" | "lesson" | "rows"> & {
  work: Work;
}): Promise<GivenLessonRun> {
  return toLessonRun({
    ...played,
    readsNext: "teacher",
    replay: work.try > 1,
    runId: work.id,
    sitting: readWorkPlace(work),
    startedAt: work.startedAt,
  });
}
