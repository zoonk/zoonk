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
} from "../trainings/find-library-chapters";

const MAX_WORDS = 200;
const MAX_FOUND = 8;

const foundSchema = z.object({
  course: z.object({ id: uuidSchema(), title: z.string() }),
  id: uuidSchema(),
  lessons: z.int().positive(),
  title: z.string(),
});

function dropRepeats(chapters: readonly LibraryChapter[]): LibraryChapter[] {
  return chapters.filter(
    ({ id }, index) => chapters.findIndex((chapter) => chapter.id === id) === index,
  );
}

/**
 * First what zoonk.com's own search finds, then the chapters that share the most words with what was typed.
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
      searchCatalog({ language, query: words }).then(({ chapters, courses }) =>
        loadLibraryChapters({
          chapterIds: chapters.map(({ id }) => id),
          courseIds: courses.map(({ id }) => id),
          language,
        }),
      ),
      findLibraryChapters({ language, words }),
    ]);

    return dropRepeats([...listed, ...alike])
      .slice(0, MAX_FOUND)
      .map(({ lessons, ...chapter }) => ({ ...chapter, lessons: lessons.length }));
  },
  tool: true,
});
