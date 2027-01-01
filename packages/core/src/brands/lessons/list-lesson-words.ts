import "server-only";
import { db } from "@zoonk/db";
import { toSearchWords } from "@zoonk/utils/search-words";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { readScreenTexts } from "../changes/_utils/screen-lines";
import { listCourseLessons } from "./company-course";
import { listCompanyCourses } from "./company-courses";
import { type LessonWords } from "./lesson-words-contract";

/**
 * What each lesson of a page says. A page never waits for it: a long one is far more to read than
 * its titles, so a device asks once someone searches.
 */
export async function listLessonWords(page: {
  language: string;
  organizationId: string;
}): Promise<LessonWords[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(page.organizationId));

  const courses = await listCompanyCourses(page);
  const ids = courses.flatMap((course) => listCourseLessons(course).map(({ id }) => id));

  const steps = await db.query.steps.findMany({
    columns: { content: true, lessonId: true },
    orderBy: { position: "asc" },
    where: { ...CURRENT_STEPS, lessonId: { in: ids } },
  });

  const said = Map.groupBy(steps, ({ lessonId }) => lessonId);

  return ids.map((id) => ({
    id,
    words: [
      ...new Set(
        (said.get(id) ?? []).flatMap(({ content }) =>
          readScreenTexts(content).flatMap((text) => toSearchWords(text)),
        ),
      ),
    ].join(" "),
  }));
}
