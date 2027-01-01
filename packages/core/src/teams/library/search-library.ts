import { foundRow } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { searchByWords } from "@zoonk/utils/word-search";
import { z } from "zod";
import { searchCatalog } from "../../catalog/search-catalog";
import { defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { wayTaughtSchema } from "../required/_utils/way-taught";
import {
  type LibraryChapter,
  findChaptersAbout,
  loadLibraryChapters,
  measureLibraryCourses,
} from "../trainings/find-library-chapters";
import { findLawCourses } from "./find-law-courses";

const MAX_WORDS = 200;
const MAX_FOUND = 8;
const MAX_LAWS = 4;

const courseSchema = z.object({
  /** The one what was typed is about, which is what to give. Null when it's the whole course. */
  chapter: z.object({ lessons: z.int().positive(), title: z.string() }).nullable(),
  /** Where the course's page is. */
  chapterId: uuidSchema(),
  chapters: z.int().positive(),
  id: uuidSchema(),
  lessons: z.int().positive(),
  title: z.string(),
});

const lawSchema = z.object({
  cardId: z.string(),
  /** Null where we have no course to give. */
  lessons: z.int().positive().nullable(),
  taught: wayTaughtSchema,
  title: z.string(),
  /** Null until it's on the company's list. */
  trainingId: uuidSchema().nullable(),
});

/** The first of each, since whoever finds a course can give any part of it. */
function onePerCourse(chapters: readonly LibraryChapter[]): LibraryChapter[] {
  return chapters.filter(
    ({ course }, index) =>
      chapters.findIndex((chapter) => chapter.course.id === course.id) === index,
  );
}

/**
 * The courses on laws, and zoonk.com's: first what its own search finds, then those with a chapter that has every word
 * typed. Nothing is written or paid for by looking.
 */
export const searchLibrary = defineTeamsRead({
  input: z.strictObject({ words: z.string().trim().min(1).max(MAX_WORDS) }),
  name: "searchLibrary",
  needs: "writes",
  output: z.object({ courses: z.array(courseSchema), laws: z.array(lawSchema) }),
  reach: "company",
  run: async ({ actor, db }, { words }) => {
    const { languages } = foundRow(
      await db.query.teamsCompanies.findFirst({ columns: { languages: true } }),
    );

    const language = languages[0] ?? DEFAULT_LOCALE;

    const [listed, alike, laws] = await Promise.all([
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
      findChaptersAbout({ language, words }),
      findLawCourses(db, { mayAdd: holdsNeed(actor, "runs"), words }),
    ]);

    const named = new Set(listed.named.map(({ course }) => course.id));

    const isWhole = (course: LibraryChapter["course"]) =>
      named.has(course.id) ||
      searchByWords([course], { search: words, toText: ({ title }) => title }).length > 0;

    const found = onePerCourse([...listed.named, ...listed.inside, ...alike]).slice(0, MAX_FOUND);

    const sizes = await measureLibraryCourses(found.map(({ course }) => course.id));

    const courses = found.flatMap(({ course, id: chapterId, lessons, title }) => {
      const size = sizes.get(course.id);
      const chapter = isWhole(course) ? null : { lessons: lessons.length, title };
      return size ? [{ ...course, ...size, chapter, chapterId }] : [];
    });

    return { courses, laws: laws.slice(0, MAX_LAWS) };
  },
  tool: true,
});
