import { type TransactionClient, and, found, or, related, sql } from "@zoonk/db";
import { CourseLevel } from "@zoonk/db/enums";
import { z } from "zod";
import { archiveHandlers } from "./company-archive";
import { idSchema } from "./fix-handler";
import {
  type CourseChapterPlace,
  writeChapterLessons,
  writeCourseChapters,
} from "./structure-placements";

export const courseArchive = archiveHandlers({
  load: async (db, id) => {
    const course = await db.orm.public.Course.where({ id }).first();

    return (
      course && {
        archived: course.archivedAt !== null,
        state: { wasPublished: course.isPublished },
      }
    );
  },
  model: "Course",
  planRoots: (id) => ({ courseIds: [id] }),
  rules: "It leaves the company's page and every list. People who started it keep their plan.",
  state: z.object({ wasPublished: z.boolean() }),
  table: sql`courses`,
  unit: (id) => ({ id, kind: "course" }),
  write: (tx, { archived, id, state }, { now }) =>
    found(
      tx.orm.public.Course.where({ id }).updateAll({
        archivedAt: archived ? now : null,
        isPublished: !archived && state.wasPublished,
      }),
    ),
});

const taughtSkills = z.array(z.object({ lessonId: idSchema, skillId: idSchema }));

/** Plans and practice find a lesson by the skills it teaches, so an archived lesson keeps none. */
function findTaughtSkills(db: TransactionClient, lessonIds: readonly string[]) {
  return db.orm.public.LessonSkill.where((row) => row.lessonId.in([...lessonIds]))
    .orderBy([(row) => row.lessonId.asc(), (row) => row.skillId.asc()])
    .select("lessonId", "skillId")
    .all();
}

async function setTaught(
  tx: TransactionClient,
  { archived, skills }: { archived: boolean; skills: z.infer<typeof taughtSkills> },
): Promise<void> {
  if (archived) {
    await tx.orm.public.LessonSkill.where((row) =>
      or(
        ...skills.map(({ lessonId, skillId }) =>
          and(row.lessonId.eq(lessonId), row.skillId.eq(skillId)),
        ),
      ),
    ).deleteAndCount();

    return;
  }

  await tx.orm.public.LessonSkill.createAndCount(skills, { onConflict: "skip" });
}

/** Back at its place, or at the end of a list that got shorter since. */
function insertAt<Entry>(list: readonly Entry[], entry: Entry, position: number): Entry[] {
  return [...list.slice(0, position), entry, ...list.slice(position)];
}

const lessonState = z.object({
  places: z.array(z.object({ chapterId: idSchema, position: z.int() })),
  skills: taughtSkills,
});

export const lessonArchive = archiveHandlers({
  load: async (db, id) => {
    const [places, skills] = await Promise.all([
      db.orm.public.ChapterLesson.where({ lessonId: id })
        .include("chapter", (chapter) =>
          chapter.select("id").include("lessons", (lessons) => lessons.count()),
        )
        .orderBy((row) => row.chapterId.asc())
        .all(),
      findTaughtSkills(db, [id]),
    ]);

    return {
      // One that teaches a skill another way has no chapter, only what it teaches.
      archived: places.length === 0 && skills.length === 0,
      problem: places.some(({ chapter }) => related(chapter).lessons === 1)
        ? "It's the only lesson in its chapter. Archive the chapter instead."
        : undefined,
      state: { places: places.map(({ chapterId, position }) => ({ chapterId, position })), skills },
    };
  },
  model: "Lesson",
  planRoots: (id, { places, skills }) => ({
    chapterIds: places.map(({ chapterId }) => chapterId),
    lessonIds: [id],
    skillIds: skills.map(({ skillId }) => skillId),
  }),
  rules:
    "It leaves its chapter, and plans stop picking it. People who finished it keep their progress.",
  state: lessonState,
  table: sql`library_lessons`,
  unit: (id) => ({ id, kind: "lesson" }),
  write: async (tx, { archived, id, state }) => {
    for (const { chapterId, position } of state.places) {
      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
      const rows = await tx.orm.public.ChapterLesson.where((chapterLesson) =>
        and(chapterLesson.chapterId.eq(chapterId), chapterLesson.lessonId.neq(id)),
      )
        .orderBy((chapterLesson) => chapterLesson.position.asc())
        .all();

      const others = rows.map((row) => row.lessonId);

      // oxlint-disable-next-line no-await-in-loop -- As above.
      await writeChapterLessons(tx, {
        chapterId,
        lessonIds: archived ? others : insertAt(others, id, position),
      });
    }

    await setTaught(tx, { archived, skills: state.skills });
  },
});

