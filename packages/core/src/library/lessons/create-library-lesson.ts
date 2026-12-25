import "server-only";
import {
  type ContentStage,
  type CourseLevel,
  type Lesson,
  db,
  foundRow,
  isUniqueConstraintError,
  tables,
} from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { assertIdentityKeyScope } from "@zoonk/utils/identity-key";
import { normalizeString, pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { type ContentOwner, LIBRARY_OWNER, getContentOwner } from "../_utils/content-organization";
import {
  type LibraryProvenance,
  createOrFindByIdentity,
  toLibraryAccess,
  toProvenanceData,
} from "../_utils/library-rows";
import { assertHomeVisibility } from "../_utils/placement-visibility";

export type NewLessonDetails = Partial<
  Pick<typeof tables.lessons.$inferInsert, "canDo" | "spec" | "specRunId" | "specStatus">
>;

export type CreateLibraryLessonInput = NewLessonDetails & {
  identityKey: string;
  language: string;
  /** The age it's written for; today's readers when it isn't given. */
  stage?: ContentStage | null;
  targetLanguage: string | null;
  level: CourseLevel;
  title: string;
  description: string;
  estimatedMinutes: number;
  skillIds: string[];
  homeChapterId: string | null;
  /** Whose a lesson with no home chapter is, Zoonk's library's by default. Any other is its home's. */
  contentOwner?: ContentOwner;
  ownerId: string | null;
  provenance: LibraryProvenance;
};

type LessonHome = Pick<CreateLibraryLessonInput, "contentOwner" | "homeChapterId" | "ownerId">;

type LessonRow = Omit<Lesson, "spec" | "summary">;
type CreatedLesson = { created: boolean; lesson: LessonRow };

const LESSON_COLUMNS = { columns: { spec: false, summary: false } } as const;

function toSavedRow({ spec: _spec, summary: _summary, ...lesson }: Lesson): LessonRow {
  return lesson;
}

async function findLessonByIdentity({
  identityKey,
  language,
}: Pick<CreateLibraryLessonInput, "identityKey" | "language">) {
  return db.query.lessons.findFirst({ ...LESSON_COLUMNS, where: { identityKey, language } });
}

async function getLessonAccess({
  contentOwner = LIBRARY_OWNER,
  homeChapterId,
  ownerId,
}: LessonHome) {
  if (!homeChapterId) {
    return toLibraryAccess({ contentOwner, ownerId });
  }

  const chapter = foundRow(
    await db.query.chapters.findFirst({
      columns: { organizationId: true, ownerId: true, visibility: true },
      where: { id: homeChapterId },
    }),
  );

  const access = toLibraryAccess({ contentOwner: getContentOwner(chapter), ownerId });
  assertHomeVisibility({ child: access, home: chapter });

  return access;
}

type LessonAccess = Awaited<ReturnType<typeof getLessonAccess>>;
type NewLesson = { access: LessonAccess; input: CreateLibraryLessonInput; slug: string };

async function listHomeSlugs(homeChapterId: string | null): Promise<string[]> {
  if (!homeChapterId) {
    return [];
  }

  const lessons = await db.query.lessons.findMany({
    columns: { slug: true },
    where: { homeChapterId },
  });

  return lessons.map((lesson) => lesson.slug);
}

function pickLessonSlug({ taken, title }: { taken: readonly string[]; title: string }): string {
  return pickAvailableSlug({ base: toSlug(title) || "lesson", taken });
}

function toLessonRow({ access, input, slug }: NewLesson) {
  return {
    canDo: input.canDo,
    description: input.description,
    estimatedMinutes: input.estimatedMinutes,
    homeChapterId: input.homeChapterId,
    identityKey: input.identityKey,
    language: input.language,
    level: input.level,
    normalizedTitle: normalizeString(input.title),
    slug,
    spec: input.spec,
    specRunId: input.specRunId,
    specStatus: input.specStatus,
    stage: input.stage,
    targetLanguage: input.targetLanguage,
    title: input.title,
    ...access,
    ...toProvenanceData(input.provenance),
  };
}

function toLessonSkills(skillIds: readonly string[]) {
  return [...new Set(skillIds)].map((skillId) => ({ skillId }));
}

async function insertLesson({ access, input, slug }: NewLesson) {
  return db.transaction(async (tx) => {
    const lesson = foundRow(
      await tx.insert(tables.lessons).values(toLessonRow({ access, input, slug })).returning(),
    );

    const skills = toLessonSkills(input.skillIds);

    if (skills.length > 0) {
      await tx
        .insert(tables.lessonSkills)
        .values(skills.map((tag) => ({ ...tag, lessonId: lesson.id })));
    }

    return toSavedRow(lesson);
  });
}

async function insertHomeLessons(
  assigned: readonly { lesson: CreateLibraryLessonInput; slug: string }[],
  access: LessonAccess,
) {
  return db.transaction(async (tx) => {
    const rows = await tx
      .insert(tables.lessons)
      .values(assigned.map(({ lesson, slug }) => toLessonRow({ access, input: lesson, slug })))
      .returning();

    const skillIdsBySlug = new Map(assigned.map(({ lesson, slug }) => [slug, lesson.skillIds]));

    const tags = rows.flatMap((row) =>
      toLessonSkills(skillIdsBySlug.get(row.slug) ?? []).map((tag) => ({
        ...tag,
        lessonId: row.id,
      })),
    );

    if (tags.length > 0) {
      await tx.insert(tables.lessonSkills).values(tags);
    }

    return rows.map((row) => toSavedRow(row));
  });
}

/** Internal workflow bridge: derive the owner from the authenticated public boundary. */
export async function createLibraryLesson(input: CreateLibraryLessonInput): Promise<CreatedLesson> {
  assertIdentityKeyScope({ key: input.identityKey, ownerId: input.ownerId });
  const access = await getLessonAccess(input);

  const { created, row } = await createOrFindByIdentity({
    create: async () => {
      const taken = await listHomeSlugs(input.homeChapterId);
      return insertLesson({ access, input, slug: pickLessonSlug({ taken, title: input.title }) });
    },
    findExisting: () => findLessonByIdentity(input),
  });

  return { created, lesson: row };
}

function assignSlugs<T extends { title: string }>({
  lessons,
  taken,
}: {
  lessons: readonly T[];
  taken: readonly string[];
}): { lesson: T; slug: string }[] {
  return lessons.reduce<{ lesson: T; slug: string }[]>((assigned, lesson) => {
    const slug = pickLessonSlug({
      taken: [...taken, ...assigned.map((entry) => entry.slug)],
      title: lesson.title,
    });

    assigned.push({ lesson, slug });
    return assigned;
  }, []);
}

function findLesson<Row extends Pick<Lesson, "identityKey" | "language">>(
  rows: readonly Row[],
  { identityKey, language }: CreateLibraryLessonInput,
): Row | undefined {
  return rows.find((row) => row.identityKey === identityKey && row.language === language);
}

/**
 * Internal workflow bridge with the same trust requirements as `createLibraryLesson`; results
 * preserve input order. A lesson or slug another writer took first rolls the batch back,
 * and each missing lesson is then created on its own.
 */
export async function createHomeChapterLessons({
  contentOwner,
  homeChapterId,
  lessons,
  ownerId,
}: LessonHome & { lessons: readonly Omit<CreateLibraryLessonInput, keyof LessonHome>[] }): Promise<
  CreatedLesson[]
> {
  const inputs = lessons.map((lesson) => ({ ...lesson, contentOwner, homeChapterId, ownerId }));

  if (inputs.length === 0) {
    return [];
  }

  inputs.forEach((input) => assertIdentityKeyScope({ key: input.identityKey, ownerId }));

  const [access, taken, saved] = await Promise.all([
    getLessonAccess({ contentOwner, homeChapterId, ownerId }),
    listHomeSlugs(homeChapterId),
    db.query.lessons.findMany({
      ...LESSON_COLUMNS,
      where: { OR: inputs.map(({ identityKey, language }) => ({ identityKey, language })) },
    }),
  ]);

  const missing = inputs.filter((input) => !findLesson(saved, input));

  const batch =
    missing.length > 0
      ? await safeAsync(() => insertHomeLessons(assignSlugs({ lessons: missing, taken }), access))
      : null;

  if (batch?.error && !isUniqueConstraintError(batch.error)) {
    throw batch.error;
  }

  const inserted = batch?.data ?? [];

  return Promise.all(
    inputs.map(async (input) => {
      const found = findLesson(saved, input);

      if (found) {
        return { created: false, lesson: found };
      }

      const row = findLesson(inserted, input);
      return row ? { created: true, lesson: row } : createLibraryLesson(input);
    }),
  );
}
