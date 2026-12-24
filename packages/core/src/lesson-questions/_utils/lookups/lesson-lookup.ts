import "server-only";
import { type GoalTutorLookUpResult } from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { type Goal, and, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { listFinishedLessonIds } from "../../../catalog/_utils/finished-lessons";
import { readLessonMapSentences } from "../../../library/lessons/lesson-map";
import { matchesQuery } from "./lookup-text";

const MAX_LESSONS = 3;

/** An exact title match returns alone; summary ideas never expose question answers. */
export async function lookUpLesson({
  goal,
  query,
}: {
  goal: Goal;
  query: string | null;
}): Promise<GoalTutorLookUpResult> {
  const what = "lesson";

  if (!query) {
    return { status: "notFound", what };
  }

  const [items, finished] = await Promise.all([
    prisma.orm.public.PlanItem.where((row) =>
      and(
        row.kind.eq("lesson"),
        row.lessonId.isNotNull(),
        row.plan.some((plan) => plan.goalId.eq(goal.id)),
      ),
    )
      .orderBy((row) => row.position.asc())
      .select("lessonId", "status")
      .include("lesson", (lesson) => lesson.select("canDo", "description", "summary", "title"))
      .all(),
    listFinishedLessonIds(goal),
  ]);

  const wanted = normalizeString(query);

  const found = items
    .flatMap((item) =>
      item.lesson && item.lessonId && matchesQuery({ query, text: item.lesson.title })
        ? [{ ...item, lesson: item.lesson, lessonId: item.lessonId }]
        : [],
    )
    .filter(
      (item, index, all) => all.findIndex((other) => other.lessonId === item.lessonId) === index,
    );

  const exact = found.filter((item) => normalizeString(item.lesson.title) === wanted);
  const matches = (exact.length > 0 ? exact : found).slice(0, MAX_LESSONS);

  if (matches.length === 0) {
    return { status: "notFound", what };
  }

  return {
    lessons: matches.map((item) => ({
      canDo: item.lesson.canDo,
      description: item.lesson.description,
      ideas: readLessonMapSentences(item.lesson.summary),
      studied: item.status === "done" || finished.has(item.lessonId),
      testedOut: item.status === "testedOut",
      title: item.lesson.title,
    })),
    status: "found",
    what,
  };
}
