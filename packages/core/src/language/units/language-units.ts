import "server-only";
import { type CourseLevel, type PlanItem, type TransactionClient, db } from "@zoonk/db";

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
  client: TransactionClient = db,
): Promise<LanguageUnit[]> {
  const items = await client.query.planItems.findMany({
    columns: { chapterId: true, completedAt: true, lessonId: true, status: true },
    orderBy: { position: "asc" },
    where: { plan: { goalId: goal.id } },
  });

  const chapterIds = [
    ...new Set([
      ...items.flatMap((item) => item.chapterId ?? []),
      ...(goal.frozenChapterId ? [goal.frozenChapterId] : []),
    ]),
  ];

  const chapters = await client.query.chapters.findMany({
    where: { id: { in: [...chapterIds] } },
    with: {
      lessons: {
        orderBy: { position: "asc" },
        with: { lesson: { columns: { id: true, title: true } } },
      },
    },
  });

  const done = getDoneLessons(items);

  const held = new Set(
    items.flatMap((item) => (item.lessonId && item.status !== "skipped" ? [item.lessonId] : [])),
  );

  return chapterIds
    .flatMap((chapterId) => chapters.find((chapter) => chapter.id === chapterId) ?? [])
    .map((chapter, index) => ({
      chapterId: chapter.id,
      description: chapter.description,
      lessons: chapter.lessons.map(({ lesson }) => ({
        completedAt: done.get(lesson.id) ?? null,
        done: done.has(lesson.id),
        held: held.has(lesson.id),
        lessonId: lesson.id,
        title: lesson.title,
      })),
      level: chapter.level,
      objectives: chapter.objectives,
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
