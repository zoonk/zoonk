import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { digestSecret } from "../access/seal";
import { toNumberKey } from "../imports/compare-people";
import { NAME_PARTS } from "../keys/key-students";
import { toSchoolSearch } from "../official-schools/official-school";

const PAGE = 60;
const MAX_QUERY = 80;
const MAX_SKIP = 20_000;

const NAMES = { ...NAME_PARTS, id: true } as const;

type Named = { calledName: string | null; familyName: string | null; givenName: string };

export function toShownName({ calledName, familyName, givenName }: Named): string {
  const first = calledName ? `${givenName} (${calledName})` : givenName;
  return [first, familyName].filter(Boolean).join(" ");
}

const personSchema = z.object({
  /** A student's class, a parent's children, or what someone does here. */
  about: z.array(z.string()),
  /** A student's first adult. */
  family: z.string().nullable(),
  id: z.string(),
  name: z.string(),
  number: z.number().nullable(),
});

function hasWords(query: string) {
  return toSchoolSearch(query)
    .split(" ")
    .filter(Boolean)
    .map((word) => ({ searchName: { contains: word } }));
}

/** Every person who may be found by a name, their family's name or an official number. */
function matches(query: string) {
  if (!query) {
    return {};
  }

  const words = hasWords(query);

  return {
    OR: [
      ...(words.length > 0
        ? [{ AND: words }, { adults: { some: { adult: { AND: words } } } }]
        : []),
      { officialNumberDigest: digestSecret(toNumberKey(query)) },
    ],
  };
}

export const listPeople = defineSchoolList({
  area: "people",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({
    kind: z.enum(["families", "staff", "students"]),
    query: z.string().trim().max(MAX_QUERY).default(""),
    schoolId: uuidSchema(),
    skip: z.int().min(0).max(MAX_SKIP).default(0),
  }),
  name: "listPeople",
  output: z.object({
    counts: z.object({ families: z.number(), staff: z.number(), students: z.number() }),
    hasMore: z.boolean(),
    people: z.array(personSchema),
  }),
  run: async ({ now, reach, schools }, { kind, query, skip }) => {
    const [{ timeZone } = { timeZone: "UTC" }] = schools;

    // From the day they're put in a class, which for next year is before its first day.
    const enrolled = {
      OR: [{ endsOn: null }, { endsOn: { gte: getSchoolDay({ now, timeZone }) } }],
    };

    const found = { ...matches(query), mergedIntoId: null };

    // Who left is found by name, and isn't in the list.
    const students = { ...found, enrollments: { some: query ? {} : enrolled } };

    const staff = { ...found, roles: { some: { endsAt: null } } };
    const words = hasWords(query);

    const parents = { adult: { AND: words, mergedIntoId: null }, child: { mergedIntoId: null } };

    const families = await reach.guardian.groupBy({ by: ["adultId"], where: parents });

    const counts = {
      families: families.length,
      staff: await reach.schoolPerson.count({ where: staff }),
      students: await reach.schoolPerson.count({ where: students }),
    };

    const page = { skip, take: PAGE } as const;
    const hasMore = counts[kind] > skip + PAGE;

    if (kind === "families") {
      const adults = await reach.guardian.findMany({
        distinct: ["adultId"],
        orderBy: [{ adult: { searchName: "asc" } }, { adultId: "asc" }],
        select: { adult: { select: NAMES } },
        where: parents,
        ...page,
      });

      const links = await reach.guardian.findMany({
        select: { adultId: true, child: { select: NAMES } },
        where: { adultId: { in: adults.map(({ adult }) => adult.id) } },
      });

      return {
        counts,
        hasMore,
        people: adults.map(({ adult }) => ({
          about: links
            .filter(({ adultId }) => adultId === adult.id)
            .map(({ child }) => toShownName(child)),
          family: null,
          id: adult.id,
          name: toShownName(adult),
          number: null,
        })),
      };
    }

    const people = await reach.schoolPerson.findMany({
      orderBy: [{ searchName: "asc" }, { id: "asc" }],
      select: {
        ...NAMES,
        adults: { orderBy: { createdAt: "asc" }, select: { adult: { select: NAMES } }, take: 1 },
        enrollments: {
          orderBy: [{ kind: "asc" }, { startsOn: "asc" }],
          select: { number: true, schoolClass: { select: { name: true } } },
          where: enrolled,
        },
        roles: { select: { role: true }, where: { endsAt: null } },
      },
      where: kind === "staff" ? staff : students,
      ...page,
    });

    return {
      counts,
      hasMore,
      people: people.map(({ adults, enrollments, roles, ...person }) => ({
        about:
          kind === "staff"
            ? [...new Set(roles.map(({ role }) => role))]
            : enrollments.map(({ schoolClass }) => schoolClass.name),
        family: adults[0] ? toShownName(adults[0].adult) : null,
        id: person.id,
        name: toShownName(person),
        number: kind === "staff" ? null : (enrollments[0]?.number ?? null),
      })),
    };
  },
});
