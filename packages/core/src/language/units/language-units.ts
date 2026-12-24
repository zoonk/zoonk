import "server-only";
import {
  type CourseLevel,
  type PlanItem,
  type TransactionClient,
  listOf,
  prisma,
  related,
} from "@zoonk/db";

type LanguageUnitLesson = {
  completedAt: Date | null;
  done: boolean;
  held: boolean;
  lessonId: string;
  title: string;
};

export type LanguageUnit = {
  chapterId: string;
  description: string;
  level: CourseLevel;
  lessons: LanguageUnitLesson[];
  objectives: string[];
  position: number;
  title: string;
};

const DONE_STATUSES = new Set(["done", "testedOut"]);

type PlanUnitItem = Pick<PlanItem, "chapterId" | "completedAt" | "lessonId" | "status">;

function getDoneLessons(items: readonly PlanUnitItem[]): Map<string, Date | null> {
  return new Map(
    items.flatMap((item) =>
      item.lessonId && DONE_STATUSES.has(item.status) ? [[item.lessonId, item.completedAt]] : [],
    ),
  );
}

export async function loadLanguageUnits(
  goal: { id: string; frozenChapterId?: string },
  db: TransactionClient = prisma,
): Promise<LanguageUnit[]> {
  const items = await db.orm.public.PlanItem.where((row) =>
    row.plan.some((plan) => plan.goalId.eq(goal.id)),
  )
    .orderBy((row) => row.position.asc())
    .select("chapterId", "completedAt", "lessonId", "status")
    .all();

  const chapterIds = [
    ...new Set([
      ...items.flatMap((item) => item.chapterId ?? []),
      ...(goal.frozenChapterId ? [goal.frozenChapterId] : []),
    ]),
  ];

  const chapters = await db.orm.public.Chapter.where((row) => row.id.in(chapterIds))
    .include("lessons", (rows) =>
      rows
        .orderBy((row) => row.position.asc())
        .include("lesson", (lesson) => lesson.select("id", "title")),
    )
    .all();

  const done = getDoneLessons(items);

  const held = new Set(
    items.flatMap((item) => (item.lessonId && item.status !== "skipped" ? [item.lessonId] : [])),
  );

  return chapterIds
    .flatMap((chapterId) => chapters.find((chapter) => chapter.id === chapterId) ?? [])
    .map((chapter, index) => ({
      chapterId: chapter.id,
      description: chapter.description,
      lessons: chapter.lessons.map((placement) => {
        const lesson = related(placement.lesson);

        return {
          completedAt: done.get(lesson.id) ?? null,
          done: done.has(lesson.id),
          held: held.has(lesson.id),
          lessonId: lesson.id,
          title: lesson.title,
        };
      }),
      level: chapter.level,
      objectives: listOf(chapter.objectives),
      position: index + 1,
      title: chapter.title,
    }));
}

export function isUnitFinished(unit: LanguageUnit): boolean {
  const held = unit.lessons.filter((lesson) => lesson.held);
  return held.length > 0 && held.every((lesson) => lesson.done);
}

export function findCurrentUnit({
  doneIds,
  units,
}: {
  doneIds: ReadonlySet<string>;
  units: readonly LanguageUnit[];
}): LanguageUnit | null {
  return units.find((unit) => !doneIds.has(unit.chapterId)) ?? units.at(-1) ?? null;
}
