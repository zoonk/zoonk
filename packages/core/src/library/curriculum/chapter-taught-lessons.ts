import "server-only";
import { CourseLevel, type TransactionClient, asc, db } from "@zoonk/db";
import { type SkillCourses, pickSkillPlaces } from "../../plans/_utils/skill-courses";
import { type PlannerLesson } from "../../plans/path/plan-units";
import { listSituations } from "../../plans/path/situations";
import { libraryRowsVisibleTo } from "../_utils/library-visibility";
import { needsTool } from "../chapters/chapter-tools";
import { type QuestionBank, getBankChapterFilter } from "../items/question-bank";
import { isReadingLesson } from "../language/reading/reading-lesson-identity";
import { isSceneLesson } from "../language/scene-lesson-identity";

const LEVEL_RANK = new Map(Object.values(CourseLevel).map((level, index) => [level, index]));

const UNPLACED = Number.MAX_SAFE_INTEGER;

export type CourseOrder = readonly [number, number, number];

export function getCourseOrder({
  lessonPosition,
  placement,
}: {
  lessonPosition: number;
  placement: { level: CourseLevel; position: number } | undefined;
}): CourseOrder {
  const band = placement ? (LEVEL_RANK.get(placement.level) ?? UNPLACED) : UNPLACED;
  return [band, placement?.position ?? UNPLACED, lessonPosition];
}

export function compareCourseOrder(a: CourseOrder, b: CourseOrder): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

export type CourseOrderedLesson = PlannerLesson & { order: CourseOrder };

type ChapterTaughtLesson = CourseOrderedLesson & { chapterId: string };

export async function loadChapterTaughtLessons({
  bank,
  db: client = db,
  skillCourses = new Map(),
  skillIds,
  userId,
  withToolChapters,
}: {
  bank: QuestionBank;
  db?: TransactionClient;
  skillCourses?: SkillCourses;
  skillIds: readonly string[];
  userId: string | null;
  withToolChapters: boolean;
}): Promise<ChapterTaughtLesson[]> {
  const visible = libraryRowsVisibleTo(userId);

  const rows = await client.query.chapterSkills.findMany({
    columns: { skillId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
    where: { AND: [getBankChapterFilter(bank)], chapter: visible, skillId: { in: [...skillIds] } },
    with: {
      chapter: {
        columns: { id: true, tools: true },
        with: {
          courses: {
            columns: { courseId: true, level: true, position: true },
            orderBy: (row) => [asc(row.createdAt), asc(row.courseId)],
          },
          lessons: {
            columns: { position: true },
            orderBy: { position: "asc" },
            where: { lesson: { ...visible, setAsideAt: { isNull: true } } },
            with: {
              lesson: {
                columns: { estimatedMinutes: true, id: true, identityKey: true, title: true },
              },
            },
          },
        },
      },
    },
  });

  const planned = withToolChapters ? rows : rows.filter((row) => !needsTool(row.chapter.tools));

  const lessons = planned.flatMap((row) => {
    const placements = pickSkillPlaces({
      getCourseIds: (placement) => [placement.courseId],
      places: row.chapter.courses,
      skillCourses,
      skillId: row.skillId,
    });

    if (!placements) {
      return [];
    }

    const [placement] = placements;

    return row.chapter.lessons.map((entry): ChapterTaughtLesson => ({
      band: placement?.level ?? null,
      chapterId: row.chapter.id,
      lessonId: entry.lesson.id,
      minutes: entry.lesson.estimatedMinutes,
      order: getCourseOrder({ lessonPosition: entry.position, placement }),
      ...(isReadingLesson(entry.lesson) && { reading: true as const }),
      ...(isSceneLesson(entry.lesson) && { scene: true as const }),
      skillIds: [row.skillId],
      title: entry.lesson.title,
    }));
  });

  return lessons.toSorted(
    (a, b) =>
      compareCourseOrder(a.order, b.order) ||
      a.chapterId.localeCompare(b.chapterId) ||
      a.lessonId.localeCompare(b.lessonId),
  );
}

/**
 * The rest of each situation a topic reaches through what one of its lessons teaches. A scene is
 * tagged with all of it, so `taught` always holds the scene.
 */
export async function loadRestOfSituations({
  chapterTaught,
  db: client,
  taught,
  userId,
}: {
  chapterTaught: readonly CourseOrderedLesson[];
  db: TransactionClient;
  taught: readonly CourseOrderedLesson[];
  userId: string | null;
}): Promise<CourseOrderedLesson[]> {
  const whole = new Set(chapterTaught.map((lesson) => lesson.chapterId));
  const partial = [...listSituations(taught)].filter((chapterId) => !whole.has(chapterId));

  if (partial.length === 0) {
    return [];
  }

  const linked = Map.groupBy(taught, (lesson) => lesson.chapterId ?? "");

  const rows = await client.query.chapterLessons.findMany({
    columns: { chapterId: true, position: true },
    orderBy: (row) => [asc(row.chapterId), asc(row.position)],
    where: {
      chapterId: { in: partial },
      lesson: { ...libraryRowsVisibleTo(userId), setAsideAt: { isNull: true } },
    },
    with: {
      lesson: { columns: { estimatedMinutes: true, id: true, identityKey: true, title: true } },
    },
  });

  return rows.flatMap(({ chapterId, lesson, position }) => {
    const own = linked.get(chapterId) ?? [];
    const [first] = own;

    return first
      ? {
          band: first.band,
          chapterId,
          lessonId: lesson.id,
          minutes: lesson.estimatedMinutes,
          order: [first.order[0], first.order[1], position] as const,
          ...(isReadingLesson(lesson) && { reading: true as const }),
          ...(isSceneLesson(lesson) && { scene: true as const }),
          skillIds: [...new Set(own.flatMap((row) => row.skillIds))],
          title: lesson.title,
        }
      : [];
  });
}

export function mergePlannerLessons({
  chapterTaught,
  taught,
}: {
  chapterTaught: readonly CourseOrderedLesson[];
  taught: readonly CourseOrderedLesson[];
}): PlannerLesson[] {
  const taggedPlaces = new Map<string, CourseOrderedLesson>();

  for (const lesson of chapterTaught) {
    if (!taggedPlaces.has(lesson.lessonId)) {
      taggedPlaces.set(lesson.lessonId, lesson);
    }
  }

  const merged = [...taught, ...chapterTaught].reduce((byId, lesson) => {
    const existing = byId.get(lesson.lessonId);
    const place = taggedPlaces.get(lesson.lessonId) ?? lesson;

    return byId.set(
      lesson.lessonId,
      existing
        ? { ...existing, skillIds: [...new Set([...existing.skillIds, ...lesson.skillIds])] }
        : { ...lesson, chapterId: place.chapterId, order: place.order },
    );
  }, new Map<string, CourseOrderedLesson>());

  return [...merged.values()]
    .toSorted((a, b) => compareCourseOrder(a.order, b.order))
    .map(({ order: _order, ...lesson }) => lesson);
}
