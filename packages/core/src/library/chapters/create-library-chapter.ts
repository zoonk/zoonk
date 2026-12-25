import "server-only";
import { type Chapter, type CourseLevel, db, foundRow, tables } from "@zoonk/db";
import { assertIdentityKeyScope } from "@zoonk/utils/identity-key";
import { normalizeString, pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import {
  COURSE_ORGANIZATION_SELECT,
  LIBRARY_OWNER,
  getCourseContentOwner,
} from "../_utils/content-organization";
import {
  type LibraryProvenance,
  createOrFindByIdentity,
  toLibraryAccess,
  toProvenanceData,
} from "../_utils/library-rows";
import { assertHomeVisibility } from "../_utils/placement-visibility";

export type CreateLibraryChapterInput = {
  identityKey: string;
  language: string;
  targetLanguage: string | null;
  level: CourseLevel;
  title: string;
  description: string;
  objectives: string[];
  homeCourseId: string | null;
  ownerId: string | null;
  provenance: LibraryProvenance;
};

async function findChapterByIdentity({
  identityKey,
  language,
}: Pick<CreateLibraryChapterInput, "identityKey" | "language">): Promise<Chapter | null> {
  return db.query.chapters
    .findFirst({ where: { identityKey, language } })
    .then((row) => row ?? null);
}

/** A chapter is whoever's its home course is. */
async function getChapterAccess({
  homeCourseId,
  ownerId,
}: Pick<CreateLibraryChapterInput, "homeCourseId" | "ownerId">) {
  if (!homeCourseId) {
    return toLibraryAccess({ contentOwner: LIBRARY_OWNER, ownerId });
  }

  const course = foundRow(
    await db.query.courses.findFirst({
      columns: { ...COURSE_ORGANIZATION_SELECT.columns, userId: true, visibility: true },
      where: { id: homeCourseId },
      with: { ...COURSE_ORGANIZATION_SELECT.with },
    }),
  );

  const contentOwner = getCourseContentOwner(course);
  const access = toLibraryAccess({ contentOwner, ownerId });

  assertHomeVisibility({
    child: access,
    home: {
      organizationId: contentOwner.organizationId,
      ownerId: course.userId,
      visibility: course.visibility,
    },
  });

  return access;
}

async function getAvailableChapterSlug(input: CreateLibraryChapterInput): Promise<string> {
  const taken = input.homeCourseId
    ? await db.query.chapters.findMany({
        columns: { slug: true },
        where: { homeCourseId: input.homeCourseId },
      })
    : [];

  return pickAvailableSlug({
    base: toSlug(input.title) || "chapter",
    taken: taken.map((chapter) => chapter.slug),
  });
}

async function insertChapter(
  input: CreateLibraryChapterInput,
  access: Awaited<ReturnType<typeof getChapterAccess>>,
): Promise<Chapter> {
  return db
    .insert(tables.chapters)
    .values({
      description: input.description,
      homeCourseId: input.homeCourseId,
      identityKey: input.identityKey,
      language: input.language,
      level: input.level,
      normalizedTitle: normalizeString(input.title),
      objectives: input.objectives,
      slug: await getAvailableChapterSlug(input),
      targetLanguage: input.targetLanguage,
      title: input.title,
      ...access,
      ...toProvenanceData(input.provenance),
    })
    .returning()
    .then(foundRow);
}

/** Internal workflow bridge: derive the owner from the authenticated boundary; only `created: true` owns outline generation. */
export async function createLibraryChapter(
  input: CreateLibraryChapterInput,
): Promise<{ chapter: Chapter; created: boolean }> {
  assertIdentityKeyScope({ key: input.identityKey, ownerId: input.ownerId });
  const access = await getChapterAccess(input);

  const { created, row } = await createOrFindByIdentity({
    create: () => insertChapter(input, access),
    findExisting: () => findChapterByIdentity(input),
  });

  return { chapter: row, created };
}
