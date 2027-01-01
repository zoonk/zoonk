import { type Filter, asc, eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { digestSecret } from "../access/seal";
import { NAME_PARTS } from "../day/shown-name";
import { toNumberKey } from "../imports/compare-people";
import { toSchoolSearch } from "../official-schools/official-school";
import { JOB_COLUMNS, jobSchema, nameJobs } from "../roles/jobs";
import { liveRole } from "../roles/role-rules";
import { findSchoolPlace } from "../schools/school-place";

const PAGE = 60;
const MAX_QUERY = 80;
const MAX_SKIP = 20_000;

const NAMES = { columns: { ...NAME_PARTS.columns, id: true } } as const;

type Named = { calledName: string | null; familyName: string | null; givenName: string };

export function toShownName({ calledName, familyName, givenName }: Named): string {
  const first = calledName ? `${givenName} (${calledName})` : givenName;
  return [first, familyName].filter(Boolean).join(" ");
}

const personSchema = z.object({
  /** A student's class, or a parent's children. */
  about: z.array(z.string()),
  /** A student's adults, the first one added first. */
  family: z.array(z.string()),
  /** Whether one of the staff has got in. */
  hasLogin: z.boolean(),
  id: z.string(),
  /** What one of the staff does here. */
  jobs: z.array(jobSchema),
  name: z.string(),
  number: z.number().nullable(),
});

/** Whose name has every word. No word is asked of anybody when nothing was typed. */
function hasWords(query: string): Filter<"schoolPeople"> {
  const words = toSchoolSearch(query)
    .split(" ")
    .filter(Boolean)
    .map((word) => ({ searchName: { like: `%${word}%` } }));

  return words.length > 0 ? { AND: words } : {};
}

/** Every person who may be found by a name, their family's name or an official number. */
function matches(query: string): Filter<"schoolPeople"> {
  if (!query) {
    return {};
  }

  const words = hasWords(query);

  return {
    OR: [
      ...(words.AND ? [words, { adults: { adult: words } }] : []),
      { officialNumberDigest: digestSecret(toNumberKey(query)) },
    ],
  };
}

export const listPeople = defineSchoolList({
  area: "people",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({
    /** Only this class's students, or the adults of its students. */
    classId: uuidSchema().optional(),
    kind: z.enum(["families", "staff", "students"]),
    query: z.string().trim().max(MAX_QUERY).default(""),
    schoolId: uuidSchema(),
    skip: z.int().min(0).max(MAX_SKIP).default(0),
  }),
  isOnPhone: true,
  name: "listPeople",
  output: z.object({
    counts: z.object({ families: z.number(), staff: z.number(), students: z.number() }),
    hasMore: z.boolean(),
    people: z.array(personSchema),
  }),
  run: async ({ now, reach, schools }, { classId, kind, query, skip }) => {
    const [{ timeZone } = { timeZone: "UTC" }] = schools;

    // From the day they're put in a class, which for next year is before its first day.
    const enrolled = {
      ...(classId && { classId }),
      OR: [{ endsOn: { isNull: true } }, { endsOn: { gte: getSchoolDay({ now, timeZone }) } }],
    } satisfies Filter<"enrollments">;

    const isOne = { mergedIntoId: { isNull: true } } as const;
    const found = { ...matches(query), ...isOne };

    // Who left is found by name, and isn't in the list.
    const students = { ...found, enrollments: query && !classId ? true : enrolled };

    const staff = { ...found, roles: liveRole(now) };

    const parents = {
      adult: { ...hasWords(query), ...isOne },
      child: { ...isOne, ...(classId && { enrollments: enrolled }) },
    };

    const { guardians, schoolPeople } = tables;
    const [school] = schools;

    // The order its classes' lists go by, so a name is where they'd look for it.
    const isByLastName = school !== undefined && findSchoolPlace(school).rollOrder === "last-name";

    const inOrder = (row: Pick<typeof schoolPeople, "familyName" | "id" | "searchName">) => [
      ...(isByLastName ? [asc(row.familyName)] : []),
      asc(row.searchName),
      asc(row.id),
    ];

    // The page itself, unless it's of families: the counts don't need it, so they share its trip.
    const [families, staffCount, studentCount, people] = await Promise.all([
      reach.guardians.select({ adultId: guardians.adultId }, parents).groupBy(guardians.adultId),
      reach.schoolPeople.count(staff),
      reach.schoolPeople.count(students),
      kind === "families"
        ? []
        : reach.schoolPeople.findMany({
            ...NAMES,
            limit: PAGE,
            offset: skip,
            orderBy: kind === "staff" ? (row) => [asc(row.searchName), asc(row.id)] : inOrder,
            where: kind === "staff" ? staff : students,
            with: {
              adults: { columns: {}, orderBy: { createdAt: "asc" }, with: { adult: NAMES } },
              enrollments: {
                columns: { number: true },
                orderBy: (row) => [asc(row.kind), asc(row.startsOn)],
                where: enrolled,
                with: { schoolClass: { columns: { name: true } } },
              },
              logins: { columns: { id: true }, limit: 1 },
              roles: { ...JOB_COLUMNS, where: liveRole(now) },
            },
          }),
    ]);

    const counts = { families: families.length, staff: staffCount, students: studentCount };
    const hasMore = counts[kind] > skip + PAGE;

    if (kind === "families") {
      const adults = await reach.guardians
        .select(
          {
            calledName: schoolPeople.calledName,
            familyName: schoolPeople.familyName,
            givenName: schoolPeople.givenName,
            id: schoolPeople.id,
          },
          parents,
        )
        .innerJoin(schoolPeople, eq(schoolPeople.id, guardians.adultId))
        .groupBy(schoolPeople.id)
        .orderBy(...inOrder(schoolPeople))
        .limit(PAGE)
        .offset(skip);

      const links = await reach.guardians.findMany({
        columns: { adultId: true },
        where: { adultId: { in: adults.map(({ id }) => id) } },
        with: { child: NAMES },
      });

      return {
        counts,
        hasMore,
        people: adults.map((adult) => ({
          about: links
            .filter(({ adultId }) => adultId === adult.id)
            .map(({ child }) => toShownName(child)),
          family: [],
          hasLogin: false,
          id: adult.id,
          jobs: [],
          name: toShownName(adult),
          number: null,
        })),
      };
    }

    const jobs = school
      ? nameJobs(
          people.flatMap(({ roles }) => roles),
          school,
        )
      : null;

    return {
      counts,
      hasMore,
      people: people.map(({ adults, enrollments, logins, roles: _roles, ...person }) => ({
        about: kind === "staff" ? [] : enrollments.map(({ schoolClass }) => schoolClass.name),
        family: adults.map(({ adult }) => toShownName(adult)),
        hasLogin: logins.length > 0,
        id: person.id,
        jobs: (kind === "staff" && jobs?.get(person.id)) || [],
        name: toShownName(person),
        number: kind === "staff" ? null : (enrollments[0]?.number ?? null),
      })),
    };
  },
});
