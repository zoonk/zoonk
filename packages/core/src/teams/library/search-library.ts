import { foundRow } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { searchCatalog } from "../../catalog/search-catalog";
import { defineTeamsRead } from "../access/define-teams-capability";
import {
  type LibraryChapter,
  findLibraryChapters,
  loadLibraryChapters,
  measureLibraryCourses,
} from "../trainings/find-library-chapters";

const MAX_WORDS = 200;
const MAX_FOUND = 8;

const foundSchema = z.object({
  /** The one what was typed is about. Null when it's the whole course. */
  chapter: z.string().nullable(),
  /** Where the course's page is. */
  chapterId: uuidSchema(),
  chapters: z.int().positive(),
  id: uuidSchema(),
  lessons: z.int().positive(),
  title: z.string(),
});

/** The first of each, since whoever finds a course can give any part of it. */
function onePerCourse(chapters: readonly LibraryChapter[]): LibraryChapter[] {
  return chapters.filter(
    ({ course }, index) =>
      chapters.findIndex((chapter) => chapter.course.id === course.id) === index,
  );
}

/**
 * First what zoonk.com's own search finds, then the courses with the chapters that share the most words with
 * what was typed.
 * Nothing is written or paid for by looking.
 */
export const searchLibrary = defineTeamsRead({
  input: z.strictObject({ words: z.string().trim().min(1).max(MAX_WORDS) }),
  name: "searchLibrary",
  needs: "writes",
  output: z.array(foundSchema),
  reach: "company",
  run: async ({ db }, { words }) => {
    const { languages } = foundRow(
      await db.query.teamsCompanies.findFirst({ columns: { languages: true } }),
    );

    const language = languages[0] ?? DEFAULT_LOCALE;

    const [listed, alike] = await Promise.all([
      searchCatalog({ language, query: words }).then(async ({ chapters, courses }) => {
        const courseIds = courses.map(({ id }) => id);

        const [named, inside] = await Promise.all([
          loadLibraryChapters({ chapterIds: [], courseIds, language }),
          loadLibraryChapters({
            chapterIds: chapters.map(({ id }) => id),
            courseIds: [],
            language,
          }),
        ]);

        return { inside, named };
      }),
      findLibraryChapters({ language, words }),
    ]);

    const named = new Set(listed.named.map(({ course }) => course.id));

    const found = onePerCourse([...listed.named, ...listed.inside, ...alike]).slice(0, MAX_FOUND);

    const sizes = await measureLibraryCourses(found.map(({ course }) => course.id));

    return found.flatMap(({ course, id: chapterId, title }) => {
      const size = sizes.get(course.id);

      return size
        ? [{ ...course, ...size, chapter: named.has(course.id) ? null : title, chapterId }]
        : [];
    });
  },
  tool: true,
});