const chapterState = z.object({
  lessonIds: z.array(idSchema),
  places: z.array(
    z.object({
      area: z.string().nullable(),
      courseId: idSchema,
      index: z.int(),
      level: z.enum(CourseLevel),
    }),
  ),
  skills: taughtSkills,
});

async function listCourseChapters(
  db: TransactionClient,
  courseId: string,
): Promise<CourseChapterPlace[]> {
  const rows = await db.orm.public.CourseChapter.where({ courseId })
    .orderBy([
      (courseChapter) => courseChapter.level.asc(),
      (courseChapter) => courseChapter.position.asc(),
    ])
    .all();

  return rows.map(({ area, chapterId, level }) => ({ area, chapterId, level }));
}

export const chapterArchive = archiveHandlers({
  load: async (db, id) => {
    const [chapter, places] = await Promise.all([
      db.orm.public.Chapter.where({ id })
        .include("lessons", (lessonsRows) =>
          lessonsRows.orderBy((lessonsRow) => lessonsRow.position.asc()),
        )
        .first(),
      db.orm.public.CourseChapter.where({ chapterId: id })
        .orderBy((courseChapter) => courseChapter.courseId.asc())
        .all(),
    ]);

    if (!chapter) {
      return null;
    }

    const lessonIds = chapter.lessons.map((lesson) => lesson.lessonId);

    const [courses, elsewhere] = await Promise.all([
      Promise.all(places.map((place) => listCourseChapters(db, place.courseId))),
      db.orm.public.ChapterLesson.where((chapterLesson) =>
        and(chapterLesson.chapterId.neq(id), chapterLesson.lessonId.in(lessonIds)),
      ).all(),
    ]);

    const shared = new Set(elsewhere.map((row) => row.lessonId));

    return {
      archived: places.length === 0,
      problem: courses.some((chapters) => chapters.length === 1)
        ? "It's the only chapter in its course. Archive the course instead."
        : undefined,
      state: {
        lessonIds,
        places: places.map(({ area, courseId, level }, index) => ({
          area,
          courseId,
          index: (courses[index] ?? []).findIndex((place) => place.chapterId === id),
          level,
        })),
        skills: await findTaughtSkills(
          db,
          lessonIds.filter((lessonId) => !shared.has(lessonId)),
        ),
      },
    };
  },
  model: "Chapter",
  planRoots: (id, { lessonIds, places, skills }) => ({
    chapterIds: [id],
    courseIds: places.map(({ courseId }) => courseId),
    lessonIds,
    skillIds: [...new Set(skills.map(({ skillId }) => skillId))],
  }),
  rules:
    "It and its lessons leave the course, and plans stop picking them. People keep their progress.",
  state: chapterState,
  table: sql`library_chapters`,
  unit: (id) => ({ id, kind: "chapter" }),
  write: async (tx, { archived, id, state }) => {
    for (const { area, courseId, index, level } of state.places) {
      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
      const chapters = await listCourseChapters(tx, courseId);
      const others = chapters.filter((place) => place.chapterId !== id);

      // oxlint-disable-next-line no-await-in-loop -- As above.
      await writeCourseChapters(tx, {
        chapters: archived ? others : insertAt(others, { area, chapterId: id, level }, index),
        courseId,
      });
    }

    await setTaught(tx, { archived, skills: state.skills });
  },
});
