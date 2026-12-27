import "server-only";
import { type ContentStage, db, sql } from "@zoonk/db";
import { LESSON_DOCUMENT } from "../identity/_utils/search-documents";
import {
  toIndexedMatchesSql,
  toTermMatchesSql,
  toTermQueries,
  toTextSearch,
  toTextSearchSql,
} from "../identity/_utils/text-search-sql";
import { INSTRUMENT_IDENTITY_PREFIX } from "../instruments/contract";
import { QUICK_LESSON_KEY_SQL_PATTERN } from "../quick-lessons/quick-lesson-identity";
import { SECOND_TAKE_IDENTITY_PATTERN } from "../second-takes/second-take-identity";
import { CURRENT_STEPS } from "./lesson-versions";

const MOST_FOUND = 8;
/** "The", "de" and "of" find every lesson there is. */
const SHORTEST_WORD = 4;

/** The topic's own names, then each word of them, so a lesson that says it another way is still looked at. */
function toTerms(names: readonly string[]): string[] {
  const words = names
    .flatMap((name) => name.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])
    .filter((word) => word.length >= SHORTEST_WORD);

  return [...names, ...words];
}

/**
 * Everyone's lessons that may teach a topic, for readers of one age, the likeliest first. Shared words are all it
 * knows, so somebody still has to judge them.
 */
export async function findTopicLessonIds({
  country,
  language,
  names,
  stage,
}: {
  /** Where the school is: a lesson on another country's law or history isn't for it. */
  country: string;
  language: string;
  names: readonly string[];
  stage: ContentStage | null;
}): Promise<string[]> {
  const search = toTextSearch({ language, terms: toTerms(names) });
  const whole = toTextSearch({ language, terms: names });

  if (!search || !whole) {
    return [];
  }

  const matches = toTermMatchesSql({
    language,
    queries: toTermQueries(search),
    select: (query) =>
      sql`SELECT l.id FROM ${toIndexedMatchesSql({ document: LESSON_DOCUMENT, query })}
        WHERE l.language = ${language}
          AND l.content_status = 'completed'
          AND l.set_aside_at IS NULL
          AND l.organization_id IS NULL
          AND l.owner_id IS NULL
          AND l.visibility = 'public'
          AND l.target_language IS NULL
          AND l.stage IS NOT DISTINCT FROM ${stage}::"ContentStage"
          AND l.identity_key !~ ${QUICK_LESSON_KEY_SQL_PATTERN}
          AND l.identity_key !~ ${SECOND_TAKE_IDENTITY_PATTERN}
          AND NOT starts_with(l.identity_key, ${INSTRUMENT_IDENTITY_PREFIX})
          AND NOT EXISTS (
            SELECT 1 FROM library_chapters ch JOIN courses home ON home.id = ch.home_course_id
            WHERE ch.id = l.home_chapter_id AND (home.audience IS NOT NULL
              OR home.country IS NOT NULL AND home.country <> ${country})
          )`,
  });

  const { rank } = toTextSearchSql({ document: LESSON_DOCUMENT, search });
  const { matches: hasName } = toTextSearchSql({ document: LESSON_DOCUMENT, search: whole });

  const { rows } = await db.execute<{ id: string }>(sql`
    SELECT l.id FROM library_lessons l
    WHERE l.id IN (SELECT id FROM (${matches}) found)
    ORDER BY ${hasName} DESC, ${rank} DESC, l.id
    LIMIT ${MOST_FOUND}`);

  return rows.map(({ id }) => id);
}

export type TopicLesson = { id: string; teaches: string; title: string };

/** The ones of these that open today, with what each teaches in one line. */
export async function listTopicLessons(ids: readonly string[]): Promise<TopicLesson[]> {
  const lessons = await db.query.lessons.findMany({
    columns: { canDo: true, description: true, id: true, title: true },
    where: {
      contentStatus: "completed",
      id: { in: [...ids] },
      setAsideAt: { isNull: true },
      steps: CURRENT_STEPS,
      visibility: "public",
    },
  });

  return lessons.map(({ canDo, description, id, title }) => ({
    id,
    teaches: canDo ?? description,
    title,
  }));
}
