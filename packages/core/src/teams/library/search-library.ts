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
/** A few to pick from. Whoever wants another subject types it. */
const MAX_FOUND = 8;

const foundSchema = z.object({
  course: z.object({ id: uuidSchema(), title: z.string() }),
  id: uuidSchema(),
  lessons: z.int().positive(),
  title: z.string(),
});

/** One of each, where it first shows. */
function dropRepeats(chapters: readonly LibraryChapter[]): LibraryChapter[] {
  return chapters.filter(
    ({ id }, index) => chapters.findIndex((chapter) => chapter.id === id) === index,
  );
}

/**
 * What zoonk.com has on a subject, a chapter at a time: first what its own search finds, then the chapters that share
 * the most words with what was typed. Nothing is written or paid for by looking.
 */
export const searchLibrary = defineTeamsRead({
  input: z.strictObject({ words: z.string().trim().min(1).max(MAX_WORDS) }),
  name: "searchLibrary",
  needs: "writes",
  output: z.array(foundSchema),
  reach: "company",
  run: async ({ db }, { words }) => {
    const { languages } = await db.teamsCompany.findFirstOrThrow({ select: { languages: true } });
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
