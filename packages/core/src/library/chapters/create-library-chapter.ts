import "server-only";
import { type Chapter, type CourseLevel, prisma } from "@zoonk/db";
import { assertIdentityKeyScope } from "@zoonk/utils/identity-key";
import { normalizeString, pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { LIBRARY_OWNER, getCourseContentOwner } from "../_utils/content-organization";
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
  return prisma.orm.public.Chapter.where({ identityKey, language }).first();
}

/** A chapter is whoever's its home course is. */
async function getChapterAccess({
  homeCourseId,
  ownerId,
}: Pick<CreateLibraryChapterInput, "homeCourseId" | "ownerId">) {
  if (!homeCourseId) {
    return toLibraryAccess({ contentOwner: LIBRARY_OWNER, ownerId });
  }

  const course = await prisma.orm.public.Course.where({ id: homeCourseId })
    .select("organizationId", "userId", "visibility")
    .include("organization", (organization) => organization.select("slug"))
    .firstOrThrow();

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
    ? await prisma.orm.public.Chapter.where({ homeCourseId: input.homeCourseId })
        .select("slug")
        .all()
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
  return prisma.orm.public.Chapter.create({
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
  });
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
