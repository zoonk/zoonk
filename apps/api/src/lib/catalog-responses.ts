import { type searchBrandsAndProducts } from "@zoonk/core/brands/directory/list-brands";
import { type getCatalogChapter } from "@zoonk/core/catalog/chapter";
import { type listCatalogChapterLessons } from "@zoonk/core/catalog/chapter-lessons";
import { type listCatalogCourseChapters } from "@zoonk/core/catalog/course-chapters";
import { type searchCatalog } from "@zoonk/core/catalog/search-catalog";
import { parseCourseLandingPageContent } from "@zoonk/core/courses/course-landing-page";
import { type getCourseDetail } from "@zoonk/core/courses/get-course-detail";
import { type CourseWithOrg } from "@zoonk/core/courses/list-courses";
import { supportsCourseEditions } from "@zoonk/core/goals/resolve-course-start-language";
import { type getPublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { getLanguageFlagCode } from "@zoonk/utils/language-flags";
import { toApiImageUrl } from "./file-urls";

type CatalogSearch = Awaited<ReturnType<typeof searchCatalog>>;
type BrandSearch = Awaited<ReturnType<typeof searchBrandsAndProducts>>;
type CatalogChapter = NonNullable<Awaited<ReturnType<typeof getCatalogChapter>>>;
type CourseChapter = NonNullable<Awaited<ReturnType<typeof listCatalogCourseChapters>>>[number];
type ChapterLessons = NonNullable<Awaited<ReturnType<typeof listCatalogChapterLessons>>>;
type CourseResource = NonNullable<Awaited<ReturnType<typeof getCourseDetail>>>;
type PublicLesson = NonNullable<Awaited<ReturnType<typeof getPublicLibraryLesson>>>;

type ChapterFields = CatalogChapter["chapter"] | CourseChapter["chapter"];

/** Billing and auth-provider fields stay internal even when Core loaded the whole relation. */
function toCourseOrganization(organization: CourseWithOrg["organization"] | null) {
  if (!organization) {
    return null;
  }

  return {
    id: organization.id,
    logo: organization.logo && toApiImageUrl(organization.logo),
    name: organization.name,
    slug: organization.slug,
  };
}

function toCourseSummary(
  course: Pick<CourseWithOrg, "description" | "id" | "imageUrl" | "language" | "slug" | "title"> & {
    organization: CourseWithOrg["organization"] | null;
  },
) {
  return {
    description: course.description,
    id: course.id,
    imageUrl: course.imageUrl && toApiImageUrl(course.imageUrl),
    language: course.language,
    organization: toCourseOrganization(course.organization),
    slug: course.slug,
    title: course.title,
  };
}

function toLanguageFlag(targetLanguage: string | null) {
  return targetLanguage ? getLanguageFlagCode(targetLanguage) : null;
}

export function toCatalogCourse(course: CourseWithOrg) {
  return {
    ...toCourseSummary(course),
    audience: course.audience,
    audienceTwin: course.audienceTwin,
    languageFlag: toLanguageFlag(course.targetLanguage),
    promise: course.promise,
    subject: course.categories[0]?.category ?? null,
    targetLanguage: course.targetLanguage,
  };
}

export function toCourseResource(course: CourseResource) {
  return {
    audience: course.audience,
    categories: course.categories.map(({ category }) => category),
    contentCountry: course.contentCountry,
    description: course.description,
    editions: course.editions.map(({ id, language, title }) => ({ id, language, title })),
    exam: course.exam,
    examplePlan: null,
    format: course.format,
    generationId: course.outlineRunId,
    generationStatus: course.outlineStatus ?? "pending",
    id: course.id,
    imageUrl: course.imageUrl && toApiImageUrl(course.imageUrl),
    instrument: course.instrument,
    landingPage: parseCourseLandingPageContent(course.landingPage),
    language: course.language,
    languageFlag: toLanguageFlag(course.targetLanguage),
    levels: course.levels,
    listedAsId: course.listedAsId,
    organization: toCourseOrganization(course.organization),
    quickTestMinutes: course.quickTestMinutes,
    release: course.release,
    slug: course.slug,
    supportsEditions: supportsCourseEditions(course),
    targetLanguage: course.targetLanguage,
    title: course.title,
  };
}

function toChapterFields(chapter: ChapterFields) {
  return {
    description: chapter.description,
    generationId: chapter.outlineRunId,
    generationStatus: chapter.outlineStatus,
    id: chapter.id,
    language: chapter.language,
    objectives: chapter.objectives,
    slug: chapter.slug,
    title: chapter.title,
  };
}

export function toChapterResource({
  chapter,
  courseId,
  level,
  position,
}: Omit<CatalogChapter, "chapter"> & { chapter: ChapterFields }) {
  return { ...toChapterFields(chapter), courseId, level, position };
}

export function toCourseChapter(placement: CourseChapter) {
  const { lessons } = placement.chapter;

  return {
    ...toChapterResource(placement),
    lessonCount: lessons.length,
    lessons: lessons.map((lesson) => ({
      estimatedMinutes: lesson.estimatedMinutes,
      id: lesson.id,
      slug: lesson.slug,
      title: lesson.title,
    })),
  };
}

export function toChapterLessons({ chapterId, courseId, lessons }: ChapterLessons) {
  return lessons.map((lesson) => ({
    chapterId,
    courseId,
    description: lesson.description,
    estimatedMinutes: lesson.estimatedMinutes,
    generationId: lesson.contentRunId,
    generationStatus: lesson.contentStatus,
    id: lesson.id,
    language: lesson.language,
    position: lesson.position,
    slug: lesson.slug,
    title: lesson.title,
  }));
}

export function toCatalogSearchResponse(results: BrandSearch & CatalogSearch) {
  return {
    brands: results.brands.map(({ id, name, slug }) => ({ id, name, slug })),
    chapters: results.chapters.map((chapter) => ({
      courseId: chapter.courseId,
      courseSlug: chapter.courseSlug,
      courseTitle: chapter.courseTitle,
      description: chapter.description,
      id: chapter.id,
      language: chapter.language,
      organizationSlug: chapter.brandSlug,
      slug: chapter.slug,
      title: chapter.title,
    })),
    courses: results.courses.map((course) => ({
      description: course.description,
      id: course.id,
      imageUrl: course.imageUrl && toApiImageUrl(course.imageUrl),
      language: course.language,
      organizationSlug: course.brandSlug,
      slug: course.slug,
      targetLanguage: course.targetLanguage,
      title: course.title,
    })),
    products: results.products.map(({ brand, id, name, slug }) => ({
      brandName: brand.name,
      brandSlug: brand.slug,
      id,
      name,
      slug,
    })),
  };
}

export function toCatalogLesson(lesson: PublicLesson) {
  return {
    description: lesson.description,
    firstScreen: lesson.firstScreen,
    id: lesson.id,
    language: lesson.language,
    summary: lesson.summary,
    title: lesson.title,
  };
}
