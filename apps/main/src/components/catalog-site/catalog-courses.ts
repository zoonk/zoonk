import "server-only";
import {
  type CourseWithOrg,
  LIST_COURSES_LIMIT,
  listCoursesPage,
} from "@zoonk/core/courses/list-courses";
import { type Subject, getSubject } from "@zoonk/learn/_components/subject-label";
import { type CourseCategory } from "@zoonk/utils/categories";
import { normalizeForSearch } from "@zoonk/utils/string";
import { getInstrumentArt } from "./instrument-art";

/** What a course's poster draws, with the words search matches already folded. */
export type CourseCardData = {
  audience: "general" | "practitioner" | null;
  href: `/b/${string}/c/${string}`;
  id: string;
  imageUrl: string | null;
  instrumentArt: string | null;
  /** `listedTitles` are those of the courses the catalog lists as this one. */
  match: { line: string; listedTitles: string[]; title: string };
  subject: Subject;
  targetLanguage: string | null;
  title: string;
};

const PAGE_SIZE = 100;

/**
 * Every listed course of a language (or of one subject), in the catalog's order, a hundred at a time:
 * the list shows a few rows, but each course stays one plain link in the page for crawlers.
 */
async function listEveryCourse({
  category,
  language,
}: {
  category?: CourseCategory;
  language: string;
}): Promise<CourseWithOrg[]> {
  const courses: CourseWithOrg[] = [];
  let hasMore = true;

  while (hasMore) {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts where the last one ended.
    const page = await listCoursesPage({
      category,
      language,
      limit: Math.max(PAGE_SIZE, LIST_COURSES_LIMIT),
      offset: courses.length,
    });

    courses.push(...page.courses);
    hasMore = page.hasMore && page.courses.length > 0;
  }

  return courses;
}

export async function getCatalogCards({
  category,
  language,
}: {
  category?: CourseCategory;
  language: string;
}): Promise<CourseCardData[]> {
  const courses = await listEveryCourse({ category, language });

  return courses.map((course) => {
    const forProfessionals = course.audience === "practitioner";
    const marked = forProfessionals || course.audienceTwin;
    const audience = forProfessionals ? "practitioner" : "general";

    return {
      audience: marked ? audience : null,
      href: `/b/${course.organization.slug}/c/${course.slug}` as const,
      id: course.id,
      imageUrl: course.imageUrl,
      instrumentArt: getInstrumentArt(course),
      match: {
        line: normalizeForSearch(course.promise ?? course.description ?? ""),
        listedTitles: course.listsCourses.map(({ title }) => normalizeForSearch(title)),
        title: normalizeForSearch(course.title),
      },
      subject: getSubject(course.categories),
      targetLanguage: course.targetLanguage,
      title: course.title,
    };
  });
}
