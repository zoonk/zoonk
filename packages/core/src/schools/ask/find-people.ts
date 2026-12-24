import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { digestSecret } from "../access/seal";
import { toNumberKey } from "../imports/compare-people";
import { toSchoolSearch } from "../official-schools/official-school";
import { toShownName } from "../people/list-people";
import { toWords } from "./words";

export const MAX_TYPED = 200;

const MOST_FOUND = 6;
const MOST_WORDS = 12;
/** Enough of a common name to find the one a sentence says more of. */
const MOST_NAMED = 200;
/** Shorter ones are "do" and "of" far more often than somebody's name. */
const SHORTEST_NAME = 3;

const NAMES = { calledName: true, familyName: true, givenName: true, id: true } as const;

export const foundPersonSchema = z.object({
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

const startsName = (word: string) => ({
  OR: [{ searchName: { startsWith: word } }, { searchName: { contains: ` ${word}` } }],
});

const isInName = (word: string) => ({
  OR: [
    { searchName: word },
    { searchName: { startsWith: `${word} ` } },
    { searchName: { endsWith: ` ${word}` } },
    { searchName: { contains: ` ${word} ` } },
  ],
});

const inside = (words: readonly string[]) => ({
  AND: words.map((word) => ({ searchName: { contains: word } })),
});

/**
 * People by what somebody types, the likeliest first: whose name starts with it, who has it at the start of
 * any name, then anywhere, in their family's or as an official number. When it's nobody's name, those a
 * sentence names ("write to Ava Moss's family").
 */
export const findPeople = defineSchoolList({
  area: "people",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema(), typed: z.string().trim().min(1).max(MAX_TYPED) }),
  name: "findPeople",
  output: z.object({ people: z.array(foundPersonSchema) }),
  run: async ({ now, reach, schools }, { typed }) => {
    const [{ timeZone } = { timeZone: "UTC" }] = schools;
    const day = getSchoolDay({ now, timeZone });
    const words = toSchoolSearch(typed).split(" ").filter(Boolean).slice(0, MOST_WORDS);
    const [first] = words;

    const find = ({ take, where }: { take: number; where: Record<string, unknown> }) =>
      reach.schoolPerson.findMany({
        orderBy: [{ searchName: "asc" }, { id: "asc" }],
        select: {
          ...NAMES,
          adults: {
            select: { adult: { select: NAMES } },
            take: 1,
            where: { adult: inside(words) },
          },
          children: { select: { child: { select: NAMES } } },
          enrollments: {
            orderBy: { kind: "asc" },
            select: { endsOn: true, schoolClass: { select: { id: true, name: true } } },
          },
          roles: { select: { role: true }, where: { endsAt: null } },
          searchName: true,
        },
        take,
        where: { AND: [where, { mergedIntoId: null }] },
      });

    type Row = Awaited<ReturnType<typeof find>>[number];

    const passes = first
      ? [
          {
            AND: [
              { searchName: { startsWith: first } },
              ...words.slice(1).map((word) => startsName(word)),
            ],
          },
          { AND: words.map((word) => startsName(word)) },
          { OR: [inside(words), { adults: { some: { adult: inside(words) } } }] },
        ]
      : [];

    const byName = await [
      ...passes,
      { officialNumberDigest: digestSecret(toNumberKey(typed)) },
    ].reduce<Promise<Row[]>>(async (earlier, where) => {
      const found = await earlier;
      const take = MOST_FOUND - found.length;

      return take > 0
        ? [
            ...found,
            ...(await find({
              take,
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
        ? await find({ take: MOST_NAMED, where: { OR: said.map((word) => isInName(word)) } })
        : [];

    const most = Math.max(0, ...named.map((row) => listNamed(row).length));

    const found =
      byName.length > 0
        ? byName.map((row) => ({ named: [] as string[], row }))
        : named
            .map((row) => ({ named: listNamed(row), row }))
            .filter((one) => one.named.length === most)
            .slice(0, MOST_FOUND);

    const people = found.map(({ named: own, row }): FoundPerson => {
      const { adults, children, enrollments, roles } = row;
      const open = enrollments.filter(({ endsOn }) => endsOn === null || endsOn >= day);
      const isByFamily = !words.every((word) => row.searchName.includes(word));
      const [adult] = byName.length > 0 && isByFamily ? adults : [];

      return {
        children: children.map(({ child }) => toShownName(child)),
        classes: open.map(({ schoolClass }) => schoolClass),
        family: adult ? toShownName(adult.adult) : null,
        hasLeft: enrollments.length > 0 && open.length === 0,
        id: row.id,
        isStudent: enrollments.length > 0,
        name: toShownName(row),
        named: own,
        roles: [...new Set(roles.map(({ role }) => role))],
      };
    });

    return { people: people.toSorted((a, b) => Number(a.hasLeft) - Number(b.hasLeft)) };
  },
});
