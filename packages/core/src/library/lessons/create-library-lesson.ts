import "server-only";
import {
  type CourseLevel,
  type Lesson,
  type NewRow,
  and,
  isPrismaUniqueConstraintError,
  or,
  prisma,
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
import { LESSON_COLUMNS } from "./lesson-columns";

export type NewLessonDetails = Partial<
  Pick<NewRow<"Lesson">, "canDo" | "spec" | "specRunId" | "specStatus">
>;

export type CreateLibraryLessonInput = NewLessonDetails & {
  identityKey: string;
  language: string;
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

type CreatedLesson = { created: boolean; lesson: Omit<Lesson, "spec" | "summary"> };

async function findLessonByIdentity({
  identityKey,
  language,
}: Pick<CreateLibraryLessonInput, "identityKey" | "language">) {
  return prisma.orm.public.Lesson.where({ identityKey, language })
    .select(...LESSON_COLUMNS)
    .first();
}

async function getLessonAccess({
  contentOwner = LIBRARY_OWNER,
  homeChapterId,
  ownerId,
}: LessonHome) {
  if (!homeChapterId) {
    return toLibraryAccess({ contentOwner, ownerId });
  }

  const chapter = await prisma.orm.public.Chapter.where({ id: homeChapterId })
    .select("organizationId", "ownerId", "visibility")
    .firstOrThrow();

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

  const lessons = await prisma.orm.public.Lesson.where({ homeChapterId }).select("slug").all();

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
    targetLanguage: input.targetLanguage,
    title: input.title,
    ...access,
    ...toProvenanceData(input.provenance),
  };
}

function toLessonSkills(skillIds: readonly string[]) {
  return [...new Set(skillIds)].map((skillId) => ({ skillId }));
}

async function insertLessons(
  assigned: readonly { lesson: CreateLibraryLessonInput; slug: string }[],
  access: LessonAccess,
) {
  return prisma.transaction(async (tx) => {
    const rows = await tx.orm.public.Lesson.select(...LESSON_COLUMNS).createAll(
      assigned.map(({ lesson, slug }) => toLessonRow({ access, input: lesson, slug })),
    );

    const skillIdsBySlug = new Map(assigned.map(({ lesson, slug }) => [slug, lesson.skillIds]));

    await tx.orm.public.LessonSkill.createAndCount(
      rows.flatMap((row) =>
        toLessonSkills(skillIdsBySlug.get(row.slug) ?? []).map((tag) => ({
          ...tag,
          lessonId: row.id,
        })),
      ),
    );

    return rows;
  });
}

/** Internal workflow bridge: derive the owner from the authenticated public boundary. */
export async function createLibraryLesson(input: CreateLibraryLessonInput): Promise<CreatedLesson> {
  assertIdentityKeyScope({ key: input.identityKey, ownerId: input.ownerId });
  const access = await getLessonAccess(input);

  const { created, row } = await createOrFindByIdentity({
    create: async () => {
      const taken = await listHomeSlugs(input.homeChapterId);
      const slug = pickLessonSlug({ taken, title: input.title });
      const [lesson] = await insertLessons([{ lesson: input, slug }], access);

      if (!lesson) {
        throw new Error("The lesson wasn't created.");
      }

      return lesson;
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
    prisma.orm.public.Lesson.where((lesson) =>
      or(
        ...inputs.map(({ identityKey, language }) =>
          and(lesson.identityKey.eq(identityKey), lesson.language.eq(language)),
        ),
      ),
    )
      .select(...LESSON_COLUMNS)
      .all(),
  ]);

  const missing = inputs.filter((input) => !findLesson(saved, input));

  const batch =
    missing.length > 0
      ? await safeAsync(() => insertLessons(assignSlugs({ lessons: missing, taken }), access))
      : null;

  if (batch?.error && !isPrismaUniqueConstraintError(batch.error)) {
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
