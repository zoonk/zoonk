import { type Filter, asc, eq, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay, keepYearNow, openOn } from "../access/school-day";
import { digestSecret } from "../access/seal";
import { NAME_PARTS } from "../day/shown-name";
import { toNumberKey } from "../imports/compare-people";
import { toSchoolSearch } from "../official-schools/official-school";
import { toShownName } from "../people/list-people";
import { liveRole } from "../roles/role-rules";
import { toWords } from "./words";

export const MAX_TYPED = 200;

const MOST_FOUND = 6;
const MOST_WORDS = 12;
/** Enough of a common name to find the one a sentence says more of. */
const MOST_NAMED = 200;
/** Shorter ones are "do" and "of" far more often than somebody's name. */
const SHORTEST_NAME = 3;

const NAMES = { columns: { ...NAME_PARTS.columns, id: true } } as const;

const foundPersonSchema = z.object({
  /** Whose parent they are here. */
  children: z.array(z.string()),
  /** Where a student is now, their main class first. */
  classes: z.array(z.object({ id: z.string(), name: z.string() })),
  /** The adult whose name was typed, when it isn't this student's own. */
  family: z.string().nullable(),
  /** They studied here and don't anymore. */
  hasLeft: z.boolean(),
  id: z.string(),
  isStudent: z.boolean(),
  name: z.string(),
  /** Which of the typed words are in their name. Empty when all of it found them. */
  named: z.array(z.string()),
  roles: z.array(z.string()),
});

export type FoundPerson = z.output<typeof foundPersonSchema>;

// What's typed was cut to letters, numbers and spaces, so none of it is a wildcard.
const startsName = (word: string) => ({
  OR: [{ searchName: { like: `${word}%` } }, { searchName: { like: `% ${word}%` } }],
});

const isInName = (word: string) => ({
  OR: [
    { searchName: word },
    { searchName: { like: `${word} %` } },
    { searchName: { like: `% ${word}` } },
    { searchName: { like: `% ${word} %` } },
  ],
});

/** Whose name has every word. Nobody when there are none. */
const inside = (words: readonly string[]): Filter<"schoolPeople"> =>
  words.length > 0
    ? { AND: words.map((word) => ({ searchName: { like: `%${word}%` } })) }
    : { id: { in: [] } };

/**
 * People by what somebody types, the likeliest first: whose name starts with it, who has it at the start of
 * any name, then anywhere, in their family's or as an official number. When it's nobody's name, those a
 * sentence names ("write to Ava Moss's family").
 */
export const findPeople = defineSchoolList({
  area: "people",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema(), typed: z.string().trim().min(1).max(MAX_TYPED) }),
  isOnPhone: true,
  name: "findPeople",
  output: z.object({ people: z.array(foundPersonSchema) }),
  run: async ({ now, reach, schools }, { typed }) => {
    const words = toSchoolSearch(typed).split(" ").filter(Boolean).slice(0, MOST_WORDS);
    const [first] = words;

    const find = ({ limit, where }: { limit: number; where: Filter<"schoolPeople"> }) =>
      reach.schoolPeople.findMany({
        columns: { ...NAMES.columns, searchName: true },
        extras: {
          isStudent: ({ id }) =>
            sql<boolean>`EXISTS (SELECT FROM ${tables.enrollments} WHERE ${eq(tables.enrollments.personId, id)})`,
        },
        limit,
        orderBy: (row) => [asc(row.searchName), asc(row.id)],
        where: { AND: [where, { mergedIntoId: { isNull: true } }] },
        with: {
          adults: {
            columns: {},
            limit: 1,
            orderBy: { id: "asc" },
            where: { adult: inside(words) },
            with: { adult: NAMES },
          },
          enrollments: {
            columns: { endsOn: true, kind: true, startsOn: true },
            orderBy: { kind: "asc" },
            where: openOn({ now, schools }),
            with: { schoolClass: { columns: { id: true, name: true, yearId: true } } },
          },
          roles: { columns: { role: true }, where: liveRole(now) },
        },
      });

    type Row = Awaited<ReturnType<typeof find>>[number];

    const passes = first
      ? [
          {
            AND: [
              { searchName: { like: `${first}%` } },
              ...words.slice(1).map((word) => startsName(word)),
            ],
          },
          { AND: words.map((word) => startsName(word)) },
          { OR: [inside(words), { adults: { adult: inside(words) } }] },
        ]
      : [];

    const byName = await [
      ...passes,
      { officialNumberDigest: digestSecret(toNumberKey(typed)) },
    ].reduce<Promise<Row[]>>(async (earlier, where) => {
      const found = await earlier;
      const limit = MOST_FOUND - found.length;

      return limit > 0
        ? [
            ...found,
            ...(await find({
              limit,
              where: { AND: [where, { id: { notIn: found.map(({ id }) => id) } }] },
            })),
          ]
        : found;
    }, Promise.resolve([]));

    const said = [...new Set(toWords(typed))]
      .filter((word) => word.length >= SHORTEST_NAME)
      .slice(0, MOST_WORDS);

    const listNamed = ({ searchName }: Row) => {
      const own = new Set(searchName.split(" "));
      return said.filter((word) => own.has(word));
    };

    const named =
      byName.length === 0 && words.length > 1 && said.length > 0
        ? await find({ limit: MOST_NAMED, where: { OR: said.map((word) => isInName(word)) } })
        : [];

    const most = Math.max(0, ...named.map((row) => listNamed(row).length));

    const found =
      byName.length > 0
        ? byName.map((row) => ({ named: [] as string[], row }))
        : named
            .map((row) => ({ named: listNamed(row), row }))
            .filter((one) => one.named.length === most)
            .slice(0, MOST_FOUND);

    // Only the children this person may open themselves: a teacher has some of an adult's, and not all.
    const guardians = await reach.guardians.findMany({
      columns: { adultId: true },
      where: { adultId: { in: found.map(({ row }) => row.id) } },
      with: { child: NAMES },
    });

    const [{ timeZone } = { timeZone: "UTC" }] = schools;
    const day = getSchoolDay({ now, timeZone });

    const people = found.map(({ named: own, row }): FoundPerson => {
      const { adults, enrollments, isStudent, roles } = row;
      const isByFamily = !words.every((word) => row.searchName.includes(word));
      const [adult] = byName.length > 0 && isByFamily ? adults : [];

      return {
        children: guardians
          .filter(({ adultId }) => adultId === row.id)
          .map(({ child }) => toShownName(child)),
        classes: keepYearNow(enrollments, day).map(({ schoolClass }) => schoolClass),
        family: adult ? toShownName(adult.adult) : null,
        hasLeft: isStudent && enrollments.length === 0,
        id: row.id,
        isStudent,
        name: toShownName(row),
        named: own,
        roles: [...new Set(roles.map(({ role }) => role))],
      };
    });

    return { people: people.toSorted((a, b) => Number(a.hasLeft) - Number(b.hasLeft)) };
  },
});
