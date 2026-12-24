import "server-only";
import {
  CourseLevel,
  type IdList,
  type IdValue,
  type TransactionClient,
  and,
  param,
  preparedRead,
  prisma,
  related,
} from "@zoonk/db";
import { type SkillCourses, pickSkillPlaces } from "../../plans/_utils/skill-courses";
import { type PlannerLesson } from "../../plans/path/plan-units";
import { libraryRowsVisibleTo } from "../_utils/library-visibility";
import { needsTool } from "../chapters/chapter-tools";
import {
  LIBRARY_BANK,
  type QuestionBank,
  getBankChapterFilter,
  isLibraryBank,
} from "../items/question-bank";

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

function chaptersTeaching({
  bank,
  db,
  skillIds,
  viewerId,
}: {
  bank: QuestionBank;
  db: TransactionClient;
  skillIds: IdList;
  viewerId: IdValue | null;
}) {
  const visible = libraryRowsVisibleTo(viewerId);

  return db.orm.public.ChapterSkill.where(getBankChapterFilter(bank))
    .where((tag) => and(tag.chapter.some(visible), tag.skillId.in(skillIds)))
    .select("skillId")
    .include("chapter", (taught) =>
      taught
        .select("id", "tools")
        .include("courses", (placements) =>
          placements
            .orderBy((placement) => placement.createdAt.asc())
            .select("courseId", "level", "position"),
        )
        .include("lessons", (placed) =>
          placed
            .where((entry) =>
              entry.lesson.some((lesson) => and(visible(lesson), lesson.setAsideAt.isNull())),
            )
            .orderBy((entry) => entry.position.asc())
            .select("position")
            .include("lesson", (lesson) => lesson.select("estimatedMinutes", "id", "title")),
        ),
    );
}

const readLibraryChapters = preparedRead(
  { skillIds: param.uuids, viewerId: param.uuid },
  (values) => chaptersTeaching({ ...values, bank: LIBRARY_BANK, db: prisma }).prepared.all(),
);

export async function loadChapterTaughtLessons({
  bank,
  db = prisma,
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
  const rows = await (isLibraryBank(bank) && userId
    ? readLibraryChapters({ skillIds, viewerId: userId }, db)
    : chaptersTeaching({ bank, db, skillIds, viewerId: userId }).all());

  const lessons = rows.flatMap((row) => {
    const chapter = related(row.chapter);

    if (!withToolChapters && needsTool(chapter.tools)) {
      return [];
    }

    const placements = pickSkillPlaces({
      getCourseIds: (placement) => [placement.courseId],
      places: chapter.courses,
      skillCourses,
      skillId: row.skillId,
    });

    if (!placements) {
      return [];
    }

    const [placement] = placements;

    return chapter.lessons.map((entry): ChapterTaughtLesson => {
      const lesson = related(entry.lesson);

      return {
        band: placement?.level ?? null,
        chapterId: chapter.id,
        lessonId: lesson.id,
        minutes: lesson.estimatedMinutes,
        order: getCourseOrder({ lessonPosition: entry.position, placement }),
        skillIds: [row.skillId],
        title: lesson.title,
      };
    });
  });

  return lessons.toSorted(
    (a, b) =>
      compareCourseOrder(a.order, b.order) ||
      a.chapterId.localeCompare(b.chapterId) ||
      a.lessonId.localeCompare(b.lessonId),
  );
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
