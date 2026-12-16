import "server-only";
import { getCoursePathExample } from "../catalog/course-plan-example";
import { getCourseQuickTestMinutes } from "../goals/course-quick-test";
import { inSessionReadingScript } from "../language/reading-script/_utils/learner-script";
import { listCourseLevels } from "../library/courses/course-levels";
import { getLibraryCourse } from "../library/courses/get-library-course";
import { getCourseById } from "./get-course-by-id";
import { listPublishedCourseEditions } from "./list-published-course-editions";

export async function getCourseDetail({ courseId }: { courseId: string }) {
  const [course, outline] = await Promise.all([
    getCourseById({ courseId }),
    getLibraryCourse({ courseId }),
  ]);

  if (!course) {
    return null;
  }

  const contentCountry = outline?.contentCountry ?? null;
  const written = outline?.levels.map((band) => band.level) ?? [];

  const levels = listCourseLevels({ format: course.format, written }).map((level) => ({
    level,
    written: written.includes(level),
  }));

  const [examplePlan, editions] = await Promise.all([
    course.organization ? getCoursePathExample(course) : null,
    course.familyId ? listPublishedCourseEditions({ courseId }) : [],
  ]);

  return inSessionReadingScript(
    {
      ...course,
      contentCountry,
      editions,
      estimatedMinutes: outline?.stats.estimatedMinutes ?? 0,
      examplePlan,
      lessonCount: outline?.stats.lessonCount ?? 0,
      levels,
      quickTestMinutes: getCourseQuickTestMinutes(course),
      release: outline?.release,
    },
    course.targetLanguage,
  );
}
