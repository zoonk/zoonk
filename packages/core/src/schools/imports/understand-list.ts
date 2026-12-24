import { normalizeString } from "@zoonk/utils/string";
import { type Place } from "../places/find-place";
import { listGradeNames } from "../places/read-grades";
import { type Comparable, findSamePeople, makeGroups } from "./find-same-people";
import { type ListTable, findTables } from "./find-tables";
import {
  type ClassDoubt,
  type ListAdult,
  type ListAnswers,
  type ListClass,
  type ListContact,
  type ListStaff,
  type ListStudent,
  type RowDoubt,
  type SamePersonDoubt,
} from "./list-contract";
import { namePractice } from "./practice-names";
import { readClassName, readShift } from "./read-class-name";
import { getUsualDayOrder } from "./read-dates";
import { type ListColumn } from "./read-heading";
import { type ListSheet } from "./read-list";
import { type ReadRow, type SaidClass, readPeople } from "./read-people";
import { findFirstName } from "./read-person-name";
import { settleColumns } from "./settle-columns";

export type UnderstoodList = {
  adults: ListAdult[];
  classes: ListClass[];
  doubts: {
    classes: ClassDoubt[];
    /** Students with no class in the list. */
    noClass: number;
    rows: RowDoubt[];
    samePerson: SamePersonDoubt[];
  };
  /** How many lines are of people who left. */
  left: number;
  /** Headings we bring nothing from. */
  leftOut: string[];
  staff: ListStaff[];
  students: ListStudent[];
  unreadPhones: string[];
};

/** What someone, or the model, said a heading we don't know means. */
export type ChosenColumns = Record<string, ListColumn>;

type Existing = { staff: Comparable[]; students: Comparable[] };

/** A country we haven't prepared still says which language its lists are in. */
export function getListLanguage({ code, languages, prepared }: Place): string {
  const [first = "en"] = languages;
  return prepared ? first : new Intl.Locale(`und-${code.slice(0, 2)}`).maximize().language;
}

export function applyChosen(table: ListTable, chosen: ChosenColumns): ListTable {
  return {
    ...table,
    columns: table.columns.map((column) => ({
      ...column,
      meaning: column.meaning ?? chosen[column.heading] ?? null,
    })),
  };
}

export function readFirstNames(tables: ListTable[]): Set<string> {
  const names = tables.flatMap(({ columns, rows }) =>
    columns
      .filter(({ meaning }) => meaning && ["givenName", "name"].includes(meaning.what))
      .flatMap(({ index }) => rows.map(({ cells }) => findFirstName(cells[index] ?? ""))),
  );

  return new Set(names.filter((name) => name !== null));
}

function unique<T>(items: readonly T[], toKey: (item: T) => string): T[] {
  const seen = new Set<string>();

  return items.filter((item) => {
    const isNew = !seen.has(toKey(item));
    seen.add(toKey(item));
    return isNew;
  });
}

function joinContacts(contacts: readonly ListContact[]): ListContact[] {
  return unique(contacts, ({ address, channel }) => `${channel} ${address}`);
}

type AnyPerson = Pick<
  ListStudent,
  "birthDate" | "calledName" | "contacts" | "familyName" | "givenName" | "id" | "languages" | "rows"
> & { numbers: ListStudent["numbers"] };

/** Lines about one person become one, and each keeps the first answer any of them gave. */
function joinPerson<T extends AnyPerson>(id: string, [first, ...others]: [T, ...T[]]): T {
  const same = [first, ...others];

  // "Maya J. Singh" says more than "Maya Singh".
  const fullest = same.toSorted(
    (one, other) =>
      `${other.givenName}${other.familyName ?? ""}`.length -
      `${one.givenName}${one.familyName ?? ""}`.length,
  )[0];

  return {
    ...first,
    birthDate: same.find(({ birthDate }) => birthDate)?.birthDate ?? null,
    calledName: same.find(({ calledName }) => calledName)?.calledName ?? null,
    contacts: joinContacts(same.flatMap(({ contacts }) => contacts)),
    familyName: fullest?.familyName ?? null,
    givenName: fullest?.givenName ?? first.givenName,
    id,
    languages: [...new Set(same.flatMap(({ languages }) => languages))],
    numbers: unique(
      same.flatMap(({ numbers }) => numbers),
      ({ label }) => label,
    ),
    rows: same.flatMap(({ rows }) => rows),
  };
}

