import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type Course, type CourseFormat, db, foundRow, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { getLanguageName } from "@zoonk/utils/languages";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../_utils/available-course-slug";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { getContentCountryScope } from "../content-country";
import { findCourseByTitle, getCourseIdentitySearch } from "../identity/kinds/course-identity";
import { resolveLibraryIdentity } from "../identity/resolve-library-identity";
import { writeSearchTerms } from "../identity/write-search-terms";
import { type CurriculumAnalytics, type CurriculumScope } from "./curriculum-scope";
import { schoolLanguageId } from "./school-language-id";

type CourseScope = Pick<
  CurriculumScope,
  "audience" | "country" | "language" | "ownerId" | "readerStage" | "targetLanguage"
> &
  Partial<Pick<CurriculumScope, "generalGoal">>;

function toCourseRequest({
  format,
  scope,
  title,
}: {
  format: CourseFormat;
  scope: CourseScope;
  title: string;
}) {
  return {
    audience: scope.audience ?? null,
    country: getContentCountryScope(scope),
    format,
    goal: scope.generalGoal,
    kind: "course" as const,
    language: scope.language,
    ownerId: scope.ownerId,
    targetLanguage: scope.targetLanguage,
    title,
  };
}

/** Search terms and the identity decision run in separate durable steps. */
export async function writeGoalCourseSearchTerms({
  analytics,
  format,
  scope,
  serviceTier,
  title,
}: {
  analytics?: CurriculumAnalytics;
  format: CourseFormat;
  scope: CourseScope;
  serviceTier?: ServiceTier;
  title: string;
}): Promise<string[]> {
  const search = getCourseIdentitySearch(toCourseRequest({ format, scope, title }));

  if (scope.ownerId || (await search.findExact())) {
    return [];
  }

  const [terms = []] = await writeSearchTerms({
    analytics,
    serviceTier,
    subjects: [search.aiSubject],
  });

  return terms;
}

async function getCourseHome(ownerId: string | null) {
  if (ownerId) {
    return { homeId: ownerId, organizationId: null };
  }

  const organization = foundRow(
    await db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }),
  );

  return { homeId: organization.id, organizationId: organization.id };
}

/** An exam or school's course on a language is never listed on its own, not even before its page is written. */
async function findListedAs({
  format,
  provenance,
  scope: { language, ownerId, readerStage, targetLanguage },
}: {
  format: CourseFormat;
  provenance: LibraryProvenance;
  scope: CourseScope;
}): Promise<string | null> {
  if ((format !== "core" && !readerStage) || ownerId || !targetLanguage) {
    return null;
  }

  const { id } = await findOrCreateLanguageCourse({ language, provenance, targetLanguage });
  return id;
}

async function createCourse({
  format,
  provenance,
  scope,
  title,
}: {
  format: CourseFormat;
  provenance: LibraryProvenance;
  scope: CourseScope;
  title: string;
}): Promise<{ course: Course; created: boolean }> {
  const { homeId, organizationId } = await getCourseHome(scope.ownerId);
  const listedAsId = await findListedAs({ format, provenance, scope });

  return db.transaction(async (tx) => {
    await lockCourseHome({ homeId, transaction: tx });

    const existing = await findCourseByTitle({ ...scope, format, title }, tx);

    if (existing) {
      return { course: existing, created: false };
    }

    const course = foundRow(
      await tx
        .insert(tables.courses)
        .values({
          ...toProvenanceData(provenance),
          audience: scope.audience ?? null,
          country: getContentCountryScope(scope),
          format,
          id:
            format === "language" && !scope.ownerId && !scope.audience && scope.targetLanguage
              ? schoolLanguageId(
                  scope.language,
                  scope.targetLanguage,
                  scope.readerStage === "youngTeens" ? "youngTeens" : null,
                )
              : undefined,
          isPublished: false,
          language: scope.language,
          listedAsId,
          normalizedTitle: normalizeString(title),
          organizationId,
          outlineStatus: "pending",
          slug: await getAvailableCourseSlug(tx, {
            home: scope.ownerId ? { userId: homeId } : { organizationId: homeId },
            language: scope.language,
            title,
          }),
          stage: scope.readerStage,
          targetLanguage: scope.targetLanguage,
          title,
          userId: scope.ownerId,
          visibility: scope.ownerId ? "private" : "public",
        })
        .returning(),
    );

    return { course, created: true };
  });
}

/** The one shared course on a language, waiting for its first learner when nobody started it yet. */
export async function findOrCreateLanguageCourse({
  language,
  provenance,
  readerStage,
  targetLanguage,
}: {
  language: string;
  provenance: LibraryProvenance;
  readerStage?: "youngTeens";
  targetLanguage: string;
}): Promise<Course> {
  const { course } = await createCourse({
    format: "language",
    provenance,
    scope: { audience: null, country: null, language, ownerId: null, readerStage, targetLanguage },
    title: getLanguageName({ targetLanguage, userLanguage: language }),
  });

  return course;
}

/**
 * A new plan studies the course the catalog lists, never its twin. An exam's course on a language
 * is listed as the language's own, and the two never mix, so the exam keeps its own.
 */
async function toListedCourse(course: Course): Promise<Course> {
  if (!course.listedAsId) {
    return course;
  }

  const listed = foundRow(await db.query.courses.findFirst({ where: { id: course.listedAsId } }));

  const sharesPlans = (listed.format === "language") === (course.format === "language");

  return sharesPlans ? listed : course;
}

/** Internal workflow bridge: the owner must come from the goal the public boundary authorized. */
export async function findOrCreateGoalCourse({
  analytics,
  format,
  provenance,
  scope,
  searchTerms,
  title,
}: {
  analytics?: CurriculumAnalytics;
  format: CourseFormat;
  provenance: LibraryProvenance;
  scope: CourseScope;
  searchTerms?: readonly string[];
  title: string;
}): Promise<{ course: Course; created: boolean }> {
  const resolution = await resolveLibraryIdentity({
    analytics,
    request: toCourseRequest({ format, scope, title }),
    searchTerms,
  });

  if (resolution.kind === "existing") {
    const course = foundRow(await db.query.courses.findFirst({ where: { id: resolution.id } }));
    return { course: await toListedCourse(course), created: false };
  }

  return createCourse({ format, provenance, scope, title });
}
