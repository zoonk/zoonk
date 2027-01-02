import { buildChapterIdentityKey, buildLessonIdentityKey } from "@zoonk/utils/identity-key";
import { normalizeString, toSlug } from "@zoonk/utils/string";
import {
  type CourseLevel,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "../../index";
import { type SeedLanguage, localizeObject } from "../_utils/localize";
import { SEED_PROVENANCE } from "../_utils/provenance";
import { seedId } from "../_utils/seed-id";
import { SEED_TRANSACTION } from "../_utils/seed-transaction";
import { buildLessonSpec } from "./lesson-spec";
import { libraryIds } from "./library-ids";
import { type SeedChapter, type SeedCourse, type SeedLesson } from "./types";
import { writeLevelTest } from "./write-level-test";
import { type SkillIds, skillIdOf, writeItems, writeSkills, writeVocabulary } from "./write-skills";

export const SEEDED_COURSES_CREATED_AT = new Date("2026-01-01T00:00:00.000Z");
const POSITION_OFFSET = 1_000_000;

/** A company owns its course whole. A public one's only chapter has a key that ties it to the problem it answers. */
export type SeedCompanyCourse = {
  chapterKey?: string;
  /** Only its own people see it. */
  isPrivate?: boolean;
  organizationId: string;
};

function visibilityOf(company: SeedCompanyCourse | undefined) {
  return company?.isPrivate ? ("private" as const) : ("public" as const);
}

type CourseContext = {
  company?: SeedCompanyCourse;
  course: SeedCourse;
  courseId: string;
  language: SeedLanguage;
  db: TransactionClient;
  pictureIds: ReadonlyMap<string, string>;
  sentenceIds: ReadonlyMap<string, string>;
  skillIds: SkillIds;
  wordIds: ReadonlyMap<string, string>;
};

function lookup(ids: ReadonlyMap<string, string>, text: string | undefined): string | null {
  if (!text) {
    return null;
  }

  const id = ids.get(text);

  if (!id) {
    throw new Error(`Seed vocabulary is missing "${text}"`);
  }

  return id;
}

type Slot = { id: string; position: number };

/**
 * The app adds and renumbers rows in seeded lists, so in a list it touched the rows already there
 * keep their places, and a missing one takes its seeded position or goes last.
 */
function arrangeSlots(placed: readonly Slot[], seeded: readonly Slot[]): Slot[] {
  const seededIds = new Set(seeded.map((slot) => slot.id));

  if (placed.every((slot) => seededIds.has(slot.id))) {
    return [...seeded];
  }

  const placedIds = new Set(placed.map((slot) => slot.id));
  const taken = new Set(placed.map((slot) => slot.position));
  const missing = seeded.filter((slot) => !placedIds.has(slot.id));
  const free = missing.filter((slot) => !taken.has(slot.position));
  const moved = missing.filter((slot) => taken.has(slot.position));
  const end = Math.max(-1, ...[...placed, ...free].map((slot) => slot.position)) + 1;

  return [...free, ...moved.map((slot, index) => ({ ...slot, position: end + index }))];
}

function lessonSummary(lesson: SeedLesson, language: SeedLanguage) {
  const summary = lesson.steps?.find((step) => step.kind === "summary");
  return summary ? localizeObject(summary.content, language) : null;
}

async function writeSteps(
  context: CourseContext,
  lesson: SeedLesson,
  lessonId: string,
  version: number,
) {
  const { course, language, db, sentenceIds, skillIds, wordIds } = context;
  const steps = lesson.steps ?? [];

  const rows = steps.map((step, position) => {
    const id = libraryIds.step(course.key, lesson.key, step.seedKey ?? position, language);
    const skillKey = step.skill ?? lesson.skills[0];

    return {
      data: {
        content: localizeObject(step.content, language),
        contractVersion: 1,
        kind: step.kind,
        lessonId,
        position,
        retiredAt: null,
        sentenceId: lookup(sentenceIds, step.sentence),
        skillId: skillKey ? skillIdOf(course, skillIds, skillKey) : null,
        staged: false,
        version,
        wordId: lookup(wordIds, step.word),
        ...SEED_PROVENANCE,
      },
      id,
    };
  });

  const movesSteps = steps.some(
    (step, position) => step.seedKey !== undefined && step.seedKey !== String(position),
  );

  await db.transaction(async (tx) => {
    if (movesSteps) {
      await tx
        .update(tables.steps)
        .set({ position: sql`${tables.steps.position} + ${POSITION_OFFSET}` })
        .where(matching.steps({ lessonId, runId: SEED_PROVENANCE.runId, version }));
    }

    for (const { data, id } of rows) {
      // oxlint-disable-next-line no-await-in-loop -- One connection runs one statement at a time.
      await tx
        .insert(tables.steps)
        .values({ id, ...data })
        .onConflictDoUpdate({ set: data, target: tables.steps.id });
    }

    await tx
      .delete(tables.steps)
      .where(
        matching.steps({
          id: { notIn: rows.map(({ id }) => id) },
          lessonId,
          runId: SEED_PROVENANCE.runId,
        }),
      );
  }, SEED_TRANSACTION);
}

function coverOf({ course, language, pictureIds }: CourseContext, lesson: SeedLesson) {
  const cover = course.covers[lesson.key];
  const iconId = cover && pictureIds.get(cover.picture);

  if (!iconId) {
    throw new Error(`Seed lesson "${lesson.key}" has no cover, or its picture isn't in the seed.`);
  }

  return { coverLine: cover.line.in(language), iconId, setTitle: cover.setTitle.in(language) };
}

function validateLessonVocabulary(lesson: SeedLesson) {
  const words = new Set(lesson.steps?.map((step) => step.word));
  const sentences = new Set(lesson.steps?.map((step) => step.sentence));
  const word = lesson.words?.find((entry) => !words.has(entry.word));
  const sentence = lesson.sentences?.find((entry) => !sentences.has(entry.sentence));

  if (word || sentence) {
    throw new Error(
      `Seed lesson "${lesson.key}" has no screen for "${word?.word ?? sentence?.sentence}".`,
    );
  }
}

async function writeLessonVocabulary(context: CourseContext, lesson: SeedLesson, lessonId: string) {
  const { language, db, sentenceIds, wordIds } = context;

  const words = (lesson.words ?? []).map((entry, position) => ({
    distractors: entry.distractors,
    lessonId,
    note: entry.note?.in(language) ?? null,
    position,
    translation: entry.translation.in(language),
    wordId: lookup(wordIds, entry.word) ?? "",
    ...SEED_PROVENANCE,
  }));

  const sentences = (lesson.sentences ?? []).map((entry, position) => ({
    distractors: entry.distractors,
    explanation: entry.explanation.in(language),
    lessonId,
    position,
    sentenceId: lookup(sentenceIds, entry.sentence) ?? "",
    translation: entry.translation.in(language),
    translationDistractors: entry.translationDistractors.map((word) => word.in(language)),
    ...SEED_PROVENANCE,
  }));

  await db.transaction(async (tx) => {
    await tx.delete(tables.lessonWords).where(eq(tables.lessonWords.lessonId, lessonId));
    await tx.delete(tables.lessonSentences).where(eq(tables.lessonSentences.lessonId, lessonId));

    if (words.length > 0) {
      await tx.insert(tables.lessonWords).values(words);
    }

    if (sentences.length > 0) {
      await tx.insert(tables.lessonSentences).values(sentences);
    }
  }, SEED_TRANSACTION);
}

async function seedContentVersion(
  db: TransactionClient,
  { id, isWritten }: { id: string; isWritten: boolean },
): Promise<number | null> {
  const existing = await db.query.lessons.findFirst({
    columns: { contentStatus: true, specStatus: true },
    where: { id },
    with: { steps: { columns: { retiredAt: true, runId: true, version: true } } },
  });

  if (!existing) {
    return 1;
  }

  if (
    existing.steps.some(
      (step) => step.runId !== SEED_PROVENANCE.runId && step.retiredAt === null,
    ) ||
    (!isWritten && (existing.specStatus !== "pending" || existing.contentStatus !== "pending"))
  ) {
    return null;
  }

  return Math.max(
    1,
    ...existing.steps.map((step) =>
      step.runId === SEED_PROVENANCE.runId ? step.version : step.version + 1,
    ),
  );
}

async function writeLesson(
  context: CourseContext,
  {
    homeChapterId,
    lesson,
    level,
  }: { homeChapterId: string | null; lesson: SeedLesson; level: CourseLevel },
): Promise<string> {
  const { company, course, courseId, language, db } = context;
  const id = libraryIds.lesson(course.key, lesson.key, language);
  const title = lesson.title.in(language);
  const skillIds = lesson.skills.map((skill) => skillIdOf(course, context.skillIds, skill));
  const isWritten = Boolean(lesson.steps?.length);
  const targetLanguage = course.targetLanguage ?? null;

  const spec =
    isWritten && course.format !== "language"
      ? buildLessonSpec({ language, lesson, skills: course.skills })
      : null;

  const outline = {
    ...coverOf(context, lesson),
    description: lesson.description.in(language),
    homeChapterId,
    identityKey: buildLessonIdentityKey({
      courseId: homeChapterId ? courseId : null,
      level,
      skillIds,
      targetLanguage,
    }),
    language,
    level,
    normalizedTitle: normalizeString(title),
    organizationId: company?.organizationId ?? null,
    slug: toSlug(title),
    stage: course.stage ?? null,
    targetLanguage,
    title,
    visibility: visibilityOf(company),
    ...SEED_PROVENANCE,
  };

  const content = {
    canDo: lesson.canDo?.in(language) ?? null,
    contentStatus: isWritten ? ("completed" as const) : ("pending" as const),
    estimatedMinutes: lesson.minutes,
    spec,
    specStatus: isWritten ? ("completed" as const) : ("pending" as const),
    summary: lessonSummary(lesson, language),
  };

  // A reseed never throws away what the app wrote, which would make it pay to write it again: the
  // seed writes a lesson's content only while it's the seed's or still empty.
  const version = await seedContentVersion(db, { id, isWritten });

  await db
    .insert(tables.lessons)
    .values({ id, ...outline, ...content })
    .onConflictDoUpdate({
      set: version === null ? outline : { ...outline, ...content },
      target: tables.lessons.id,
    });

  await Promise.all(
    skillIds.map((skillId) =>
      db.insert(tables.lessonSkills).values({ lessonId: id, skillId }).onConflictDoNothing(),
    ),
  );

  if (version === null) {
    return id;
  }

  await writeSteps(context, lesson, id, version);

  if (lesson.words || lesson.sentences) {
    await writeLessonVocabulary(context, lesson, id);
  }

  return id;
}

async function writeChapter(context: CourseContext, chapter: SeedChapter) {
  const { company, course, courseId, language, db } = context;
  const id = libraryIds.chapter(course.key, chapter.key, language);
  const title = chapter.title.in(language);
  const targetLanguage = course.targetLanguage ?? null;

  const data = {
    description: chapter.description.in(language),
    homeCourseId: courseId,
    identityKey:
      company?.chapterKey ??
      buildChapterIdentityKey({ courseId, level: chapter.level, targetLanguage, title }),
    language,
    level: chapter.level,
    normalizedTitle: normalizeString(title),
    objectives: chapter.objectives.map((objective) => objective.in(language)),
    organizationId: company?.organizationId ?? null,
    outlineStatus: "completed" as const,
    slug: toSlug(title),
    targetLanguage,
    title,
    tools: (chapter.tools ?? []).map((tool) => ({ ...tool, name: tool.name.in(language) })),
    visibility: visibilityOf(company),
    ...SEED_PROVENANCE,
  };

  await db
    .insert(tables.chapters)
    .values({ id, ...data })
    .onConflictDoUpdate({ set: data, target: tables.chapters.id });

  const lessonIds = await Promise.all(
    chapter.lessons.map((lesson) =>
      writeLesson(context, { homeChapterId: id, lesson, level: chapter.level }),
    ),
  );

  const placed = await db.query.chapterLessons.findMany({
    columns: { lessonId: true, position: true },
    where: { chapterId: id },
  });

  const slots = arrangeSlots(
    placed.map((row) => ({ id: row.lessonId, position: row.position })),
    lessonIds.map((lessonId, position) => ({ id: lessonId, position })),
  );

  const movesLessons = placed.some((row) =>
    slots.some((slot) => slot.id === row.lessonId && slot.position !== row.position),
  );

  await db.transaction(async (tx) => {
    if (movesLessons) {
      await tx
        .update(tables.chapterLessons)
        .set({ position: sql`${tables.chapterLessons.position} + ${POSITION_OFFSET}` })
        .where(matching.chapterLessons({ chapterId: id, lessonId: { in: [...lessonIds] } }));
    }

    for (const { id: lessonId, position } of slots) {
      // oxlint-disable-next-line no-await-in-loop -- One connection runs one statement at a time.
      await tx
        .insert(tables.chapterLessons)
        .values({ chapterId: id, lessonId, position })
        .onConflictDoUpdate({
          set: { position },
          target: [tables.chapterLessons.chapterId, tables.chapterLessons.lessonId],
        });
    }
  }, SEED_TRANSACTION);
}

/** Only the chapter a beginner opens on, since tagging them all would move the personas' plans. */
async function writeOpeningSkills({ course, language, db, skillIds }: CourseContext) {
  const chapter = course.chapters.find(({ level }) => level === "beginner");

  if (!chapter) {
    return;
  }

  const keys = new Set(chapter.lessons.flatMap((lesson) => lesson.skills));

  await db
    .insert(tables.chapterSkills)
    .values(
      [...keys].map((key) => ({
        chapterId: libraryIds.chapter(course.key, chapter.key, language),
        skillId: skillIdOf(course, skillIds, key),
      })),
    )
    .onConflictDoNothing();
}

async function writeCourseRow({
  company,
  course,
  language,
  organizationId,
  db,
}: {
  company?: SeedCompanyCourse;
  course: SeedCourse;
  language: SeedLanguage;
  organizationId: string;
  db: TransactionClient;
}): Promise<string> {
  const id = libraryIds.course(course.key, language);
  const title = course.title.in(language);

  const data = {
    // An old date keeps seeded courses behind real ones wherever the newest course wins.
    createdAt: SEEDED_COURSES_CREATED_AT,
    description: course.description.in(language),
    familyId: company?.isPrivate ? null : seedId(`family:${course.key}`),
    format: course.format,
    imageUrl: company ? null : `/catalog/chapters/${course.category}.webp`,
    isPublished: true,
    language,
    normalizedTitle: normalizeString(title),
    organizationId,
    outlineStatus: "completed" as const,
    slug: course.slug.in(language),
    stage: course.stage ?? null,
    targetLanguage: course.targetLanguage ?? null,
    title,
    visibility: visibilityOf(company),
  };

  await db
    .insert(tables.courses)
    .values({ id, ...data })
    .onConflictDoUpdate({ set: data, target: tables.courses.id });

  await db
    .insert(tables.courseCategories)
    .values({ category: course.category, courseId: id })
    .onConflictDoNothing({
      target: [tables.courseCategories.courseId, tables.courseCategories.category],
    });

  return id;
}

async function writeOutline({ course, courseId, language, db }: CourseContext): Promise<void> {
  const placed = await db.query.courseChapters.findMany({
    columns: { chapterId: true, level: true, position: true },
    where: { courseId },
  });

  const levels = [...new Set(course.chapters.map((chapter) => chapter.level))];

  const areas = new Map(
    course.chapters.map((chapter) => [
      libraryIds.chapter(course.key, chapter.key, language),
      chapter.area?.in(language) ?? null,
    ]),
  );

  const slots = levels.flatMap((level) =>
    arrangeSlots(
      placed
        .filter((row) => row.level === level)
        .map((row) => ({ id: row.chapterId, position: row.position })),
      course.chapters
        .filter((chapter) => chapter.level === level)
        .map((chapter, position) => ({
          id: libraryIds.chapter(course.key, chapter.key, language),
          position,
        })),
    ).map((slot) => ({ ...slot, level })),
  );

  const arrangedIds = new Set(slots.map((slot) => slot.id));

  const existing = placed
    .filter((row) => areas.has(row.chapterId) && !arrangedIds.has(row.chapterId))
    .map((row) => ({ id: row.chapterId, level: row.level, position: row.position }));

  await Promise.all(
    [...slots, ...existing].map(({ id: chapterId, level, position }) =>
      db
        .insert(tables.courseChapters)
        .values({ area: areas.get(chapterId), chapterId, courseId, level, position })
        .onConflictDoUpdate({
          set: { area: areas.get(chapterId), level, position },
          target: [tables.courseChapters.courseId, tables.courseChapters.chapterId],
        })
        .returning()
        .then(foundRow),
    ),
  );
}

/**
 * Rows are upserted by stable ids, so running it again only brings content up to date, and on a
 * database learners have used it keeps the skills and outline places the app wrote.
 */
export async function writeLibraryCourse({
  company,
  course,
  organizationId,
  pictureIds,
  db,
}: {
  company?: SeedCompanyCourse;
  course: SeedCourse;
  organizationId: string;
  /** From `writeLessonPictures`. */
  pictureIds: ReadonlyMap<string, string>;
  db: TransactionClient;
}): Promise<void> {
  const lessons = course.chapters.flatMap((chapter) => chapter.lessons);

  [...lessons, ...(course.explanations ?? [])].forEach((lesson) =>
    validateLessonVocabulary(lesson),
  );

  const familyId = seedId(`family:${course.key}`);

  // The family is shared by every language, so it goes first and the languages run in parallel.
  await db
    .insert(tables.courseFamilies)
    .values({ id: familyId })
    .onConflictDoNothing({ target: tables.courseFamilies.id });

  await Promise.all(
    course.languages.map(async (language) => {
      const base = { company, course, db, language };

      const skillIds = await writeSkills(base);

      const [courseId, vocabulary] = await Promise.all([
        writeCourseRow({ ...base, organizationId }),
        writeVocabulary({ ...base, organizationId }),
      ]);

      const context: CourseContext = { ...base, courseId, pictureIds, skillIds, ...vocabulary };

      await Promise.all([
        ...course.chapters.map((chapter) => writeChapter(context, chapter)),
        ...(course.explanations ?? []).map((lesson) =>
          writeLesson(context, { homeChapterId: null, lesson, level: "overview" }),
        ),
      ]);

      await writeOutline(context);

      await Promise.all([
        writeItems({ ...base, skillIds }),
        writeLevelTest(base),
        writeOpeningSkills(context),
      ]);
    }),
  );
}
