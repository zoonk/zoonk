import "server-only";
import { prisma } from "@zoonk/db";
import { toSchoolSearch } from "./official-school";

const MOST = 6;
const SHORTEST = 3;
const LONGEST = 80;

export type FoundSchool = { id: string; name: string; place: string; town: string | null };

/** "Zephirine Holow": near enough for a person, below the likeness the index asks for by itself. */
function findNearSpelling(query: string): Promise<FoundSchool[]> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('pg_trgm.word_similarity_threshold', '0.45', true)`;

    return tx.$queryRaw<FoundSchool[]>`
      SELECT id, name, place, town FROM official_schools
      WHERE search_name %> ${query}
      ORDER BY search_name <->> ${query}, id LIMIT ${MOST}`;
  });
}

/**
 * Schools whose name and town hold every word typed, the ones that start with it first. With none, the
 * nearest spelling. Public facts from official lists, so it asks nobody who they are.
 */
export async function findOfficialSchools(typed: string): Promise<FoundSchool[]> {
  const query = toSchoolSearch(typed.slice(0, LONGEST)).trim();

  if (query.length < SHORTEST) {
    return [];
  }

  const words = query.split(" ").map((word) => `%${word}%`);

  const found = await prisma.$queryRaw<FoundSchool[]>`
    SELECT id, name, place, town FROM official_schools
    WHERE search_name LIKE ALL (${words}::text[])
    ORDER BY search_name LIKE ${`${query}%`} DESC, search_name LIKE ${`% ${query}%`} DESC,
      length(search_name), id
    LIMIT ${MOST}`;

  return found.length > 0 ? found : findNearSpelling(query);
}
