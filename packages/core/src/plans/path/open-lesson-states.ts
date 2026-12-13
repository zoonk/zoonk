import "server-only";
import { type TransactionClient } from "@zoonk/db";

export type OpenPathLessonState = {
  key: string;
  lessonId: string;
  status: "known" | "skipped" | "todo";
};

export type OnPathLessonStates = (
  tx: TransactionClient,
  input: { goalId: string; lessons: readonly OpenPathLessonState[] },
) => Promise<unknown>;

export async function readOpenPathLessonStates(tx: TransactionClient, goalId: string) {
  const set = await tx.goalSet.findFirst({
    select: { stops: { select: { key: true, lessonId: true }, where: { kind: "lesson" } } },
    where: { finishedAt: null, goalId },
  });

  const stops = set?.stops ?? [];
  const ids = stops.flatMap((stop) => stop.lessonId ?? []);

  if (ids.length === 0) {
    return [];
  }

  const items = await tx.planItem.findMany({
    select: { lessonId: true, status: true },
    where: { kind: "lesson", lessonId: { in: ids }, plan: { goalId } },
  });

  const statusByLesson = new Map(items.map((item) => [item.lessonId, item.status]));

  return stops.flatMap(({ key, lessonId }): OpenPathLessonState[] => {
    const status = statusByLesson.get(lessonId);

    if (!lessonId || !status || status === "done") {
      return [];
    }

    return [{ key, lessonId, status: status === "testedOut" ? "known" : status }];
  });
}
