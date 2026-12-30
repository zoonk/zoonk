import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { parsePlanChangePayload } from "../../../plans/_utils/plan-change-payload";
import { readTestOutChange } from "../../../plans/_utils/read-test-out-change";
import { countLessons } from "../../../plans/_utils/stand-in-lessons";
import { placementPartReceipt } from "../../../plans/_utils/test-out-receipt";
import { countLessonProgress } from "../../../plans/_utils/work-progress";
import { loadPathItems } from "../../../plans/path/path-items";
import { isPathLesson } from "../../../plans/path/path-stages";
import { listStages } from "../../../plans/path/stages";
import { type PlacementRecord, type PlacementResult } from "./placement-attempt-record";

export function readPlacementChange({
  attemptId,
  db: database,
  finish,
  goalId,
}: {
  attemptId: string;
  db?: TransactionClient;
  finish: PlacementResult["finish"];
  goalId: string;
}) {
  const stoppedAt = finish?.end === "stopped" ? finish.answered : undefined;

  return readTestOutChange({
    db: database,
    goalId,
    receipt: placementPartReceipt(attemptId, 1, stoppedAt),
  });
}

async function readLessonTitles(lessonId: string, database: TransactionClient) {
  const lesson = await database.query.lessons.findFirst({
    columns: { id: true, title: true },
    where: { id: lessonId },
    with: { homeChapter: { columns: { title: true } } },
  });

  return lesson
    ? { chapter: lesson.homeChapter?.title ?? null, id: lesson.id, title: lesson.title }
    : null;
}

async function readPlacementCourse(
  goalId: string,
  startedPastItems: ReadonlySet<string>,
  database: TransactionClient,
) {
  const items = (await loadPathItems({ client: database, goalId })) ?? [];
  const lessons = items.filter((item) => isPathLesson(item));

  if (lessons.length === 0) {
    return { course: null, nextLesson: null, stage: null };
  }

  const next = lessons.find((item) => item.status === "todo");

  const skipped = countLessons(
    lessons.filter((item) => item.status === "testedOut" && startedPastItems.has(item.id ?? "")),
  );

  const { known, studied, total } = countLessonProgress(lessons);

  return {
    course: { done: known + studied - skipped, lessons: total, skipped },
    nextLesson: next?.lessonId ? await readLessonTitles(next.lessonId, database) : null,
    stage:
      listStages(items).find(({ lessons: own }) => own.some((item) => item === next))?.number ??
      null,
  };
}

export async function readPlacementResult({
  goalId,
  placement,
  tx,
}: {
  goalId: string;
  placement: PlacementRecord | null;
  tx?: TransactionClient;
}) {
  const result = placement?.result ?? null;
  return result ? readCourseResult(goalId, result, tx ?? db) : null;
}

async function readCourseResult(
  goalId: string,
  result: NonNullable<PlacementRecord["result"]>,
  database: TransactionClient,
) {
  const change = await readPlacementChange({
    attemptId: result.attemptId,
    db: database,
    finish: result.finish,
    goalId,
  });

  const payload = parsePlanChangePayload(change?.payload);

  const { course, nextLesson, stage } = await readPlacementCourse(
    goalId,
    new Set(payload.planItemIds),
    database,
  );

  return {
    attemptId: result.attemptId,
    changeId: change?.id ?? null,
    course,
    finish: result.finish,
    finishedAt: result.finishedAt,
    heldUntilTomorrow: result.heldUntilTomorrow,
    lessonsSkipped: course?.skipped ?? 0,
    nextLesson,
    stage,
  };
}
