import "server-only";
import {
  type CourseLevel,
  type Lesson,
  type LessonUncheckedCreateInput,
  isPrismaUniqueConstraintError,
  prisma,
} from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { assertIdentityKeyScope } from "@zoonk/utils/identity-key";
import { normalizeString, pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import {
  CHAPTER_ORGANIZATION_SELECT,
  type ContentOwner,
  LIBRARY_OWNER,
  getContentOrganizationId,
  getContentOwner,
} from "../_utils/content-organization";
import {
  type LibraryProvenance,
  createOrFindByIdentity,
  toLibraryAccess,
  toProvenanceData,
} from "../_utils/library-rows";
import { assertHomeVisibility } from "../_utils/placement-visibility";
import { lockPlanSourceWrite, writePlanInputs } from "../_utils/plan-input-write";

export type NewLessonDetails = Partial<
  Pick<LessonUncheckedCreateInput, "canDo" | "spec" | "specRunId" | "specStatus">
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

const lessonOmit = { spec: true, summary: true } as const;

type CreatedLesson = { created: boolean; lesson: Omit<Lesson, keyof typeof lessonOmit> };

async function findLessonByIdentity({
  identityKey,
  language,
}: Pick<CreateLibraryLessonInput, "identityKey" | "language">) {
  return prisma.lesson.findUnique({
    omit: lessonOmit,
    where: { languageIdentity: { identityKey, language } },
  });
}

async function getLessonAccess({
  contentOwner = LIBRARY_OWNER,
  homeChapterId,
  ownerId,
}: LessonHome) {
  if (!homeChapterId) {
    return toLibraryAccess({ contentOwner, ownerId });
  }

  const chapter = await prisma.chapter.findUniqueOrThrow({
    select: { ...CHAPTER_ORGANIZATION_SELECT, ownerId: true, visibility: true },
    where: { id: homeChapterId },
  });

  const home = { ...chapter, organizationId: getContentOrganizationId(chapter) };
  const access = toLibraryAccess({ contentOwner: getContentOwner(chapter), ownerId });
  assertHomeVisibility({ child: access, home });

  return access;
}

type LessonAccess = Awaited<ReturnType<typeof getLessonAccess>>;
type NewLesson = { access: LessonAccess; input: CreateLibraryLessonInput; slug: string };

async function listHomeSlugs(homeChapterId: string | null): Promise<string[]> {
  if (!homeChapterId) {
    return [];
  }

  const lessons = await prisma.lesson.findMany({
    select: { slug: true },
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
  return writePlanInputs(async (tx) => {
    await lockPlanSourceWrite(tx, { skillIds: input.skillIds });

    return tx.lesson.create({
      data: {
        ...toLessonRow({ access, input, slug }),
        skills: { create: toLessonSkills(input.skillIds) },
      },
      omit: lessonOmit,
    });
  });
}

async function insertHomeLessons(
  assigned: readonly { lesson: CreateLibraryLessonInput; slug: string }[],
  access: LessonAccess,
) {
  return writePlanInputs(async (tx) => {
    await lockPlanSourceWrite(tx, { skillIds: assigned.flatMap(({ lesson }) => lesson.skillIds) });

    const rows = await tx.lesson.createManyAndReturn({
      data: assigned.map(({ lesson, slug }) => toLessonRow({ access, input: lesson, slug })),
      omit: lessonOmit,
    });

    const skillIdsBySlug = new Map(assigned.map(({ lesson, slug }) => [slug, lesson.skillIds]));

    await tx.lessonSkill.createMany({
      data: rows.flatMap((row) =>
        toLessonSkills(skillIdsBySlug.get(row.slug) ?? []).map((tag) => ({
          ...tag,
          lessonId: row.id,
        })),
      ),
    });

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
 * preserve input order. A lesson or slug another writer took first rolls the batch back with its
 * plan marks, and each missing lesson is then created on its own.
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
    prisma.lesson.findMany({
      omit: lessonOmit,
      where: { OR: inputs.map(({ identityKey, language }) => ({ identityKey, language })) },
    }),
  ]);

  const missing = inputs.filter((input) => !findLesson(saved, input));

  const batch =
    missing.length > 0
      ? await safeAsync(() => insertHomeLessons(assignSlugs({ lessons: missing, taken }), access))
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
