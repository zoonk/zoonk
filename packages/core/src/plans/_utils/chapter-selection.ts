import "server-only";
import { type Goal, type Plan, type PlanItem } from "@zoonk/db";
import { type ChapterLessonChange } from "../chapter-lessons-contract";
import { hasSavedPath } from "../path/compute-path";
import { parsePlanSettings } from "../path/plan-state";
import { hashKeyed } from "./plan-inputs-key";

type SelectionPlan = Pick<Plan, "id" | "version" | "inputsKey" | "settings"> & {
  items: readonly Pick<PlanItem, "chapterId" | "lessonId" | "kind">[];
};

export function canChooseChapterLessons({
  goal,
  inputsKey,
  items,
}: {
  goal: Pick<Goal, "status"> | null;
  inputsKey: string | null;
  items: readonly Pick<PlanItem, "chapterId">[];
}) {
  return goal?.status === "active" && hasSavedPath(inputsKey) && items.length > 0;
}

export function chapterSelection({
  chapterId,
  goal,
  includeNewChapter = false,
  lessons,
  plan,
}: {
  chapterId: string;
  goal: Pick<Goal, "status"> | null;
  includeNewChapter?: boolean;
  lessons: readonly { id: string; setAsideAt: Date | null }[];
  plan: SelectionPlan | null;
}): { lessonIds: string[]; change: ChapterLessonChange } | null {
  if (!plan || !canChooseChapterLessons({ goal, inputsKey: plan.inputsKey, items: plan.items })) {
    return null;
  }

  const own = plan.items.filter((item) => item.chapterId === chapterId);

  if (own.some((item) => item.kind === "chapter") || (own.length === 0 && !includeNewChapter)) {
    return null;
  }

  const choice = parsePlanSettings(plan.settings).chapterLessons?.find(
    (selection) => selection.chapterId === chapterId,
  );

  const included = new Set(own.map((item) => item.lessonId));
  const added = choice?.included ? choice.lessonIds.filter((id) => included.has(id)) : [];

  const planned = new Set(plan.items.map((item) => item.lessonId));

  const omitted = lessons.flatMap((lesson) =>
    !lesson.setAsideAt && !planned.has(lesson.id) ? [lesson.id] : [],
  );

  const lessonIds = added.length > 0 ? added : omitted;

  if (lessonIds.length === 0) {
    return null;
  }

  const kind = added.length > 0 ? "undo" : "add";
  const placement = own.length > 0 ? "chapter" : "plan";

  const quote = hashKeyed({
    chapterId,
    kind,
    lessonIds,
    placement,
    planId: plan.id,
    version: plan.version,
  });

  return { change: { count: lessonIds.length, kind, placement, quote }, lessonIds };
}
