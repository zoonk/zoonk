import { type PlanItem } from "@zoonk/db";
import { withinLessonScope } from "../../plans/_utils/plan-end";
import { isWorkFinished } from "../../plans/_utils/work-progress";
import { findUpNextLessonId } from "./up-next-lesson";

type RowItem = Pick<PlanItem, "chapterId" | "kind" | "lessonId" | "status">;

type RowLesson = { id: string; skillIds: readonly string[] };

/** `setAside`: the Plan still counts it but gave it no day, to keep its date. `notPlanned`: the plan leaves it out. */
type LessonPlanPlace = "notPlanned" | "planned" | "setAside";

export type PlanLessonRow = {
  done: boolean;
  lessonId: string;
  plan: LessonPlanPlace;
  state: "done" | "next" | "upcoming";
};

function getRowState({ done, next }: { done: boolean; next: boolean }): PlanLessonRow["state"] {
  if (done) {
    return "done";
  }

  return next ? "next" : "upcoming";
}

/** Where the Plan's chapter row has an item: out of its count, set aside to keep the date, or planned. */
function getItemPlace({
  counted,
  item,
}: {
  counted: ReadonlySet<RowItem>;
  item: RowItem;
}): LessonPlanPlace {
  if (!counted.has(item)) {
    return "notPlanned";
  }

  return item.status === "skipped" ? "setAside" : "planned";
}

function getRowPlace({
  counted,
  hasPlan,
  item,
}: {
  counted: ReadonlySet<RowItem>;
  hasPlan: boolean;
  item: RowItem | undefined;
}): LessonPlanPlace {
  if (!hasPlan) {
    return "planned";
  }

  return item ? getItemPlace({ counted, item }) : "notPlanned";
}

/**
 * A chapter's or unit's lessons as the Plan counts them: a lesson with a plan item counts when the
 * Plan's chapter row does (`withinLessonScope`), and is done when that item is; a lesson the plan
 * leaves out is done once the learner finished it. A lesson without its own item takes the
 * whole-chapter item's place, and with no plan at all every lesson is planned. Up next is only ever a planned lesson, so Continue never opens one the
 * plan set aside or left out.
 */
export function buildPlanLessonRows({
  chapterId,
  deadline,
  finishedLessonIds,
  items,
  lessons,
  sessionLessonIds,
  studiedSkillIds = new Set(),
}: {
  chapterId: string;
  /** The plan keeps lessons it set aside in its counts (`hasPlanDeadline`). */
  deadline: boolean;
  finishedLessonIds: ReadonlySet<string>;
  /** The plan's items, in its order; none when the goal has no plan. */
  items: readonly RowItem[];
  /** The page's lessons, in its order. */
  lessons: readonly RowLesson[];
  /** Today's session's lessons, in the order it opens them (`readTodayLearnBlocks`). */
  sessionLessonIds: readonly string[];
  /** Skills the learner studied, which finish a whole-chapter item's lessons while it's ahead. */
  studiedSkillIds?: ReadonlySet<string>;
}): PlanLessonRow[] {
  const chapterItem = items.find((item) => item.kind === "chapter" && item.chapterId === chapterId);
  const counted = new Set<RowItem>(withinLessonScope({ deadline, items }));

  // A lesson placed in several chapters counts only in the chapter its plan item names, as on the Plan.
  const lessonItems = new Map(
    items.flatMap((item) =>
      item.kind === "lesson" && item.lessonId && item.chapterId === chapterId
        ? [[item.lessonId, item]]
        : [],
    ),
  );

  const rows = lessons.map((lesson) => {
    const item = lessonItems.get(lesson.id) ?? chapterItem;

    const plan = getRowPlace({ counted, hasPlan: items.length > 0, item });

    const own = lessonItems.get(lesson.id);

    const studied =
      chapterItem !== undefined &&
      (isWorkFinished(chapterItem.status) ||
        (lesson.skillIds.length > 0 &&
          lesson.skillIds.every((skillId) => studiedSkillIds.has(skillId))));

    const done =
      own && plan !== "notPlanned"
        ? isWorkFinished(own.status)
        : finishedLessonIds.has(lesson.id) ||
          (own !== undefined && isWorkFinished(own.status)) ||
          studied;

    return { done, lessonId: lesson.id, plan };
  });

  const nextId = findUpNextLessonId({
    lessons: rows.filter((row) => row.plan === "planned"),
    planLessonIds: items.flatMap((item) =>
      item.lessonId && item.status === "todo" ? [item.lessonId] : [],
    ),
    sessionLessonIds,
  });

  return rows.map((row) => ({
    ...row,
    state: getRowState({ done: row.done, next: row.lessonId === nextId }),
  }));
}
