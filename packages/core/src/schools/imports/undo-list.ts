import "server-only";
import { type SchoolPerson, eq, foundRow, matching, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";
import { COURSE_SUBJECT } from "../classes/class-shape";
import { toNameFields, toNumberFields } from "../people/person-fields";
import { type OfficialNumber, openNumbers } from "./existing-people";
import { type Filled } from "./import-content";
import { type MadeRows } from "./saving";

/** Anything a person did since stays, and so does everything it stands on. */
type Touched = { savedAt: Date };

/** Whose records somebody asked the school to keep. Nothing of theirs goes, whoever gave it. */
type Held = { heldIds: readonly string[] };

async function findKeptClasses(
  db: SchoolsDb,
  { classes, roles, subjects }: MadeRows,
  { savedAt }: Touched,
): Promise<Set<string>> {
  const kept = await db.query.schoolClasses.findMany({
    columns: { id: true },
    where: {
      OR: [
        { updatedAt: { gt: savedAt } },
        { rolls: true },
        { keys: true },
        { roles: { OR: [{ id: { notIn: [...roles] } }, { updatedAt: { gt: savedAt } }] } },
        {
          subjects: {
            OR: [
              { id: { notIn: [...subjects] } },
              { updatedAt: { gt: savedAt } },
              { sessions: true },
              { assignments: true },
              { columns: true },
              { roles: { id: { notIn: [...roles] } } },
            ],
          },
        },
      ],
      id: { in: [...classes] },
    },
  });

  return new Set(kept.map(({ id }) => id));
}

async function findKeptPeople(
  db: SchoolsDb,
  { contacts, enrollments, guardians, people, roles, studentEmails }: MadeRows,
  { heldIds, savedAt }: Held & Touched,
): Promise<Set<string>> {
  const since = { updatedAt: { gt: savedAt } };
  const someOther = (ids: string[]) => ({ OR: [{ id: { notIn: ids } }, since] });

  const kept = await db.query.schoolPeople.findMany({
    columns: { id: true },
    where: {
      OR: [
        since,
        { mergedIntoId: { isNotNull: true } },
        { merged: true },
        { logins: true },
        { keys: true },
        { sessions: true },
        { consents: true },
        { notes: true },
        { absences: true },
        { concerns: true },
        { messagesAbout: true },
        { deliveries: true },
        { offeredSlots: true },
        { slotsAbout: true },
        { receipts: true },
        { rolesAbout: true },
        { roles: someOther(roles) },
        { contacts: someOther(contacts) },
        { studentEmails: someOther(studentEmails) },
        { adults: someOther(guardians) },
        { children: someOther(guardians) },
        { enrollments: someOther(enrollments) },
        {
          enrollments: {
            OR: [
              { keys: true },
              { works: true },
              { absentMarks: true },
              { marks: true },
              { results: true },
              { schoolClass: { rolls: true } },
            ],
          },
        },
      ],
      id: { in: [...people] },
    },
  });

  const ids = [...kept.map(({ id }) => id), ...people.filter((id) => heldIds.includes(id))];

  // A child who stays keeps their family, and a parent who stays keeps their child.
  const family = await db.query.guardians.findMany({
    columns: { adultId: true, childId: true },
    where: { OR: [{ adultId: { in: [...ids] } }, { childId: { in: [...ids] } }] },
  });

  return new Set([...ids, ...family.flatMap(({ adultId, childId }) => [adultId, childId])]);
}

/** The same labels and values, in the same order. */
function toNumberText(numbers: readonly OfficialNumber[]): string {
  return JSON.stringify(numbers.map(({ label, value }) => [label, value]));
}

function isSameAddress(sealed: string | null | undefined, address: string | undefined): boolean {
  return Boolean(sealed && address && unseal(sealed) === address);
}

/** Which answers the list gave are still the very ones it wrote. */
function findStillThere(row: SchoolPerson, { birthDate, homeAddress, name, numbers }: Filled) {
  return {
    address: isSameAddress(row.homeAddress, homeAddress),
    birth: birthDate !== undefined && row.birthDate?.toISOString().startsWith(birthDate) === true,
    name:
      name !== undefined && row.givenName === name.givenName && row.familyName === name.familyName,
    numbers:
      numbers !== undefined &&
      toNumberText(openNumbers(row.officialNumbers)) === toNumberText(numbers),
  };
}

/** Only those go. What somebody put right since stays. */
async function takeBackFilled(db: SchoolsDb, filled: Filled[]): Promise<void> {
  for (const said of filled) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    const row = await db.query.schoolPeople.findFirst({ where: { id: said.id } });
    const still = row && findStillThere(row, said);

    if (still && Object.values(still).includes(true)) {
      // oxlint-disable-next-line no-await-in-loop -- The same connection.
      await db
        .update(tables.schoolPeople)
        .set({
          ...(still.address && { homeAddress: null }),
          ...(still.birth && { birthDate: null }),
          ...(still.numbers && toNumberFields([])),
          ...(still.name &&
            said.name &&
            toNameFields({ ...row, familyName: null, givenName: said.name.wasGivenName })),
        })
        .where(eq(tables.schoolPeople.id, said.id))
        .returning({ id: tables.schoolPeople.id })
        .then(foundRow);
    }
  }
}

