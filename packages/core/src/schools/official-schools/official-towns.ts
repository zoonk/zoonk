import "server-only";
import { db, sql } from "@zoonk/db";
import { cacheLife } from "next/cache";
import { toSchoolSearch } from "./official-school";

const COUNTRY_LETTERS = 2;

/** Public ones, which a town's office runs. A list that doesn't say has them all. */
export type OfficialTown = { count: number; name: string };

export const toCountry = (place: string) => place.slice(0, COUNTRY_LETTERS);

/** Every town of a country's official list, by name. Empty for a country whose list we don't have. */
export async function listOfficialTowns(country: string): Promise<OfficialTown[]> {
  "use cache";
  cacheLife("days");

  return db
    .execute<OfficialTown>(sql`
    SELECT town AS name, count(*)::int AS count FROM official_schools
    WHERE place LIKE ${`${country}%`} AND town IS NOT NULL AND is_public IS NOT FALSE
    GROUP BY town ORDER BY town`)
    .then(({ rows }) => rows);
}

/** "Serra Clara" of "Serra Clara, SC". */
const toOwnName = (town: string) => toSchoolSearch(town.split(",")[0] ?? "");

const MOST_TOWNS = 5;

/** The towns that go by what's typed, the ones that start with it first. */
export function matchTowns(towns: readonly OfficialTown[], typed: string): OfficialTown[] {
  const query = toSchoolSearch(typed).trim();
  const words = query.split(" ");

  return towns
    .filter(({ name }) => {
      const text = toSchoolSearch(name);
      return words.every((word) => text.includes(word));
    })
    .toSorted(
      (a, b) =>
        Number(toSchoolSearch(b.name).startsWith(query)) -
          Number(toSchoolSearch(a.name).startsWith(query)) || b.count - a.count,
    )
    .slice(0, MOST_TOWNS);
}

/**
 * The towns an office's own name says: "Alder Creek schools" is Alder Creek's. The longest name in it wins, and two
 * towns of one name are both answered, for somebody to pick.
 */
export function guessTowns(towns: readonly OfficialTown[], officeName: string): OfficialTown[] {
  const office = ` ${toSchoolSearch(officeName).trim()} `;

  const named = towns.filter(({ name }) => {
    const own = toOwnName(name).trim();
    return own !== "" && office.includes(` ${own} `);
  });

  const longest = Math.max(0, ...named.map(({ name }) => toOwnName(name).length));
  return named.filter(({ name }) => toOwnName(name).length === longest).slice(0, MOST_TOWNS);
}
