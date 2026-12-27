import "server-only";
import { db, sql } from "@zoonk/db";
import { toSchoolSearch } from "./official-school";

const MOST = 6;
const SHORTEST = 3;
const LONGEST = 80;

export type FoundSchool = { id: string; name: string; place: string; town: string | null };

/** Its own code, or one of its regions'. */
const isIn = (country: string) => sql`left(place, 2) = ${country}`;

/** "Zephirine Holow": near enough for a person, below the likeness the index asks for by itself. */
function findNearSpelling({
  country,
  query,
}: {
  country: string;
  query: string;
}): Promise<FoundSchool[]> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('pg_trgm.word_similarity_threshold', '0.5', true)`);

    return tx
      .execute<FoundSchool>(sql`
      SELECT id, name, place, town FROM official_schools
      WHERE search_name %> ${query} AND ${isIn(country)}
      ORDER BY search_name <->> ${query}, id LIMIT ${MOST}`)
      .then(({ rows }) => rows);
  });
}

/**
 * One country's schools whose name and town hold every word typed, the ones that start with it first. With none, the
 * nearest spelling. Public facts from official lists, so it asks nobody who they are.
 */
export async function findOfficialSchools({
  country,
  typed,
}: {
  country: string;
  typed: string;
}): Promise<FoundSchool[]> {
  const query = toSchoolSearch(typed.slice(0, LONGEST)).trim();

  if (query.length < SHORTEST) {
    return [];
  }

  const words = query.split(" ").map((word) => `%${word}%`);

  const found = (
    await db.execute<FoundSchool>(sql`
    SELECT id, name, place, town FROM official_schools
    WHERE search_name LIKE ALL (${sql.param(words)}::text[]) AND ${isIn(country)}
    ORDER BY search_name LIKE ${`${query}%`} DESC, search_name LIKE ${`% ${query}%`} DESC,
      length(search_name), id
    LIMIT ${MOST}`)
  ).rows;

  return found.length > 0 ? found : findNearSpelling({ country, query });
}