/** Takes back what an import made, but for whatever someone added to or changed since. */
export async function undoList({
  db,
  filled,
  heldIds,
  made,
  savedAt,
}: Held & { db: SchoolsDb; filled: Filled[]; made: MadeRows; savedAt: Date }): Promise<{
  kept: number;
  removed: number;
}> {
  const untouched = { updatedAt: { lte: savedAt } };
  const keptClasses = await findKeptClasses(db, made, { savedAt });
  const keptPeople = await findKeptPeople(db, made, { heldIds, savedAt });
  const staying = [...keptPeople, ...heldIds];
  const goingPeople = made.people.filter((id) => !keptPeople.has(id));
  const goingClasses = made.classes.filter((id) => !keptClasses.has(id));

  // Links between two people go when either does. Those of someone who stays, stay whole.
  await db
    .delete(tables.guardians)
    .where(
      matching.guardians({
        ...untouched,
        OR: [{ childId: { in: [...goingPeople] } }, { adultId: { in: [...goingPeople] } }],
        id: { in: [...made.guardians] },
      }),
    );

  const { rowCount: removed } = await db
    .delete(tables.schoolPeople)
    .where(matching.schoolPeople({ id: { in: goingPeople } }));

  // What it gave to people who were here before.
  await db
    .delete(tables.contacts)
    .where(
      matching.contacts({
        ...untouched,
        id: { in: [...made.contacts] },
        personId: { notIn: staying },
      }),
    );

  await db
    .delete(tables.studentEmails)
    .where(
      matching.studentEmails({
        ...untouched,
        id: { in: [...made.studentEmails] },
        personId: { notIn: staying },
      }),
    );

  await db
    .delete(tables.guardians)
    .where(
      matching.guardians({
        ...untouched,
        adultId: { notIn: staying },
        childId: { notIn: staying },
        id: { in: [...made.guardians] },
      }),
    );

  await db
    .delete(tables.schoolRoles)
    .where(
      matching.schoolRoles({
        ...untouched,
        id: { in: [...made.roles] },
        personId: { notIn: staying },
      }),
    );

  await db
    .delete(tables.enrollments)
    .where(
      matching.enrollments({
        ...untouched,
        absentMarks: false,
        id: { in: [...made.enrollments] },
        keys: false,
        marks: false,
        personId: { notIn: staying },
        results: false,
        schoolClass: { rolls: false },
        works: false,
      }),
    );

  // A language it gave to a class that was here before, where nothing was done in it yet.
  await db
    .delete(tables.classSubjects)
    .where(
      matching.classSubjects({
        ...untouched,
        assignments: false,
        classId: { notIn: [...made.classes] },
        columns: false,
        id: { in: [...made.subjects] },
        roles: false,
        sessions: false,
        subjectKey: { like: `${COURSE_SUBJECT}%` },
      }),
    );

  await takeBackFilled(
    db,
    filled.filter(({ id }) => !heldIds.includes(id)),
  );

  await db
    .delete(tables.schoolClasses)
    .where(
      matching.schoolClasses({ enrollments: false, id: { in: [...goingClasses] }, roles: false }),
    );

  return { kept: keptPeople.size, removed: removed ?? 0 };
}
