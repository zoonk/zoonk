import "server-only";
import { getExamPage } from "../exams/page/get-exam-page";
import { getCourseQuickTestMinutes } from "../goals/course-quick-test";
import { findInstrumentChoice } from "../goals/match-instrument";
import { inSessionReadingScript } from "../language/reading-script/_utils/learner-script";
import { listCourseLevels } from "../library/courses/course-levels";
import { getLibraryCourse } from "../library/courses/get-library-course";
import { getCourseById } from "./get-course-by-id";
import { findKeptExamPage } from "./kept-exam-page";
import { listPublishedCourseEditions } from "./list-published-course-editions";

export async function getCourseDetail({ courseId }: { courseId: string }) {
  const [course, outline] = await Promise.all([
    getCourseById({ courseId }),
    getLibraryCourse({ courseId }),
  ]);

  if (!course) {
    return null;
  }

  const kept = await findKeptExamPage(course);

  if (kept) {
    return getCourseDetail({ courseId: kept.id });
  }

  const contentCountry = outline?.contentCountry ?? null;
  const written = outline?.levels.map((band) => band.level) ?? [];

  const levels = listCourseLevels({ format: course.format, written }).map((level) => ({
    level,
    written: written.includes(level),
  }));

  const [exam, editions] = await Promise.all([
    getExamPage(course),
    course.familyId ? listPublishedCourseEditions({ courseId }) : [],
  ]);

  return inSessionReadingScript(
    {
      ...course,
      contentCountry,
      editions,
      exam,
      instrument: findInstrumentChoice({ id: course.instrument, language: course.language }),
      levels,
      quickTestMinutes: getCourseQuickTestMinutes(course),
      release: outline?.release,
    },
    course.targetLanguage,
  );
}
