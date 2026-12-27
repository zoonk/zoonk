import "server-only";
import { db, eq, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { toSchoolSearch } from "../official-schools/official-school";
import { seededId } from "./seeded-ids";
import { type SeededSchool } from "./write-school";

/** In the town's list, and nobody opened them. */
const NOT_HERE = [
  "Escola Campo Belo",
  "Escola Cruzeiro",
  "Escola Lagoa Funda",
  "Escola Santa Rita",
] as const;

const TOWN_IN_LIST = "Serra Clara, SC";
const FIRST_NUMBER = 43_000_000;

const toLineId = (name: string) => seededId("seed-official", TOWN_IN_LIST, name);

/** The town's lines of an official list, those of its own schools included, and the one it asked, two days ago. */
export async function seedTownList({
  asked,
  schools,
  town,
}: {
  asked: SeededSchool;
  schools: readonly SeededSchool[];
  town: SeededSchool;
}): Promise<void> {
  const opened = [...schools, asked];

  await db
    .insert(tables.officialSchools)
    .values(
      [...NOT_HERE, ...opened.map(({ name }) => name)].map((name, index) => ({
        authority: "Seed",
        id: toLineId(name),
        isPublic: true,
        name,
        number: String(FIRST_NUMBER + index),
        place: "BR-SC",
        searchName: toSchoolSearch(name, TOWN_IN_LIST),
        town: TOWN_IN_LIST,
      })),
    )
    .onConflictDoNothing();

  await Promise.all(
    opened.map(({ key, name }) =>
      db
        .update(tables.schools)
        .set({ officialSchoolId: toLineId(name), town: TOWN_IN_LIST })
        .where(eq(tables.schools.id, seededId(key, "school"))),
    ),
  );

  await db
    .insert(tables.schoolTownAsks)
    .values({
      askedAt: new Date(Date.now() - 2 * MS_PER_DAY),
      askedByName: town.staff[0]?.name.join(" ") ?? "",
      schoolId: seededId(asked.key, "school"),
      townId: seededId(town.key, "school"),
    })
    .onConflictDoNothing();
}