function groupById<T extends { id: string }>(
  people: T[],
  find: (id: string) => string,
): [string, [T, ...T[]]][] {
  const groups = new Map<string, [T, ...T[]]>();

  for (const person of people) {
    const id = find(person.id);
    const group = groups.get(id);

    if (group) {
      group.push(person);
    } else {
      groups.set(id, [person]);
    }
  }

  return [...groups];
}

function toAdultKeys({ contacts, familyName, givenName }: ListAdult): string[] {
  const name = normalizeString([givenName, familyName].filter(Boolean).join(" "));
  return contacts.map(({ address }) => `${name} ${address}`);
}

/** Brothers and sisters share a mother when her name and her phone are the same. */
function joinAdults(rows: { adults: ReadRow["adults"]; studentId: string }[]) {
  const groups = makeGroups();
  const known = new Map<string, string>();

  const all = rows.flatMap(({ adults, studentId }) =>
    adults.map(({ adult, relation }) => ({ adult, relation, studentId })),
  );

  for (const { adult, studentId } of all) {
    const name = normalizeString([adult.givenName, adult.familyName].filter(Boolean).join(" "));

    // "Mother" and "Guardian" of one child with one name are one person.
    for (const key of [`${studentId} ${name}`, ...toAdultKeys(adult)]) {
      const same = known.get(key);

      if (same) {
        groups.join(same, adult.id);
      } else {
        known.set(key, adult.id);
      }
    }
  }

  const adults = groupById(
    all.map(({ adult }) => adult),
    (id) => groups.topOf(id),
  ).map(([id, [first, ...others]]) => ({
    ...first,
    contacts: joinContacts([first, ...others].flatMap(({ contacts }) => contacts)),
    id,
    languages: [...new Set([first, ...others].flatMap(({ languages }) => languages))],
    rows: [first, ...others].flatMap((adult) => adult.rows),
  }));

  const links = all.map(({ adult, relation, studentId }) => ({
    adultId: groups.topOf(adult.id),
    relation,
    studentId,
  }));

  return { adults, links: unique(links, ({ adultId, studentId }) => `${studentId} ${adultId}`) };
}

function makeClassBook({ answers, place }: { answers: ListAnswers; place: Place }) {
  const grades = listGradeNames(place.stages);
  const classes = new Map<string, ListClass>();

  const add = ({ gradeText, shiftText, text }: SaidClass): string[] => {
    const read = readClassName({ gradeText, grades, text });

    if (!read) {
      return [];
    }

    const known = classes.get(read.key);
    const shift = known?.shift ?? read.shift ?? readShift(shiftText);

    const gradeKeys =
      read.gradeKeys.length > 0 ? read.gradeKeys : (answers.classes[read.key] ?? []);

    classes.set(read.key, { ...read, gradeKeys, name: known?.name ?? read.name, shift });
    return [read.key];
  };

  const { classForRest } = answers;

  return {
    add,
    classes,
    rest: classForRest
      ? [{ gradeText: classForRest.gradeKey, shiftText: "", text: classForRest.name }]
      : [],
  };
}

/**
 * A practice space has only "Ana" in 6A. The whole list, brought once the school is confirmed, gives her
 * the name that would have made her that, and she gets the rest of it instead of a twin.
 */
function findPracticeNames({
  existing,
  students,
}: {
  existing: Comparable[];
  students: Pick<ListStudent, "classKeys" | "familyName" | "givenName" | "id">[];
}): [string, string][] {
  const names = namePractice(students);

  const byName = new Map(
    students.map(({ classKeys, id }, index) => [
      `${classKeys[0] ?? ""} ${normalizeString(names[index] ?? "")}`,
      id,
    ]),
  );

  return existing.flatMap(({ classKeys, familyName, givenName, id }): [string, string][] => {
    const same = byName.get(`${classKeys[0] ?? ""} ${normalizeString(givenName)}`);
    return familyName || !same ? [] : [[id, same]];
  });
}

