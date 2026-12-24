import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { toNameFields, toNumberFields } from "../people/person-fields";
import { type OfficialNumber, openNumbers } from "./existing-people";
import { type Filled } from "./import-content";
import { type MadeRows } from "./saving";

/** Anything a person did since stays, and so does everything it stands on. */
type Touched = { savedAt: Date };

async function findKeptClasses(
  db: SchoolsDb,
  { classes, roles, subjects }: MadeRows,
  { savedAt }: Touched,
): Promise<Set<string>> {
  const kept = await db.schoolClass.findMany({
    select: { id: true },
    where: {
      OR: [
        { updatedAt: { gt: savedAt } },
        { rolls: { some: {} } },
        { keys: { some: {} } },
        { roles: { some: { OR: [{ id: { notIn: roles } }, { updatedAt: { gt: savedAt } }] } } },
        {
          subjects: {
            some: {
              OR: [
                { id: { notIn: subjects } },
                { updatedAt: { gt: savedAt } },
                { sessions: { some: {} } },
                { assignments: { some: {} } },
                { columns: { some: {} } },
                { roles: { some: { id: { notIn: roles } } } },
              ],
            },
          },
        },
      ],
      id: { in: classes },
    },
  });

  return new Set(kept.map(({ id }) => id));
}

async function findKeptPeople(
  db: SchoolsDb,
  { contacts, enrollments, guardians, people, roles }: MadeRows,
  { savedAt }: Touched,
): Promise<Set<string>> {
  const since = { updatedAt: { gt: savedAt } };
  const someOther = (ids: string[]) => ({ some: { OR: [{ id: { notIn: ids } }, since] } });
  const any = { some: {} };

  const kept = await db.schoolPerson.findMany({
    select: { id: true },
    where: {
      OR: [
        since,
        { mergedIntoId: { not: null } },
        { merged: any },
        { logins: any },
        { keys: any },
        { sessions: any },
        { consents: any },
        { notes: any },
        { masteries: any },
        { absences: any },
        { concerns: any },
        { messagesAbout: any },
        { deliveries: any },
        { offeredSlots: any },
        { slotsAbout: any },
        { receipts: any },
        { rolesAbout: any },
        { roles: someOther(roles) },
        { contacts: someOther(contacts) },
        { adults: someOther(guardians) },
        { children: someOther(guardians) },
        { enrollments: someOther(enrollments) },
        {
          enrollments: {
            some: {
              OR: [
                { keys: any },
                { works: any },
                { absentMarks: any },
                { marks: any },
                { results: any },
                { schoolClass: { rolls: any } },
              ],
            },
          },
        },
      ],
      id: { in: people },
    },
  });

  const ids = kept.map(({ id }) => id);

  // A child who stays keeps their family, and a parent who stays keeps their child.
  const family = await db.guardian.findMany({
    select: { adultId: true, childId: true },
    where: { OR: [{ adultId: { in: ids } }, { childId: { in: ids } }] },
  });

  return new Set([...ids, ...family.flatMap(({ adultId, childId }) => [adultId, childId])]);
}

/** The same labels and values, in the same order. */
function toNumberText(numbers: readonly OfficialNumber[]): string {
  return JSON.stringify(numbers.map(({ label, value }) => [label, value]));
}

/** Each answer the list gave goes only while it's still the very one the list wrote. */
async function takeBackFilled(db: SchoolsDb, filled: Filled[]): Promise<void> {
  for (const { birthDate, id, name, numbers } of filled) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    const row = await db.schoolPerson.findUnique({ where: { id } });
    const hasBirth = birthDate && row?.birthDate?.toISOString().startsWith(birthDate);

    const hasName = name && row?.givenName === name.givenName && row.familyName === name.familyName;

    const hasNumbers =
      numbers && toNumberText(openNumbers(row?.officialNumbers ?? null)) === toNumberText(numbers);

    if (row && (hasBirth || hasName || hasNumbers)) {
      // oxlint-disable-next-line no-await-in-loop -- The same connection.
      await db.schoolPerson.update({
        data: {
          ...(hasBirth && { birthDate: null }),
          ...(hasNumbers && toNumberFields([])),
          ...(hasName && toNameFields({ ...row, familyName: null, givenName: name.wasGivenName })),
        },
        where: { id },
      });
    }
  }
}

/** Takes back what an import made, but for whatever someone added to or changed since. */
export async function undoList({
  db,
  filled,
  made,
  savedAt,
}: {
  db: SchoolsDb;
  filled: Filled[];
  made: MadeRows;
  savedAt: Date;
}): Promise<{ kept: number; removed: number }> {
  const untouched = { updatedAt: { lte: savedAt } };
  const keptClasses = await findKeptClasses(db, made, { savedAt });
  const keptPeople = await findKeptPeople(db, made, { savedAt });
  const goingPeople = made.people.filter((id) => !keptPeople.has(id));
  const goingClasses = made.classes.filter((id) => !keptClasses.has(id));

  // Links between two people go when either does. Those of someone who stays, stay whole.
  await db.guardian.deleteMany({
    where: {
      ...untouched,
      OR: [{ childId: { in: goingPeople } }, { adultId: { in: goingPeople } }],
      id: { in: made.guardians },
    },
  });

  const { count: removed } = await db.schoolPerson.deleteMany({
    where: { id: { in: goingPeople } },
  });

  // What it gave to people who were here before.
  await db.contact.deleteMany({
    where: { ...untouched, id: { in: made.contacts }, personId: { notIn: [...keptPeople] } },
  });

  await db.guardian.deleteMany({
    where: {
      ...untouched,
      adultId: { notIn: [...keptPeople] },
      childId: { notIn: [...keptPeople] },
      id: { in: made.guardians },
    },
  });

  await db.schoolRole.deleteMany({
    where: { ...untouched, id: { in: made.roles }, personId: { notIn: [...keptPeople] } },
  });

  await db.enrollment.deleteMany({
    where: {
      ...untouched,
      absentMarks: { none: {} },
      id: { in: made.enrollments },
      keys: { none: {} },
      marks: { none: {} },
      personId: { notIn: [...keptPeople] },
      results: { none: {} },
      schoolClass: { rolls: { none: {} } },
      works: { none: {} },
    },
  });

  await takeBackFilled(db, filled);

  await db.schoolClass.deleteMany({
    where: { enrollments: { none: {} }, id: { in: goingClasses }, roles: { none: {} } },
  });

  return { kept: keptPeople.size, removed };
}
