import "server-only";
import { inSessionReadingScript } from "../language/reading-script/_utils/learner-script";
import { getCatalogCourse } from "./_utils/catalog-course";

/** Returns null unless the course is published publicly or belongs to the viewer. */
export async function listCatalogCourseChapters({ courseId }: { courseId: string }) {
  const catalog = await getCatalogCourse(courseId);

  if (!catalog) {
    return null;
  }

  return inSessionReadingScript(
    catalog.placements.map((placement) => ({ ...placement, courseId: catalog.course.id })),
    catalog.course.targetLanguage,
  );
}
