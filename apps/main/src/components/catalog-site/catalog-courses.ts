import "server-only";
import { getCategoryNames } from "@/lib/categories/category";
import { getTotalDurationLabel } from "@/lib/public/public-labels";
import {
  type CourseWithOrg,
  LIST_COURSES_LIMIT,
  listCoursesPage,
} from "@zoonk/core/courses/list-courses";
import { type Subject, getSubject } from "@zoonk/learn/_components/subject-label";
import { type CourseCategory } from "@zoonk/utils/categories";
import { normalizeString } from "@zoonk/utils/string";
import { getExtracted } from "next-intl/server";

/** What a course's card draws, with the words search matches already folded. */
export type CourseCardData = {
  audience: "general" | "practitioner" | null;
  href: `/b/${string}/c/${string}`;
  id: string;
  imageUrl: string | null;
  line: string | null;
  match: { line: string; title: string };
  sizeLine: string | null;
  subject: Subject;
  /** Its subject's name, a word in the card's last row. */
  subjectName: string | null;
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
  const [t, names, courses] = await Promise.all([
    getExtracted(),
    getCategoryNames(),
    listEveryCourse({ category, language }),
  ]);

  return Promise.all(
    courses.map(async (course) => {
      const forProfessionals = course.audience === "practitioner";
      const marked = forProfessionals || course.audienceTwin;
      const audience = forProfessionals ? "practitioner" : "general";
      const line = course.promise ?? course.description;
      const subject = getSubject(course.categories);

      return {
        audience: marked ? audience : null,
        href: `/b/${course.organization.slug}/c/${course.slug}` as const,
        id: course.id,
        imageUrl: course.imageUrl,
        line,
        match: { line: normalizeString(line ?? ""), title: normalizeString(course.title) },
        sizeLine:
          course.lessonCount > 0
            ? t("{count, plural, one {# lesson} other {# lessons}} · {duration}", {
                count: course.lessonCount,
                duration: await getTotalDurationLabel(course.estimatedMinutes),
              })
            : null,
        subject,
        subjectName: names[subject] ?? null,
        targetLanguage: course.targetLanguage,
        title: course.title,
      };
    }),
  );
}
