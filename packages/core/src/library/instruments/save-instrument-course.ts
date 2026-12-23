import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../_utils/available-course-slug";
import { toProvenanceData } from "../_utils/library-rows";
import { toStepData } from "../lessons/_utils/step-data";
import { startLessonVersion } from "../lessons/lesson-versions";
import { STEP_CONTRACT_VERSION } from "../steps/contract/step-contract";
import { instrumentIdentityKey } from "./contract";
import {
  type InstrumentChapter,
  type InstrumentCourseContent,
  type InstrumentLesson,
} from "./instrument-course-content";
import { type InstrumentId } from "./play-contract";
import { savePictures } from "./save-pictures";
import { saveRows, withSlugs } from "./save-rows";

const LESSON_MINUTES = 5;
const LEVEL = "beginner";

export type InstrumentCourseKey = { instrument: InstrumentId; language: SupportedLocale };

type CourseInput = InstrumentCourseKey & { content: InstrumentCourseContent };

function provenanceOf({ instrument, version }: { instrument: InstrumentId; version: string }) {
  return {
    generatedAt: new Date(),
    model: "code",
    promptVersion: version,
    runId: `instrument:${instrument}`,
  };
}

function named(title: string) {
  return { normalizedTitle: normalizeString(title), title };
}

/** Editions of one instrument are a family, so each finds the others' languages. */
async function findFamilyId(tx: TransactionClient, instrument: InstrumentId): Promise<string> {
  const edition = await tx.course.findFirst({
    select: { familyId: true },
    where: { familyId: { not: null }, instrument },
  });

  if (edition?.familyId) {
    return edition.familyId;
  }

  const family = await tx.courseFamily.create({ data: {} });
  return family.id;
}

async function saveCourse(
  tx: TransactionClient,
  { content, instrument, language, organizationId }: CourseInput & { organizationId: string },
) {
  const { description, title, version } = content;

  const written = {
    ...named(title),
    ...toProvenanceData(provenanceOf({ instrument, version })),
    description,
  };

  const where = { instrumentLanguage: { instrument, language } };

  if (await tx.course.findUnique({ select: { id: true }, where })) {
    return tx.course.update({ data: written, where });
  }

  return tx.course.create({
    data: {
      ...written,
      categories: { create: { category: "arts" } },
      familyId: await findFamilyId(tx, instrument),
      format: "instrument",
      instrument,
      isPublished: true,
      language,
      organizationId,
      outlineStatus: "completed",
      slug: await getAvailableCourseSlug(tx, { home: { organizationId }, language, title }),
    },
  });
}

type RowInput = CourseInput & { courseId: string };

