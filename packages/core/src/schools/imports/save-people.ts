import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type SchoolPerson, sql, tables } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { chunk } from "@zoonk/utils/chunk";
import { normalizeString } from "@zoonk/utils/string";
import { isUuid } from "@zoonk/utils/uuid";
import { type SchoolsDb } from "../access/in-schools";
import { seal } from "../access/seal";
import { ROWS_A_WRITE } from "../due/rows-a-write";
import { holdPeople } from "../people/enroll";
import { toNameFields, toNumberFields } from "../people/person-fields";
import { findLanguage } from "../people/read-language";
import { type Filled } from "./import-content";
import { type ListAdult, type ListStaff, type ListStudent } from "./list-contract";
import { namePractice } from "./practice-names";
import { type Ids, type Saving, pickMade } from "./saving";

type Numbers = { officialNumberDigest: string | null; officialNumbers: string | null };
type NumberBook = (numbers: Numbers) => Numbers;

/**
 * Two children who carry one number, such as their family's, each keep it, and only the first is found by
 * it: whoever brought the list said they're two.
 */
export async function makeNumberBook(db: SchoolsDb): Promise<NumberBook> {
  const rows = await db.query.schoolPeople.findMany({
    columns: { officialNumberDigest: true },
    where: { officialNumberDigest: { isNotNull: true } },
  });

  const taken = new Set(rows.map(({ officialNumberDigest }) => officialNumberDigest));

  return (numbers) => {
    const { officialNumberDigest: digest } = numbers;
    const isTaken = digest !== null && taken.has(digest);
    taken.add(digest);
    return isTaken ? { ...numbers, officialNumberDigest: null } : numbers;
  };
}

/** Only what's empty in the school's record and there in the list. */
function findMissing(row: SchoolPerson, said: ListStudent): Filled | null {
  const birthDate = row.birthDate ? null : said.birthDate;
  const numbers = row.officialNumbers === null ? said.numbers : [];
  const homeAddress = row.homeAddress === null ? said.homeAddress : null;
  const { familyName, givenName } = said;

  const name =
    !row.familyName && familyName ? { familyName, givenName, wasGivenName: row.givenName } : null;

  if (!birthDate && !homeAddress && !name && numbers.length === 0) {
    return null;
  }

  return {
    id: row.id,
    ...(birthDate && { birthDate }),
    ...(homeAddress && { homeAddress }),
    ...(name && { name }),
    ...(numbers.length > 0 && { numbers }),
  };
}

/** Someone the school has keeps every answer it has, and only what was empty is filled. */
export async function fillKnown({
  db,
  keepsRecords,
  known,
  toOwnNumber,
}: {
  db: SchoolsDb;
  keepsRecords: boolean;
  known: ListStudent[];
  toOwnNumber: NumberBook;
}): Promise<Filled[]> {
  if (!keepsRecords || known.length === 0) {
    return [];
  }

  const said = new Map(known.map((student) => [student.id, student]));
  const rows = await db.query.schoolPeople.findMany({ where: { id: { in: [...said.keys()] } } });

  const missing = rows.flatMap((row) => {
    const student = said.get(row.id);
    const filled = student && findMissing(row, student);
    return filled ? [{ filled, row }] : [];
  });

  const changes = missing.map(({ filled: { birthDate, homeAddress, id, name, numbers }, row }) => ({
    birthDate,
    homeAddress: homeAddress && seal(homeAddress),
    id,
    ...(name && toNameFields({ ...name, calledName: row.calledName })),
    ...(numbers && toOwnNumber(toNumberFields(numbers))),
  }));

  // A whole school at once, the day it's confirmed.
  await db.execute(sql`
    UPDATE school_people SET
      birth_date = coalesce(said."birthDate", birth_date),
      home_address = coalesce(said."homeAddress", home_address),
      given_name = coalesce(said."givenName", given_name),
      family_name = coalesce(said."familyName", family_name),
      search_name = coalesce(said."searchName", search_name),
      official_numbers = coalesce(said."officialNumbers", official_numbers),
      official_number_digest = coalesce(said."officialNumberDigest", official_number_digest),
      updated_at = ${new Date()}::timestamp
    FROM jsonb_to_recordset(${JSON.stringify(changes)}::jsonb) AS said(
      id uuid, "birthDate" date, "homeAddress" text, "givenName" text, "familyName" text, "searchName" text,
      "officialNumbers" text, "officialNumberDigest" text)
    WHERE school_people.id = said.id`);

  return missing.map(({ filled }) => filled);
}

