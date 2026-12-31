import "server-only";
import { db } from "@zoonk/db";
import { findPageLesson } from "../../lesson-drafts/_utils/find-page-lesson";

/**
 * The page's languages a published lesson isn't in yet. None for one of a series, whose other
 * lessons would be missing around it.
 */
export async function findOpenLanguages(place: {
  lessonId: string;
  organizationId: string;
}): Promise<string[]> {
  const lesson = await findPageLesson(place);

  if (!lesson?.draft || lesson.course.isSeries) {
    return [];
  }

  const { placeId } = lesson.course;

  const [site, versions] = await Promise.all([
    db.query.brandSites.findFirst({
      columns: { languages: true },
      where: { organizationId: place.organizationId },
    }),
    db.query.academyCourses.findMany({
      columns: { language: true },
      where: {
        OR: [{ courseId: placeId }, { originalId: placeId }],
        course: { archivedAt: { isNull: true } },
      },
    }),
  ]);

  const taken = new Set([lesson.draft.language, ...versions.map(({ language }) => language)]);
  return (site?.languages ?? []).filter((language) => !taken.has(language));
}
