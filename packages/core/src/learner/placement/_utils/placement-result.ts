import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { parsePlanChangePayload } from "../../../plans/_utils/plan-change-payload";
import { readTestOutChange } from "../../../plans/_utils/read-test-out-change";
import { countLessons } from "../../../plans/_utils/stand-in-lessons";
import { placementPartReceipt } from "../../../plans/_utils/test-out-receipt";
import { countLessonProgress } from "../../../plans/_utils/work-progress";
import { loadPathItems } from "../../../plans/path/path-items";
import { isPathLesson, listPathStages } from "../../../plans/path/path-stages";
import { type PlacementRecord, type PlacementResult } from "./placement-attempt-record";

export function readPlacementChange({
  attemptId,
  db,
  finish,
  goalId,
}: {
  attemptId: string;
  db?: TransactionClient;
  finish: PlacementResult["finish"];
  goalId: string;
}) {
  const stoppedAt = finish?.end === "stopped" ? finish.answered : undefined;

  return readTestOutChange({ db, goalId, receipt: placementPartReceipt(attemptId, 1, stoppedAt) });
}

async function readLessonTitles(lessonId: string, db: TransactionClient) {
  const lesson = await db.orm.public.Lesson.where({ id: lessonId })
    .select("id", "title")
    .include("homeChapter", (homeChapter) => homeChapter.select("title"))
    .first();

  return (
    lesson && { chapter: lesson.homeChapter?.title ?? null, id: lesson.id, title: lesson.title }
  );
}

async function readPlacementCourse(
  goalId: string,
  startedPastItems: ReadonlySet<string>,
  db: TransactionClient,
) {
  const items = (await loadPathItems({ client: db, goalId })) ?? [];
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
    nextLesson: next?.lessonId ? await readLessonTitles(next.lessonId, db) : null,
    stage:
      listPathStages(items).find(({ items: rows }) => rows.some((item) => item === next))?.number ??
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
  return result ? readCourseResult(goalId, result, tx ?? prisma) : null;
}

async function readCourseResult(
  goalId: string,
  result: NonNullable<PlacementRecord["result"]>,
  db: TransactionClient,
) {
  const change = await readPlacementChange({
    attemptId: result.attemptId,
    db,
    finish: result.finish,
    goalId,
  });

  const payload = parsePlanChangePayload(change?.payload);

  const { course, nextLesson, stage } = await readPlacementCourse(
    goalId,
    new Set(payload.planItemIds),
    db,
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