export async function savePeople({
  adults,
  ids,
  saving: { db, keepsRecords, list },
  toOwnNumber,
}: {
  adults: ListAdult[];
  ids: Ids;
  saving: Saving;
  toOwnNumber: NumberBook;
}): Promise<string[]> {
  const practiceNames = keepsRecords ? [] : namePractice(list.students);
  const seen = new Set<string>();

  const named = list.students.map((student, index) => ({
    practiceName: practiceNames[index] ?? student.givenName,
    student,
  }));

  // Someone the school has keeps their own number, and it isn't taken by the line that found them.
  const newStudents = named.filter(({ student }) => ids.has(student.id));

  const students = newStudents.map(({ practiceName, student }) => ({
    ...(keepsRecords
      ? toNameFields(student)
      : toNameFields({ calledName: null, familyName: null, givenName: practiceName })),
    ...(keepsRecords && {
      birthDate: student.birthDate ? parseIsoDay(student.birthDate) : null,
      ...toOwnNumber(toNumberFields(student.numbers)),
      homeAddress: student.homeAddress && seal(student.homeAddress),
    }),
    languages: keepsRecords ? student.languages : [],
    listId: student.id,
  }));

  const grownUps = [...list.staff, ...adults].map((adult) => ({
    ...toNameFields(adult),
    languages: adult.languages,
    listId: adult.id,
  }));

  const people = [...students, ...grownUps].flatMap(({ listId, ...person }) => {
    const id = ids.get(listId);
    const isNew = id && !seen.has(id);
    seen.add(id ?? "");
    return isNew ? [{ ...person, id }] : [];
  });

  for (const some of chunk(people, ROWS_A_WRITE)) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db.insert(tables.schoolPeople).values(some);
  }

  return people.map(({ id }) => id);
}

export async function saveContacts({
  adults,
  ids,
  saving: { db, keepsRecords, list },
}: {
  adults: ListAdult[];
  ids: Ids;
  saving: Saving;
}): Promise<string[]> {
  // What a child speaks at home is what their family reads, when nobody said it of each adult.
  const homeLanguages = new Map(
    list.students.flatMap(({ adults: own, languages }) =>
      own.map(({ adultId }) => [adultId, languages] as const),
    ),
  );

  const people = keepsRecords ? [...list.staff, ...adults, ...list.students] : list.staff;

  const rows = people.flatMap(({ contacts, id, languages }) =>
    contacts.map(({ address, channel }) => ({
      address,
      channel,
      id: randomUUIDv7(),
      language: findLanguage([...languages, ...(homeLanguages.get(id) ?? [])]),
      personId: ids.get(id) ?? id,
    })),
  );

  for (const some of chunk(rows, ROWS_A_WRITE)) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db.insert(tables.contacts).values(some).onConflictDoNothing();
  }

  const saved = await db.query.contacts.findMany({
    columns: { id: true },
    where: { personId: { in: [...new Set(rows.map(({ personId }) => personId))] } },
  });

  return pickMade(rows, saved);
}

const OWNER = {
  columns: { familyName: true, givenName: true, id: true, mergedIntoId: true },
} as const;

/** The record they sign in with, when the school once had two of them. */
function toKeptId({ id, mergedIntoId }: Pick<SchoolPerson, "id" | "mergedIntoId">): string {
  return mergedIntoId ?? id;
}

/** The adults of these children, by every record each child was joined with. */
function findParents(db: SchoolsDb, childIds: readonly string[]) {
  const ids = { in: [...childIds] };

  return db.query.guardians.findMany({
    columns: {},
    where: { child: { OR: [{ id: ids }, { mergedIntoId: ids }] } },
    with: { adult: OWNER, child: OWNER },
  });
}