/**
 * Who is in a school's list, and what only a person can tell. It decides the same way each time, so an
 * answer is the list read again with it, and nothing is saved here.
 */
export function understandList({
  answers,
  chosen = {},
  existing = { staff: [], students: [] },
  place,
  sheets,
  today,
}: {
  answers: ListAnswers;
  chosen?: ChosenColumns;
  /** People the school has already, by the ids they have there. */
  existing?: Existing;
  place: Place;
  sheets: ListSheet[];
  today: string;
}): UnderstoodList {
  const grades = listGradeNames(place.stages);
  const language = getListLanguage(place);
  const tables = findTables({ grades, sheets }).map((table) => applyChosen(table, chosen));
  const settled = tables.map((table) => settleColumns({ grades, table }));

  const context = {
    answers,
    firstNames: readFirstNames(tables),
    language,
    place: place.code,
    today,
    usualOrder: getUsualDayOrder({ country: place.code, language }),
  };

  const read = settled.map((table) => readPeople({ context, table }));
  const book = makeClassBook({ answers, place });

  const rows = read
    .flatMap((part) => part.rows)
    .map((row) => {
      const said = row.student && row.classes.length === 0 ? book.rest : row.classes;
      return { ...row, classKeys: [...new Set(said.flatMap((one) => book.add(one)))] };
    });

  const students = rows.flatMap(({ adults, classKeys, student }) =>
    student ? [{ ...student, adultRows: adults, classKeys }] : [],
  );

  const staff = rows.flatMap(({ classKeys, staff: person }) =>
    person ? [{ ...person, classKeys }] : [],
  );

  const sameStudents = findSamePeople({
    answers: answers.samePerson,
    known: findPracticeNames({ existing: existing.students, students }),
    people: [...existing.students, ...students],
  });

  const sameStaff = findSamePeople({
    answers: answers.samePerson,
    // One teacher has many classes, so a different one doesn't tell two apart.
    people: [...existing.staff, ...staff].map((person) => ({ ...person, classKeys: [] })),
  });

  const joined = groupById(students, (id) => sameStudents.groups.topOf(id));

  const { adults, links } = joinAdults(
    joined.map(([studentId, same]) => ({
      adults: same.flatMap(({ adultRows }) => adultRows),
      studentId,
    })),
  );

  const linksOf = Map.groupBy(links, ({ studentId }) => studentId);

  const allStudents = joined.map(([id, same]): ListStudent => {
    const { adultRows: _, ...person } = joinPerson(id, same);

    return {
      ...person,
      adults: (linksOf.get(id) ?? []).map(({ adultId, relation }) => ({ adultId, relation })),
      classKeys: [...new Set(same.flatMap(({ classKeys }) => classKeys))],
      rollNumber: same.find(({ rollNumber }) => rollNumber)?.rollNumber ?? null,
    };
  });

  const allStaff = groupById(staff, (id) => sameStaff.groups.topOf(id)).map(([id, same]) => ({
    ...joinPerson(id, same),
    classKeys: [...new Set(same.flatMap(({ classKeys }) => classKeys))],
    role: same.find(({ role }) => role)?.role ?? null,
    subjects: [...new Set(same.flatMap(({ subjects }) => subjects))],
  }));

  const classes = [...book.classes.values()];

  return {
    adults,
    classes,
    doubts: {
      classes: classes
        .filter(({ gradeKeys }) => gradeKeys.length === 0)
        .map(({ key, name }) => ({
          key,
          name,
          students: allStudents.filter(({ classKeys }) => classKeys.includes(key)).length,
        })),
      noClass: allStudents.filter(({ classKeys }) => classKeys.length === 0).length,
      rows: read.flatMap(({ doubts }) => doubts),
      samePerson: [...sameStudents.doubts, ...sameStaff.doubts],
    },
    left: read.reduce((sum, part) => sum + part.left, 0),
    leftOut: [...new Set(settled.flatMap(({ leftOut }) => leftOut))],
    staff: allStaff,
    students: allStudents,
    unreadPhones: [...new Set(read.flatMap(({ unreadPhones }) => unreadPhones))],
  };
}
