import { type PlanItem } from "@zoonk/db";
import { isWorkFinished } from "../../plans/_utils/work-progress";
import { findUpNextLessonId } from "./up-next-lesson";

type RowItem = Pick<PlanItem, "chapterId" | "kind" | "lessonId" | "status">;

type RowLesson = { id: string; skillIds: readonly string[] };

export type PlanLessonRow = {
  done: boolean;
  lessonId: string;
  plan: "notPlanned" | "planned";
  state: "done" | "next" | "upcoming";
};

function getRowState({ done, next }: { done: boolean; next: boolean }): PlanLessonRow["state"] {
  if (done) {
    return "done";
  }

  return next ? "next" : "upcoming";
}

export function buildPlanLessonRows({
  chapterId,
  finishedLessonIds,
  items,
  lessons,
  activeLessonIds,
  studiedSkillIds = new Set(),
}: {
  chapterId: string;
  finishedLessonIds: ReadonlySet<string>;
  /** The plan's items, in its order; none when the goal has no plan. */
  items: readonly RowItem[];
  /** The page's lessons, in its order. */
  lessons: readonly RowLesson[];
  activeLessonIds: readonly string[];
  /** Skills the learner studied, which finish a whole-chapter item's lessons while it's ahead. */
  studiedSkillIds?: ReadonlySet<string>;
}): PlanLessonRow[] {
  // A skipped item left the path, so its lessons read as ones the plan leaves out.
  const path = items.filter((item) => item.status !== "skipped");
  const chapterItem = path.find((item) => item.kind === "chapter" && item.chapterId === chapterId);
  // A lesson placed in several chapters counts only in the chapter its plan item names, as on All stages.
  const lessonItems = new Map(
    path.flatMap((item) =>
      item.kind === "lesson" && item.lessonId && item.chapterId === chapterId
        ? [[item.lessonId, item]]
        : [],
    ),
  );

  const rows = lessons.map((lesson) => {
    const own = lessonItems.get(lesson.id);
    const plan = own || chapterItem || items.length === 0 ? "planned" : "notPlanned";

    const studied =
      chapterItem !== undefined &&
      (isWorkFinished(chapterItem.status) ||
        (lesson.skillIds.length > 0 &&
          lesson.skillIds.every((skillId) => studiedSkillIds.has(skillId))));

    const done = own ? isWorkFinished(own.status) : finishedLessonIds.has(lesson.id) || studied;

    return { done, lessonId: lesson.id, plan } satisfies Omit<PlanLessonRow, "state">;
  });

  const nextId = findUpNextLessonId({
    activeLessonIds,
    lessons: rows.filter((row) => row.plan === "planned"),
    planLessonIds: path.flatMap((item) =>
      item.lessonId && !isWorkFinished(item.status) ? [item.lessonId] : [],
    ),
  });

  return rows.map((row) => ({
    ...row,
    state: getRowState({ done: row.done, next: row.lessonId === nextId }),
  }));
}