async function saveChapters(
  tx: TransactionClient,
  { content, courseId, instrument, language }: RowInput,
) {
  const provenance = provenanceOf({ instrument, version: content.version });

  const taken = await tx.chapter.findMany({
    select: { slug: true },
    where: { homeCourseId: courseId },
  });

  return saveRows<InstrumentChapter>({
    create: (missing) =>
      tx.chapter.createManyAndReturn({
        data: withSlugs(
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
      }),
    find: (keys) => tx.chapter.findMany({ where: { identityKey: { in: keys }, language } }),
    instrument,
    items: content.chapters,
    rewrite: ({ id }, chapter) =>
      tx.chapter.update({
        data: {
          ...named(chapter.title),
          ...toProvenanceData(provenance),
          description: chapter.description,
          homeCourseId: courseId,
        },
        where: { id },
      }),
  });
}

/** A lesson teaches one skill, which shares its key. */
async function saveSkills(
  tx: TransactionClient,
  { instrument, language, lessons }: InstrumentCourseKey & { lessons: InstrumentLesson[] },
) {
  const written = ({ canDo, skill, version }: InstrumentLesson) => ({
    ...toProvenanceData(provenanceOf({ instrument, version })),
    description: canDo,
    name: skill,
    normalizedName: normalizeString(skill),
  });

  const skills = await saveRows<InstrumentLesson>({
    create: (missing) =>
      tx.skill.createManyAndReturn({
        data: missing.map((lesson) => ({
          ...written(lesson),
          identityKey: instrumentIdentityKey({ instrument, key: lesson.key }),
          language,
          level: LEVEL,
        })),
      }),
    find: (keys) => tx.skill.findMany({ where: { identityKey: { in: keys }, language } }),
    instrument,
    items: lessons,
    rewrite: async (row, lesson) =>
      row.promptVersion === lesson.version
        ? null
        : tx.skill.update({ data: written(lesson), where: { id: row.id } }),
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
    ...toProvenanceData(provenanceOf({ instrument, version })),
    canDo,
    contentStatus: "completed" as const,
    description: canDo,
    homeChapterId,
    setAsideAt: null,
    specStatus: "completed" as const,
  });

  const unchanged = new Set<string>();

  const taken = await tx.lesson.findMany({
    select: { slug: true },
    where: { homeChapterId: { in: lessons.map((lesson) => lesson.homeChapterId) } },
  });

  const saved = await saveRows<HomedLesson>({
    create: (missing) =>
      tx.lesson.createManyAndReturn({
        data: withSlugs(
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
        select: { id: true, identityKey: true, promptVersion: true },
      }),
    find: (keys) =>
      tx.lesson.findMany({
        select: { id: true, identityKey: true, promptVersion: true },
        where: { identityKey: { in: keys }, language },
      }),
    instrument,
    items: lessons,
    rewrite: async (row, lesson) => {
      if (row.promptVersion === lesson.version) {
        unchanged.add(lesson.key);
      }

      await tx.lesson.update({ data: written(lesson), where: { id: row.id } });
    },
  });

  return saved.map((lesson) => ({ ...lesson, isWritten: !unchanged.has(lesson.key) }));
}

type SavedLesson = Awaited<ReturnType<typeof saveLessons>>[number];

/** A changed lesson publishes a new version, so a learner in the middle of one finishes theirs. */
async function saveSteps(
  tx: TransactionClient,
  {
    instrument,
    lessons,
    skillIds,
  }: {
    instrument: InstrumentId;
    lessons: readonly SavedLesson[];
    skillIds: ReadonlyMap<string, string>;
  },
) {
  const versions = new Map<string, number>();

  const pictureIds = await savePictures(tx, {
    pictures: lessons.flatMap(({ steps }) => steps.flatMap(({ picture }) => picture ?? [])),
    provenance: provenanceOf({ instrument, version: "drawing" }),
  });

  for (const lesson of lessons) {
    // oxlint-disable-next-line no-await-in-loop -- A transaction has one connection.
    versions.set(lesson.id, lesson.isNew ? 1 : await startLessonVersion(tx, lesson.id));
  }

  await tx.step.createMany({
    data: lessons.flatMap((lesson) =>
      lesson.steps.map(({ content, kind, picture }, position) => ({
        ...toStepData({
          content,
          contractVersion: STEP_CONTRACT_VERSION,
          kind,
          mediaAssetId: picture && pictureIds.get(picture.url),
          position,
          provenance: provenanceOf({ instrument, version: lesson.version }),
          skillId: skillIds.get(lesson.key),
        }),
        lessonId: lesson.id,
        position,
        version: versions.get(lesson.id) ?? 1,
      })),
    ),
  });
}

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

  await tx.courseChapter.deleteMany({ where: { courseId } });

  await tx.courseChapter.createMany({
    data: chapters.map(({ id }, position) => ({ chapterId: id, courseId, level: LEVEL, position })),
  });

  const chapterIds = chapters.map((chapter) => chapter.id);
  await tx.chapterLesson.deleteMany({ where: { chapterId: { in: chapterIds } } });

  await tx.chapterLesson.createMany({
    data: chapterIds.flatMap((chapterId) =>
      lessons
        .filter((lesson) => lesson.homeChapterId === chapterId)
        .map((lesson, position) => ({ chapterId, lessonId: lesson.id, position })),
    ),
  });

  await tx.lessonSkill.createMany({
    data: tags.map(({ lessonId, skillId }) => ({ lessonId, skillId })),
    skipDuplicates: true,
  });

  await tx.chapterSkill.deleteMany({ where: { chapterId: { in: chapterIds } } });

  await tx.chapterSkill.createMany({
    data: tags.map(({ chapterId, skillId }) => ({ chapterId, skillId })),
  });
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