/**
 * A parent the list names hears from the school and sees their child. Who may pick a child up is never read
 * from a list: someone who knows says so.
 */
export async function saveGuardians({
  ids,
  saving: { db, keepsRecords, list },
}: {
  ids: Ids;
  saving: Saving;
}): Promise<string[]> {
  if (!keepsRecords) {
    return [];
  }

  const named = list.students.flatMap(({ adults, id }) =>
    adults.map(({ adultId, relation }) => ({
      adultId: ids.get(adultId) ?? adultId,
      childId: ids.get(id) ?? id,
      getsMessages: true,
      id: randomUUIDv7(),
      maySee: true,
      relation,
    })),
  );

  const childIds = [...new Set(named.map(({ childId }) => childId))];
  await holdPeople(db, childIds);

  // Somebody may have joined two of them since the list was read.
  const children = await db.query.schoolPeople.findMany({
    ...OWNER,
    where: { id: { in: childIds } },
  });

  const keptOf = new Map(children.map((child) => [child.id, toKeptId(child)]));
  const links = await findParents(db, [...keptOf.values()]);

  // Somebody already said what this adult may do, on one of the child's records. A list never says it again.
  const known = new Set(links.map(({ adult, child }) => `${toKeptId(child)} ${toKeptId(adult)}`));

  const rows = named
    .map((row) => ({ ...row, childId: keptOf.get(row.childId) ?? row.childId }))
    .filter(({ adultId, childId }) => !known.has(`${childId} ${adultId}`));

  for (const some of chunk(rows, ROWS_A_WRITE)) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db.insert(tables.guardians).values(some).onConflictDoNothing();
  }

  const saved = await db.query.guardians.findMany({
    columns: { id: true },
    where: { childId: { in: [...new Set(rows.map(({ childId }) => childId))] } },
  });

  return pickMade(rows, saved);
}

function toFullName({ familyName, givenName }: { familyName: string | null; givenName: string }) {
  return normalizeString([givenName, familyName].filter(Boolean).join(" "));
}

/** An adult whose name and phone the school has is the one it has, be they a parent, a teacher or both. */
export async function findAdults({
  adults,
  db,
  staff,
  students,
}: {
  adults: ListAdult[];
  db: SchoolsDb;
  staff: ListStaff[];
  students: ListStudent[];
}): Promise<Map<string, string>> {
  const addresses = [...adults, ...staff].flatMap(({ contacts }) =>
    contacts.map(({ address }) => address),
  );

  const known = await db.query.contacts.findMany({
    columns: { address: true },
    where: { address: { in: [...addresses] } },
    with: { person: OWNER },
  });

  const owners = new Map(
    known.map(({ address, person }) => [`${toFullName(person)} ${address}`, toKeptId(person)]),
  );

  // With no phone in the list, the same name beside the same child is the same parent.
  const parents = await findParents(
    db,
    students.map(({ id }) => id).filter((id) => isUuid(id)),
  );

  for (const { adult, child } of parents) {
    owners.set(`${toFullName(adult)} ${toKeptId(child)}`, toKeptId(adult));
  }

  const childrenOf = Map.groupBy(
    students.flatMap(({ adults: own, id }) => own.map(({ adultId }) => ({ adultId, id }))),
    ({ adultId }) => adultId,
  );

  const found = new Map<string, string>();

  for (const adult of [...staff, ...adults]) {
    const marks = [
      ...adult.contacts.map(({ address }) => address),
      ...(childrenOf.get(adult.id) ?? []).map(({ id }) => id),
    ];

    const keys = marks.map((mark) => `${toFullName(adult)} ${mark}`);
    const id = keys.map((key) => owners.get(key)).find(Boolean) ?? null;

    if (id) {
      found.set(adult.id, id);
    } else {
      // The same teacher and parent further down this list.
      const own = randomUUIDv7();
      found.set(adult.id, own);
      keys.forEach((key) => owners.set(key, own));
    }
  }

  return found;
}
