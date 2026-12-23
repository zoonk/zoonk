import "server-only";
import { advanceLessonPlace } from "../../lesson-player/_utils/advance-lesson-place";
import { moveClock } from "../../lesson-player/_utils/move-clock";
import { type LessonClockInput } from "../../lesson-player/lesson-clock-contract";
import { type LessonPlace } from "../../lesson-player/lesson-place-contract";
import { type loadGivenRows } from "./given-lesson";
import { holdLessonWork } from "./hold-work";
import { toJson } from "./to-json";
import { readWorkPlace, toSavedPlace } from "./work-place";

type WorkDb = Parameters<typeof holdLessonWork>[0];

type MoveOutcome = { status: "ignored" | "notFound" | "updated" };

/** Keeps the furthest screen, what they've revealed and what they've written but not sent. */
export async function saveLessonPlace({
  db,
  given,
  place,
  steps,
  workId,
}: {
  db: WorkDb;
  /** The lesson and version `steps` were read from. */
  given: { lessonId: string; version: number };
  place: LessonPlace;
  steps: Awaited<ReturnType<typeof loadGivenRows>>;
  workId: string;
}): Promise<MoveOutcome> {
  const held = await holdLessonWork(db, workId);

  if (held?.assignment.lessonId !== given.lessonId || held.assignment.version !== given.version) {
    return { status: "notFound" };
  }

  const sitting = readWorkPlace(held.work);

  const next =
    held.work.state === "started"
      ? advanceLessonPlace({ place, places: sitting.place ? [sitting.place] : [], steps })
      : null;

  if (!next) {
    return { status: "ignored" };
  }

  await db.work.update({
    data: { place: toJson(toSavedPlace({ ...sitting, place: next })) },
    where: { id: workId },
  });

  return { status: "updated" };
}

/** Time counts only while the lesson is in front of them. */
export async function moveLessonClock({
  db,
  input,
}: {
  db: WorkDb;
  input: LessonClockInput;
}): Promise<MoveOutcome> {
  const held = await holdLessonWork(db, input.runId);

  if (!held) {
    return { status: "notFound" };
  }

  const sitting = readWorkPlace(held.work);

  const timing =
    held.work.state === "started" ? moveClock({ input, timing: sitting.timing }) : null;

  if (!timing) {
    return { status: "ignored" };
  }

  await db.work.update({
    data: { place: toJson(toSavedPlace({ ...sitting, timing })) },
    where: { id: held.work.id },
  });

  return { status: "updated" };
}
