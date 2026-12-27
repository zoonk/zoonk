import { type Filter, asc } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { toSchoolSearch } from "../official-schools/official-school";
import { MOST_SCHOOLS } from "./add-schools";
import { SHORTEST_SEARCH, loadTowns, readStates } from "./around-town";
import { LINE_STATES } from "./town-line";

const MAX_TEXT = 120;
const MOST_FOUND = 30;

const outputSchema = z.object({
  /** Whether we have this country's list at all. */
  hasList: z.boolean(),
  /** The town whose public schools these are. Null for what a search found. */
  inTown: z.string().nullable(),
  schools: z.array(
    z.object({
      id: z.string(),
      isPublic: z.boolean().nullable(),
      name: z.string(),
      state: z.enum(LINE_STATES),
      town: z.string().nullable(),
    }),
  ),
  /** Towns to pick from: what was typed, or the two of one name the office may be. */
  towns: z.array(z.object({ count: z.int(), name: z.string() })),
});

export type TownChoices = z.output<typeof outputSchema>;

/** Every word of it, in any order. */
function holds(text: string) {
  return toSchoolSearch(text)
    .trim()
    .split(" ")
    .map((word) => ({ searchName: { like: `%${word}%` } }));
}

function toWhere(input: { country: string; inTown: string | null; typed: string }) {
  const { country, inTown, typed } = input;
  const inCountry = { place: { like: `${country}%` } } satisfies Filter<"officialSchools">;

  return inTown
    ? ({
        ...inCountry,
        // The index finds the town's name among the words, and then it's this very town.
        AND: holds(inTown),
        NOT: { isPublic: false },
        town: inTown,
      } satisfies Filter<"officialSchools">)
    : ({ ...inCountry, AND: holds(typed) } satisfies Filter<"officialSchools">);
}

/**
 * The official schools a town could add: its own public ones at first, or what somebody looks for in its country.
 * Whether one is here already is what anybody who opens a school is told.
 */
export const findTownSchools = defineSchoolRead({
  area: "schools",
  complete: async (found, { schoolId }) => {
    const states = await readStates(
      schoolId,
      found.schools.map(({ id }) => id),
    );

    return {
      ...found,
      schools: found.schools.map((school) => ({
        ...school,
        state: states.get(school.id) ?? school.state,
      })),
    };
  },
  forChangers: true,
  input: z.strictObject({
    inTown: z.string().max(MAX_TEXT).nullable(),
    schoolId: uuidSchema(),
    typed: z.string().trim().max(MAX_TEXT),
  }),
  load: loadTowns,
  name: "findTownSchools",
  output: outputSchema,
  run: async ({ db, loaded: { country, hasList, inTown, towns } }, { typed }) => {
    const schools =
      inTown || typed.length >= SHORTEST_SEARCH
        ? await db.query.officialSchools.findMany({
            columns: { id: true, isPublic: true, name: true, town: true },
            limit: inTown ? MOST_SCHOOLS : MOST_FOUND,
            orderBy: (row) => [asc(row.name), asc(row.id)],
            where: toWhere({ country, inTown, typed }),
          })
        : [];

    return {
      hasList,
      inTown,
      schools: schools.map((school) => ({ ...school, state: "free" as const })),
      // The one that's open isn't offered again.
      towns: towns.filter(({ name }) => name !== inTown),
    };
  },
  target: ({ schoolId }) => ({ officeOf: schoolId }),
});
