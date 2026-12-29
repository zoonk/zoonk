import "server-only";
import { type Filter, type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../_utils/available-course-slug";
import { toProvenanceData } from "../_utils/library-rows";
import { oweRewordedCover } from "../lessons/owed-covers";
import { instrumentIdentityKey } from "./contract";
import {
  type InstrumentChapter,
  type InstrumentCourseContent,
  type InstrumentLesson,
} from "./instrument-course-content";
import { instrumentProvenance } from "./instrument-provenance";
import { type InstrumentId } from "./play-contract";
import { saveRows, withSlugs } from "./save-rows";
import { saveSteps } from "./save-steps";

const LESSON_MINUTES = 5;
const LEVEL = "beginner" as const;

export type InstrumentCourseKey = { instrument: InstrumentId; language: SupportedLocale };

type CourseInput = InstrumentCourseKey & { content: InstrumentCourseContent };

function named(title: string) {
  return { normalizedTitle: normalizeString(title), title };
}

/** Editions of one instrument are a family, so each finds the others' languages. */
async function findFamilyId(tx: TransactionClient, instrument: InstrumentId): Promise<string> {
  const edition = await tx.query.courses.findFirst({
    columns: { familyId: true },
    where: { familyId: { isNotNull: true }, instrument },
  });

  if (edition?.familyId) {
    return edition.familyId;
  }

  const family = foundRow(
    await tx.insert(tables.courseFamilies).values({}).returning({ id: tables.courseFamilies.id }),
  );

  return family.id;
}

async function saveCourse(
  tx: TransactionClient,
  { content, instrument, language, organizationId }: CourseInput & { organizationId: string },
) {
  const { description, title, version } = content;

  const written = {
    ...named(title),
    ...toProvenanceData(instrumentProvenance({ instrument, version })),
    description,
  };

  const where = { instrument, language } satisfies Filter<"courses">;

  if (await tx.query.courses.findFirst({ columns: { id: true }, where })) {
    return tx
      .update(tables.courses)
      .set(written)
      .where(matching.courses(where))
      .returning()
      .then(foundRow);
  }

  const course = foundRow(
    await tx
      .insert(tables.courses)
      .values({
        ...written,
        familyId: await findFamilyId(tx, instrument),
        format: "instrument",
        instrument,
        isPublished: true,
        language,
        organizationId,
        outlineStatus: "completed",
        slug: await getAvailableCourseSlug(tx, { home: { organizationId }, language, title }),
      })
      .returning(),
  );

  await tx.insert(tables.courseCategories).values({ category: "arts", courseId: course.id });
  return course;
}

type RowInput = CourseInput & { courseId: string };

async function saveChapters(
  tx: TransactionClient,
  { content, courseId, instrument, language }: RowInput,
) {
  const provenance = instrumentProvenance({ instrument, version: content.version });

  const taken = await tx.query.chapters.findMany({
    columns: { slug: true },
    where: { homeCourseId: courseId },
  });

  return saveRows<InstrumentChapter>({
    create: (missing) =>
      tx
        .insert(tables.chapters)
        .values(
          withSlugs(
            missing,
            taken.map((chapter) => chapter.slug),
          ).map((chapter) => ({
            ...named(chapter.title),
            ...toProvenanceData(provenance),
            description: chapter.description,
            homeCourseId: courseId,
            identityKey: instrumentIdentityKey({ instrument, key: chapter.key }),
            language,
            level: LEVEL,
            outlineStatus: "completed" as const,
            slug: chapter.slug,
          })),
        )
        .returning(),
    find: (keys) =>
      tx.query.chapters.findMany({ where: { identityKey: { in: [...keys] }, language } }),
    instrument,
    items: content.chapters,
    rewrite: ({ id }, chapter) =>
      tx
        .update(tables.chapters)
        .set({
          ...named(chapter.title),
          ...toProvenanceData(provenance),
          description: chapter.description,
          homeCourseId: courseId,
        })
        .where(eq(tables.chapters.id, id))
        .returning({ id: tables.chapters.id })
        .then(foundRow),
  });
}

/** A lesson teaches one skill, which shares its key. */
async function saveSkills(
  tx: TransactionClient,
  { instrument, language, lessons }: InstrumentCourseKey & { lessons: InstrumentLesson[] },
) {
  const written = ({ canDo, skill, version }: InstrumentLesson) => ({
    ...toProvenanceData(instrumentProvenance({ instrument, version })),
    description: canDo,
    name: skill,
    normalizedName: normalizeString(skill),
  });

  const skills = await saveRows<InstrumentLesson>({
    create: (missing) =>
      tx
        .insert(tables.skills)
        .values(
          missing.map((lesson) => ({
            ...written(lesson),
            identityKey: instrumentIdentityKey({ instrument, key: lesson.key }),
            language,
            level: LEVEL,
          })),
        )
        .returning(),
    find: (keys) =>
      tx.query.skills.findMany({ where: { identityKey: { in: [...keys] }, language } }),
    instrument,
    items: lessons,
    rewrite: async (row, lesson) =>
      row.promptVersion === lesson.version
        ? null
        : tx
            .update(tables.skills)
            .set(written(lesson))
            .where(eq(tables.skills.id, row.id))
            .returning({ id: tables.skills.id })
            .then(foundRow),
  });

  return new Map(skills.map((skill) => [skill.key, skill.id]));
}

type HomedLesson = InstrumentLesson & { homeChapterId: string };

async function saveLessons(
  tx: TransactionClient,
  { instrument, language, lessons }: InstrumentCourseKey & { lessons: HomedLesson[] },
) {
  const written = ({ canDo, homeChapterId, title, version }: HomedLesson) => ({
    ...named(title),
    ...toProvenanceData(instrumentProvenance({ instrument, version })),
    canDo,
    contentStatus: "completed" as const,
    description: canDo,
    homeChapterId,
    setAsideAt: null,
    specStatus: "completed" as const,
  });

  const unchanged = new Set<string>();

  const taken = await tx.query.lessons.findMany({
    columns: { slug: true },
    where: { homeChapterId: { in: lessons.map((lesson) => lesson.homeChapterId) } },
  });

  const saved = await saveRows<HomedLesson>({
    create: (missing) =>
      tx
        .insert(tables.lessons)
        .values(
          withSlugs(
            missing,
            taken.map((lesson) => lesson.slug),
          ).map((lesson) => ({
            ...written(lesson),
            estimatedMinutes: LESSON_MINUTES,
            identityKey: instrumentIdentityKey({ instrument, key: lesson.key }),
            language,
            level: LEVEL,
            slug: lesson.slug,
          })),
        )
        .returning({
          id: tables.lessons.id,
          identityKey: tables.lessons.identityKey,
          promptVersion: tables.lessons.promptVersion,
        }),
    find: (keys) =>
      tx.query.lessons.findMany({
        columns: { id: true, identityKey: true, promptVersion: true },
        where: { identityKey: { in: [...keys] }, language },
      }),
    instrument,
    items: lessons,
    rewrite: async (row, lesson) => {
      if (row.promptVersion === lesson.version) {
        unchanged.add(lesson.key);
      }

      await oweRewordedCover(tx, { ...written(lesson), id: row.id });

      await tx
        .update(tables.lessons)
        .set(written(lesson))
        .where(eq(tables.lessons.id, row.id))
        .returning({ id: tables.lessons.id })
        .then(foundRow);
    },
  });

  return saved.map((lesson) => ({ ...lesson, isWritten: !unchanged.has(lesson.key) }));
}

export type SavedLesson = Awaited<ReturnType<typeof saveLessons>>[number];

async function placeRows(
  tx: TransactionClient,
  {
    chapters,
    courseId,
    lessons,
    skillIds,
  }: {
    chapters: Awaited<ReturnType<typeof saveChapters>>;
    courseId: string;
    lessons: readonly SavedLesson[];
    skillIds: ReadonlyMap<string, string>;
  },
) {
  const tags = lessons.flatMap((lesson) => {
    const skillId = skillIds.get(lesson.key);
    return skillId ? [{ chapterId: lesson.homeChapterId, lessonId: lesson.id, skillId }] : [];
  });

  await tx.delete(tables.courseChapters).where(eq(tables.courseChapters.courseId, courseId));

  if (chapters.length > 0) {
    await tx
      .insert(tables.courseChapters)
      .values(
        chapters.map(({ id }, position) => ({ chapterId: id, courseId, level: LEVEL, position })),
      );
  }

  const chapterIds = chapters.map((chapter) => chapter.id);

  await tx
    .delete(tables.chapterLessons)
    .where(matching.chapterLessons({ chapterId: { in: [...chapterIds] } }));

  const rows = chapterIds.flatMap((chapterId) =>
    lessons
      .filter((lesson) => lesson.homeChapterId === chapterId)
      .map((lesson, position) => ({ chapterId, lessonId: lesson.id, position })),
  );

  if (rows.length > 0) {
    await tx.insert(tables.chapterLessons).values(rows);
  }

  if (tags.length > 0) {
    await tx
      .insert(tables.lessonSkills)
      .values(tags.map(({ lessonId, skillId }) => ({ lessonId, skillId })))
      .onConflictDoNothing();
  }

  await tx
    .delete(tables.chapterSkills)
    .where(matching.chapterSkills({ chapterId: { in: [...chapterIds] } }));

  if (tags.length > 0) {
    await tx
      .insert(tables.chapterSkills)
      .values(tags.map(({ chapterId, skillId }) => ({ chapterId, skillId })));
  }
}

/** The caller holds the course home's lock and the locks of the plans that read these rows. */
export async function saveInstrumentCourse(
  tx: TransactionClient,
  input: CourseInput & { organizationId: string },
) {
  const course = await saveCourse(tx, input);
  const chapters = await saveChapters(tx, { ...input, courseId: course.id });

  const homed = chapters.flatMap((chapter) =>
    chapter.lessons.map((lesson) => ({ ...lesson, homeChapterId: chapter.id })),
  );

  const skillIds = await saveSkills(tx, { ...input, lessons: homed });
  const lessons = await saveLessons(tx, { ...input, lessons: homed });

  await saveSteps(tx, {
    instrument: input.instrument,
    lessons: lessons.filter((lesson) => lesson.isWritten),
    skillIds,
  });

  await placeRows(tx, { chapters, courseId: course.id, lessons, skillIds });

  return { chapters, course, lessons };
}
