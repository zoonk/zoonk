import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { forgetWhatHistorySays } from "./forget-history";

/** What the school wrote about someone, beside their grades and attendance. */
const ABOUT_THEM = [
  "asks",
  "care",
  "contacts",
  "custody",
  "health",
  "learning",
  "notes",
  "support",
] as const;

/** Everyone whose last class ended before a day, whichever of a joined person's rows it's on. */
export async function findWhoLeft({
  before,
  heldIds,
  schoolId,
}: {
  before: Date;
  heldIds: readonly string[];
  schoolId: string;
}): Promise<string[]> {
  const rows = await workInSchool(
    schoolId,
    ({ db }) => db.$queryRaw<{ ids: string[] }[]>`
      SELECT array_agg(DISTINCT person.id) AS ids FROM school_people AS person
      JOIN enrollments ON enrollments.person_id = person.id
      JOIN school_classes ON school_classes.id = enrollments.class_id
      JOIN school_years ON school_years.id = school_classes.year_id
      WHERE person.school_id = ${schoolId}::uuid
      GROUP BY COALESCE(person.merged_into_id, person.id)
      HAVING max(COALESCE(enrollments.ends_on, school_years.ends_on)) < ${before}::date
        AND NOT (array_agg(person.id) && ${[...heldIds]}::uuid[])`,
  );

  return (rows ?? []).flatMap(({ ids }) => ids);
}

/** Adults the school knew only for these children: no other child, no job there, no account. */
async function findTheirAdults(
  db: SchoolsDb,
  { heldIds, ids }: { heldIds: readonly string[]; ids: readonly string[] },
): Promise<string[]> {
  const adults = await db.schoolPerson.findMany({
    select: { id: true },
    where: {
      children: { every: { childId: { in: [...ids] } }, some: {} },
      enrollments: { none: {} },
      id: { notIn: [...heldIds] },
      logins: { none: {} },
      roles: { none: {} },
    },
  });

  return adults.map(({ id }) => id);
}

/**
 * Forgets what the school wrote about these students, their families and their phones. Their name, classes,
 * grades and attendance stay: they're what a school has to be able to prove years later.
 */
export async function forgetAboutPeople({
  heldIds,
  ids,
  schoolId,
}: {
  heldIds: readonly string[];
  ids: readonly string[];
  schoolId: string;
}): Promise<number> {
  if (ids.length === 0) {
    return 0;
  }

  const theirs = { personId: { in: [...ids] } };

  const done = await workInSchool(schoolId, async ({ db }) => {
    const adults = await findTheirAdults(db, { heldIds, ids });

    const counts = [
      await db.personNote.deleteMany({ where: theirs }),
      await db.concern.deleteMany({ where: theirs }),
      await db.mastery.deleteMany({ where: theirs }),
      await db.contact.deleteMany({ where: theirs }),
      await db.guardian.deleteMany({ where: { childId: { in: [...ids] } } }),
      await db.schoolPerson.updateMany({
        data: { photoUrl: null },
        where: { id: { in: [...ids] }, photoUrl: { not: null } },
      }),
      // Their phones, their messages and what each might do go with them.
      await db.schoolPerson.deleteMany({ where: { id: { in: adults } } }),
    ];

    return { adults, count: counts.reduce((sum, { count }) => sum + count, 0) };
  });

  await forgetWhatHistorySays({
    areas: ABOUT_THEM,
    personIds: [...ids, ...(done?.adults ?? [])],
    schoolId,
  });

  return done?.count ?? 0;
}
