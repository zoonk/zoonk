import { type TransactionClient, asc, eq, foundRow, matching, tables } from "@zoonk/db";
import { CourseLevel } from "@zoonk/db/enums";
import { z } from "zod";
import { findArchiveProblem } from "../../teams/trainings/course-training";
import { archiveHandlers } from "./company-archive";
import { idSchema } from "./fix-handler";
import { leaveProblem } from "./page-outline";
import {
  type CourseChapterPlace,
  writeChapterLessons,
  writeCourseChapters,
} from "./structure-placements";

export const courseArchive = archiveHandlers({
  load: async (db, id, scope) => {
    const course = await db.query.courses.findFirst({ where: { id } });

    return (
      course && {
        archived: course.archivedAt !== null,
        problem: (await findArchiveProblem(db, { courseId: id, scope })) ?? undefined,
        state: { wasPublished: course.isPublished },
      }
    );
  },
  model: "Course",
  planRoots: (id) => ({ courseIds: [id] }),
  rules: "It leaves the company's page and every list. People who started it keep their plan.",
  state: z.object({ wasPublished: z.boolean() }),
  table: "courses",
  unit: (id) => ({ id, kind: "course" }),
  write: (tx, { archived, id, state }, { now }) =>
    tx
      .update(tables.courses)
      .set({ archivedAt: archived ? now : null, isPublished: !archived && state.wasPublished })
      .where(eq(tables.courses.id, id))
      .returning()
      .then(foundRow),
});

const taughtSkills = z.array(z.object({ lessonId: idSchema, skillId: idSchema }));

/** Plans and practice find a lesson by the skills it teaches, so an archived lesson keeps none. */
function findTaughtSkills(db: TransactionClient, lessonIds: readonly string[]) {
  return db.query.lessonSkills.findMany({
    columns: { lessonId: true, skillId: true },
    orderBy: (row) => [asc(row.lessonId), asc(row.skillId)],
    where: { lessonId: { in: [...lessonIds] } },
  });
}

async function setTaught(
  tx: TransactionClient,
  { archived, skills }: { archived: boolean; skills: z.infer<typeof taughtSkills> },
): Promise<void> {
  if (skills.length === 0) {
    return;
  }

  if (archived) {
    await tx.delete(tables.lessonSkills).where(matching.lessonSkills({ OR: skills }));
    return;
  }

  await tx.insert(tables.lessonSkills).values(skills).onConflictDoNothing();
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
      db.query.chapterLessons.findMany({
        orderBy: { chapterId: "asc" },
        where: { lessonId: id },
        with: {
          chapter: {
            columns: {},
            with: {
              courses: { columns: {}, with: { course: { with: { academyCourse: true } } } },
              lessons: { columns: { lessonId: true } },
            },
          },
        },
      }),
      findTaughtSkills(db, [id]),
    ]);

    // A chapter of the page can wait empty for its next lesson.
    const isOnly = places.some(
      ({ chapter }) =>
        chapter.lessons.length === 1 && !chapter.courses.some(({ course }) => course.academyCourse),
    );

    const problem = isOnly
      ? "It's the only lesson in its chapter. Archive the chapter instead."
      : await leaveProblem(db, {
          chapterIds: places.map(({ chapterId }) => chapterId),
          lessonIds: [id],
        });

    return {
      // One that teaches a skill another way has no chapter, only what it teaches.
      archived: places.length === 0 && skills.length === 0,
      problem: problem ?? undefined,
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
  table: "library_lessons",
  unit: (id) => ({ id, kind: "lesson" }),
  write: async (tx, { archived, id, state }) => {
    for (const { chapterId, position } of state.places) {
      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
      const rows = await tx.query.chapterLessons.findMany({
        orderBy: { position: "asc" },
        where: { chapterId, lessonId: { ne: id } },
      });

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
  const rows = await db.query.courseChapters.findMany({
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { courseId },
  });

  return rows.map(({ area, chapterId, level }) => ({ area, chapterId, level }));
}

export const chapterArchive = archiveHandlers({
  load: async (db, id) => {
    const [chapter, places] = await Promise.all([
      db.query.chapters.findFirst({
        where: { id },
        with: { lessons: { orderBy: { position: "asc" } } },
      }),
      db.query.courseChapters.findMany({ orderBy: { courseId: "asc" }, where: { chapterId: id } }),
    ]);

    if (!chapter) {
      return;
    }

    const lessonIds = chapter.lessons.map((lesson) => lesson.lessonId);

    const [courses, elsewhere] = await Promise.all([
      Promise.all(places.map((place) => listCourseChapters(db, place.courseId))),
      db.query.chapterLessons.findMany({
        where: { chapterId: { ne: id }, lessonId: { in: [...lessonIds] } },
      }),
    ]);

    const shared = new Set(elsewhere.map((row) => row.lessonId));

    const problem = courses.some((chapters) => chapters.length === 1)
      ? "It's the only chapter in its course. Archive the course instead."
      : await leaveProblem(db, { chapterIds: [id], lessonIds });

    return {
      archived: places.length === 0,
      problem: problem ?? undefined,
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
  table: "library_chapters",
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
